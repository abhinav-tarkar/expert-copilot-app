/**
 * Browser-side orchestration of an audit:
 *   1. deterministic rules → local rule engine (free, exact)
 *   2. judgement rules     → /api/analyze proxy  → (fallback) direct browser calls → (fallback) Demo Mode
 */
import type { AnalyzeRequest, AnalyzeResponse, AuditResult, DraftEmail, Playbook, Rule, RuleResult, Status } from "./types";
import { isDeterministic, redact, runDeterministic, verifyCitation } from "./engine";
import { runChain } from "./llm/chain";
import { hasAnyKey, type Settings } from "./storage/settings";

const STATUSES: Status[] = ["PASS", "WARNING", "FAIL"];

async function transport(body: AnalyzeRequest, settings: Settings): Promise<AnalyzeResponse & { via: string }> {
  const withKeys: AnalyzeRequest = { ...body, keys: settings.keys, order: settings.order, models: settings.models };

  if (settings.route === "auto") {
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/api/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(withKeys),
      });
      const ct = res.headers.get("content-type") ?? "";
      if (ct.includes("application/json")) {
        const j = (await res.json()) as AnalyzeResponse;
        // Proxy exists. If it had no keys either, fall through to direct (which will also lack keys → demo).
        if (j.code !== "NO_KEYS") return { ...j, via: "server" };
      }
      // Non-JSON (404 page on a pure static host / next dev) → the proxy isn't deployed.
    } catch {
      /* offline or blocked — try direct */
    }
  }

  if (!hasAnyKey(settings.keys)) return { ok: false, attempts: [], code: "NO_KEYS", error: "No API keys", via: "none" };
  const r = await runChain(withKeys, settings.keys, settings.order, settings.models);
  return { ...r, via: "browser" };
}

// ───────────────────────────── Demo Mode (offline, zero keys) ─────────────────────────────

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Whole-word keyword match (so "QR" doesn't match inside a GSTIN like "27PQRSX…"). */
function findLine(lines: string[], words: string[]): number {
  const res = words.filter(Boolean).map((w) => new RegExp(`${/^\w/.test(w) ? "\\b" : ""}${esc(w.trim())}${/\w$/.test(w.trim()) ? "\\b" : ""}`, "i"));
  return lines.findIndex((l) => res.some((re) => re.test(l)));
}

function demoEvaluate(rule: Rule, text: string): RuleResult {
  const lines = text.split(/\r?\n/);
  const base = { ruleId: rule.id, source: "demo" as const, citationVerified: true };
  const at = (i: number) => ({ citation: lines[i].trim().slice(0, 200), line: i + 1 });

  // A few smart heuristics so the demo shows realistic WARNING/FAIL findings.
  const red: Record<string, { re: RegExp; status: Status; why: string; fix: string }> = {
    tax_rate: { re: /\b(12|28)\s*%/, status: "WARNING", why: "A 12% or 28% rate appears. After GST 2.0 (22 Sep 2025) most such items moved to 5%, 18% or 40% — verify the HSN-wise rate.", fix: "Look up the HSN on the CBIC rate finder and re-issue with the correct rate if it changed." },
    msme_payment_terms: { re: /net\s*(4[6-9]|[5-9]\d|\d{3})\s*days/i, status: "WARNING", why: "Supplier appears to be a micro/small enterprise but payment terms exceed 45 days — the buyer must still pay within 45 days to keep the tax deduction.", fix: "Change payment terms to 45 days or less." },
    deposit: { re: /six months|6 months'? rent|discretion/i, status: "WARNING", why: "Deposit looks higher than 2 months' rent and/or refund is at the landlord's discretion.", fix: "Cap the deposit (2 months is the Model Tenancy Act norm) and add a refund timeline, e.g. within 30 days of handover." },
    escalation: { re: /as decided by the landlord/i, status: "FAIL", why: "Rent escalation is at the landlord's discretion — uncapped.", fix: "Specify a fixed escalation, e.g. 5% every 12 months." },
    lockin_notice: { re: /landlord may terminate at any time/i, status: "WARNING", why: "Termination rights are one-sided.", fix: "Make the notice period mutual (e.g. 1–2 months for both parties)." },
    forfeiture: { re: /entire security deposit shall be forfeited/i, status: "FAIL", why: "Full forfeiture for any breach is a red flag.", fix: "Limit deductions to actual, documented dues and damages." },
    term_registration: { re: /\b(1[2-9]|[2-9]\d)\s*months/i, status: "WARNING", why: "Term exceeds 11 months but no registration / stamp duty is mentioned.", fix: "Register the agreement at the Sub-Registrar (or online where available) and pay stamp duty." },
    intimation: { re: /intimated to insurer on/i, status: "WARNING", why: "Intimation date is after discharge — check the policy's intimation timeline.", fix: "Attach a delay-condonation letter explaining the late intimation." },
  };
  const flag = red[rule.id];
  if (flag) {
    const m = text.match(flag.re);
    if (m) {
      const i = lines.findIndex((l) => flag.re.test(l));
      return { ...base, status: flag.status, ...(i >= 0 ? at(i) : { citation: m[0] }), explanation: `[Demo] ${flag.why}`, suggestedFix: flag.fix };
    }
  }

  const i = findLine(lines, rule.keywords ?? [rule.title.split(" ")[0]]);
  if (i >= 0)
    return { ...base, status: "PASS", ...at(i), explanation: `[Demo] Relevant text found for "${rule.title}". Add a free API key for a real AI judgement of the content.`, suggestedFix: "" };
  const status: Status = rule.severity === "minor" ? "WARNING" : "FAIL";
  return {
    ...base,
    status,
    citation: "",
    explanation: `[Demo] Could not find anything about "${rule.title}" in the document.`,
    suggestedFix: `Add: ${rule.instruction}`,
  };
}

// ───────────────────────────── Audit ─────────────────────────────

export interface AuditOutcome {
  result: AuditResult;
  notice?: string;
}

export async function runAudit(playbook: Playbook, text: string, settings: Settings): Promise<AuditOutcome> {
  const engineRules = playbook.rules.filter(isDeterministic);
  const aiRules = playbook.rules.filter((r) => !isDeterministic(r));
  const engineResults = new Map(engineRules.map((r) => [r.id, runDeterministic(r, text)]));

  let aiResults = new Map<string, RuleResult>();
  let summary = "";
  let documentType: string | undefined;
  let provider: string | undefined;
  let model: string | undefined;
  let attempts: AuditResult["attempts"] = [];
  let notice: string | undefined;

  const demo = () => {
    aiResults = new Map(aiRules.map((r) => [r.id, demoEvaluate(r, text)]));
    provider = "demo";
    model = "offline heuristics";
  };

  if (aiRules.length === 0) {
    provider = "engine";
  } else if (settings.demoMode) {
    demo();
  } else {
    const sent = settings.redact ? redact(text) : { text, count: 0 };
    const res = await transport(
      {
        task: "audit",
        playbook: { name: playbook.name, vertical: playbook.vertical, systemContext: playbook.systemContext },
        rules: aiRules.map(({ id, title, severity, instruction, reference }) => ({ id, title, severity, instruction, reference })),
        documentText: sent.text,
      },
      settings,
    );
    attempts = res.attempts;
    if (res.ok && res.data) {
      const d = res.data as any;
      summary = String(d.summary ?? "");
      documentType = d.documentType ? String(d.documentType) : undefined;
      provider = res.provider;
      model = res.model;
      for (const item of Array.isArray(d.results) ? d.results : []) {
        const rule = aiRules.find((r) => r.id === String(item?.ruleId ?? "").trim());
        if (!rule || aiResults.has(rule.id)) continue;
        // Free models are loose with formats: "Pass", "warn", "12" as a string…
        const raw = String(item.status ?? "").trim().toUpperCase();
        const status: Status = STATUSES.includes(raw as Status) ? (raw as Status) : raw.startsWith("WARN") ? "WARNING" : raw.startsWith("FAIL") ? "FAIL" : "WARNING";
        const fullCitation = String(item.citation ?? "").trim();
        const citation = fullCitation.length > 1000 ? `${fullCitation.slice(0, 1000)}…` : fullCitation; // for display only
        const lineNo = Number.parseInt(String(item.line ?? "").replace(/^L/i, ""), 10);
        const v = verifyCitation(sent.text, fullCitation, Number.isFinite(lineNo) && lineNo > 0 ? lineNo : undefined);
        aiResults.set(rule.id, {
          ruleId: rule.id,
          status,
          citation,
          line: v.line,
          citationVerified: v.verified,
          citationMatch: v.match,
          citationMismatch: v.mismatch,
          explanation: String(item.explanation ?? ""),
          suggestedFix: String(item.suggestedFix ?? ""),
          source: "ai",
        });
      }
      if (sent.count) notice = `Privacy: ${sent.count} personal identifier(s) were masked before sending to ${res.provider}.`;
    } else if (res.code === "NO_KEYS") {
      demo();
      notice = "No API key found, so this ran in offline Demo Mode. Add a free key (🔑 Free API Keys) for real AI checks.";
    } else {
      demo();
      notice = `All free AI providers failed (${res.error ?? "unknown error"}). Showing offline Demo Mode results instead.`;
    }
  }

  const results: RuleResult[] = playbook.rules.map(
    (r) =>
      engineResults.get(r.id) ??
      aiResults.get(r.id) ?? {
        ruleId: r.id,
        status: "WARNING",
        citation: "",
        explanation: "The AI did not return a result for this rule — check it manually.",
        source: "ai",
      },
  );

  const counts = { PASS: 0, WARNING: 0, FAIL: 0 } as Record<Status, number>;
  results.forEach((x) => counts[x.status]++);
  if (!summary)
    summary = `${counts.FAIL} fail, ${counts.WARNING} warning, ${counts.PASS} pass across ${results.length} rules.`;

  return {
    result: { summary, documentType, results, provider, model, attempts, ranAt: new Date().toISOString() },
    notice,
  };
}

// ───────────────────────────── Draft client email ─────────────────────────────

export async function draftFix(
  playbook: Playbook,
  rule: Rule,
  result: RuleResult,
  text: string,
  clientName: string,
  settings: Settings,
): Promise<DraftEmail & { via: string }> {
  const template = (): DraftEmail & { via: string } => ({
    via: "template",
    subject: `Action needed: ${rule.title}`,
    body: [
      `Dear ${clientName || "Sir/Madam"},`,
      `While reviewing your document against our ${playbook.name} checklist, we found an item that needs your attention:`,
      [
        `• Issue: ${rule.title} (${result.status})`,
        `• What we found: ${result.explanation.replace(/^\[Demo\]\s*/, "")}`,
        result.citation ? `• In your document: "${result.citation}"` : "• This detail is currently missing from the document.",
        result.suggestedFix ? `• What to do: ${result.suggestedFix}` : "",
        rule.reference ? `• Reference: ${rule.reference}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
      "Could you please share a corrected copy at your earliest convenience? Happy to help if anything is unclear.",
      `Warm regards,\n${settings.operatorName || playbook.emailSignature || "Compliance Desk"}`,
    ].join("\n\n"),
  });

  if (settings.demoMode) return template();

  const sent = settings.redact ? redact(text) : { text, count: 0 };
  const res = await transport(
    {
      task: "draft",
      playbook: {
        name: playbook.name,
        vertical: playbook.vertical,
        systemContext: playbook.systemContext,
        emailSignature: settings.operatorName || playbook.emailSignature,
      },
      rules: [],
      documentText: sent.text.slice(0, 2000),
      clientName,
      finding: {
        ruleTitle: rule.title,
        status: result.status,
        explanation: result.explanation,
        citation: result.citation,
        suggestedFix: result.suggestedFix,
      },
    },
    settings,
  );
  if (res.ok && res.data) {
    const d = res.data as any;
    if (d.subject && d.body) return { subject: String(d.subject), body: String(d.body), via: `${res.provider} · ${res.model}` };
  }
  return template();
}

// ───────────────────────────── Key test & server status ─────────────────────────────

export async function testProvider(
  provider: "gemini" | "groq" | "openrouter",
  settings: Settings,
): Promise<{ ok: boolean; detail: string }> {
  const s: Settings = { ...settings, order: [provider], keys: { [provider]: settings.keys[provider] } };
  const res = await transport(
    {
      task: "draft",
      playbook: { name: "Connectivity test", vertical: "test", systemContext: "This is a connectivity test." },
      rules: [],
      documentText: "test",
      finding: { ruleTitle: "Test", status: "PASS", explanation: "Reply with subject 'OK' and body 'OK'.", citation: "" },
    },
    s,
  );
  if (res.ok) return { ok: true, detail: `✓ ${res.model} via ${res.via} (${res.attempts.at(-1)?.ms ?? 0} ms)` };
  if (res.code === "NO_KEYS") return { ok: false, detail: "No key entered (and no server key)." };
  const last = res.attempts.at(-1);
  return { ok: false, detail: last ? `✗ ${last.model}: ${last.status ?? ""} ${last.error ?? ""}` : res.error ?? "Failed" };
}

export async function serverStatus(): Promise<{ deployed: boolean; serverKeys?: Record<string, boolean> }> {
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/api/analyze`, { method: "GET" });
    if (!(res.headers.get("content-type") ?? "").includes("application/json")) return { deployed: false };
    const j = await res.json();
    return { deployed: true, serverKeys: j.serverKeys };
  } catch {
    return { deployed: false };
  }
}
