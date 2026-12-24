import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserId } from '@/lib/session';
import { getStudioTransactions } from '@/lib/studio/db';

export const dynamic = 'force-dynamic';

/** 云卷studio 积分明细：直接读取网站 point_deductions 表 */
export async function GET(request: NextRequest) {
  try {
    const userId = getSessionUserId();
    if (!userId) {
      return NextResponse.json({ error: '请先登录' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const page = Number(searchParams.get('page') || 1);
    const pageSize = Number(searchParams.get('pageSize') || 50);
    const data = await getStudioTransactions(userId, page, pageSize);
    return NextResponse.json(data);
  } catch (error: any) {
    console.error('[studio] points/transactions error:', error?.message || error);
    return NextResponse.json({ error: '查询积分明细失败，请稍后重试' }, { status: 500 });
  }
}