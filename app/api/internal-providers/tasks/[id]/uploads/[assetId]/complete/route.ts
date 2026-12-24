import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserId } from '@/lib/session';
import { completeUpload, getStudioTask, getUploadByAsset } from '@/lib/studio/db';
import { jsonError } from '@/lib/studio/http';

export const dynamic = 'force-dynamic';

/** 确认参考图上传完成：POST /api/internal-providers/tasks/:id/uploads/:assetId/complete */
export async function POST(_request: NextRequest, { params }: { params: { id: string; assetId: string } }) {
  try {
    const userId = getSessionUserId();
    if (!userId) return jsonError('请先登录云卷账号', 401, 'UNAUTHORIZED');

    const task = await getStudioTask(params.id);
    if (!task || task.user_id !== userId) return jsonError('任务不存在', 404, 'TASK_NOT_FOUND');

    const upload = await getUploadByAsset(params.id, params.assetId);
    if (!upload || upload.user_id !== userId) return jsonError('参考图不存在', 404, 'ASSET_NOT_FOUND');
    if (upload.completed) {
      return NextResponse.json({ ok: true, assetId: params.assetId, completed: true });
    }

    const done = await completeUpload(params.id, params.assetId);
    if (!done) return jsonError('参考图尚未上传完成', 400, 'UPLOAD_NOT_READY');
    return NextResponse.json({ ok: true, assetId: params.assetId, completed: Boolean(done.completed) });
  } catch (error: any) {
    console.error('[studio] complete upload error:', error?.message || error);
    return jsonError('确认上传失败，请稍后重试', 500, 'COMPLETE_FAILED');
  }
}