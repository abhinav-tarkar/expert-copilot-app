"use client";
import NavLink from "../NavLink";
import { useEffect, useRef, useState } from "react";
import { FileText, History, Loader2, Pencil, Sparkles, Trash2, Upload } from "lucide-react";
import { btn, input } from "../ui";
import { ACCEPT, extractText } from "@/lib/extract";
import type { AuditSession, Playbook } from "@/lib/types";

interface Props {
  playbooks: Playbook[];
  playbookId: string;
  onPlaybook: (id: string) => void;
  text: string;
  onText: (t: string, fileName?: string) => void;
  fileName?: string;
  clientName: string;
  onClientName: (v: string) => void;
  highlightLine?: number;
  onLoadSample: () => void;
  hasSample: boolean;
  onRun: () => void;
  running: boolean;
  history: AuditSession[];
  onOpenHistory: (a: AuditSession) => void;
  onDeleteHistory: (id: string) => void;
}

export default function IntakePanel(p: Props) {
  const [view, setView] = useState<"edit" | "lines">("edit");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [drag, setDrag] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const linesRef = useRef<HTMLDivElement>(null);
  const selected = p.playbooks.find((x) => x.id === p.playbookId);

  // Jump to a cited line when the checklist asks for it.
  useEffect(() => {
    if (!p.highlightLine) return;
    setView("lines");
    requestAnimationFrame(() => {
      linesRef.current?.querySelector(`[data-line="${p.highlightLine}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" });
    });
  }, [p.highlightLine]);

  const handleFile = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    setNote("");
    try {
      const { text, note } = await extractText(f);
      p.onText(text, f.name);
      if (note) setNote(note);
      setView("edit");
    } catch (e: any) {
      setNote(`Could not read file: ${e.message}`);
    } finally {
      setBusy(false);
    }
  };

  const lines = p.text.split(/\r?\n/);

  return (
    <section
      className={`flex min-h-0 flex-col rounded-2xl border bg-white shadow-sm ${drag ? "border-ink-600 ring-4 ring-ink-100" : "border-slate-200"}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        handleFile(e.dataTransfer.files?.[0]);
      }}
    >
      <div className="border-b border-slate-100 px-4 py-3">
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-400">Step 1 · Intake</p>
        <h2 className="text-base font-semibold text-slate-900">Document & playbook</h2>
      </div>

      <div className="space-y-3 px-4 pt-3">
        <label className="block">
          <span className="mb-1 flex items-center justify-between text-xs font-medium text-slate-600">
            Compliance playbook
            <NavLink href="/playbooks/" className="inline-flex items-center gap-1 text-ink-700 hover:underline">
              <Pencil className="h-3 w-3" /> Edit / create
            </NavLink>
          </span>
          <select className={input} value={p.playbookId} onChange={(e) => p.onPlaybook(e.target.value)}>
            {p.playbooks.map((pb) => (
              <option key={pb.id} value={pb.id}>
                {pb.name}
                {pb.builtIn ? "" : " (custom)"}
              </option>
            ))}
          </select>
          {selected && <span className="mt-1 block text-xs text-slate-500">{selected.rules.length} rules · {selected.description}</span>}
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600">Client name (for the report & emails)</span>
          <input className={input} placeholder="e.g. Deccan Auto Assemblies Ltd" value={p.clientName} onChange={(e) => p.onClientName(e.target.value)} />
        </label>

        <div className="flex flex-wrap items-center gap-2">
          <button className={btn.secondary} onClick={() => fileRef.current?.click()} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} Upload .pdf / .csv / .txt
          </button>
          <input ref={fileRef} type="file" accept={ACCEPT} hidden onChange={(e) => handleFile(e.target.files?.[0] ?? undefined)} />
          {p.hasSample && (
            <button className={btn.ghost} onClick={p.onLoadSample}>
              <Sparkles className="h-4 w-4 text-ink-600" /> Load sample
            </button>
          )}
          {p.text && (
            <button className={btn.ghost} onClick={() => p.onText("", undefined)}>
              <Trash2 className="h-4 w-4" /> Clear
            </button>
          )}
        </div>
        {p.fileName && (
          <p className="flex items-center gap-1.5 text-xs text-slate-600">
            <FileText className="h-3.5 w-3.5" /> {p.fileName}
          </p>
        )}
        {note && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">{note}</p>}
      </div>

      <div className="mt-3 flex items-center gap-1 px-4 text-xs">
        <button onClick={() => setView("edit")} className={`rounded-md px-2.5 py-1 font-medium ${view === "edit" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"}`}>
          Edit text
        </button>
        <button onClick={() => setView("lines")} className={`rounded-md px-2.5 py-1 font-medium ${view === "lines" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"}`}>
          Line view
        </button>
        <span className="ml-auto text-slate-400">
          {lines.length} lines · {p.text.length.toLocaleString()} chars
        </span>
      </div>

      <div className="min-h-[260px] flex-1 px-4 pb-3 pt-2">
        {view === "edit" ? (
          <textarea
            className="scroll-thin h-full min-h-[260px] w-full resize-none rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-[12.5px] leading-relaxed outline-none focus:border-ink-600 focus:bg-white"
            placeholder="Paste the client's invoice, agreement or claim text here — or drop a PDF / CSV / TXT file onto this panel."
            value={p.text}
            onChange={(e) => p.onText(e.target.value, p.fileName)}
          />
        ) : (
          <div ref={linesRef} className="scroll-thin h-full min-h-[260px] overflow-auto rounded-xl border border-slate-200 bg-slate-50 py-2 font-mono text-[12.5px] leading-relaxed">
            {lines.map((l, i) => (
              <div key={i} data-line={i + 1} className={`flex gap-3 px-3 ${p.highlightLine === i + 1 ? "bg-amber-100 ring-1 ring-amber-300" : ""}`}>
                <span className="w-8 shrink-0 select-none text-right text-slate-400">{i + 1}</span>
                <span className="whitespace-pre-wrap break-words">{l || " "}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="border-t border-slate-100 px-4 py-3">
        <button className={`${btn.primary} w-full py-2.5`} onClick={p.onRun} disabled={p.running || !p.text.trim()}>
          {p.running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          {p.running ? "Checking every rule…" : "Run guided audit"}
        </button>
      </div>

      {p.history.length > 0 && (
        <details className="border-t border-slate-100 px-4 py-2 text-sm">
          <summary className="flex cursor-pointer items-center gap-1.5 py-1 text-xs font-semibold text-slate-600">
            <History className="h-3.5 w-3.5" /> Saved audits on this device ({p.history.length})
          </summary>
          <ul className="scroll-thin max-h-48 space-y-1 overflow-y-auto pb-2 pt-1">
            {p.history.map((a) => (
              <li key={a.id} className="flex items-center gap-2">
                <button className="min-w-0 flex-1 truncate rounded px-2 py-1 text-left text-xs hover:bg-slate-100" onClick={() => p.onOpenHistory(a)}>
                  <b>{a.clientName || a.title}</b> · {new Date(a.updatedAt).toLocaleString()}
                </button>
                <button className="text-slate-400 hover:text-rose-600" onClick={() => p.onDeleteHistory(a.id)} aria-label="Delete saved audit">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
