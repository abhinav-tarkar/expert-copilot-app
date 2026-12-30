"use client";
import { CheckCheck, FileDown, MessageSquare } from "lucide-react";
import { useState } from "react";
import { StatusBadge, btn, input } from "../ui";
import { effective } from "./ChecklistPanel";
import type { AuditResult, Playbook, Signoff, Status } from "@/lib/types";

interface Props {
  playbook?: Playbook;
  result?: AuditResult;
  signoffs: Record<string, Signoff>;
  onSignoff: (ruleId: string, patch: Partial<Signoff>) => void;
  onVerifyAllPass: () => void;
  operatorName: string;
  onOperatorName: (v: string) => void;
  onExport: () => void;
}

export default function SignoffPanel(p: Props) {
  const [openNote, setOpenNote] = useState<string | null>(null);
  const total = p.result?.results.length ?? 0;
  const done = p.result?.results.filter((r) => p.signoffs[r.ruleId]?.verified).length ?? 0;
  const pct = total ? Math.round((done / total) * 100) : 0;

  return (
    <div className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-[64px] lg:self-start">
      <section className="flex flex-col rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-4 py-3">
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-400">Step 3 · Human sign-off</p>
          <h2 className="text-base font-semibold text-slate-900">Verify & export</h2>
        </div>

        <div className="space-y-3 p-4">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600">Operator name</span>
            <input className={input} placeholder="Who checked this?" value={p.operatorName} onChange={(e) => p.onOperatorName(e.target.value)} />
          </label>

          <div>
            <div className="mb-1 flex justify-between text-xs font-medium text-slate-600">
              <span>Verified by operator</span>
              <span>
                {done}/{total}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${pct}%` }} />
            </div>
          </div>

          {!p.result ? (
            <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-500">Run an audit to start the sign-off checklist.</p>
          ) : (
            <>
              <button className={`${btn.ghost} text-xs`} onClick={p.onVerifyAllPass}>
                <CheckCheck className="h-4 w-4" /> Tick all PASS items I have reviewed
              </button>
              <ul className="scroll-thin max-h-[42vh] space-y-1 overflow-y-auto pr-1">
                {p.result.results.map((r) => {
                  const rule = p.playbook?.rules.find((x) => x.id === r.ruleId);
                  const s = p.signoffs[r.ruleId] ?? { verified: false, note: "" };
                  const st = effective(r, s);
                  return (
                    <li key={r.ruleId} className="rounded-lg border border-slate-100 px-2 py-1.5">
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          className="h-4 w-4 shrink-0 accent-emerald-600"
                          checked={s.verified}
                          onChange={(e) => p.onSignoff(r.ruleId, { verified: e.target.checked })}
                          aria-label={`Verified ${rule?.title}`}
                        />
                        <span className="min-w-0 flex-1 truncate text-xs font-medium text-slate-800" title={rule?.title}>
                          {rule?.title ?? r.ruleId}
                        </span>
                        <select
                          className="rounded border border-slate-200 bg-white px-1 py-0.5 text-[10px] font-bold"
                          value={st}
                          onChange={(e) => p.onSignoff(r.ruleId, { override: e.target.value as Status })}
                          aria-label="Final status"
                        >
                          <option>PASS</option>
                          <option>WARNING</option>
                          <option>FAIL</option>
                        </select>
                        <button
                          className={`shrink-0 ${s.note ? "text-ink-700" : "text-slate-300 hover:text-slate-500"}`}
                          onClick={() => setOpenNote(openNote === r.ruleId ? null : r.ruleId)}
                          aria-label="Add note"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      {openNote === r.ruleId && (
                        <textarea
                          className={`${input} mt-1.5 text-xs`}
                          rows={2}
                          placeholder="Operator note (appears in the report)"
                          value={s.note}
                          onChange={(e) => p.onSignoff(r.ruleId, { note: e.target.value })}
                        />
                      )}
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          <button className={`${btn.primary} w-full`} onClick={p.onExport} disabled={!p.result}>
            <FileDown className="h-4 w-4" /> Preview & export client report
          </button>
          {p.result && done < total && <p className="text-center text-[11px] text-amber-700">{total - done} item(s) not yet verified — the report will be marked DRAFT.</p>}
          {p.result && <StatusLegend />}
        </div>
      </section>
    </div>
  );
}

function StatusLegend() {
  return (
    <div className="flex flex-wrap justify-center gap-1.5 pt-1">
      <StatusBadge status="PASS" />
      <StatusBadge status="WARNING" />
      <StatusBadge status="FAIL" />
    </div>
  );
}
