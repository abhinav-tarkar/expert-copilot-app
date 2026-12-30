"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Download, Printer, X } from "lucide-react";
import { STATUS_STYLE, btn } from "../ui";
import { effective, score } from "./ChecklistPanel";
import type { AuditResult, Playbook, Signoff, Status } from "@/lib/types";

interface Props {
  open: boolean;
  onClose: () => void;
  playbook: Playbook;
  result: AuditResult;
  signoffs: Record<string, Signoff>;
  clientName: string;
  operatorName: string;
  fileName?: string;
}

export default function ReportModal(p: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // While open: printing shows ONLY the report (CSS below hides the rest of the app).
  useEffect(() => {
    if (!p.open) return;
    document.body.classList.add("report-open");
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && p.onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.classList.remove("report-open");
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [p.open, p.onClose]);

  if (!p.open || !mounted) return null;

  const total = p.result.results.length;
  const verified = p.result.results.filter((r) => p.signoffs[r.ruleId]?.verified).length;
  const final = verified === total;
  const counts = { PASS: 0, WARNING: 0, FAIL: 0 } as Record<Status, number>;
  p.result.results.forEach((r) => counts[effective(r, p.signoffs[r.ruleId])]++);
  const sc = score(p.playbook, p.result, p.signoffs);
  const date = new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  const order: Record<Status, number> = { FAIL: 0, WARNING: 1, PASS: 2 };
  const rows = [...p.result.results].sort((a, b) => order[effective(a, p.signoffs[a.ruleId])] - order[effective(b, p.signoffs[b.ruleId])]);

  const downloadHtml = () => {
    let css = "";
    for (const sheet of Array.from(document.styleSheets)) {
      try {
        css += Array.from(sheet.cssRules).map((r) => r.cssText).join("\n");
      } catch {
        /* cross-origin sheet — skip */
      }
    }
    const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Audit report – ${escapeHtml(p.clientName || "client")}</title><style>${css}</style></head><body style="background:#fff;padding:24px">${ref.current?.outerHTML ?? ""}</body></html>`;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([html], { type: "text/html" }));
    a.download = `audit-report-${(p.clientName || "client").replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-${new Date().toISOString().slice(0, 10)}.html`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return createPortal(
    <div className="report-portal fixed inset-0 z-[60] flex items-end justify-center bg-slate-900/60 sm:items-center sm:p-4 print:static print:block print:bg-white print:p-0">
      <div className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl print:max-h-none print:overflow-visible print:rounded-none print:shadow-none">
        <div className="no-print flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <h2 className="font-semibold">Client Audit Report — preview</h2>
          <button className={btn.ghost} onClick={p.onClose} aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="scroll-thin flex-1 overflow-y-auto bg-slate-100 p-3 sm:p-6 print:overflow-visible print:bg-white print:p-0">
          <article ref={ref} className="relative mx-auto max-w-3xl bg-white p-6 shadow-sm sm:p-10 print:max-w-none print:p-0 print:shadow-none">
            {!final && (
              <div className="pointer-events-none absolute right-6 top-6 rotate-6 rounded border-2 border-rose-400 px-3 py-1 text-sm font-black tracking-widest text-rose-500">DRAFT</div>
            )}
            <header className="border-b-2 border-slate-900 pb-4">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-500">Compliance audit report</p>
              <h1 className="mt-1 text-2xl font-bold text-slate-900">{p.clientName || "Client"}</h1>
              <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
                <Meta k="Playbook" v={`${p.playbook.name} (v${p.playbook.version})`} />
                <Meta k="Date" v={date} />
                <Meta k="Document" v={p.fileName || p.result.documentType || "Pasted text"} />
                <Meta k="Prepared by" v={p.operatorName || "—"} />
                <Meta k="Checked with" v={p.result.provider === "demo" ? "Rule engine + demo heuristics" : `Rule engine + ${p.result.provider ?? ""} ${p.result.model ?? ""}`} />
                <Meta k="Sign-off" v={`${verified}/${total} items verified${final ? " ✓" : ""}`} />
              </dl>
            </header>

            <section className="avoid-break mt-5 grid grid-cols-4 gap-3 text-center">
              <Stat label="Score" value={`${sc}%`} cls="bg-slate-900 text-white" />
              <Stat label="Fail" value={counts.FAIL} cls="bg-rose-50 text-rose-700" />
              <Stat label="Warning" value={counts.WARNING} cls="bg-amber-50 text-amber-800" />
              <Stat label="Pass" value={counts.PASS} cls="bg-emerald-50 text-emerald-700" />
            </section>

            <p className="mt-4 text-sm text-slate-700">{p.result.summary}</p>

            <section className="mt-6 space-y-3">
              {rows.map((r) => {
                const rule = p.playbook.rules.find((x) => x.id === r.ruleId);
                const s = p.signoffs[r.ruleId];
                const st = effective(r, s);
                return (
                  <div key={r.ruleId} className="avoid-break rounded-lg border border-slate-200 p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded px-2 py-0.5 text-[11px] font-bold ring-1 ${STATUS_STYLE[st].cls}`}>{st}</span>
                      <h3 className="flex-1 text-sm font-semibold">{rule?.title ?? r.ruleId}</h3>
                      <span className="text-[11px] text-slate-500">{s?.verified ? "✓ Verified" : "Not verified"}</span>
                    </div>
                    {r.citation && (
                      <p className="mt-1.5 font-mono text-xs text-slate-600">
                        {r.line ? `L${r.line}: ` : ""}“{r.citation}”{r.source === "ai" && !r.citationVerified ? " [quote not confirmed in the document]" : ""}
                      </p>
                    )}
                    <p className="mt-1.5 text-sm text-slate-700">{r.explanation.replace(/^\[Demo\]\s*/, "").replace(/\s*Add a free API key for a real AI judgement of the content\./, "")}</p>
                    {r.suggestedFix && st !== "PASS" && (
                      <p className="mt-1 text-sm">
                        <b>Action required:</b> {r.suggestedFix}
                      </p>
                    )}
                    {s?.note && (
                      <p className="mt-1 text-sm text-ink-900">
                        <b>Reviewer note:</b> {s.note}
                      </p>
                    )}
                    {rule?.reference && <p className="mt-1 text-[11px] text-slate-400">Ref: {rule.reference}</p>}
                  </div>
                );
              })}
            </section>

            <footer className="avoid-break mt-8 grid grid-cols-2 gap-8 border-t border-slate-200 pt-6 text-sm">
              <div>
                <div className="h-10 border-b border-slate-400" />
                <p className="mt-1 text-slate-600">Prepared by: {p.operatorName || "________________"}</p>
              </div>
              <div>
                <div className="h-10 border-b border-slate-400" />
                <p className="mt-1 text-slate-600">Reviewed by (professional)</p>
              </div>
              <p className="col-span-2 text-[11px] text-slate-400">
                This checklist report assists review and is not legal or tax advice. Findings marked AI were produced by a language model and verified by the operator where indicated.
              </p>
            </footer>
          </article>
        </div>

        <div className="no-print flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <span className="mr-auto text-xs text-slate-500">{final ? "All items verified — ready to send." : "Tip: verify every item to remove the DRAFT stamp."}</span>
          <button className={btn.secondary} onClick={downloadHtml}>
            <Download className="h-4 w-4" /> Download .html
          </button>
          <button className={btn.primary} onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Print / Save as PDF
          </button>
        </div>
      </div>
      <style>{`@media print { body.report-open > *:not(.report-portal) { display: none !important; } }`}</style>
    </div>,
    document.body,
  );
}

function Meta({ k, v }: { k: string; v: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] uppercase tracking-wide text-slate-400">{k}</dt>
      <dd className="truncate font-medium text-slate-800">{v}</dd>
    </div>
  );
}
function Stat({ label, value, cls }: { label: string; value: string | number; cls: string }) {
  return (
    <div className={`rounded-xl px-2 py-3 ${cls}`}>
      <p className="text-2xl font-black">{value}</p>
      <p className="text-[11px] font-semibold uppercase tracking-wide opacity-80">{label}</p>
    </div>
  );
}
const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
