import { NextResponse } from 'next/server';
import { loginUser } from '@/lib/db';
import { SESSION_COOKIE, createSessionToken, sessionCookieOptions } from '@/lib/session';
import {
  createDeviceCredential,
  getUserRow,
  serializeStudioUser,
} from '@/lib/studio/db';

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({} as any));
    const email = typeof body?.email === 'string' ? body.email.trim() : '';
    const password = body?.password;
    // 云卷studio 登录时会显式传 rememberSession；网页端登录不传，保持原逻辑
    const rememberSession = body?.rememberSession === true;

    if (!email || !password) {
      return NextResponse.json({ error: '请填写完整信息' }, { status: 400 });
    }

    // 登录用户（网站与桌面端共用同一套邮箱+密码 + bcrypt 校验）
    const userId = await loginUser(email, password);
    const userRow = await getUserRow(userId);
    const studioUser = userRow ? serializeStudioUser(userRow) : { id: userId, email };

    const responseBody: Record<string, any> = {
      success: true,
      userId,
      // 云卷studio 必需：user.id 必须与 deviceCredential 绑定的 userId 一致
      user: studioUser,
    };

    // 云卷studio 勾选“保持登录”时签发长期设备凭据；普通网页登录不生成
    if (rememberSession) {
      responseBody.deviceCredential = await createDeviceCredential(userId);
    }

    const res = NextResponse.json(responseBody);
    // 签发服务端会话，之后的接口以这枚 cookie 为准（桌面端与网页端通用）
    res.cookies.set(SESSION_COOKIE, createSessionToken(userId), sessionCookieOptions());
    return res;
  } catch (error: any) {
    console.error('Login error:', error);
    return NextResponse.json({ error: '邮箱或密码错误' }, { status: 400 });
  }
}