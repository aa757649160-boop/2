import { NextResponse } from 'next/server';
import { getSessionUserId } from '@/lib/session';
import { getUserRow } from '@/lib/studio/db';
import { jsonError } from '@/lib/studio/http';
import { getAssistantDefaultKey } from '@/lib/studio/assistant';

export const dynamic = 'force-dynamic';

/**
 * 云卷studio 桌面端/PS 插件「小卷·AI助手」状态：
 * 返回网站账号积分余额、助手版本与默认修图模型。
 */
export async function GET() {
  try {
    const userId = getSessionUserId();
    if (!userId) return jsonError('请先登录云卷账号', 401, 'UNAUTHORIZED');

    const row = await getUserRow(userId);
    if (!row) return jsonError('请先登录云卷账号', 401, 'UNAUTHORIZED');

    const { key, adaptive } = getAssistantDefaultKey();
    return NextResponse.json({
      enabled: true,
      // 规划器 v2：支持闲聊、看图、局部修图/贴回、常用图层与选区操作
      plannerVersion: 2,
      attachmentVersion: 1,
      adaptive,
      defaultKey: key,
      balance: Number(row.points) || 0,
      // 以下能力网站暂不开放：客户端会自动使用本机降级方案，不影响基础对话与修图
      qualityVersion: 0,
      productionVersion: 0,
      rhVersion: 0,
      rhInputs: 0,
      agentVersion: 0,
      hints: false,
    });
  } catch (error: any) {
    console.error('[assistant] status error:', error?.message || error);
    return NextResponse.json({ error: '暂时无法读取小卷状态', code: 'ASSISTANT_STATUS' }, { status: 503 });
  }
}