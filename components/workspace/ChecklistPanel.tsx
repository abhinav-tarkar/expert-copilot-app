"use client";
import { useState } from "react";
import { AlertTriangle, BadgeCheck, KeyRound, Mail, Quote, ShieldAlert } from "lucide-react";
import { SeverityChip, StatusBadge, btn, openKeyManager } from "../ui";
import type { AuditResult, Playbook, RuleResult, Signoff, Status } from "@/lib/types";

export const effective = (r: RuleResult, s?: Signoff): Status => s?.override ?? r.status;

export function score(pb: Playbook, result: AuditResult, signoffs: Record<string, Signoff>) {
  const w = { critical: 3, major: 2, minor: 1 };
  let got = 0;
  let max = 0;
  for (const r of result.results) {
    const rule = pb.rules.find((x) => x.id === r.ruleId);
    const wt = rule ? w[rule.severity] : 1;
    max += wt;
    const st = effective(r, signoffs[r.ruleId]);
    got += st === "PASS" ? wt : st === "WARNING" ? wt / 2 : 0;
  }
  return max ? Math.round((got / max) * 100) : 0;
}

interface Props {
  playbook?: Playbook;
  result?: AuditResult;
  notice?: string;
  running: boolean;
  signoffs: Record<string, Signoff>;
  onCite: (line?: number) => void;
  onDraft: (ruleId: string) => void;
}

export default function ChecklistPanel({ playbook, result, notice, running, signoffs, onCite, onDraft }: Props) {
  const [filter, setFilter] = useState<Status | "ALL">("ALL");

  if (running)
    return (
      <Shell>
        <div className="space-y-3 p-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl bg-slate-100" />
          ))}
          <p className="text-center text-xs text-slate-500">Exact rules are done. Asking the free AI services. If one is busy, the next is tried.</p>
        </div>
      </Shell>
    );

  if (!result || !playbook)
    return (
      <Shell>
        <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
          <div className="grid h-14 w-14 place-items-center rounded-2xl bg-ink-50 text-ink-700">
            <BadgeCheck className="h-7 w-7" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-slate-900">Your guided checklist appears here</h3>
            <p className="mx-auto mt-1 max-w-sm text-sm text-slate-600">
              Pick a playbook, paste or upload the client&apos;s document, then run the audit. Every rule comes back as PASS, WARNING or FAIL with the exact line it relies on.
            </p>
          </div>
          <ol className="grid w-full max-w-md gap-2 text-left text-sm">
            {["Exact checks (GSTIN checksum, invoice no., tax type) run instantly in your browser.", "Judgement checks go to a free AI model, with automatic fallback.", "You verify each item, add notes, and print a client report."].map((t, i) => (
              <li key={i} className="flex gap-3 rounded-xl border border-slate-200 p-3">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-slate-900 text-xs font-bold text-white">{i + 1}</span>
                {t}
              </li>
            ))}
          </ol>
        </div>
      </Shell>
    );

  const counts = { PASS: 0, WARNING: 0, FAIL: 0 } as Record<Status, number>;
  result.results.forEach((r) => counts[effective(r, signoffs[r.ruleId])]++);
  const sc = score(playbook, result, signoffs);
  const list = result.results.filter((r) => filter === "ALL" || effective(r, signoffs[r.ruleId]) === filter);
  const failedAttempts = result.attempts?.filter((a) => !a.ok) ?? [];

  return (
    <Shell>
      <div className="space-y-3 border-b border-slate-100 p-4">
        <div className="flex items-start gap-4">
          <div className={`grid h-16 w-16 shrink-0 place-items-center rounded-2xl text-xl font-black ${sc >= 85 ? "bg-emerald-50 text-emerald-700" : sc >= 60 ? "bg-amber-50 text-amber-700" : "bg-rose-50 text-rose-700"}`}>
            {sc}%
          </div>
          <div className="min-w-0">
            {result.documentType && <p className="text-xs font-semibold text-slate-400">{result.documentType}</p>}
            <p className="text-sm text-slate-800">{result.summary}</p>
            <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono">{result.provider === "demo" ? "Demo Mode" : `${result.provider ?? "engine"} ${result.model ?? ""}`}</span>
              {failedAttempts.length > 0 && (
                <details className="inline">
                  <summary className="cursor-pointer text-amber-700">{failedAttempts.length} fallback(s)</summary>
                  <ul className="mt-1 space-y-0.5 font-mono">
                    {result.attempts!.map((a, i) => (
                      <li key={i} className={a.ok ? "text-emerald-700" : "text-rose-700"}>
                        {a.ok ? "✓" : "✗"} {a.provider}/{a.model} {a.status ?? ""} {a.error ?? ""} ({a.ms} ms)
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </p>
          </div>
        </div>

        {notice && (
          <div className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="flex-1">{notice}</span>
            {notice.includes("key") && (
              <button className="inline-flex shrink-0 items-center gap-1 font-semibold underline" onClick={openKeyManager}>
                <KeyRound className="h-3.5 w-3.5" /> Add key
              </button>
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-1.5">
          {(["ALL", "FAIL", "WARNING", "PASS"] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`min-h-10 rounded-md px-3 py-1 text-xs font-semibold ring-1 ${filter === f ? "bg-slate-900 text-white ring-slate-900" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"}`}
            >
              {f === "ALL" ? `All ${result.results.length}` : `${{ FAIL: "Fail", WARNING: "Warning", PASS: "Pass" }[f]} ${counts[f]}`}
            </button>
          ))}
        </div>
      </div>

      <ul className="scroll-thin flex-1 space-y-3 overflow-y-auto p-4">
        {list.map((r, i) => {
          const rule = playbook.rules.find((x) => x.id === r.ruleId);
          const st = effective(r, signoffs[r.ruleId]);
          const overridden = signoffs[r.ruleId]?.override && signoffs[r.ruleId]?.override !== r.status;
          return (
            <li key={r.ruleId} style={{ "--i": i } as React.CSSProperties} className={`settle border-t-2 pt-3 pb-4 ${st === "FAIL" ? "border-rose-600" : st === "WARNING" ? "border-amber-600" : "border-slate-300"}`}>
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={st} />
                {rule && <SeverityChip severity={rule.severity} />}
                <h3 className="min-w-0 flex-1 text-sm font-semibold text-slate-900">{rule?.title ?? r.ruleId}</h3>
                {signoffs[r.ruleId]?.verified && <BadgeCheck className="h-4 w-4 text-emerald-600" aria-label="Verified by operator" />}
              </div>
              {overridden && <p className="mt-1 text-xs text-slate-500">Operator changed status from {r.status} → {st}</p>}

              {r.citation ? (
                <button
                  onClick={() => onCite(r.line)}
                  className="mt-2 flex w-full items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-left font-mono text-[0.9rem] text-slate-800 hover:bg-marker"
                  title="Show this line in the document"
                >
                  <Quote className="mt-0.5 h-3 w-3 shrink-0 text-slate-400" />
                  <span className="min-w-0 flex-1 break-words">
                    {r.line && <b className="mr-1 text-slate-500">L{r.line}</b>}
                    {r.citation}
                  </span>
                  {r.source === "ai" && !r.citationVerified && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded bg-rose-100 px-1.5 py-0.5 font-sans text-xs font-semibold text-rose-700" title="The whole quote is not in the document. Check it by hand.">
                      <ShieldAlert className="h-3 w-3" /> quote not found
                    </span>
                  )}
                </button>
              ) : (
                <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs italic text-slate-500">No matching text in the document.</p>
              )}

              {r.source === "ai" && !r.citationVerified && r.citationMismatch && (
                <p className="mt-1.5 text-xs text-rose-700">
                  <b>Quote problem: </b>
                  {r.citationMismatch} Check the document before you rely on this finding.
                </p>
              )}

              <p className="mt-2 text-sm leading-relaxed text-slate-700">{r.explanation}</p>
              {r.suggestedFix && st !== "PASS" && (
                <p className="mt-1.5 text-sm text-slate-700">
                  <b className="text-slate-900">Fix: </b>
                  {r.suggestedFix}
                </p>
              )}
              {rule?.guidance && <p className="mt-1.5 text-xs text-slate-500">{rule.guidance}</p>}

              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                  <Certainty r={r} />
                  {rule?.reference && <span>{rule.reference}</span>}
                </span>
                {st !== "PASS" && (
                  <button className={`${btn.secondary} py-1.5 text-xs`} onClick={() => onDraft(r.ruleId)}>
                    <Mail className="h-3.5 w-3.5" /> Draft an email about this
                  </button>
                )}
              </div>
            </li>
          );
        })}
        {list.length === 0 && <li className="py-10 text-center text-sm text-slate-500">No items with this status.</li>}
      </ul>
    </Shell>
  );
}

/** How far this finding can be trusted before a person has looked: who checked it, and whether its quote is really in the document. */
function Certainty({ r }: { r: RuleResult }) {
  const [level, text] =
    r.source === "engine"
      ? [3, "Checked by a fixed rule"]
      : r.source === "demo"
        ? [0, "Demo guess, not a real check"]
        : !r.citation
          ? [1, "AI judgement, nothing quoted"]
          : r.citationMatch === "exact"
            ? [2, "AI judgement, quote matches exactly"]
            : r.citationVerified
              ? [2, "AI judgement, quote matches apart from spacing or style"]
              : [0, "AI judgement, quote not in the document"];
  return (
    <span className="inline-flex items-center gap-2">
      <span className="flex gap-0.5" aria-hidden="true">
        {[1, 2, 3].map((n) => (
          <span key={n} className={`h-3 w-2 ${n <= level ? "bg-ink-600" : "bg-slate-200"}`} />
        ))}
      </span>
      {text}
    </span>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <section className="flex min-h-[420px] min-w-0 flex-col rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 px-4 py-3">
        <h2 className="text-lg font-bold text-slate-900">2. The findings</h2>
      </div>
      {children}
    </section>
  );
}
