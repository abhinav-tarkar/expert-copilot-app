/**
 * OPTIONAL cloud persistence on Neon's free Postgres tier (no credit card).
 * Enabled only when DATABASE_URL and SYNC_TOKEN are set as Pages secrets.
 *
 * GET  /api/sync            → all records   (header: x-sync-token)
 * POST /api/sync {records}  → upsert records (header: x-sync-token)
 */
import { neon } from "@neondatabase/serverless";

interface Env {
  DATABASE_URL?: string;
  SYNC_TOKEN?: string;
}
interface SyncRecord {
  id: string;
  kind: "playbook" | "audit";
  data: unknown;
  updatedAt: string;
}

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

function timingSafeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function guard(request: Request, env: Env) {
  if (!env.DATABASE_URL || !env.SYNC_TOKEN) return json({ ok: false, error: "Cloud sync is not configured on this deployment." }, 501);
  if (env.SYNC_TOKEN.length < 24) return json({ ok: false, error: "SYNC_TOKEN is too short. Use at least 24 random characters." }, 501);
  const token = request.headers.get("x-sync-token") ?? "";
  if (!timingSafeEqual(token, env.SYNC_TOKEN)) return json({ ok: false, error: "Invalid sync token." }, 401);
  const sql = neon(env.DATABASE_URL);
  // Runs once per request; cheap no-op after the first time.
  await sql.query(
    "create table if not exists ec_records (id text primary key, kind text not null, data jsonb not null, updated_at timestamptz not null default now())",
  );
  return sql;
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const sql = await guard(request, env);
  if (sql instanceof Response) return sql;
  const rows = await sql.query("select id, kind, data, updated_at from ec_records order by updated_at desc limit 1000");
  return json({ ok: true, records: (rows as any[]).map((r) => ({ id: r.id, kind: r.kind, data: r.data, updatedAt: r.updated_at })) });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const sql = await guard(request, env);
  if (sql instanceof Response) return sql;
  let body: { records?: SyncRecord[] };
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "Invalid JSON" }, 400);
  }
  const records = (body.records ?? [])
    .filter((r) => typeof r?.id === "string" && (r.kind === "playbook" || r.kind === "audit"))
    .slice(0, 500)
    .map((r) => ({ id: r.id, kind: r.kind, data: r.data, updated_at: r.updatedAt || new Date().toISOString() }));
  if (records.length === 0) return json({ ok: true, saved: 0 });
  // ONE query for the whole batch: the Workers free plan allows only 50 subrequests per request,
  // so a query per record would fail for larger syncs. Last-write-wins upsert.
  await sql.query(
    `insert into ec_records (id, kind, data, updated_at)
     select id, kind, data, updated_at from jsonb_to_recordset($1::jsonb) as x(id text, kind text, data jsonb, updated_at timestamptz)
     on conflict (id) do update set kind = excluded.kind, data = excluded.data, updated_at = excluded.updated_at
     where ec_records.updated_at <= excluded.updated_at`,
    [JSON.stringify(records)],
  );
  return json({ ok: true, saved: records.length });
};
