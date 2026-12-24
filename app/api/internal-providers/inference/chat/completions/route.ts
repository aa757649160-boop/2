import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserId } from '@/lib/session';
import { deductStudioPoints } from '@/lib/studio/db';
import { getInferenceModel } from '@/lib/studio/models';
import { jsonError } from '@/lib/studio/http';
import { getChatTargets } from '@/lib/studio/upstream';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function round4(n: number) {
  return Math.round((Number(n) || 0) * 10000) / 10000;
}

function estimateTokens(text: string) {
  if (!text) return 0;
  // 粗略估算：中文约 1 字 1 token，英文约 4 字符 1 token
  const cjk = (text.match(/[\u4e00-\u9fff]/g) || []).length;
  const rest = text.length - cjk;
  return cjk + Math.ceil(rest / 4);
}

function computeChatCost(modelId: string, promptTokens: number, completionTokens: number, promptText: string, completionText: string) {
  const model = getInferenceModel(modelId);
  if (!model) return 0;
  const p = promptTokens > 0 ? promptTokens : estimateTokens(promptText);
  const c = completionTokens > 0 ? completionTokens : estimateTokens(completionText);
  return round4((p / 1000000) * model.inputPointsPerMillion + (c / 1000000) * model.outputPointsPerMillion);
}

/**
 * 云卷studio 小卷助手 / 对话：POST /api/internal-providers/inference/chat/completions
 * 转发到网站同一套上游 /v1/chat/completions，按 usage 从 users.points 结算积分
 */
export async function POST(request: NextRequest) {
  try {
    const userId = getSessionUserId();
    if (!userId) return jsonError('请先登录云卷账号', 401, 'UNAUTHORIZED');

    const body = await request.json().catch(() => null);
    if (!body || !Array.isArray(body.messages) || body.messages.length === 0) {
      return jsonError('请求格式错误', 400, 'BAD_REQUEST');
    }

    const modelId = String(body.model || '').trim();
    const model = getInferenceModel(modelId);
    if (!model) return jsonError('该对话模型暂不可用', 400, 'MODEL_NOT_FOUND');

    const targets = getChatTargets();
    if (targets.length === 0) return jsonError('服务端未配置可用的上游 API Key', 500, 'NO_UPSTREAM');

    const wantStream = body.stream === true;
    const upstreamBody: Record<string, any> = {
      model: modelId,
      messages: body.messages,
      stream: wantStream,
    };
    for (const key of ['temperature', 'top_p', 'max_tokens', 'max_completion_tokens', 'thinking', 'reasoning_effort']) {
      if (body[key] !== undefined) upstreamBody[key] = body[key];
    }
    if (wantStream) upstreamBody.stream_options = { include_usage: true };

    const promptText = body.messages
      .map((m: any) => (typeof m?.content === 'string' ? m.content : JSON.stringify(m?.content || '')))
      .join('\n');

    let upstreamRes: Response | null = null;
    for (const target of targets) {
      try {
        const res = await fetch(`${target.baseUrl}/v1/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${target.apiKey}`,
          },
          body: JSON.stringify(upstreamBody),
        });
        if (res.ok) {
          upstreamRes = res;
          break;
        }
        console.warn('[studio] chat upstream failed:', target.kind, res.status);
      } catch (err: any) {
        console.warn('[studio] chat upstream error:', target.kind, err?.message || err);
      }
    }
    if (!upstreamRes) return jsonError('对话服务暂时不可用，请稍后重试', 502, 'UPSTREAM_FAILED');

    const contentType = upstreamRes.headers.get('content-type') || '';

    // 非流式：拿完整 JSON 后按 usage 扣积分
    if (!wantStream || !contentType.includes('text/event-stream')) {
      const data: any = await upstreamRes.json().catch(() => null);
      if (!data) return jsonError('上游返回异常', 502, 'UPSTREAM_BAD_RESPONSE');
      const promptTokens = Number(data?.usage?.prompt_tokens ?? data?.usage?.input_tokens) || 0;
      const completionTokens = Number(data?.usage?.completion_tokens ?? data?.usage?.output_tokens) || 0;
      const completionText = String(data?.choices?.[0]?.message?.content || '');
      const cost = computeChatCost(modelId, promptTokens, completionTokens, promptText, completionText);
      if (cost > 0) {
        const paid = await deductStudioPoints(userId, cost, `对话生成：${modelId}`);
        if (!paid.ok) console.warn('[studio] chat points insufficient after response, balance=', paid.balance, 'cost=', cost);
      }
      return NextResponse.json(data);
    }

    // 流式：原样透传 SSE，同时统计 usage / 文本，流结束时结算积分
    const decoder = new TextDecoder();
    let usagePrompt = 0;
    let usageCompletion = 0;
    let completionText = '';
    let buffer = '';

    const transform = new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        controller.enqueue(chunk);
        try {
          buffer += decoder.decode(chunk, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';
          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line.startsWith('data:')) continue;
            const payload = line.slice(5).trim();
            if (!payload || payload === '[DONE]') continue;
            try {
              const obj = JSON.parse(payload);
              if (obj?.usage) {
                usagePrompt = Number(obj.usage.prompt_tokens ?? obj.usage.input_tokens) || usagePrompt;
                usageCompletion = Number(obj.usage.completion_tokens ?? obj.usage.output_tokens) || usageCompletion;
              }
              const delta = obj?.choices?.[0]?.delta?.content;
              if (typeof delta === 'string') completionText += delta;
            } catch {
              // 忽略无法解析的行
            }
          }
        } catch {
          // 统计失败不影响透传
        }
      },
      async flush() {
        try {
          const cost = computeChatCost(modelId, usagePrompt, usageCompletion, promptText, completionText);
          if (cost > 0) {
            const paid = await deductStudioPoints(userId, cost, `对话生成：${modelId}`);
            if (!paid.ok) console.warn('[studio] stream chat points insufficient, balance=', paid.balance, 'cost=', cost);
          }
        } catch (err: any) {
          console.warn('[studio] stream chat settle error:', err?.message || err);
        }
      },
    });

    return new Response(upstreamRes.body!.pipeThrough(transform), {
      status: 200,
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      },
    });
  } catch (error: any) {
    console.error('[studio] chat completions error:', error?.message || error);
    return jsonError('对话请求失败，请稍后重试', 500, 'CHAT_FAILED');
  }
}