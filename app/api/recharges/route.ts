import { NextResponse } from 'next/server';
import { getSessionUserId } from '@/lib/session';

export const dynamic = 'force-dynamic';

/**
 * 云卷studio 充值订单列表占位：
 * 积分充值与审核继续在网站完成，桌面端只同步余额/流水，这里返回空列表避免页面报错。
 */
export async function GET() {
  const userId = getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: '请先登录' }, { status: 401 });
  }
  return NextResponse.json({
    version: 1,
    accepting: false,
    channels: [],
    catalog: [],
    orders: [],
    serverTime: new Date().toISOString(),
  });
}