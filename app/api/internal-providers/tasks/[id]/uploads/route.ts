import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { getSessionUserId } from '@/lib/session';
import { createStudioUpload, getStudioTask } from '@/lib/studio/db';
import { getPublicOrigin, jsonError } from '@/lib/studio/http';

export const dynamic = 'force-dynamic';

const DEFAULT_UPLOAD_MAX_BYTES = 20 * 1024 * 1024;
const DEFAULT_UPLOAD_CHUNK_BYTES = 3 * 1024 * 1024;

function getUploadMaxBytes(): number {
  const raw = Number(process.env.STUDIO_UPLOAD_MAX_BYTES || 0);
  // 旧版本曾建议把上限设为 3.5MB~4MB；忽略旧的小值，默认允许 20MB 原图，由分片上传绕开 Vercel 单次 4.5MB 请求体限制
  if (Number.isFinite(raw) && raw > 4 * 1024 * 1024) return Math.min(Math.floor(raw), DEFAULT_UPLOAD_MAX_BYTES);
  return DEFAULT_UPLOAD_MAX_BYTES;
}

function getUploadChunkBytes(): number {
  const raw = Number(process.env.STUDIO_UPLOAD_CHUNK_BYTES || 0);
  if (Number.isFinite(raw) && raw >= 512 * 1024) return Math.min(Math.floor(raw), 4 * 1024 * 1024);
  return DEFAULT_UPLOAD_CHUNK_BYTES;
}

/**
 * 申请参考图上传会话：
 * POST /api/internal-providers/tasks/:id/uploads { mimeType }
 * → { uploadUrl, maxBytes, assetId }
 */
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const userId = getSessionUserId();
    if (!userId) return jsonError('请先登录云卷账号', 401, 'UNAUTHORIZED');

    const taskId = params?.id;
    const task = await getStudioTask(taskId);
    if (!task || task.user_id !== userId) return jsonError('任务不存在', 404, 'TASK_NOT_FOUND');
    if (task.status !== 'awaiting_upload') return jsonError('任务当前状态不允许上传参考图', 409, 'TASK_NOT_AWAITING_UPLOAD');

    const body = await request.json().catch(() => ({} as any));
    const mimeType = String(body?.mimeType || 'image/png').trim().toLowerCase();
    if (!/^image\/(png|jpeg|jpg|webp|gif)$/.test(mimeType)) {
      return jsonError('仅支持上传 PNG/JPG/WEBP/GIF 图片', 400, 'UNSUPPORTED_MIME');
    }

    const maxBytes = getUploadMaxBytes();
    const assetId = `as_${crypto.randomUUID().replace(/-/g, '')}`;
    const uploadToken = crypto.randomBytes(24).toString('hex');

    await createStudioUpload({
      assetId,
      taskId,
      userId,
      mimeType: mimeType === 'image/jpg' ? 'image/jpeg' : mimeType,
      maxBytes,
      uploadToken,
    });

    const origin = getPublicOrigin(request);
    const chunkSize = getUploadChunkBytes();
    return NextResponse.json({
      uploadUrl: `${origin}/api/internal-providers/uploads/${uploadToken}`,
      maxBytes,
      chunkSize,
      assetId,
    });
  } catch (error: any) {
    console.error('[studio] create upload error:', error?.message || error);
    return jsonError('创建上传会话失败，请稍后重试', 500, 'UPLOAD_CREATE_FAILED');
  }
}