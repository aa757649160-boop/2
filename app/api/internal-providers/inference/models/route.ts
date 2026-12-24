import { NextResponse } from 'next/server';
import { getSessionUserId } from '@/lib/session';
import { getInferenceModels } from '@/lib/studio/models';

export const dynamic = 'force-dynamic';

/** 云卷studio 推理模型列表（来自网站 CHAT_MODELS + MODEL_PRICING，价格按每百万 Token 换算） */
export async function GET() {
  const userId = getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: '请先登录云卷账号' }, { status: 401 });
  }
  return NextResponse.json({ models: getInferenceModels() });
}