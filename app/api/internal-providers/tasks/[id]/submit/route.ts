import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserId } from '@/lib/session';
import {
  claimTaskAndDeduct,
  getStudioTask,
  getTaskUploads,
  markTaskQueued,
  markTaskFailed,
  markTaskSucceeded,
  refundStudioTask,
} from '@/lib/studio/db';
import { computeImageCost, getImageModel, resolveSelectedTier } from '@/lib/studio/models';
import { jsonError, publicTask } from '@/lib/studio/http';
import { submitUpstreamImageTask } from '@/lib/studio/upstream';
import { readImageSize } from '@/lib/studio/image-size';
import { nearestAspect } from '@/lib/config';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const MAX_REFERENCE_IMAGES = 4;

/** 分层 PSD 层数：优先取创建任务时保存的 layerCount，兼容从拆层提示解析 */
function resolveLayerCount(model: any, params: Record<string, any>, prompt: string): number | null {
  if (!model?.capabilities?.rasterLayers) return null;
  let n = Math.round(Number(params?.layerCount) || 0);
  if (!(n >= 2)) {
    const m = String(prompt || '').match(/请将场景拆分为最多\s*(\d+)\s*个独立的\s*PNG\s*图层/);
    n = m ? Math.round(Number(m[1])) : 0;
  }
  return n >= 2 ? Math.max(2, Math.min(6, n)) : null;
}

/**
 * 扣积分并发起上游生图：POST /api/internal-providers/tasks/:id/submit
 * 流程：抢占任务 → 原子扣分 → 提交上游 → 保存上游任务ID（queued）或立即成功/失败退分
 */
export async function POST(_request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const userId = getSessionUserId();
    if (!userId) return jsonError('请先登录云卷账号', 401, 'UNAUTHORIZED');

    const taskId = params?.id;
    const existing = await getStudioTask(taskId);
    if (!existing || existing.user_id !== userId) return jsonError('任务不存在', 404, 'TASK_NOT_FOUND');

    if (existing.status !== 'awaiting_upload') {
      if (existing.status === 'failed' && existing.error_message) {
        return jsonError(existing.error_message, 402, 'TASK_FAILED');
      }
      // 幂等：已提交过直接返回当前任务
      return NextResponse.json({ task: publicTask(existing) });
    }

    const model = getImageModel(existing.model_id);
    if (!model) {
      const failed = await markTaskFailed(taskId, '该模型已下线，请重新选择模型', 'MODEL_NOT_FOUND');
      return NextResponse.json({ task: publicTask(failed || existing) });
    }

    const uploads = (await getTaskUploads(taskId)).slice(0, MAX_REFERENCE_IMAGES);
    const imageDataUrls = uploads
      .filter((u) => u.bytes && u.bytes.length > 0)
      .map((u) => `data:${u.mime_type || 'image/png'};base64,${Buffer.from(u.bytes as Buffer).toString('base64')}`);

    const paramsObj = { ...(existing.params || {}) };
    // 分辨率档位以任务参数里的 sizeTier 为准（1K/2K/4K/8K），决定计费单价与上游 image_size
    const selectedTier = resolveSelectedTier(model, paramsObj.sizeTier || model.tier);
    // 「比例：自动」时按第一张参考图（主图）的宽高比自适应输出比例
    let referenceAspect: string | null = null;
    for (const upload of uploads) {
      const size = readImageSize(upload.bytes);
      if (size) {
        referenceAspect = nearestAspect(size.width / size.height);
        break;
      }
    }

    // 分层 PSD：香蕉 3 一次提交返回多张图层 PNG，由桌面端组装 PSD（按一次提交计费）
    const layerCount = resolveLayerCount(model, paramsObj, existing.prompt);
    // 只按模型档位单价 × 实际出图张数计费；参考图不再加价
    // 与 upstream.buildUpstreamImageBody 的 effectiveN 保持一致：多参考图 / 分层模式只出 1 组
    const requestedN = Math.max(1, Math.min(4, Math.floor(Number(paramsObj.n) || 1)));
    const billableCount = layerCount ? 1 : (imageDataUrls.length > 1 ? 1 : requestedN);
    const cost = computeImageCost(model, imageDataUrls.length, billableCount, selectedTier);
    const description = `绘图生成：${existing.model_id}（${selectedTier}）`;

    // 原子：抢占任务 + 扣分（防止重复提交重复扣费）
    const claim = await claimTaskAndDeduct({ taskId, userId, amount: cost, description });
    if (claim.state === 'not_found') return jsonError('任务不存在', 404, 'TASK_NOT_FOUND');
    if (claim.state === 'insufficient') {
      return jsonError(`积分不足，本次需要 ${cost} 积分，当前余额 ${claim.balance} 积分`, 402, 'INSUFFICIENT_POINTS');
    }
    if (claim.state === 'already') {
      return NextResponse.json({ task: publicTask(claim.task) });
    }

    try {
      // 提交上游
      const submitted = await submitUpstreamImageTask({
        model: { ...model, tier: selectedTier } as typeof model,
        prompt: existing.prompt,
        params: { ...paramsObj, sizeTier: selectedTier },
        imageDataUrls,
        referenceAspect,
        layerCount: layerCount || undefined,
      });

      if (!submitted.ok) {
        const { task } = await refundStudioTask(taskId, submitted.error || '上游服务暂时不可用');
        return NextResponse.json({ task: publicTask(task || claim.task) });
      }

      if (submitted.taskId) {
        const queued = await markTaskQueued({
          taskId,
          upstreamTaskId: submitted.taskId,
          upstreamBaseUrl: submitted.target.baseUrl,
          upstreamKeyKind: submitted.target.kind,
        });
        return NextResponse.json({ task: publicTask(queued || claim.task) });
      }

      // 上游同步直接返回了图片
      if (submitted.images.length > 0) {
        const done = await markTaskSucceeded(taskId, submitted.images);
        return NextResponse.json({ task: publicTask(done || claim.task) });
      }

      const { task } = await refundStudioTask(taskId, '上游未返回任务 ID');
      return NextResponse.json({ task: publicTask(task || claim.task) });
    } catch (err) {
      // 扣费后如果提交链路异常、任务仍停在 submitting，自动退分，避免扣了积分却没产出任务
      try {
        const cur = await getStudioTask(taskId);
        if (cur && cur.status === 'submitting' && cur.charged && !cur.refunded) {
          await refundStudioTask(taskId, '提交异常');
        }
      } catch {}
      throw err;
    }
  } catch (error: any) {
    console.error('[studio] submit task error:', error?.message || error);
    return jsonError('提交任务失败，请稍后重试', 500, 'SUBMIT_FAILED');
  }
}