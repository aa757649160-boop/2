import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE, createSessionToken, sessionCookieOptions } from '@/lib/session';
import { resolveDeviceCredential, serializeStudioUser } from '@/lib/studio/db';

export const dynamic = 'force-dynamic';

/**
 * 云卷studio 设备凭据刷新登录：
 * Authorization: Bearer <deviceCredential> → 新会话 Cookie + user
 */
export async function POST(request: NextRequest) {
  try {
    const auth = request.headers.get('authorization') || '';
    const token = auth.replace(/^Bearer\s+/i, '').trim();
    if (!token) {
      return NextResponse.json({ error: '缺少设备登录凭据' }, { status: 401 });
    }

    const row = await resolveDeviceCredential(token);
    if (!row) {
      return NextResponse.json({ error: '登录已过期，请重新登录' }, { status: 401 });
    }

    const res = NextResponse.json({
      success: true,
      userId: row.user_id,
      user: serializeStudioUser(row),
    });
    res.cookies.set(SESSION_COOKIE, createSessionToken(row.user_id), sessionCookieOptions());
    return res;
  } catch (error: any) {
    console.error('[studio] device refresh error:', error?.message || error);
    return NextResponse.json({ error: '刷新登录状态失败，请稍后重试' }, { status: 500 });
  }
}