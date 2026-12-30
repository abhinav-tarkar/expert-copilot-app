import type { Playbook, Rule } from "../types";

const SEVERITIES = ["critical", "major", "minor"];
const BUILTINS = ["gstin_checksum", "invoice_number", "gst_tax_type"];

/** Returns a list of human-readable problems (empty = valid). */
export function validatePlaybook(p: any): string[] {
  const errs: string[] = [];
  if (!p || typeof p !== "object") return ["Playbook must be a JSON object."];
  for (const f of ["id", "name", "vertical", "systemContext"]) if (typeof p[f] !== "string" || !p[f].trim()) errs.push(`"${f}" is required.`);
  if (p.id && !/^[a-z0-9][a-z0-9-_]{1,60}$/.test(p.id)) errs.push(`"id" must be lowercase letters, digits, - or _ (2–61 chars).`);
  if (!Array.isArray(p.rules) || p.rules.length === 0) errs.push(`"rules" must be a non-empty array.`);
  const ids = new Set<string>();
  (p.rules ?? []).forEach((r: Rule, i: number) => {
    const at = `Rule #${i + 1}`;
    if (!r.id) errs.push(`${at}: "id" is required.`);
    else if (ids.has(r.id)) errs.push(`${at}: duplicate id "${r.id}".`);
    else ids.add(r.id);
    if (!r.title) errs.push(`${at}: "title" is required.`);
    if (!r.instruction) errs.push(`${at}: "instruction" is required.`);
    if (!SEVERITIES.includes(r.severity)) errs.push(`${at}: severity must be critical, major or minor.`);
    if (r.check?.type === "regex") {
      try {
        new RegExp(r.check.pattern, r.check.flags ?? "i");
      } catch {
        errs.push(`${at}: invalid regex pattern.`);
      }
    }
    if (r.check?.type === "builtin" && !BUILTINS.includes(r.check.name)) errs.push(`${at}: unknown builtin "${r.check.name}".`);
  });
  if (p.rules?.length > 60) errs.push("Keep playbooks to 60 rules or fewer (free-tier token limits).");
  return errs;
}

export function blankPlaybook(): Playbook {
  return {
    id: `custom-${Date.now().toString(36)}`,
    name: "New playbook",
    vertical: "Your vertical (e.g. medical billing)",
    version: "1.0",
    description: "What this playbook checks.",
    systemContext: "Background rules the AI must know (laws, SOP, thresholds).",
    emailSignature: "Compliance Desk",
    rules: [blankRule(1)],
  };
}

export function blankRule(n: number): Rule {
  return { id: `rule_${n}`, title: "New rule", severity: "major", instruction: "What must be true for this rule to PASS.", keywords: [], check: { type: "ai" } };
}
