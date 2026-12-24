import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { getSessionUserId } from '@/lib/session';
import { createStudioTask, listStudioTasks } from '@/lib/studio/db';
import { normalizeTier, resolveImageModelRequest, resolveSelectedTier } from '@/lib/studio/models';
import { jsonError, parseBoolean, publicTask } from '@/lib/studio/http';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

/** 从桌面端追加的拆层提示中解析期望层数（兼容旧版客户端只发 prompt 的情况） */
function parseLayerCount(prompt: string): number | null {
  const m = String(prompt || '').match(/请将场景拆分为最多\s*(\d+)\s*个独立的\s*PNG\s*图层/);
  if (!m) return null;
  const n = Math.round(Number(m[1]));
  return Number.isFinite(n) && n >= 2 ? Math.min(6, n) : null;
}

/**
 * 云卷studio 生图任务：
 * POST /api/internal-providers/tasks  创建任务（awaiting_upload）
 * GET  /api/internal-providers/tasks  任务列表
 */
export async function POST(request: NextRequest) {
  try {
    const userId = getSessionUserId();
    if (!userId) return jsonError('请先登录云卷账号', 401, 'UNAUTHORIZED');

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') return jsonError('请求格式错误', 400, 'BAD_REQUEST');

    const rawModelId = String(body.modelId || body.model || '').trim();
    const prompt = String(body.prompt || '').trim();
    if (!rawModelId) return jsonError('缺少模型 ID', 400, 'MODEL_REQUIRED');
    if (!prompt) return jsonError('请输入提示词', 400, 'PROMPT_REQUIRED');
    if (prompt.length > 4000) return jsonError('提示词过长', 400, 'PROMPT_TOO_LONG');

    const resolved = resolveImageModelRequest(rawModelId);
    if (!resolved) return jsonError('该模型暂不可用，请更新模型列表后重试', 400, 'MODEL_NOT_FOUND');
    const model = resolved.model;

    // 分辨率档位：桌面端「尺寸」下拉传入 sizeTier（1K/2K/4K/8K）；兼容旧格式模型名里的档位后缀
    const selectedTier = resolveSelectedTier(
      model,
      normalizeTier(model, body.sizeTier) || resolved.legacyTier || model.tier
    );

    let clientRequestId = String(body.clientRequestId || '').trim();
    if (!clientRequestId) clientRequestId = crypto.randomUUID();

    // 分层 PSD：仅支持 rasterLayers 的模型（香蕉 3）生效，层数限制 2–6 层
    const requestedLayers = Math.round(Number(body.layerCount) || parseLayerCount(prompt) || 0);
    const layerCount =
      model.capabilities.rasterLayers && requestedLayers >= 2
        ? Math.max(2, Math.min(6, requestedLayers))
        : null;

    const params: Record<string, any> = {
      ratio: typeof body.ratio === 'string' ? body.ratio : null,
      size: typeof body.size === 'string' ? body.size : null,
      sizeTier: selectedTier,
      quality: typeof body.quality === 'string' ? body.quality : null,
      background: typeof body.background === 'string' ? body.background : null,
      stylize: body.stylize ?? null,
      referenceStrength: body.referenceStrength ?? null,
      n: Number(body.n) > 0 ? Math.min(4, Number(body.n)) : 1,
      layerCount,
      workbench: parseBoolean(body.workbench, true),
      sources: Array.isArray(body.sources) ? body.sources.slice(0, 8) : undefined,
    };

    const { task } = await createStudioTask({
      id: `st_${crypto.randomUUID().replace(/-/g, '')}`,
      userId,
      clientRequestId,
      // 统一存系列名，不再把档位写进 model_id
      modelId: model.id,
      prompt,
      params,
    });

    return NextResponse.json({ task: publicTask(task) });
  } catch (error: any) {
    console.error('[studio] create task error:', error?.message || error);
    return jsonError('创建任务失败，请稍后重试', 500, 'CREATE_FAILED');
  }
}

export async function GET(request: NextRequest) {
  try {
    const userId = getSessionUserId();
    if (!userId) return jsonError('请先登录云卷账号', 401, 'UNAUTHORIZED');

    const { searchParams } = new URL(request.url);
    const page = Number(searchParams.get('page') || 1);
    const pageSize = Number(searchParams.get('pageSize') || 20);
    const data = await listStudioTasks(userId, page, pageSize);
    return NextResponse.json({
      tasks: data.tasks.map(publicTask),
      total: data.total,
      page: data.page,
      pageSize: data.pageSize,
    });
  } catch (error: any) {
    console.error('[studio] list tasks error:', error?.message || error);
    return jsonError('查询任务列表失败', 500, 'LIST_FAILED');
  }
}