/**
 * Zero-cost persistence: IndexedDB in the operator's browser (no backend, no signup).
 * Tiny promise wrapper — no dependency needed.
 */
import type { AuditSession, Playbook } from "../types";

const DB_NAME = "expert-copilot";
const VERSION = 1;
type StoreName = "playbooks" | "audits";

let dbPromise: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") return Promise.reject(new Error("IndexedDB unavailable"));
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains("playbooks")) db.createObjectStore("playbooks", { keyPath: "id" });
        if (!db.objectStoreNames.contains("audits")) db.createObjectStore("audits", { keyPath: "id" });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

function tx<T>(store: StoreName, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(store, mode);
        const req = fn(t.objectStore(store));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      }),
  );
}

export const db = {
  listPlaybooks: () => tx<Playbook[]>("playbooks", "readonly", (s) => s.getAll() as IDBRequest<Playbook[]>).catch(() => []),
  savePlaybook: (p: Playbook) => tx("playbooks", "readwrite", (s) => s.put({ ...p, builtIn: false, updatedAt: new Date().toISOString() })),
  deletePlaybook: (id: string) => tx("playbooks", "readwrite", (s) => s.delete(id)),

  listAudits: () =>
    tx<AuditSession[]>("audits", "readonly", (s) => s.getAll() as IDBRequest<AuditSession[]>)
      .then((a) => a.sort((x, y) => y.updatedAt.localeCompare(x.updatedAt)))
      .catch(() => []),
  saveAudit: (a: AuditSession) => tx("audits", "readwrite", (s) => s.put(a)),
  deleteAudit: (id: string) => tx("audits", "readwrite", (s) => s.delete(id)),
};
