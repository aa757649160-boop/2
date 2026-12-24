import { NextResponse } from 'next/server';
import { SESSION_COOKIE, sessionCookieOptions } from '@/lib/session';
import { revokeDeviceCredential } from '@/lib/studio/db';

export async function POST(request: Request) {
  // 如果客户端带了设备凭据（Bearer），顺手吊销该凭据
  try {
    const auth = request.headers.get('authorization') || '';
    const token = auth.replace(/^Bearer\s+/i, '').trim();
    if (token) await revokeDeviceCredential(token);
  } catch (e: any) {
    console.warn('[studio] logout revoke failed:', e?.message || e);
  }

  const res = NextResponse.json({ success: true });
  res.cookies.set(SESSION_COOKIE, '', { ...sessionCookieOptions(), maxAge: 0 });
  return res;
}