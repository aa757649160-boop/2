import { NextResponse } from 'next/server';
import { getSessionUserId } from '@/lib/session';
import { getImageModels } from '@/lib/studio/models';

export const dynamic = 'force-dynamic';

/** 云卷studio 生图模型列表（由网站 lib/config.ts 的 IMAGE_MODELS + MODEL_PRICING 自动生成） */
export async function GET() {
  const userId = getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: '请先登录云卷账号' }, { status: 401 });
  }
  return NextResponse.json({ models: getImageModels() });
}