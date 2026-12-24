import { StudioTaskRow, markTaskRunning, markTaskSucceeded, refundStudioTask } from './db';
import { getImageTargetByKind, pollUpstreamImageTask } from './upstream';

const TASK_TIMEOUT_MS = 15 * 60 * 1000;

/**
 * 轮询上游任务并同步本地状态：
 * queued/running → 查上游 → succeeded（保存图片）/ failed（自动退分）/ 超时（自动退分）
 */
export async function syncStudioTask(row: StudioTaskRow): Promise<StudioTaskRow> {
  if (row.status !== 'queued' && row.status !== 'running') return row;
  if (!row.upstream_task_id) return row;

  const submittedAt = row.submitted_at ? new Date(row.submitted_at).getTime() : 0;
  if (submittedAt && Date.now() - submittedAt > TASK_TIMEOUT_MS) {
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

  if (row.status === 'queued') {
    await markTaskRunning(row.id);
    return { ...row, status: 'running' };
  }
  return row;
}