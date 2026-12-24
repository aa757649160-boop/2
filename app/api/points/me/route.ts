import { NextResponse } from 'next/server';
import { getSessionUserId } from '@/lib/session';
import { getUserPoints } from '@/lib/db';

export const dynamic = 'force-dynamic';

/** 云卷studio 积分余额：与网站 users.points 是同一份数据 */
export async function GET() {
  try {
    const userId = getSessionUserId();
    if (!userId) {
      return NextResponse.json({ error: '请先登录' }, { status: 401 });
    }

    const points = await getUserPoints(userId);
    // recharge.version != 1 表示桌面端不走在线充值页（用户直接到网站充值，积分实时同步）
    return NextResponse.json({
      balance: Number(points) || 0,
      points: Number(points) || 0,
      recharge: { version: 0 },
    });
  } catch (error: any) {
    console.error('[studio] points/me error:', error?.message || error);
    return NextResponse.json({ error: '查询积分失败，请稍后重试' }, { status: 500 });
  }
}