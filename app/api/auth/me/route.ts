import { NextResponse } from 'next/server';
import { getSessionUserId } from '@/lib/session';
import { getUserRow, serializeStudioUser } from '@/lib/studio/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const userId = getSessionUserId();
    if (!userId) {
      return NextResponse.json({ error: '请先登录' }, { status: 401 });
    }
    const row = await getUserRow(userId);
    if (!row) {
      return NextResponse.json({ error: '账号不存在' }, { status: 401 });
    }
    return NextResponse.json({ user: serializeStudioUser(row) });
  } catch (error: any) {
    console.error('[studio] auth/me error:', error?.message || error);
    return NextResponse.json({ error: '查询登录状态失败，请稍后重试' }, { status: 500 });
  }
}