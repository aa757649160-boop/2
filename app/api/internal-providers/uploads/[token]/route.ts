import { NextRequest, NextResponse } from 'next/server';
import { deleteUploadChunk, getUploadByToken, saveUploadBytes, saveUploadChunk } from '@/lib/studio/db';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const MAX_CHUNK_BYTES = 4 * 1024 * 1024;

/**
 * 接收参考图二进制：PUT /api/internal-providers/uploads/:uploadToken
 * - 无 part 参数：兼容旧客户端的小图单次上传；
 * - ?part=N：分片上传（Vercel Serverless 单次请求体上限 4.5MB，20MB 原图拆成多片）。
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

    const partParam = request.nextUrl.searchParams.get('part');
    if (partParam !== null) {
      const part = Number(partParam);
      if (!Number.isInteger(part) || part < 0 || part > 63) {
        return NextResponse.json({ error: '分片序号无效' }, { status: 400 });
      }
      if (buf.length > MAX_CHUNK_BYTES) {
        return NextResponse.json({ error: '单个分片过大' }, { status: 413 });
      }
      const saved = await saveUploadChunk(upload.asset_id, part, buf);
      if (saved.totalBytes > Number(upload.max_bytes || 0)) {
        await deleteUploadChunk(upload.asset_id, part).catch(() => {});
        return NextResponse.json({ error: '图片超过内置渠道允许的大小' }, { status: 413 });
      }
      return NextResponse.json({
        ok: true,
        assetId: upload.asset_id,
        bytes: buf.length,
        receivedBytes: saved.totalBytes,
      });
    }

    if (buf.length > Number(upload.max_bytes || 0)) {
      return NextResponse.json({ error: '图片超过内置渠道允许的大小' }, { status: 413 });
    }
    if (buf.length > MAX_CHUNK_BYTES) {
      return NextResponse.json({ error: '大图请使用分片上传' }, { status: 413 });
    }

    const saved = await saveUploadBytes(token, buf);
    if (!saved) return NextResponse.json({ error: '保存图片失败，请重试' }, { status: 500 });

    return NextResponse.json({ ok: true, assetId: saved.asset_id, bytes: buf.length });
  } catch (error: any) {
    console.error('[studio] upload put error:', error?.message || error);
    return NextResponse.json({ error: '上传图片失败，请稍后重试' }, { status: 500 });
  }
}