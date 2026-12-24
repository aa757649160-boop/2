import { NextResponse } from 'next/server';
import { StudioTaskRow } from './db';

export function jsonError(message: string, status = 400, code?: string) {
  const body: Record<string, any> = { error: message };
  if (code) body.code = code;
  return NextResponse.json(body, { status });
}

/** 取对外可访问的站点 origin（用于拼接参考图上传地址，兼容 Vercel 反向代理） */
export function getPublicOrigin(request: Request): string {
  const envOrigin = String(process.env.STUDIO_PUBLIC_ORIGIN || '').trim().replace(/\/+$/, '');
  if (envOrigin) return envOrigin;
  try {
    const url = new URL(request.url);
    const forwardedHost = request.headers.get('x-forwarded-host');
    const host = forwardedHost || request.headers.get('host') || url.host;
    const proto = request.headers.get('x-forwarded-proto') || (url.protocol === 'http:' && !/localhost|127\.0\.0\.1/i.test(host) ? 'https' : url.protocol.replace(':', ''));
    return `${proto || 'https'}://${host}`;
  } catch {
    return '';
  }
}

export function parseBoolean(value: any, fallback = false): boolean {
  if (value === undefined || value === null) return fallback;
  if (typeof value === 'boolean') return value;
  const s = String(value).trim().toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(s)) return true;
  if (['0', 'false', 'no', 'off'].includes(s)) return false;
  return fallback;
}

/**
 * 归一化任务结果图片：
 * 兼容数据库 JSONB 直接返回数组、被二次序列化成 JSON 字符串、
 * 以及元素为字符串或 { url } 对象的多种历史格式。
 */
export function normalizeTaskImageUrls(raw: any): string[] {
  let value = raw;
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch {
      return [];
    }
  }
  if (value && !Array.isArray(value) && typeof value === 'object') {
    if (Array.isArray(value.images)) value = value.images;
    else if (Array.isArray(value.data)) value = value.data;
  }
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    let url = '';
    if (typeof item === 'string') url = item;
    else if (item && typeof item === 'object') {
      url = typeof item.url === 'string' ? item.url : typeof item.image_url === 'string' ? item.image_url : '';
    }
    url = url.trim();
    if (!url) continue;
    if (!url.startsWith('http') && !url.startsWith('data:image')) continue;
    out.push(url);
  }
  return out;
}

export function publicTask(row: StudioTaskRow) {
  const images = normalizeTaskImageUrls(row.result_images).map((url) => ({ url }));
  const task: Record<string, any> = {
    id: row.id,
    status: row.status,
    modelId: row.model_id,
    images,
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : undefined,
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : undefined,
  };
  if (row.status === 'failed' && row.error_message) {
    task.error = {
      code: row.error_code || 'TASK_FAILED',
      message: row.error_message,
    };
  }
  return task;
}