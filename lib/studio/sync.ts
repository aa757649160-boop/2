import { StudioTaskRow, markTaskRunning, markTaskSucceeded, refundStudioTask } from './db';
import { normalizeTaskImageUrls } from './http';
import { getImageTargetByKind, pollUpstreamImageTask } from './upstream';

const TASK_TIMEOUT_MS = 15 * 60 * 1000;
const EMPTY_SUCCESS_REPAIR_MS = 60 * 1000;

/**
 * 轮询上游任务并同步本地状态：
 * queued/running → 查上游 → succeeded（保存图片）/ failed（自动退分）/ 超时（自动退分）
 * 已标记 succeeded 但图片为空的异常记录也会尝试从上游补查，仍无结果则自动退分
 */
export async function syncStudioTask(row: StudioTaskRow): Promise<StudioTaskRow> {
  const isActive = row.status === 'queued' || row.status === 'running';
  const needsRepair = row.status === 'succeeded' && normalizeTaskImageUrls(row.result_images).length === 0;
  if (!isActive && !needsRepair) return row;
  if (!row.upstream_task_id) {
    if (needsRepair) {
      const { task } = await refundStudioTask(row.id, '云端图片结果缺失');
      return task || row;
    }
    return row;
  }

  const submittedAt = row.submitted_at ? new Date(row.submitted_at).getTime() : 0;
  if (isActive && submittedAt && Date.now() - submittedAt > TASK_TIMEOUT_MS) {
    const { task } = await refundStudioTask(row.id, '任务超时');
    return task || row;
  }

  const target = getImageTargetByKind(row.upstream_key_kind, row.upstream_base_url);
  if (!target) {
    const { task } = await refundStudioTask(row.id, '服务端上游配置不可用');
    return task || row;
  }

  const result = await pollUpstreamImageTask(target, row.upstream_task_id);

  if (result.state === 'succeeded') {
    const updated = await markTaskSucceeded(row.id, result.images);
    return updated || row;
  }
  if (result.state === 'failed') {
    const { task } = await refundStudioTask(row.id, result.error || '任务失败');
    return task || row;
  }

  if (needsRepair) {
    const completedAt = row.completed_at ? new Date(row.completed_at).getTime() : 0;
    if (!completedAt || Date.now() - completedAt > EMPTY_SUCCESS_REPAIR_MS) {
      const { task } = await refundStudioTask(row.id, '云端图片结果缺失');
      return task || row;
    }
    return row;
  }

  if (row.status === 'queued') {
    await markTaskRunning(row.id);
    return { ...row, status: 'running' };
  }
  return row;
}