import { NextRequest, NextResponse } from 'next/server';
import { getUploadByToken, saveUploadBytes } from '@/lib/studio/db';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

/**
 * 接收参考图二进制：PUT /api/internal-providers/uploads/:uploadToken
 * uploadToken 为一次性能力凭据，无需 Cookie（与云卷studio 预签名上传流程一致）
 */
export async function PUT(request: NextRequest, { params }: { params: { token: string } }) {
  try {
    const token = params?.token;
    if (!token) return NextResponse.json({ error: '缺少上传凭据' }, { status: 400 });

    const upload = await getUploadByToken(token);
    if (!upload) return NextResponse.json({ error: '上传会话不存在或已失效' }, { status: 404 });
    if (upload.completed) return NextResponse.json({ error: '该图片已上传完成' }, { status: 409 });

    const buf = Buffer.from(await request.arrayBuffer());
    if (buf.length === 0) return NextResponse.json({ error: '上传内容为空' }, { status: 400 });
    if (buf.length > Number(upload.max_bytes || 0)) {
      return NextResponse.json({ error: '图片超过内置渠道允许的大小' }, { status: 413 });
    }

    const saved = await saveUploadBytes(token, buf);
    if (!saved) return NextResponse.json({ error: '保存图片失败，请重试' }, { status: 500 });

    return NextResponse.json({ ok: true, assetId: saved.asset_id, bytes: buf.length });
  } catch (error: any) {
    console.error('[studio] upload put error:', error?.message || error);
    return NextResponse.json({ error: '上传图片失败，请稍后重试' }, { status: 500 });
  }
}