import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserId } from '@/lib/session';
import { getStudioTask } from '@/lib/studio/db';
import { jsonError, publicTask } from '@/lib/studio/http';
import { syncStudioTask } from '@/lib/studio/sync';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

/** 云卷studio 轮询任务状态：GET /api/internal-providers/tasks/:id */
export async function GET(_request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const userId = getSessionUserId();
    if (!userId) return jsonError('请先登录云卷账号', 401, 'UNAUTHORIZED');

    const taskId = params?.id;
    if (!taskId) return jsonError('缺少任务 ID', 400, 'TASK_ID_REQUIRED');

    const row = await getStudioTask(taskId);
    if (!row || row.user_id !== userId) return jsonError('任务不存在', 404, 'TASK_NOT_FOUND');

    const synced = await syncStudioTask(row);
    return NextResponse.json({ task: publicTask(synced) });
  } catch (error: any) {
    console.error('[studio] get task error:', error?.message || error);
    return jsonError('查询任务失败，请稍后重试', 500, 'GET_FAILED');
  }
}