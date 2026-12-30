/** Optional Neon Postgres sync via /api/sync (only works when the Pages Function + secrets are deployed). */
import type { AuditSession, Playbook } from "../types";
import { db } from "./db";

export async function pushAll(token: string): Promise<string> {
  const [playbooks, audits] = await Promise.all([db.listPlaybooks(), db.listAudits()]);
  const records = [
    ...playbooks.map((p) => ({ id: `pb:${p.id}`, kind: "playbook", data: p, updatedAt: p.updatedAt ?? new Date().toISOString() })),
    ...audits.map((a) => ({ id: `au:${a.id}`, kind: "audit", data: a, updatedAt: a.updatedAt })),
  ];
  const res = await fetch("/api/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-sync-token": token },
    body: JSON.stringify({ records }),
  });
  const j = await res.json().catch(() => ({ error: "Cloud sync endpoint not deployed." }));
  if (!res.ok) throw new Error(j.error ?? `HTTP ${res.status}`);
  return `Uploaded ${j.saved} records.`;
}

export async function pullAll(token: string): Promise<string> {
  const res = await fetch("/api/sync", { headers: { "x-sync-token": token } });
  const j = await res.json().catch(() => ({ error: "Cloud sync endpoint not deployed." }));
  if (!res.ok) throw new Error(j.error ?? `HTTP ${res.status}`);
  let n = 0;
  for (const r of j.records as { kind: string; data: unknown }[]) {
    if (r.kind === "playbook") await db.savePlaybook(r.data as Playbook);
    if (r.kind === "audit") await db.saveAudit(r.data as AuditSession);
    n++;
  }
  return `Downloaded ${n} records.`;
}
