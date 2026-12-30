"use client";
import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Cloud, ExternalLink, Eye, EyeOff, FlaskConical, KeyRound, Loader2, RefreshCw, ShieldCheck } from "lucide-react";
import { ListInput, Modal, btn, input } from "./ui";
import { useSettings } from "@/hooks/useSettings";
import { DEFAULT_MODELS, KEY_LINKS, listOpenRouterFreeModels } from "@/lib/llm/chain";
import { serverStatus, testProvider } from "@/lib/analyze-client";
import { pullAll, pushAll } from "@/lib/storage/cloud";
import type { ProviderId } from "@/lib/types";

const NAMES: Record<ProviderId, string> = { gemini: "Google Gemini", groq: "GroqCloud", openrouter: "OpenRouter" };

export default function KeyManagerModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { settings, update } = useSettings();
  const [tab, setTab] = useState<"keys" | "advanced" | "sync">("keys");
  const [show, setShow] = useState<Record<string, boolean>>({});
  const [tests, setTests] = useState<Record<string, { busy?: boolean; ok?: boolean; detail?: string }>>({});
  const [server, setServer] = useState<{ deployed: boolean; serverKeys?: Record<string, boolean> } | null>(null);
  const [syncMsg, setSyncMsg] = useState("");
  const [orBusy, setOrBusy] = useState(false);

  useEffect(() => {
    if (open) serverStatus().then(setServer);
  }, [open]);

  const setKey = (p: ProviderId, v: string) => update({ keys: { ...settings.keys, [p]: v.trim() } });

  const runTest = async (p: ProviderId) => {
    setTests((t) => ({ ...t, [p]: { busy: true } }));
    const r = await testProvider(p, settings);
    setTests((t) => ({ ...t, [p]: r }));
  };

  const move = (i: number, d: -1 | 1) => {
    const o = [...settings.order];
    const j = i + d;
    if (j < 0 || j >= o.length) return;
    [o[i], o[j]] = [o[j], o[i]];
    update({ order: o });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        <span className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-ink-700" /> Bring Your Own Free Key
        </span>
      }
      footer={<button className={btn.primary} onClick={onClose}>Done</button>}
    >
      <div className="mb-4 flex gap-1 rounded-lg bg-slate-100 p-1 text-sm">
        {(["keys", "advanced", "sync"] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`flex-1 rounded-md px-3 py-1.5 font-medium ${tab === t ? "bg-white shadow-sm" : "text-slate-600"}`}>
            {t === "keys" ? "Free API keys" : t === "advanced" ? "Fallback & privacy" : "Cloud sync"}
          </button>
        ))}
      </div>

      {tab === "keys" && (
        <div className="space-y-4">
          <label className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3">
            <input type="checkbox" className="mt-1 h-4 w-4" checked={settings.demoMode} onChange={(e) => update({ demoMode: e.target.checked })} />
            <span className="text-sm">
              <span className="flex items-center gap-1 font-semibold text-amber-900">
                <FlaskConical className="h-4 w-4" /> Demo Mode (offline, no keys)
              </span>
              <span className="text-amber-800">Runs the rule engine plus keyword heuristics locally. Nothing leaves your browser.</span>
            </span>
          </label>

          <p className="text-sm text-slate-600">
            All three providers give free keys <b>without a credit card</b>, so nothing here can ever bill you. Add one or more — the app falls back
            automatically when a free quota runs out. Keys are stored only in this browser.
          </p>

          {server?.deployed && server.serverKeys && Object.values(server.serverKeys).some(Boolean) && (
            <p className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
              <ShieldCheck className="h-4 w-4" /> This deployment has server keys for:{" "}
              {Object.entries(server.serverKeys)
                .filter(([, v]) => v)
                .map(([k]) => NAMES[k as ProviderId])
                .join(", ")}
              . Your own keys take priority.
            </p>
          )}

          {(Object.keys(NAMES) as ProviderId[]).map((p) => (
            <div key={p} className="rounded-xl border border-slate-200 p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-900">{NAMES[p]}</span>
                <a href={KEY_LINKS[p].url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-ink-700 hover:underline">
                  Get free key at {KEY_LINKS[p].label} <ExternalLink className="h-3 w-3" />
                </a>
              </div>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <input
                    className={`${input} pr-9 font-mono`}
                    type={show[p] ? "text" : "password"}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder={p === "gemini" ? "AIza…" : p === "groq" ? "gsk_…" : "sk-or-v1-…"}
                    value={settings.keys[p] ?? ""}
                    onChange={(e) => setKey(p, e.target.value)}
                  />
                  <button className="absolute right-2 top-2.5 text-slate-400" onClick={() => setShow((s) => ({ ...s, [p]: !s[p] }))} aria-label="Show key">
                    {show[p] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <button className={btn.secondary} onClick={() => runTest(p)} disabled={tests[p]?.busy}>
                  {tests[p]?.busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Test"}
                </button>
              </div>
              <p className="mt-1.5 text-xs text-slate-500">{KEY_LINKS[p].note}</p>
              {tests[p]?.detail && <p className={`mt-1 break-words text-xs ${tests[p]?.ok ? "text-emerald-700" : "text-rose-700"}`}>{tests[p]?.detail}</p>}
            </div>
          ))}
        </div>
      )}

      {tab === "advanced" && (
        <div className="space-y-5 text-sm">
          <section>
            <h3 className="mb-2 font-semibold">Fallback order</h3>
            <ol className="space-y-1.5">
              {settings.order.map((p, i) => (
                <li key={p} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
                  <span>
                    {i + 1}. {NAMES[p]}
                  </span>
                  <span className="flex gap-1">
                    <button className={btn.ghost} onClick={() => move(i, -1)} aria-label="Move up">
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button className={btn.ghost} onClick={() => move(i, 1)} aria-label="Move down">
                      <ArrowDown className="h-4 w-4" />
                    </button>
                  </span>
                </li>
              ))}
            </ol>
          </section>

          <section className="space-y-3">
            <h3 className="font-semibold">Models tried (in order, comma-separated)</h3>
            {(Object.keys(NAMES) as ProviderId[]).map((p) => (
              <label key={p} className="block">
                <span className="mb-1 flex items-center justify-between text-xs font-medium text-slate-600">
                  {NAMES[p]}
                  {p === "openrouter" && (
                    <button
                      className="inline-flex items-center gap-1 text-ink-700 hover:underline"
                      onClick={async () => {
                        setOrBusy(true);
                        const ids = await listOpenRouterFreeModels();
                        setOrBusy(false);
                        if (ids.length) update({ models: { ...settings.models, openrouter: ids } });
                      }}
                    >
                      {orBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />} Load current free models
                    </button>
                  )}
                </span>
                <ListInput className="font-mono text-xs" value={settings.models[p]} onChange={(v) => update({ models: { ...settings.models, [p]: v } })} />
              </label>
            ))}
            <button className={btn.ghost} onClick={() => update({ models: DEFAULT_MODELS })}>
              Reset to defaults
            </button>
          </section>

          <section className="space-y-2">
            <h3 className="font-semibold">Routing & privacy</h3>
            <label className="flex items-start gap-2">
              <input type="radio" className="mt-1" checked={settings.route === "auto"} onChange={() => update({ route: "auto" })} />
              <span>
                <b>Auto</b> — use this site&apos;s free <code>/api/analyze</code> proxy if deployed, else call providers straight from the browser.
              </span>
            </label>
            <label className="flex items-start gap-2">
              <input type="radio" className="mt-1" checked={settings.route === "direct"} onChange={() => update({ route: "direct" })} />
              <span>
                <b>Direct only</b> — keys and documents go only from your browser to the AI provider.
              </span>
            </label>
            <label className="mt-2 flex items-start gap-2 rounded-lg bg-slate-50 p-3">
              <input type="checkbox" className="mt-1" checked={settings.redact} onChange={(e) => update({ redact: e.target.checked })} />
              <span>
                <b>Mask personal IDs before sending</b> (Aadhaar, PAN, phone, email, bank account numbers). GSTINs are kept because the audit needs them.
                Recommended: free tiers (e.g. Gemini&apos;s) may use prompts to improve their products.
              </span>
            </label>
            {server && <p className="text-xs text-slate-500">Server proxy on this deployment: {server.deployed ? "available ✓" : "not deployed (browser-direct mode will be used)"}</p>}
          </section>
        </div>
      )}

      {tab === "sync" && (
        <div className="space-y-3 text-sm">
          <p className="text-slate-600">
            By default everything is saved in this browser (IndexedDB) — free and private. To share playbooks and audits across devices, the site owner can
            connect a free <b>Neon Postgres</b> database (see README) and give operators a sync token.
          </p>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600">Sync token</span>
            <input className={`${input} font-mono`} type="password" value={settings.syncToken} onChange={(e) => update({ syncToken: e.target.value })} />
          </label>
          <div className="flex gap-2">
            <button
              className={btn.secondary}
              disabled={!settings.syncToken}
              onClick={async () => {
                setSyncMsg("Uploading…");
                setSyncMsg(await pushAll(settings.syncToken).catch((e) => `✗ ${e.message}`));
              }}
            >
              <Cloud className="h-4 w-4" /> Upload
            </button>
            <button
              className={btn.secondary}
              disabled={!settings.syncToken}
              onClick={async () => {
                setSyncMsg("Downloading…");
                setSyncMsg(await pullAll(settings.syncToken).catch((e) => `✗ ${e.message}`));
              }}
            >
              <Cloud className="h-4 w-4" /> Download
            </button>
          </div>
          {syncMsg && <p className="text-xs text-slate-600">{syncMsg}</p>}
        </div>
      )}
    </Modal>
  );
}
