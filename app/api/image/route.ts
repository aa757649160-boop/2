import { NextResponse } from 'next/server';
import { proxyApiRequestWithKey } from '@/lib/api-proxy';
import { getUserPoints } from '@/lib/db';
import {
  MODEL_PRICING,
  STABLE_API,
  MAIN_API,
  BACKUP_API,
  RESOLUTION_TIERS,
  normalizeAspect,
  aspectFromSize,
  fitSizeForAspect,
  alignPixelSize,
} from '@/lib/config';
import { extractImageUrlsFromTask } from '@/lib/image-task-client';
import { getSessionUserId } from '@/lib/session';

export const maxDuration = 60;

type SubmitResult = { baseUrl: string; apiKey: string; data: any };

/**
 * 从异步提交的返回里取任务ID
 * 上游异步提交返回形如 { code: "success", message: "", data: "<task_id>" }，也兼容 task_id / id / data.task_id
 */
function findTaskId(data: any): string | null {
  if (!data || data.error) return null;
  if (typeof data.code === 'string' && data.code !== '' && data.code !== 'success' && data.code !== '0') return null;
  if (typeof data.data === 'string') {
    const s = data.data.trim();
    if (s) return s;
  }
  const candidates = [data.task_id, data.taskId, data.id, data.data?.task_id, data.data?.taskId, data.data?.id, data.result?.task_id];
  for (const c of candidates) {
    if (c === undefined || c === null || c === '') continue;
    if (typeof c === 'object') continue;
    const s = String(c).trim();
    if (!s) continue;
    if (/^\d{1,3}$/.test(s)) continue;   // 排除 HTTP 状态码/错误码
    return s;
  }
  return null;
}

/**
 * 提交图片异步任务：POST /v1/images/generations?async=true（body 与同步一致），返回任务ID由前端轮询
 */
async function submitAsyncImageTask(body: any, customApiKey?: string): Promise<SubmitResult | null> {
  const targets = customApiKey
    ? [{ baseUrl: MAIN_API.baseUrl, apiKey: customApiKey }]
    : [
        { baseUrl: MAIN_API.baseUrl, apiKey: MAIN_API.apiKey },
        { baseUrl: BACKUP_API.baseUrl, apiKey: BACKUP_API.apiKey },
      ];
  for (const t of targets) {
    if (!t.apiKey) continue;
    try {
      const res = await fetch(`${t.baseUrl}/v1/images/generations?async=true`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${t.apiKey}`,
        },
        body: JSON.stringify(body),
      });
      const text = await res.text();
      let data: any = null;
      try { data = JSON.parse(text); } catch { data = null; }
      if (res.ok && data) return { baseUrl: t.baseUrl, apiKey: t.apiKey, data };
      console.warn('[image] 异步提交失败:', res.status, text.substring(0, 200));
    } catch (e: any) {
      console.warn('[image] 异步提交异常:', e.message);
    }
  }
  return null;
}

const SIZE_SUFFIXES = RESOLUTION_TIERS;
// 上游允许的最长边（宽高需为 16 的倍数），所有尺寸最终都收敛到这个范围内
const MAX_SIDE = 3840;

/**
 * 模型名末尾的 1k/2k/4k/8k 既是本站分辨率档位，也是计费档位
 * 例：gpt-image-2.6-sunburst-stable-4k → 4k；gemini-nano-banana-3-stable-8k → 8k
 */
function tierFromModel(model: string): string {
  const last = (model.split('-').pop() || '').toLowerCase();
  return SIZE_SUFFIXES.indexOf(last) > -1 ? last : '1k';
}

/**
 * 统一解析出图比例：优先用前端选中的比例，其次从像素尺寸反推，最后才退回 1:1。
 * 之前的版本只把比例塞进 size（甚至 nano/gemini 系列完全没传比例），
 * 上游读不到比例就按默认 1:1 出图，这就是 9:16 / 16:9 出方图的根因。
 */
function resolveAspectRatio(aspectRatio: unknown, rawSize: unknown): string {
  return normalizeAspect(typeof aspectRatio === 'string' ? aspectRatio : null)
    || aspectFromSize(typeof rawSize === 'string' ? rawSize : null)
    || '1:1';
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { model, prompt, size: rawSize, image, aspectRatio, n = 1, useReferenceSize } = body;

    // 身份只认服务端会话，忽略 body 里的 userId
    const userId = getSessionUserId();
    if (!userId) {
      return NextResponse.json({ error: '请先登录' }, { status: 401 });
    }
    if (!prompt || !prompt.trim()) {
      return NextResponse.json({ error: '提示词不能为空' });
    }

    const referenceCount = image?.length || 0;
    const effectiveN = (image && image.length > 1) ? 1 : n;
    const isStableApi = model.includes('-stable-');
    const isGptImage2 = model.startsWith('gpt-image-2');
    // 档位（1k/2k/4k/8k）与比例（16:9、9:16…）都从模型名/请求里解析，服务端只认自己算出来的值
    const tier = tierFromModel(model);
    const aspect = resolveAspectRatio(aspectRatio, rawSize);
    const useRefSize = isGptImage2 && !!useReferenceSize && referenceCount > 0
      && typeof rawSize === 'string' && /^\d+\s*[x×]\s*\d+$/i.test(rawSize.trim());
    const size = useRefSize
      ? alignPixelSize(rawSize, MAX_SIDE)
      : fitSizeForAspect(tier, aspect, MAX_SIDE);

    let userPoints = 0;
    try {
      userPoints = await getUserPoints(userId);
    } catch (e: any) {
      console.error('[image] getUserPoints error:', e?.message, e?.stack);
      return NextResponse.json({ error: '查询积分失败，请稍后重试' });
    }

    // 只按模型档位单价 × 出图张数计费：新增参考图不再额外加收积分
    const basePrice = MODEL_PRICING[model]?.input || 0;
    const totalPrice = basePrice * effectiveN;

    if (userPoints < totalPrice) {
      return NextResponse.json({ error: `积分不足，需要${totalPrice.toFixed(2)}积分，当前${userPoints.toFixed(2)}` });
    }

    let apiModel = model;
    if (isStableApi) {
      apiModel = model.replace('-stable-', '-');
    }
    // 剥掉模型名末尾所有分辨率后缀（1k/2k/4k/8k，重复的也一并清掉），得到基础模型名
    let baseParts = apiModel.split('-');
    while (baseParts.length > 1 && SIZE_SUFFIXES.indexOf(baseParts[baseParts.length - 1]) > -1) {
      baseParts = baseParts.slice(0, -1);
    }
    // 1k / 2k / 4k / 8k 只是本站的选择与计费档位，发给上游的模型名一律只用基础名
    // 分辨率档位走 image_size，出图比例走 size + aspect_ratio
    apiModel = baseParts.join('-');

    let requestBody: any = {
      model: apiModel,
      prompt,
      n: effectiveN,
      size,
      aspect_ratio: aspect,
      image_size: tier.toUpperCase(),
    };

    // nano-banana 系列：统一映射到 Gemini 图像模型；gemini-nano-banana 系列：直接使用上游同名模型
    if (apiModel.startsWith('nano-banana') || apiModel.startsWith('gemini-nano-banana')) {
      if (apiModel.startsWith('nano-banana')) {
        apiModel = 'gemini-3.1-flash-image-preview';
      }
      requestBody.model = apiModel;
    } else {
      requestBody.response_format = 'url';
    }

    if (image && image.length > 0) {
      requestBody.image = image;
    }

    const apiKey = isStableApi ? STABLE_API.apiKey : undefined;

    // ==================== 异步模式（优先）：只建任务，结果由前端轮询 ====================
    // 上游：POST /v1/images/generations?async=true 建任务 → GET /v1/images/tasks/{task_id} 查结果（SUCCESS / FAILURE / IN_PROGRESS）
    // 这样本函数只等“建任务”这一步（几秒），不会再撞 Vercel 的 60 秒超时
    console.log('[image] 提交异步任务:', JSON.stringify(requestBody).substring(0, 500));
    const submitted = await submitAsyncImageTask(requestBody, apiKey);
    if (submitted) {
      const immediateUrls = extractImageUrlsFromTask(submitted.data);
      const upstreamTaskId = findTaskId(submitted.data);
      if (immediateUrls.length > 0 || upstreamTaskId) {
        const { deductUserPoints, recordAsyncTask } = await import('@/lib/db');
        const paid = await deductUserPoints(userId, totalPrice, `绘图生成：${model}${isStableApi ? '（稳定接口）' : ''}`);
        if (!paid) {
          return NextResponse.json({ error: `积分不足，需要${totalPrice.toFixed(2)}积分` });
        }
        if (immediateUrls.length > 0) {
          return NextResponse.json({ imageUrls: immediateUrls });
        }
        // 登记任务，后续任务失败时由 /api/image/task 自动退分
        try {
          await recordAsyncTask({ taskId: upstreamTaskId!, userId, points: totalPrice, kind: 'image', model });
        } catch (e: any) {
          console.warn('[image] 登记异步任务失败（不影响出图）:', e?.message);
        }
        console.log('[image] 异步任务已创建:', upstreamTaskId, submitted.baseUrl);
        // 只返回任务ID和模型名，上游密钥/域名不出服务端，前端通过 /api/image/task 轮询
        return NextResponse.json({
          taskId: upstreamTaskId,
          model,
        });
      }
      console.warn('[image] 异步接口未返回任务ID，回退同步接口:', JSON.stringify(submitted.data).substring(0, 300));
    }

    // ==================== 回退：老的同步接口 ====================
    const imageEndpoint = '/v1/images/generations';

    console.log('[image] 同步请求:', imageEndpoint, JSON.stringify(requestBody).substring(0, 500));
    const response = await proxyApiRequestWithKey(
      imageEndpoint,
      requestBody,
      apiKey
    );

    const data = await response.json();

    let imageUrls: string[];
    if (data.data && Array.isArray(data.data) && data.data.length > 0) {
      imageUrls = data.data.map((item: any) => {
        if (item.url) return item.url;
        if (item.b64_json) return `data:image/png;base64,${item.b64_json}`;
        return '';
      });
    } else if (data.url) {
      imageUrls = [data.url];
    } else {
      console.error('[image] unexpected response:', JSON.stringify(data).substring(0, 500));
      throw new Error('API返回格式错误');
    }

    const { deductUserPoints } = await import('@/lib/db');
    const description = `绘图生成：${model}${isStableApi ? '（稳定接口）' : ''}`;
    const paid = await deductUserPoints(userId, totalPrice, description);
    if (!paid) {
      return NextResponse.json({ error: `积分不足，需要${totalPrice.toFixed(2)}积分` });
    }

    return NextResponse.json({ imageUrls });
  } catch (error: any) {
    // 内部异常细节只写服务端日志，不回传浏览器
    console.error('[image] fatal error:', error?.message, error?.stack);
    return NextResponse.json({ error: '绘图失败，请稍后重试' }, { status: 200 });
  }
}
