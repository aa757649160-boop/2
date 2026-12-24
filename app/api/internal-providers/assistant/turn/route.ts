import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserId } from '@/lib/session';
import { jsonError } from '@/lib/studio/http';
import { runAssistantTurn } from '@/lib/studio/assistant';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * 云卷studio「小卷·AI助手」对话/规划：
 * POST /api/internal-providers/assistant/turn
 * 由网站上游对话模型生成 JSON 计划，并按实际 Token 用量结算网站积分。
 */
export async function POST(request: NextRequest) {
  try {
    const userId = getSessionUserId();
    if (!userId) return jsonError('请重新登录云卷账号', 401, 'UNAUTHORIZED');

    const body = await request.json().catch(() => null);
    if (!body) return jsonError('请求格式错误', 400, 'BAD_REQUEST');

    const { status, payload } = await runAssistantTurn(userId, body);
    return NextResponse.json(payload, { status });
  } catch (error: any) {
    console.error('[assistant] turn error:', error?.message || error);
    return NextResponse.json({ error: '小卷服务暂不可用，请稍后重试', code: 'ASSISTANT_UNAVAILABLE' }, { status: 503 });
  }
}