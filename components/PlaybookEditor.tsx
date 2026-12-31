"use client";
/** No-code SOP editor: form mode + raw JSON mode. Custom playbooks are stored in IndexedDB. */
import { useEffect, useMemo, useRef, useState } from "react";
import NavLink from "./NavLink";
import { ArrowDown, ArrowUp, Braces, Copy, Download, FilePlus2, Lock, Plus, Save, Trash2, Upload } from "lucide-react";
import { ListInput, btn, input, SeverityChip } from "./ui";
import { usePlaybooks } from "@/hooks/usePlaybooks";
import { db } from "@/lib/storage/db";
import { blankPlaybook, blankRule, validatePlaybook } from "@/lib/playbooks/validate";
import type { Playbook, Rule, RuleCheck } from "@/lib/types";

/** window.confirm can be blocked (sandboxed frames); treat "blocked" as yes rather than locking the UI. */
function ask(q: string): boolean {
  try {
    const r = window.confirm(q);
    return r || typeof r !== "boolean";
  } catch {
    return true;
  }
}

export default function PlaybookEditor() {
  const { playbooks, refresh } = usePlaybooks();
  const [selId, setSelId] = useState<string>("gst-invoice-audit");
  const [draft, setDraft] = useState<Playbook | null>(null);
  const [mode, setMode] = useState<"form" | "json">("form");
  const [json, setJson] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [dirty, setDirty] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);

  const selected = playbooks.find((p) => p.id === selId);
  useEffect(() => {
    if (selected && (!draft || draft.id !== selected.id) && !dirty) {
      setDraft(structuredClone(selected));
      setJson(JSON.stringify(strip(selected), null, 2));
    }
  }, [selected, draft, dirty]);

  const readOnly = !!draft?.builtIn;
  const errors = useMemo(() => (draft ? validatePlaybook(draft) : []), [draft]);

  const change = (p: Playbook) => {
    setDraft(p);
    setJson(JSON.stringify(strip(p), null, 2));
    setDirty(true);
    setMsg(null);
  };
  const setRule = (i: number, patch: Partial<Rule>) => draft && change({ ...draft, rules: draft.rules.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  const moveRule = (i: number, d: -1 | 1) => {
    if (!draft) return;
    const rules = [...draft.rules];
    const j = i + d;
    if (j < 0 || j >= rules.length) return;
    [rules[i], rules[j]] = [rules[j], rules[i]];
    change({ ...draft, rules });
  };

  const select = (id: string) => {
    if (dirty && !ask("Discard unsaved changes?")) return;
    setDirty(false);
    setDraft(null);
    setSelId(id);
    setMsg(null);
  };

  const save = async () => {
    if (!draft) return;
    const errs = validatePlaybook(draft);
    if (errs.length) return setMsg({ ok: false, text: errs.join(" ") });
    if (draft.id !== selId) {
      const clash = playbooks.find((p) => p.id === draft.id);
      if (clash) return setMsg({ ok: false, text: `ID "${draft.id}" is already used by "${clash.name}". Choose another ID.` });
    }
    await db.savePlaybook(draft);
    // Renamed ID → remove the old record instead of leaving a duplicate behind.
    if (draft.id !== selId && !playbooks.find((p) => p.id === selId)?.builtIn) await db.deletePlaybook(selId);
    await refresh();
    setSelId(draft.id);
    setDraft({ ...draft, builtIn: false });
    setDirty(false);
    setMsg({ ok: true, text: "Saved to this browser. It now appears in the Workspace playbook picker." });
  };

  const duplicate = async () => {
    if (!draft) return;
    const copy: Playbook = { ...structuredClone(draft), id: `${draft.id.replace(/-copy.*$/, "")}-copy-${Date.now().toString(36)}`, name: `${draft.name} (my copy)`, builtIn: false };
    await db.savePlaybook(copy);
    await refresh();
    setDirty(false);
    setDraft(null);
    setSelId(copy.id);
    setMsg({ ok: true, text: "Copied — you can now edit it." });
  };

  const create = async () => {
    const p = blankPlaybook();
    await db.savePlaybook(p);
    await refresh();
    setDirty(false);
    setDraft(null);
    setSelId(p.id);
  };

  const remove = async () => {
    if (!draft || readOnly || !ask(`Delete "${draft.name}"?`)) return;
    await db.deletePlaybook(draft.id);
    await refresh();
    setDirty(false);
    setDraft(null);
    setSelId("gst-invoice-audit");
  };

  const applyJson = () => {
    try {
      const parsed = JSON.parse(json);
      const errs = validatePlaybook(parsed);
      if (errs.length) return setMsg({ ok: false, text: errs.join(" ") });
      if (readOnly) return setMsg({ ok: false, text: "Built-in playbooks are read-only. Duplicate it first." });
      setDraft({ ...parsed, builtIn: false });
      setDirty(true);
      setMsg({ ok: true, text: "JSON applied — remember to Save." });
    } catch (e: any) {
      setMsg({ ok: false, text: `Invalid JSON: ${e.message}` });
    }
  };

  const exportJson = () => {
    if (!draft) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(strip(draft), null, 2)], { type: "application/json" }));
    a.download = `${draft.id}.playbook.json`;
    a.click();
  };

  const importJson = async (f?: File) => {
    if (!f) return;
    try {
      const parsed = JSON.parse(await f.text());
      const errs = validatePlaybook(parsed);
      if (errs.length) return setMsg({ ok: false, text: errs.join(" ") });
      // Never overwrite a built-in or an existing custom playbook on import.
      if (playbooks.some((p) => p.id === parsed.id)) parsed.id = `${parsed.id}-imported-${Date.now().toString(36)}`;
      await db.savePlaybook(parsed);
      await refresh();
      setDirty(false);
      setDraft(null);
      setSelId(parsed.id);
      setMsg({ ok: true, text: `Imported "${parsed.name}".` });
    } catch (e: any) {
      setMsg({ ok: false, text: `Could not import: ${e.message}` });
    }
  };

  return (
    <main className="mx-auto grid max-w-[1400px] gap-4 px-3 py-4 sm:px-5 lg:grid-cols-[280px_1fr]">
      <aside className="space-y-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
          <div className="mb-2 flex gap-2">
            <button className={`${btn.primary} flex-1 py-1.5 text-xs`} onClick={create}>
              <FilePlus2 className="h-4 w-4" /> New
            </button>
            <button className={`${btn.secondary} flex-1 py-1.5 text-xs`} onClick={() => importRef.current?.click()}>
              <Upload className="h-4 w-4" /> Import
            </button>
            <input ref={importRef} type="file" accept=".json,application/json" hidden onChange={(e) => importJson(e.target.files?.[0])} />
          </div>
          <ul className="space-y-1">
            {playbooks.map((p) => (
              <li key={p.id}>
                <button
                  onClick={() => select(p.id)}
                  className={`w-full rounded-lg px-3 py-2 text-left text-sm ${p.id === selId ? "bg-ink-50 font-semibold text-ink-900" : "hover:bg-slate-50"}`}
                >
                  <span className="flex items-center gap-1.5">
                    {p.builtIn && <Lock className="h-3 w-3 text-slate-400" />}
                    <span className="truncate">{p.name}</span>
                  </span>
                  <span className="block text-xs font-normal text-slate-500">{p.rules.length} rules · {p.vertical}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <p className="px-1 text-xs text-slate-500">
          Playbooks are plain JSON. Use them to repurpose the app for medical billing, visa paperwork, tax prep, KYC… without touching code.
        </p>
      </aside>

      {draft && (
        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-slate-400">Playbook Builder</p>
              <h1 className="truncate text-base font-semibold">{draft.name}</h1>
            </div>
            <div className="flex gap-1 rounded-lg bg-slate-100 p-1 text-xs">
              <button onClick={() => setMode("form")} className={`rounded-md px-3 py-1 font-medium ${mode === "form" ? "bg-white shadow-sm" : "text-slate-600"}`}>
                Form
              </button>
              <button onClick={() => setMode("json")} className={`inline-flex items-center gap-1 rounded-md px-3 py-1 font-medium ${mode === "json" ? "bg-white shadow-sm" : "text-slate-600"}`}>
                <Braces className="h-3 w-3" /> JSON
              </button>
            </div>
            <button className={btn.secondary} onClick={exportJson}>
              <Download className="h-4 w-4" /> Export
            </button>
            <button className={btn.secondary} onClick={duplicate}>
              <Copy className="h-4 w-4" /> Duplicate
            </button>
            {!readOnly && (
              <>
                <button className={btn.danger} onClick={remove}>
                  <Trash2 className="h-4 w-4" />
                </button>
                <button className={btn.primary} onClick={save} disabled={!dirty}>
                  <Save className="h-4 w-4" /> Save
                </button>
              </>
            )}
          </div>

          {readOnly && (
            <p className="mx-4 mt-3 flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
              <Lock className="h-3.5 w-3.5" /> Built-in playbook (read-only). Click <b>Duplicate</b> to customise your own copy.
            </p>
          )}
          {msg && <p className={`mx-4 mt-3 rounded-lg px-3 py-2 text-xs ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"}`}>{msg.text}</p>}
          {!readOnly && errors.length > 0 && dirty && <p className="mx-4 mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">{errors.join(" ")}</p>}

          {mode === "json" ? (
            <div className="p-4">
              <textarea
                className={`${input} min-h-[60vh] font-mono text-xs leading-relaxed`}
                value={json}
                readOnly={readOnly}
                spellCheck={false}
                onChange={(e) => {
                  setJson(e.target.value);
                  setMsg(null);
                }}
              />
              {!readOnly && (
                <button className={`${btn.secondary} mt-2`} onClick={applyJson}>
                  Apply JSON
                </button>
              )}
            </div>
          ) : (
            <fieldset disabled={readOnly} className="space-y-5 p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Name" value={draft.name} onChange={(v) => change({ ...draft, name: v })} />
                <Field label="Vertical" value={draft.vertical} onChange={(v) => change({ ...draft, vertical: v })} />
                <Field label="ID (unique, lowercase)" value={draft.id} onChange={(v) => change({ ...draft, id: v })} mono />
                <Field label="Version" value={draft.version} onChange={(v) => change({ ...draft, version: v })} />
                <Field label="Email sign-off" value={draft.emailSignature ?? ""} onChange={(v) => change({ ...draft, emailSignature: v })} />
                <Field label="Description" value={draft.description} onChange={(v) => change({ ...draft, description: v })} />
              </div>
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-600">Domain context for the AI (laws, thresholds, SOP background)</span>
                <textarea className={`${input} min-h-[110px]`} value={draft.systemContext} onChange={(e) => change({ ...draft, systemContext: e.target.value })} />
              </label>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h2 className="text-sm font-semibold">Rules ({draft.rules.length})</h2>
                  <button className={btn.secondary} onClick={() => change({ ...draft, rules: [...draft.rules, blankRule(draft.rules.length + 1)] })}>
                    <Plus className="h-4 w-4" /> Add rule
                  </button>
                </div>
                <ol className="space-y-3">
                  {draft.rules.map((r, i) => (
                    <li key={i} className="rounded-xl border border-slate-200 p-3">
                      <div className="mb-2 flex items-center gap-2">
                        <span className="grid h-6 w-6 place-items-center rounded-full bg-slate-900 text-xs font-bold text-white">{i + 1}</span>
                        <SeverityChip severity={r.severity} />
                        <span className="min-w-0 flex-1 truncate text-sm font-semibold">{r.title}</span>
                        {!readOnly && (
                          <>
                            <button className={btn.ghost} onClick={() => moveRule(i, -1)} aria-label="Move up">
                              <ArrowUp className="h-4 w-4" />
                            </button>
                            <button className={btn.ghost} onClick={() => moveRule(i, 1)} aria-label="Move down">
                              <ArrowDown className="h-4 w-4" />
                            </button>
                            <button className={`${btn.ghost} text-rose-600`} onClick={() => change({ ...draft, rules: draft.rules.filter((_, j) => j !== i) })} aria-label="Delete rule">
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </div>
                      <div className="grid gap-2 sm:grid-cols-[1fr_1.4fr_130px]">
                        <Field label="Rule id" value={r.id} onChange={(v) => setRule(i, { id: v })} mono />
                        <Field label="Title" value={r.title} onChange={(v) => setRule(i, { title: v })} />
                        <label className="block">
                          <span className="mb-1 block text-xs font-medium text-slate-600">Severity</span>
                          <select className={input} value={r.severity} onChange={(e) => setRule(i, { severity: e.target.value as Rule["severity"] })}>
                            <option value="critical">critical</option>
                            <option value="major">major</option>
                            <option value="minor">minor</option>
                          </select>
                        </label>
                      </div>
                      <label className="mt-2 block">
                        <span className="mb-1 block text-xs font-medium text-slate-600">Instruction — what must be true to PASS</span>
                        <textarea className={`${input} min-h-[64px]`} value={r.instruction} onChange={(e) => setRule(i, { instruction: e.target.value })} />
                      </label>
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        <Field label="Operator guidance (plain English)" value={r.guidance ?? ""} onChange={(v) => setRule(i, { guidance: v })} />
                        <Field label="Legal / SOP reference" value={r.reference ?? ""} onChange={(v) => setRule(i, { reference: v })} />
                        <label className="block">
                          <span className="mb-1 block text-xs font-medium text-slate-600">Keywords (comma-separated, used by Demo Mode)</span>
                          <ListInput value={r.keywords ?? []} onChange={(v) => setRule(i, { keywords: v })} />
                        </label>
                        <CheckEditor check={r.check} onChange={(check) => setRule(i, { check })} />
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </fieldset>
          )}
        </section>
      )}
      <p className="text-center text-xs text-slate-500 lg:col-span-2">
        <NavLink href="/" className="font-medium text-ink-700 hover:underline">
          ← Back to the workspace
        </NavLink>
      </p>
    </main>
  );
}

function CheckEditor({ check, onChange }: { check?: RuleCheck; onChange: (c: RuleCheck) => void }) {
  const type = check?.type ?? "ai";
  return (
    <div className="rounded-lg bg-slate-50 p-2">
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-600">How is it checked?</span>
        <select
          className={input}
          value={type}
          onChange={(e) => {
            const t = e.target.value;
            if (t === "ai") onChange({ type: "ai" });
            if (t === "regex") onChange({ type: "regex", pattern: "", mustMatch: true, failStatus: "FAIL" });
            if (t === "builtin") onChange({ type: "builtin", name: "gstin_checksum" });
          }}
        >
          <option value="ai">AI judgement (free LLM)</option>
          <option value="regex">Exact text pattern (regex, no AI)</option>
          <option value="builtin">Built-in validator (no AI)</option>
        </select>
      </label>
      {check?.type === "regex" && (
        <div className="mt-2 grid gap-2">
          <input className={`${input} font-mono text-xs`} placeholder="e.g. reverse\s*charge\s*:\s*(yes|no)" value={check.pattern} onChange={(e) => onChange({ ...check, pattern: e.target.value })} />
          <select aria-label="Should the text be there?" className={input} value={check.mustMatch ? "must" : "mustnot"} onChange={(e) => onChange({ ...check, mustMatch: e.target.value === "must" })}>
            <option value="must">Text MUST appear</option>
            <option value="mustnot">Text must NOT appear</option>
          </select>
          <select aria-label="Result when the check fails" className={input} value={check.failStatus ?? "FAIL"} onChange={(e) => onChange({ ...check, failStatus: e.target.value as "FAIL" | "WARNING" })}>
            <option value="FAIL">Otherwise FAIL</option>
            <option value="WARNING">Otherwise WARNING</option>
          </select>
        </div>
      )}
      {check?.type === "builtin" && (
        <select aria-label="Built-in check" className={`${input} mt-2`} value={check.name} onChange={(e) => onChange({ type: "builtin", name: e.target.value as any })}>
          <option value="gstin_checksum">GSTIN format + checksum</option>
          <option value="invoice_number">GST invoice number (≤16 chars)</option>
          <option value="gst_tax_type">IGST vs CGST+SGST by state</option>
        </select>
      )}
    </div>
  );
}

function Field({ label, value, onChange, mono }: { label: string; value: string; onChange: (v: string) => void; mono?: boolean }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-slate-600">{label}</span>
      <input className={`${input} ${mono ? "font-mono text-xs" : ""}`} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

function strip(p: Playbook) {
  const { builtIn, updatedAt, ...rest } = p;
  void builtIn;
  void updatedAt;
  return rest;
}
