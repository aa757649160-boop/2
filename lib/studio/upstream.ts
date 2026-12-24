import {
  BACKUP_API,
  MAIN_API,
  STABLE_API,
  aspectFromSize,
  fitSizeForAspect,
  normalizeAspect,
} from '@/lib/config';
import { StudioImageModel, resolveUpstreamImageModel } from './models';

/**
 * 云卷studio 生图上游协议封装（与网站 /api/image 走同一套上游接口）
 * 上游：POST {base}/v1/images/generations?async=true → GET {base}/v1/images/tasks/{task_id}
 */

export type UpstreamKeyKind = 'main' | 'backup' | 'stable';

export type UpstreamTarget = {
  baseUrl: string;
  apiKey: string;
  kind: UpstreamKeyKind;
};

export function getImageTargets(model: StudioImageModel): UpstreamTarget[] {
  if (model.stable) {
    return STABLE_API.apiKey
      ? [{ baseUrl: MAIN_API.baseUrl, apiKey: STABLE_API.apiKey, kind: 'stable' }]
      : [];
  }
  const list: UpstreamTarget[] = [];
  if (MAIN_API.apiKey) list.push({ baseUrl: MAIN_API.baseUrl, apiKey: MAIN_API.apiKey, kind: 'main' });
  if (BACKUP_API.apiKey) list.push({ baseUrl: BACKUP_API.baseUrl, apiKey: BACKUP_API.apiKey, kind: 'backup' });
  return list;
}

export function getImageTargetByKind(kind: string | null, storedBaseUrl?: string | null): UpstreamTarget | null {
  if (kind === 'stable') {
    return STABLE_API.apiKey ? { baseUrl: MAIN_API.baseUrl, apiKey: STABLE_API.apiKey, kind: 'stable' } : null;
  }
  if (kind === 'main') {
    return MAIN_API.apiKey ? { baseUrl: MAIN_API.baseUrl, apiKey: MAIN_API.apiKey, kind: 'main' } : null;
  }
  if (kind === 'backup') {
    return BACKUP_API.apiKey
      ? { baseUrl: storedBaseUrl || BACKUP_API.baseUrl, apiKey: BACKUP_API.apiKey, kind: 'backup' }
      : null;
  }
  return null;
}

export function getChatTargets(): UpstreamTarget[] {
  const list: UpstreamTarget[] = [];
  if (MAIN_API.apiKey) list.push({ baseUrl: MAIN_API.baseUrl, apiKey: MAIN_API.apiKey, kind: 'main' });
  if (BACKUP_API.apiKey) list.push({ baseUrl: BACKUP_API.baseUrl, apiKey: BACKUP_API.apiKey, kind: 'backup' });
  return list;
}

const SUCCESS_STATES = ['SUCCESS', 'SUCCEEDED', 'COMPLETED', 'COMPLETE', 'DONE', 'OK', 'FINISHED'];
const FAILURE_STATES = ['FAILURE', 'FAILED', 'FAIL', 'ERROR', 'CANCELED', 'CANCELLED', 'TIMEOUT'];

export function isSuccessState(status: string) {
  return SUCCESS_STATES.includes(String(status || '').toUpperCase());
}
export function isFailureState(status: string) {
  return FAILURE_STATES.includes(String(status || '').toUpperCase());
}

export function isStableModelId(modelId: string) {
  return modelId.includes('-stable-');
}

/**
 * 从异步提交返回里取任务 ID（与网站 image/route.ts 同一套兼容逻辑）
 */
export function findTaskId(data: any): string | null {
  if (!data || data.error) return null;
  if (typeof data.code === 'string' && data.code !== '' && data.code !== 'success' && data.code !== '0') return null;
  if (typeof data.data === 'string') {
    const s = data.data.trim();
    if (s) return s;
  }
  const candidates = [
    data.task_id,
    data.taskId,
    data.id,
    data.data?.task_id,
    data.data?.taskId,
    data.data?.id,
    data.result?.task_id,
  ];
  for (const c of candidates) {
    if (c === undefined || c === null || c === '') continue;
    if (typeof c === 'object') continue;
    const s = String(c).trim();
    if (!s) continue;
    if (/^\d{1,3}$/.test(s)) continue;
    return s;
  }
  return null;
}

const URL_KEYS = ['url', 'image_url', 'imageUrl', 'img_url', 'image', 'imageUrls', 'image_urls', 'images', 'urls'];

export function extractImageUrlsFromTask(raw: any): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const pushUrl = (v: any) => {
    if (typeof v !== 'string') return;
    if (!v.startsWith('http') && !v.startsWith('data:image')) return;
    if (seen.has(v)) return;
    seen.add(v);
    out.push(v);
  };
  const walk = (node: any, depth: number) => {
    if (node === undefined || node === null) return;
    if (typeof node === 'string') {
      pushUrl(node);
      return;
    }
    if (depth > 8) return;
    if (Array.isArray(node)) {
      node.forEach((item) => walk(item, depth + 1));
      return;
    }
    if (typeof node !== 'object') return;
    if (typeof node.b64_json === 'string' && node.b64_json) {
      pushUrl(`data:image/png;base64,${node.b64_json}`);
    }
    for (const key of URL_KEYS) {
      if (node[key] !== undefined && node[key] !== null) walk(node[key], depth + 1);
    }
    if (node.data !== undefined && node.data !== null) walk(node.data, depth + 1);
    if (node.result !== undefined && node.result !== null) walk(node.result, depth + 1);
    if (node.output !== undefined && node.output !== null) walk(node.output, depth + 1);
    if (node.task_result !== undefined && node.task_result !== null) walk(node.task_result, depth + 1);
  };
  walk(raw, 0);
  return out;
}

export function extractTaskErrorText(data: any): string {
  if (!data || typeof data !== 'object') return '';
  const candidates = [
    data?.data?.fail_reason,
    data?.fail_reason,
    data?.error?.message,
    typeof data?.error === 'string' ? data.error : '',
    data?.data?.error?.message,
    typeof data?.data?.error === 'string' ? data.data.error : '',
    data?.message,
    data?.msg,
  ];
  for (const c of candidates) {
    if (typeof c === 'string' && c.trim()) return c.trim().slice(0, 200);
  }
  return '';
}

/**
 * 组装发给上游的请求体（与网站 /api/image 的字段保持一致）
 */
export function buildUpstreamImageBody(input: {
  model: StudioImageModel;
  prompt: string;
  params: Record<string, any>;
  imageDataUrls: string[];
  referenceAspect?: string | null;
  n?: number;
  /** 分层 PSD 模式：要求上游一次返回多张独立图层 PNG（2–6 张），优先级高于参考图限制 */
  layerCount?: number;
}) {
  const { model, prompt, params, imageDataUrls, referenceAspect } = input;
  const upstreamModel = resolveUpstreamImageModel(model);
  const tier = String(model.tier || '1k').toLowerCase();
  // 比例优先级：用户明确选择的比例 → 自动模式按参考图比例 → 按桌面端传入的像素尺寸推算 → 1:1
  const aspect =
    normalizeAspect(typeof params.ratio === 'string' ? params.ratio : null) ||
    normalizeAspect(typeof referenceAspect === 'string' ? referenceAspect : null) ||
    aspectFromSize(typeof params.size === 'string' ? params.size : null) ||
    '1:1';
  const size = fitSizeForAspect(tier, aspect, 3840);
  const requestedLayers = Math.round(Number(input.layerCount) || 0);
  const effectiveN =
    requestedLayers >= 2
      ? Math.max(2, Math.min(6, requestedLayers))
      : imageDataUrls.length > 1
        ? 1
        : Math.max(1, Math.min(4, Number(input.n) || 1));

  const body: Record<string, any> = {
    model: upstreamModel,
    prompt,
    n: effectiveN,
    size,
    aspect_ratio: aspect,
    image_size: tier.toUpperCase(),
  };

  if (upstreamModel.startsWith('nano-banana') || upstreamModel.startsWith('gemini-nano-banana')) {
    // Gemini 图像模型不需要 response_format
  } else {
    body.response_format = 'url';
  }

  if (imageDataUrls.length > 0) {
    body.image = imageDataUrls;
  }

  return { body, upstreamModel, tier, aspect, size };
}

export type SubmitImageResult =
  | {
      ok: true;
      target: UpstreamTarget;
      taskId: string | null;
      images: string[];
      raw: any;
    }
  | {
      ok: false;
      error: string;
    };

export async function submitUpstreamImageTask(input: {
  model: StudioImageModel;
  prompt: string;
  params: Record<string, any>;
  imageDataUrls: string[];
  referenceAspect?: string | null;
  layerCount?: number;
}): Promise<SubmitImageResult> {
  const targets = getImageTargets(input.model);
  if (targets.length === 0) {
    return { ok: false, error: '服务端未配置可用的上游 API Key' };
  }

  const { body } = buildUpstreamImageBody(input);
  let lastError = '上游服务暂时不可用';

  for (const target of targets) {
    try {
      const res = await fetch(`${target.baseUrl}/v1/images/generations?async=true`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${target.apiKey}`,
        },
        body: JSON.stringify(body),
      });
      const text = await res.text();
      let data: any = null;
      try {
        data = JSON.parse(text);
      } catch {
        data = null;
      }
      if (res.ok && data) {
        const images = extractImageUrlsFromTask(data);
        const taskId = findTaskId(data);
        if (images.length > 0 || taskId) {
          return { ok: true, target, taskId, images, raw: data };
        }
        const errText = extractTaskErrorText(data);
        if (errText) lastError = errText;
        console.warn('[studio] 上游异步提交未返回任务ID:', res.status, text.slice(0, 300));
      } else {
        const errText = extractTaskErrorText(data) || `HTTP ${res.status}`;
        lastError = errText;
        console.warn('[studio] 上游异步提交失败:', target.kind, res.status, text.slice(0, 300));
      }
    } catch (err: any) {
      lastError = err?.message || '网络请求失败';
      console.warn('[studio] 上游异步提交异常:', target.kind, err?.message || err);
    }
  }

  return { ok: false, error: lastError };
}

export type PollImageResult =
  | { state: 'pending' }
  | { state: 'succeeded'; images: string[] }
  | { state: 'failed'; error: string };

export async function pollUpstreamImageTask(
  target: UpstreamTarget,
  upstreamTaskId: string
): Promise<PollImageResult> {
  try {
    const res = await fetch(`${target.baseUrl}/v1/images/tasks/${encodeURIComponent(upstreamTaskId)}`, {
      headers: {
        Authorization: `Bearer ${target.apiKey}`,
      },
      cache: 'no-store',
    });
    if (!res.ok) {
      console.warn('[studio] 上游任务查询返回', target.kind, res.status);
      return { state: 'pending' };
    }
    const text = await res.text();
    let data: any = null;
    try {
      data = JSON.parse(text);
    } catch {
      return { state: 'pending' };
    }
    if (!data) return { state: 'pending' };

    const status = String(data?.data?.status || data?.status || data?.task_status || '').toUpperCase();
    const images = extractImageUrlsFromTask(data);
    const errorText = extractTaskErrorText(data);

    if (isSuccessState(status)) {
      if (images.length > 0) return { state: 'succeeded', images };
      return { state: 'pending' };
    }
    if (isFailureState(status)) {
      return { state: 'failed', error: errorText || '任务失败' };
    }
    return { state: 'pending' };
  } catch (err: any) {
    console.warn('[studio] 上游任务查询异常:', err?.message || err);
    return { state: 'pending' };
  }
}