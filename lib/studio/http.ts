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

export function publicTask(row: StudioTaskRow) {
  const rawImages = Array.isArray(row.result_images) ? row.result_images : [];
  const images = rawImages
    .filter((u: any) => typeof u === 'string' && u.length > 0)
    .map((url: string) => ({ url }));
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