import { NextRequest, NextResponse } from 'next/server';
import { proxyStreamRequest } from '@/lib/api-proxy';
import { getUserPoints, deductUserPoints, refundUserPoints } from '@/lib/db';
import { MODEL_PRICING } from '@/lib/config';
import { getSessionUserId } from '@/lib/session';

export async function POST(req: NextRequest) {
  try {
    const { messages, model, stream = true } = await req.json();

    // 身份只认服务端会话，忽略 body 里的 userId
    const userId = getSessionUserId();
    if (!userId) {
      return NextResponse.json({ error: '请先登录' }, { status: 401 });
    }

    if (!model) {
      return NextResponse.json({ error: '模型不能为空' }, { status: 400 });
    }

    // 获取模型价格
    const pricing = MODEL_PRICING[model];
    if (!pricing) {
      return NextResponse.json({ error: '不支持的模型' }, { status: 400 });
    }

    // 估算token数量，预扣除积分
    // 简单估算：每个消息约100token
    const estimatedInputTokens = messages.reduce((acc: number, m: any) => acc + (m.content?.length || 0) / 4, 0);
    const estimatedOutputTokens = estimatedInputTokens * 0.5; // 假设输出是输入的一半
    
    const estimatedCost = 
      (estimatedInputTokens / 1000) * pricing.input + 
      (estimatedOutputTokens / 1000) * pricing.output;
    
    const estimatedPoints = estimatedCost;

    // 检查用户积分
    const userPoints = await getUserPoints(userId);
    if (userPoints < estimatedPoints) {
      return NextResponse.json({ error: '积分不足，请先充值' }, { status: 402 });
    }

    // 预扣除积分并记录扣费历史
    const description = `对话生成：${model}`;
    const success = await deductUserPoints(userId, estimatedPoints, description);
    if (!success) {
      return NextResponse.json({ error: '积分不足，请先充值' }, { status: 402 });
    }

    // 转发请求到API平台；上游失败时退还本次预扣积分，避免对话失败仍然扣费
    let response;
    try {
      response = await proxyStreamRequest('/v1/chat/completions', {
        messages,
        model,
        stream,
      });
    } catch (proxyError) {
      await refundUserPoints(userId, estimatedPoints, `对话生成失败退款：${model}`);
      throw proxyError;
    }

    // 返回流式响应
    return new Response(response.body, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      },
    });

  } catch (error: any) {
    // 内部异常细节只写服务端日志，不回传浏览器
    console.error('Chat API error:', error?.message, error?.stack);
    return NextResponse.json({ error: '对话请求失败，请稍后重试' }, { status: 500 });
  }
}
