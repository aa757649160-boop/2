import { createHash, randomBytes } from 'node:crypto';
import sql from '@/lib/db';

/**
 * 云卷studio 兼容层数据库表与数据访问
 * 复用网站已有的 users / point_deductions 表，保证网页端与桌面端积分、流水完全同步
 */

let tablesReady: Promise<void> | null = null;

export function ensureStudioTables(): Promise<void> {
  if (!tablesReady) {
    tablesReady = initStudioTables().catch((err) => {
      tablesReady = null;
      throw err;
    });
  }
  return tablesReady;
}

async function initStudioTables() {
  // 记住登录用的设备凭据（只存 sha256 哈希，明文只在登录/刷新时返回给客户端一次）
  await sql`
    CREATE TABLE IF NOT EXISTS studio_device_tokens (
      id SERIAL PRIMARY KEY,
      user_id TEXT NOT NULL,
      token_hash TEXT UNIQUE NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      last_used_at TIMESTAMP,
      expires_at TIMESTAMP NOT NULL,
      revoked_at TIMESTAMP
    )
  `;

  // 云卷studio 生成任务（含参考图上传、上游任务号、扣分与退款状态）
  await sql`
    CREATE TABLE IF NOT EXISTS studio_tasks (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      client_request_id TEXT NOT NULL,
      model_id TEXT NOT NULL,
      prompt TEXT NOT NULL DEFAULT '',
      params JSONB NOT NULL DEFAULT '{}'::jsonb,
      status TEXT NOT NULL DEFAULT 'awaiting_upload',
      points DOUBLE PRECISION NOT NULL DEFAULT 0,
      charged BOOLEAN NOT NULL DEFAULT false,
      refunded BOOLEAN NOT NULL DEFAULT false,
      upstream_task_id TEXT,
      upstream_base_url TEXT,
      upstream_key_kind TEXT,
      result_images JSONB,
      error_message TEXT,
      error_code TEXT,
      submitted_at TIMESTAMP,
      completed_at TIMESTAMP,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (user_id, client_request_id)
    )
  `;

  await sql`
    CREATE INDEX IF NOT EXISTS studio_tasks_user_created_idx
    ON studio_tasks (user_id, created_at DESC)
  `;

  // 参考图临时存储（走中转上传路由，小图直接进库；上限由 STUDIO_UPLOAD_MAX_BYTES 控制）
  await sql`
    CREATE TABLE IF NOT EXISTS studio_uploads (
      asset_id TEXT PRIMARY KEY,
      task_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      bytes BYTEA,
      max_bytes INTEGER NOT NULL,
      upload_token TEXT UNIQUE NOT NULL,
      uploaded BOOLEAN NOT NULL DEFAULT false,
      completed BOOLEAN NOT NULL DEFAULT false,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      uploaded_at TIMESTAMP
    )
  `;

  await sql`
    CREATE INDEX IF NOT EXISTS studio_uploads_task_idx
    ON studio_uploads (task_id)
  `;

  // 大图分片上传（每片不超过 Vercel 单次请求体限制，complete 后由服务端拼接）
  await sql`
    CREATE TABLE IF NOT EXISTS studio_upload_chunks (
      asset_id TEXT NOT NULL,
      part_index INTEGER NOT NULL,
      bytes BYTEA NOT NULL,
      byte_length INTEGER NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (asset_id, part_index)
    )
  `;
}

export type StudioUserRow = {
  user_id: string;
  username: string;
  points: number;
  created_at?: Date;
};

export async function getUserRow(userId: string): Promise<StudioUserRow | null> {
  if (!userId) return null;
  const rows = await sql<StudioUserRow[]>`
    SELECT user_id, username, points, created_at FROM users WHERE user_id = ${userId} LIMIT 1
  `;
  return rows[0] || null;
}

export function serializeStudioUser(row: StudioUserRow) {
  const username = String(row.username || '');
  const displayName = username.includes('@') ? username.split('@')[0] : username;
  return {
    id: row.user_id,
    userId: row.user_id,
    email: username,
    username,
    displayName: displayName || username,
    avatarUrl: '',
    points: Number(row.points) || 0,
  };
}

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

/** 生成 90 天有效的设备登录凭据（“记住登录”用） */
export async function createDeviceCredential(userId: string): Promise<string> {
  await ensureStudioTables();
  const token = randomBytes(32).toString('hex');
  await sql`
    INSERT INTO studio_device_tokens (user_id, token_hash, expires_at)
    VALUES (${userId}, ${hashToken(token)}, NOW() + INTERVAL '90 days')
  `;
  // 顺手清理该用户已过期的凭据
  await sql`
    DELETE FROM studio_device_tokens WHERE user_id = ${userId} AND expires_at < NOW()
  `;
  return token;
}

export async function resolveDeviceCredential(token: string): Promise<StudioUserRow | null> {
  await ensureStudioTables();
  const raw = String(token || '').trim();
  if (!/^[a-f0-9]{64}$/i.test(raw)) return null;
  const rows = await sql<{ id: number; user_id: string }[]>`
    SELECT id, user_id FROM studio_device_tokens
    WHERE token_hash = ${hashToken(raw)} AND revoked_at IS NULL AND expires_at > NOW()
    LIMIT 1
  `;
  if (!rows[0]) return null;
  await sql`UPDATE studio_device_tokens SET last_used_at = NOW() WHERE id = ${rows[0].id}`;
  return await getUserRow(rows[0].user_id);
}

export async function revokeDeviceCredential(token: string): Promise<void> {
  await ensureStudioTables();
  const raw = String(token || '').trim();
  if (!/^[a-f0-9]{64}$/i.test(raw)) return;
  await sql`
    UPDATE studio_device_tokens SET revoked_at = NOW()
    WHERE token_hash = ${hashToken(raw)} AND revoked_at IS NULL
  `;
}

export type StudioTaskRow = {
  id: string;
  user_id: string;
  client_request_id: string;
  model_id: string;
  prompt: string;
  params: Record<string, any>;
  status: string;
  points: number;
  charged: boolean;
  refunded: boolean;
  upstream_task_id: string | null;
  upstream_base_url: string | null;
  upstream_key_kind: string | null;
  result_images: string[] | null;
  error_message: string | null;
  error_code: string | null;
  submitted_at: Date | null;
  completed_at: Date | null;
  created_at: Date;
  updated_at: Date;
};

export async function createStudioTask(input: {
  id: string;
  userId: string;
  clientRequestId: string;
  modelId: string;
  prompt: string;
  params: Record<string, any>;
}): Promise<{ task: StudioTaskRow; created: boolean }> {
  await ensureStudioTables();
  const inserted = await sql<StudioTaskRow[]>`
    INSERT INTO studio_tasks (id, user_id, client_request_id, model_id, prompt, params, status)
    VALUES (
      ${input.id},
      ${input.userId},
      ${input.clientRequestId},
      ${input.modelId},
      ${input.prompt},
      ${JSON.stringify(input.params || {})}::jsonb,
      'awaiting_upload'
    )
    ON CONFLICT (user_id, client_request_id) DO NOTHING
    RETURNING *
  `;
  if (inserted[0]) return { task: inserted[0], created: true };

  const existing = await sql<StudioTaskRow[]>`
    SELECT * FROM studio_tasks
    WHERE user_id = ${input.userId} AND client_request_id = ${input.clientRequestId}
    LIMIT 1
  `;
  if (!existing[0]) throw new Error('创建任务失败');
  return { task: existing[0], created: false };
}

export async function getStudioTask(taskId: string): Promise<StudioTaskRow | null> {
  await ensureStudioTables();
  const rows = await sql<StudioTaskRow[]>`SELECT * FROM studio_tasks WHERE id = ${taskId} LIMIT 1`;
  return rows[0] || null;
}

export async function listStudioTasks(userId: string, page = 1, pageSize = 20) {
  await ensureStudioTables();
  const p = Math.max(1, Number(page) || 1);
  const size = Math.min(50, Math.max(1, Number(pageSize) || 20));
  const offset = (p - 1) * size;
  const rows = await sql<StudioTaskRow[]>`
    SELECT * FROM studio_tasks WHERE user_id = ${userId}
    ORDER BY created_at DESC LIMIT ${size} OFFSET ${offset}
  `;
  const countRows = await sql<{ c: number }[]>`
    SELECT COUNT(*)::int AS c FROM studio_tasks WHERE user_id = ${userId}
  `;
  return { tasks: rows, total: Number(countRows[0]?.c) || 0, page: p, pageSize: size };
}

// ---------------- 参考图上传 ----------------

export type StudioUploadRow = {
  asset_id: string;
  task_id: string;
  user_id: string;
  mime_type: string;
  bytes: Buffer | null;
  max_bytes: number;
  upload_token: string;
  uploaded: boolean;
  completed: boolean;
  created_at: Date;
  uploaded_at: Date | null;
};

export async function createStudioUpload(input: {
  assetId: string;
  taskId: string;
  userId: string;
  mimeType: string;
  maxBytes: number;
  uploadToken: string;
}): Promise<StudioUploadRow> {
  await ensureStudioTables();
  const rows = await sql<StudioUploadRow[]>`
    INSERT INTO studio_uploads (asset_id, task_id, user_id, mime_type, max_bytes, upload_token)
    VALUES (
      ${input.assetId}, ${input.taskId}, ${input.userId},
      ${input.mimeType}, ${input.maxBytes}, ${input.uploadToken}
    )
    RETURNING *
  `;
  return rows[0];
}

export async function getUploadByToken(token: string): Promise<StudioUploadRow | null> {
  await ensureStudioTables();
  const rows = await sql<StudioUploadRow[]>`
    SELECT * FROM studio_uploads WHERE upload_token = ${token} LIMIT 1
  `;
  return rows[0] || null;
}

export async function saveUploadBytes(token: string, bytes: Buffer): Promise<StudioUploadRow | null> {
  await ensureStudioTables();
  const rows = await sql<StudioUploadRow[]>`
    UPDATE studio_uploads
    SET bytes = ${bytes}, uploaded = true, uploaded_at = COALESCE(uploaded_at, NOW())
    WHERE upload_token = ${token}
    RETURNING *
  `;
  return rows[0] || null;
}

export async function saveUploadChunk(assetId: string, partIndex: number, bytes: Buffer): Promise<{ totalBytes: number }> {
  await ensureStudioTables();
  await sql`
    INSERT INTO studio_upload_chunks (asset_id, part_index, bytes, byte_length)
    VALUES (${assetId}, ${partIndex}, ${bytes}, ${bytes.length})
    ON CONFLICT (asset_id, part_index)
    DO UPDATE SET bytes = EXCLUDED.bytes, byte_length = EXCLUDED.byte_length, created_at = NOW()
  `;
  const rows = await sql<{ total: number }[]>`
    SELECT COALESCE(SUM(byte_length), 0)::int AS total
    FROM studio_upload_chunks
    WHERE asset_id = ${assetId}
  `;
  return { totalBytes: Number(rows[0]?.total) || 0 };
}

export async function deleteUploadChunk(assetId: string, partIndex: number): Promise<void> {
  await ensureStudioTables();
  await sql`
    DELETE FROM studio_upload_chunks WHERE asset_id = ${assetId} AND part_index = ${partIndex}
  `;
}

export async function getUploadByAsset(taskId: string, assetId: string): Promise<StudioUploadRow | null> {
  await ensureStudioTables();
  const rows = await sql<StudioUploadRow[]>`
    SELECT * FROM studio_uploads
    WHERE task_id = ${taskId} AND asset_id = ${assetId}
    LIMIT 1
  `;
  return rows[0] || null;
}

export async function completeUpload(taskId: string, assetId: string): Promise<StudioUploadRow | null> {
  await ensureStudioTables();
  const rows = await sql<StudioUploadRow[]>`
    UPDATE studio_uploads u
    SET uploaded = true,
        completed = true,
        uploaded_at = COALESCE(u.uploaded_at, NOW())
    WHERE u.task_id = ${taskId}
      AND u.asset_id = ${assetId}
      AND (
        u.bytes IS NOT NULL
        OR EXISTS (SELECT 1 FROM studio_upload_chunks c WHERE c.asset_id = u.asset_id AND c.byte_length > 0)
      )
    RETURNING u.*
  `;
  return rows[0] || null;
}

export async function getTaskUploads(taskId: string): Promise<StudioUploadRow[]> {
  await ensureStudioTables();
  const rows = await sql<StudioUploadRow[]>`
    SELECT * FROM studio_uploads
    WHERE task_id = ${taskId} AND uploaded = true AND completed = true
    ORDER BY created_at ASC, asset_id ASC
  `;
  const out: StudioUploadRow[] = [];
  for (const row of rows) {
    if (row.bytes && row.bytes.length > 0) {
      out.push(row);
      continue;
    }
    const chunks = await sql<{ bytes: Buffer }[]>`
      SELECT bytes FROM studio_upload_chunks
      WHERE asset_id = ${row.asset_id}
      ORDER BY part_index ASC
    `;
    if (!chunks.length) continue;
    const buffers = chunks.map((c) => Buffer.from(c.bytes));
    const total = buffers.reduce((sum, b) => sum + b.length, 0);
    if (total <= 0) continue;
    out.push({ ...row, bytes: Buffer.concat(buffers, total) });
  }
  return out;
}

// ---------------- 积分（与网站共用 users.points、point_deductions） ----------------

function round4(n: number) {
  return Math.round((Number(n) || 0) * 10000) / 10000;
}

async function readPoints(userId: string): Promise<number> {
  const rows = await sql<{ points: number }[]>`SELECT points FROM users WHERE user_id = ${userId} LIMIT 1`;
  return Number(rows[0]?.points) || 0;
}

/** 原子扣分：余额不足返回 ok:false，不产生扣费记录 */
export async function deductStudioPoints(
  userId: string,
  amount: number,
  description: string
): Promise<{ ok: boolean; balance: number }> {
  await ensureStudioTables();
  const value = round4(amount);
  if (!(value > 0)) return { ok: true, balance: await readPoints(userId) };

  return await sql.begin(async (tx) => {
    const rows = await tx<{ points: number }[]>`
      UPDATE users SET points = points - ${value}
      WHERE user_id = ${userId} AND points >= ${value}
      RETURNING points
    `;
    if (!rows[0]) {
      const cur = await tx<{ points: number }[]>`
        SELECT points FROM users WHERE user_id = ${userId} LIMIT 1
      `;
      return { ok: false, balance: Number(cur[0]?.points) || 0 };
    }
    await tx`
      INSERT INTO point_deductions (user_id, amount, description)
      VALUES (${userId}, ${value}, ${description})
    `;
    return { ok: true, balance: Number(rows[0].points) };
  });
}

/** 调整积分：delta 正数退回/增加，负数补扣；记录到 point_deductions 便于两边流水一致 */
export async function adjustStudioPoints(
  userId: string,
  delta: number,
  description: string
): Promise<{ ok: boolean; balance: number }> {
  await ensureStudioTables();
  const d = round4(delta);
  if (!Number.isFinite(d) || Math.abs(d) < 0.00001) return { ok: true, balance: await readPoints(userId) };

  return await sql.begin(async (tx) => {
    const rows = await tx<{ points: number }[]>`
      UPDATE users SET points = GREATEST(0, points + ${d})
      WHERE user_id = ${userId}
      RETURNING points
    `;
    if (!rows[0]) return { ok: false, balance: 0 };
    // point_deductions 以「退回积分」前缀识别退款流水，正数调整必须带此前缀，否则会被当成消费记录
    const desc = d > 0
      ? (description.startsWith('退回积分') ? description : `退回积分：${description}`)
      : description;
    await tx`
      INSERT INTO point_deductions (user_id, amount, description)
      VALUES (${userId}, ${Math.abs(d)}, ${desc})
    `;
    return { ok: true, balance: Number(rows[0].points) };
  });
}

/**
 * 提交任务时“抢占式”扣分：任务只能从 awaiting_upload 进入 submitting 一次，
 * 防止重复提交导致重复扣费。积分不足时任务保持 awaiting_upload。
 */
export async function claimTaskAndDeduct(input: {
  taskId: string;
  userId: string;
  amount: number;
  description: string;
}): Promise<
  | { state: 'ok'; task: StudioTaskRow; balance: number }
  | { state: 'insufficient'; balance: number; task: StudioTaskRow }
  | { state: 'already'; task: StudioTaskRow }
  | { state: 'not_found' }
> {
  await ensureStudioTables();
  const amount = round4(input.amount);

  return await sql.begin(async (tx) => {
    const rows = await tx<StudioTaskRow[]>`
      SELECT * FROM studio_tasks WHERE id = ${input.taskId} FOR UPDATE
    `;
    const task = rows[0];
    if (!task || task.user_id !== input.userId) return { state: 'not_found' };
    if (task.status !== 'awaiting_upload') {
      return { state: 'already', task };
    }

    if (amount > 0) {
      const deducted = await tx<{ points: number }[]>`
        UPDATE users SET points = points - ${amount}
        WHERE user_id = ${input.userId} AND points >= ${amount}
        RETURNING points
      `;
      if (!deducted[0]) {
        const cur = await tx<{ points: number }[]>`
          SELECT points FROM users WHERE user_id = ${input.userId} LIMIT 1
        `;
        return { state: 'insufficient', balance: Number(cur[0]?.points) || 0, task };
      }

      await tx`
        INSERT INTO point_deductions (user_id, amount, description)
        VALUES (${input.userId}, ${amount}, ${input.description})
      `;

      const updated = await tx<StudioTaskRow[]>`
        UPDATE studio_tasks
        SET status = 'submitting', charged = true, points = ${amount},
            submitted_at = NOW(), updated_at = NOW(), error_message = NULL, error_code = NULL
        WHERE id = ${input.taskId}
        RETURNING *
      `;
      return { state: 'ok', task: updated[0], balance: Number(deducted[0].points) };
    }

    const updated = await tx<StudioTaskRow[]>`
      UPDATE studio_tasks
      SET status = 'submitting', charged = true, points = 0,
          submitted_at = NOW(), updated_at = NOW(), error_message = NULL, error_code = NULL
      WHERE id = ${input.taskId}
      RETURNING *
    `;
    return { state: 'ok', task: updated[0], balance: await readPoints(input.userId) };
  });
}

export async function markTaskQueued(input: {
  taskId: string;
  upstreamTaskId: string;
  upstreamBaseUrl: string;
  upstreamKeyKind: string;
}): Promise<StudioTaskRow | null> {
  await ensureStudioTables();
  const rows = await sql<StudioTaskRow[]>`
    UPDATE studio_tasks
    SET status = 'queued',
        upstream_task_id = ${input.upstreamTaskId},
        upstream_base_url = ${input.upstreamBaseUrl},
        upstream_key_kind = ${input.upstreamKeyKind},
        updated_at = NOW()
    WHERE id = ${input.taskId}
    RETURNING *
  `;
  return rows[0] || null;
}

export async function markTaskSucceeded(taskId: string, imageUrls: string[]): Promise<StudioTaskRow | null> {
  await ensureStudioTables();
  const rows = await sql<StudioTaskRow[]>`
    UPDATE studio_tasks
    SET status = 'succeeded',
        result_images = ${sql.json(imageUrls)},
        completed_at = COALESCE(completed_at, NOW()),
        updated_at = NOW(),
        error_message = NULL,
        error_code = NULL
    WHERE id = ${taskId}
    RETURNING *
  `;
  return rows[0] || null;
}

export async function markTaskRunning(taskId: string): Promise<void> {
  await ensureStudioTables();
  await sql`
    UPDATE studio_tasks SET status = 'running', updated_at = NOW()
    WHERE id = ${taskId} AND status = 'queued'
  `;
}

/** 失败退分（幂等）：只有 charged 且未 refunded 的任务会退，只退一次 */
export async function refundStudioTask(taskId: string, reason?: string): Promise<{ refunded: boolean; task: StudioTaskRow | null }> {
  await ensureStudioTables();
  const cleanReason = String(reason || '任务失败').slice(0, 200);

  return await sql.begin(async (tx) => {
    const rows = await tx<StudioTaskRow[]>`
      UPDATE studio_tasks
      SET status = 'failed',
          refunded = true,
          completed_at = COALESCE(completed_at, NOW()),
          updated_at = NOW(),
          error_message = ${cleanReason + '（积分已自动退回）'},
          error_code = COALESCE(error_code, 'TASK_FAILED')
      WHERE id = ${taskId} AND charged = true AND refunded = false
      RETURNING *
    `;
    if (!rows[0]) {
      const existing = await tx<StudioTaskRow[]>`
        SELECT * FROM studio_tasks WHERE id = ${taskId} LIMIT 1
      `;
      return { refunded: false, task: existing[0] || null };
    }

    const task = rows[0];
    const pts = Number(task.points) || 0;
    if (pts > 0) {
      await tx`UPDATE users SET points = points + ${pts} WHERE user_id = ${task.user_id}`;
      await tx`
        INSERT INTO point_deductions (user_id, amount, description)
        VALUES (${task.user_id}, ${pts}, ${`退回积分：绘图任务失败（${task.model_id}）${reason ? ' ' + String(reason).slice(0, 80) : ''}`})
      `;
    }
    return { refunded: true, task };
  });
}

/** 未扣分的任务直接标记失败（例如提交前校验失败） */
export async function markTaskFailed(taskId: string, message: string, code = 'TASK_FAILED'): Promise<StudioTaskRow | null> {
  await ensureStudioTables();
  const rows = await sql<StudioTaskRow[]>`
    UPDATE studio_tasks
    SET status = 'failed', completed_at = COALESCE(completed_at, NOW()),
        updated_at = NOW(), error_message = ${String(message || '任务失败').slice(0, 300)},
        error_code = ${code}
    WHERE id = ${taskId} AND status = 'awaiting_upload'
    RETURNING *
  `;
  return rows[0] || null;
}

// ---------------- 积分明细（对应桌面端 /api/points/transactions） ----------------

export async function getStudioTransactions(userId: string, page = 1, pageSize = 50) {
  await ensureStudioTables();
  const p = Math.max(1, Number(page) || 1);
  const size = Math.min(100, Math.max(1, Number(pageSize) || 50));
  const offset = (p - 1) * size;
  const rows = await sql<{ id: number; amount: number; description: string; created_at: Date }[]>`
    SELECT id, amount, description, created_at FROM point_deductions
    WHERE user_id = ${userId}
    ORDER BY created_at DESC, id DESC
    LIMIT ${size} OFFSET ${offset}
  `;
  const countRows = await sql<{ c: number }[]>`
    SELECT COUNT(*)::int AS c FROM point_deductions WHERE user_id = ${userId}
  `;

  const transactions = rows.map((row) => {
    const desc = String(row.description || '');
    const isRefund = desc.startsWith('退回积分');
    const isChat = desc.startsWith('对话');
    const rawAmount = Math.abs(Number(row.amount) || 0);
    return {
      id: `pd_${row.id}`,
      type: isRefund ? 'refund' : 'spend',
      amount: isRefund ? rawAmount : -rawAmount,
      reason: desc,
      description: desc,
      kind: isChat ? 'inference' : 'image',
      createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
      created_at: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    };
  });

  const balance = await readPoints(userId);
  return {
    transactions,
    items: transactions,
    total: Number(countRows[0]?.c) || 0,
    page: p,
    pageSize: size,
    hasMore: offset + transactions.length < (Number(countRows[0]?.c) || 0),
    balance,
  };
}