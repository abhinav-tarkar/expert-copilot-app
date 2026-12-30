/**
 * Deterministic rule engine — runs 100% in the browser, costs nothing, never hallucinates.
 * AI handles judgement calls; anything checkable with code is checked with code.
 */
import type { Rule, RuleResult, Status } from "./types";

const CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export const GST_STATES: Record<string, string> = {
  "01": "Jammu & Kashmir", "02": "Himachal Pradesh", "03": "Punjab", "04": "Chandigarh", "05": "Uttarakhand",
  "06": "Haryana", "07": "Delhi", "08": "Rajasthan", "09": "Uttar Pradesh", "10": "Bihar", "11": "Sikkim",
  "12": "Arunachal Pradesh", "13": "Nagaland", "14": "Manipur", "15": "Mizoram", "16": "Tripura",
  "17": "Meghalaya", "18": "Assam", "19": "West Bengal", "20": "Jharkhand", "21": "Odisha",
  "22": "Chhattisgarh", "23": "Madhya Pradesh", "24": "Gujarat", "25": "Daman & Diu (legacy)",
  "26": "Dadra & Nagar Haveli and Daman & Diu", "27": "Maharashtra", "28": "Andhra Pradesh (old)",
  "29": "Karnataka", "30": "Goa", "31": "Lakshadweep", "32": "Kerala", "33": "Tamil Nadu",
  "34": "Puducherry", "35": "Andaman & Nicobar Islands", "36": "Telangana", "37": "Andhra Pradesh",
  "38": "Ladakh", "97": "Other Territory", "99": "Centre Jurisdiction",
};

/** Computes the 15th (check) character of a GSTIN from its first 14 characters. */
export function gstinCheckChar(first14: string): string {
  let factor = 2;
  let sum = 0;
  for (let i = first14.length - 1; i >= 0; i--) {
    const cp = CHARS.indexOf(first14[i]);
    if (cp < 0) return "?";
    let addend = factor * cp;
    factor = factor === 2 ? 1 : 2;
    addend = Math.floor(addend / 36) + (addend % 36);
    sum += addend;
  }
  return CHARS[(36 - (sum % 36)) % 36];
}

export interface GstinCheck {
  gstin: string;
  valid: boolean;
  state?: string;
  problems: string[];
}

export function validateGstin(raw: string): GstinCheck {
  const gstin = raw.toUpperCase();
  const problems: string[] = [];
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin)) problems.push("format is not 15-character GSTIN pattern");
  const state = GST_STATES[gstin.slice(0, 2)];
  if (!state) problems.push(`state code ${gstin.slice(0, 2)} does not exist`);
  const expected = gstinCheckChar(gstin.slice(0, 14));
  if (gstin[14] !== expected) problems.push(`checksum digit should be "${expected}", found "${gstin[14]}" — likely a typo`);
  return { gstin, valid: problems.length === 0, state, problems };
}

// Loose finder (catches typos so we can report them) — 15 alphanumerics starting with 2 digits.
const GSTIN_FINDER = /\b\d{2}[A-Z]{5}\d{4}[A-Z][0-9A-Z]{3}\b/gi;

function lineOf(lines: string[], needle: string): number | undefined {
  const i = lines.findIndex((l) => l.toUpperCase().includes(needle.toUpperCase()));
  return i >= 0 ? i + 1 : undefined;
}

export function findGstins(text: string): { gstin: string; line?: number }[] {
  const lines = text.split(/\r?\n/);
  const seen = new Set<string>();
  const out: { gstin: string; line?: number }[] = [];
  for (const m of text.matchAll(GSTIN_FINDER)) {
    const g = m[0].toUpperCase();
    if (seen.has(g)) continue;
    seen.add(g);
    out.push({ gstin: g, line: lineOf(lines, g) });
  }
  return out;
}

// ───────────────────────────── Built-in checks ─────────────────────────────

function r(rule: Rule, status: Status, explanation: string, citation = "", line?: number, suggestedFix = ""): RuleResult {
  return { ruleId: rule.id, status, explanation, citation, line, suggestedFix, source: "engine", citationVerified: !!citation };
}

function gstinChecksum(rule: Rule, text: string): RuleResult {
  const found = findGstins(text);
  if (found.length === 0)
    return r(rule, "FAIL", "No GSTIN was found anywhere in the document. A tax invoice must show the supplier's GSTIN.", "", undefined, "Add the supplier's 15-character GSTIN (and the recipient's, if registered).");
  const checks = found.map((f) => ({ ...validateGstin(f.gstin), line: f.line }));
  const bad = checks.filter((c) => !c.valid);
  const summary = checks.map((c) => `${c.gstin} (${c.state ?? "unknown state"}) ${c.valid ? "✓ valid" : "✗ " + c.problems.join("; ")}`).join(" · ");
  if (bad.length)
    return r(rule, "FAIL", `GSTIN validation failed: ${summary}`, bad[0].gstin, bad[0].line, `Re-check ${bad.map((b) => b.gstin).join(", ")} against the GST portal (Search Taxpayer) and correct the typo.`);
  return r(rule, "PASS", `All GSTINs pass format, state-code and checksum validation: ${summary}`, checks[0].gstin, checks[0].line);
}

function invoiceNumber(rule: Rule, text: string): RuleResult {
  const lines = text.split(/\r?\n/);
  // Capture the whole token after the label (any characters) so illegal ones like # * _ are reported, not missed.
  const re = /\b(?:invoice|inv|bill)\.?\s*(?:no\b\.?|number\b|num\b|#)\s*[:\-]?\s*([^\s|,;]+)/im;
  const m = text.match(re);
  if (!m) return r(rule, "WARNING", "Could not locate an invoice number label (\"Invoice No\", \"Bill No\" …). Check manually.", "", undefined, "Ensure the invoice shows a clearly labelled, consecutive serial number.");
  const no = m[1].trim();
  const line = lineOf(lines, m[0].trim());
  const problems: string[] = [];
  if (no.length > 16) problems.push(`it is ${no.length} characters long (max 16)`);
  if (/[^A-Za-z0-9\/\-]/.test(no)) problems.push("it contains characters other than letters, digits, hyphen (-) and slash (/)");
  if (problems.length)
    return r(rule, "FAIL", `Invoice number "${no}" is non-compliant: ${problems.join("; ")}.`, m[0].trim(), line, "Re-issue with a serial number of at most 16 characters using only A–Z, 0–9, '-' and '/', unique for the financial year.");
  return r(rule, "PASS", `Invoice number "${no}" is ${no.length} characters and uses only permitted characters. (Uniqueness across the financial year must be confirmed against the sales register.)`, m[0].trim(), line);
}

const RECIPIENT_HINT = /\b(bill(ed)?\s*to|ship(ped)?\s*to|buyer|recipient|consignee|customer|sold\s*to|party)\b/i;

/** Splits the GSTINs into supplier and recipient using nearby labels ("Bill To", "Buyer"…); falls back to document order. */
function supplierAndRecipient(lines: string[], found: { gstin: string; line?: number }[]) {
  const isRecipient = (f: { line?: number }) => {
    if (!f.line) return false;
    for (let i = f.line - 1; i >= Math.max(0, f.line - 4); i--) {
      if (RECIPIENT_HINT.test(lines[i])) return true;
      if (i < f.line - 1 && /GSTIN/i.test(lines[i])) break; // stop at the previous party's block
    }
    return false;
  };
  const rec = found.find(isRecipient);
  const sup = found.find((f) => f !== rec && !isRecipient(f)) ?? found.find((f) => f !== rec);
  return rec && sup ? { sup, rec, guessed: false } : { sup: found[0], rec: found[1], guessed: true };
}

function stateCodeFromText(s: string): string | undefined {
  const code = s.match(/\b(\d{2})\b/)?.[1];
  if (code && GST_STATES[code]) return code;
  const lower = s.toLowerCase();
  // Longest names first so "Andhra Pradesh" beats "Andhra Pradesh (old)" and similar overlaps.
  const hit = Object.entries(GST_STATES)
    .filter(([c]) => !["25", "28", "97", "99"].includes(c))
    .sort((a, b) => b[1].length - a[1].length)
    .find(([, name]) => lower.includes(name.toLowerCase().replace(/ \(.*\)$/, "")));
  return hit?.[0];
}

function gstTaxType(rule: Rule, text: string): RuleResult {
  const found = findGstins(text).filter((f) => validateGstin(f.gstin).state);
  const lines = text.split(/\r?\n/);
  const hasIGST = /\bIGST\b|integrated tax/i.test(text);
  const hasCS = /\bCGST\b|central tax/i.test(text) && /\b(SGST|UTGST)\b|state tax|union territory tax/i.test(text);
  if (found.length < 2)
    return r(rule, "WARNING", "Need both supplier and recipient GSTINs to auto-check IGST vs CGST+SGST. Confirm manually using the place of supply.", "", undefined);
  const { sup, rec, guessed } = supplierAndRecipient(lines, found);
  const pos = text.match(/place\s+of\s+supply\s*[:\-]?\s*(.+)/i);
  const posLine = pos ? lineOf(lines, pos[0].trim()) : undefined;
  const posCode = pos ? stateCodeFromText(pos[1]) : undefined;
  const destCode = posCode ?? rec.gstin.slice(0, 2);
  const interState = sup.gstin.slice(0, 2) !== destCode;
  const where = `Supplier state ${GST_STATES[sup.gstin.slice(0, 2)]} (${sup.gstin.slice(0, 2)}) → place of supply ${GST_STATES[destCode]} (${destCode})${guessed ? " [supplier assumed to be the first GSTIN — confirm]" : ""}`;
  if (hasIGST && hasCS)
    return r(rule, "WARNING", `${where} → ${interState ? "IGST" : "CGST + SGST"} is required. Both IGST and CGST/SGST labels appear; confirm only the correct one carries a non-zero amount.`, pos?.[0].trim() ?? "", posLine);
  if (interState && hasCS && !hasIGST)
    return r(rule, "FAIL", `${where} is an INTER-state supply, so IGST should be charged — but the invoice charges CGST + SGST.`, pos?.[0].trim() ?? sup.gstin, posLine ?? sup.line, "Cancel/credit-note this invoice and re-issue charging IGST at the same total rate.");
  if (!interState && hasIGST && !hasCS)
    return r(rule, "FAIL", `${where} is an INTRA-state supply, so CGST + SGST (half each) should be charged — but the invoice charges IGST.`, pos?.[0].trim() ?? sup.gstin, posLine ?? sup.line, "Re-issue charging CGST and SGST at half the rate each.");
  if (!hasIGST && !hasCS)
    return r(rule, "WARNING", `${where}. No IGST/CGST/SGST labels were detected — confirm the tax breakup manually.`, "", undefined);
  return r(rule, "PASS", `${where} → ${interState ? "IGST" : "CGST + SGST"} is correct and is what the invoice charges.`, pos?.[0].trim() ?? "", posLine);
}

function regexCheck(rule: Rule, text: string): RuleResult {
  const c = rule.check as Extract<Rule["check"], { type: "regex" }>;
  let re: RegExp;
  try {
    re = new RegExp(c.pattern, (c.flags ?? "i").replace("g", ""));
  } catch {
    return r(rule, "WARNING", `The playbook's regex for this rule is invalid: /${c.pattern}/`, "");
  }
  const m = text.match(re);
  const lines = text.split(/\r?\n/);
  const fail = c.failStatus ?? "FAIL";
  if (c.mustMatch) {
    return m
      ? r(rule, "PASS", `Required text found.`, m[0].slice(0, 200), lineOf(lines, m[0].split("\n")[0]))
      : r(rule, fail, `Required item not found in the document. ${rule.guidance ?? ""}`.trim(), "", undefined, rule.instruction);
  }
  return m
    ? r(rule, fail, `Prohibited text found. ${rule.guidance ?? ""}`.trim(), m[0].slice(0, 200), lineOf(lines, m[0].split("\n")[0]), rule.instruction)
    : r(rule, "PASS", "No prohibited text found.", "");
}

export function isDeterministic(rule: Rule): boolean {
  return rule.check?.type === "builtin" || rule.check?.type === "regex";
}

export function runDeterministic(rule: Rule, text: string): RuleResult {
  const c = rule.check;
  if (c?.type === "regex") return regexCheck(rule, text);
  if (c?.type === "builtin") {
    if (c.name === "gstin_checksum") return gstinChecksum(rule, text);
    if (c.name === "invoice_number") return invoiceNumber(rule, text);
    if (c.name === "gst_tax_type") return gstTaxType(rule, text);
  }
  return r(rule, "WARNING", "Unknown check type.", "");
}

// ───────────────────────────── Citation verification ─────────────────────────────

export type CitationMatch = "exact" | "normalized" | "none";

export interface CitationCheck {
  verified: boolean;
  line?: number;
  /** "exact": character for character. "normalized": same words; only spacing, letter case, or quote and dash style differ. */
  match: CitationMatch;
  /** Set when the quote is not in the document: how much of it is there, and where it stops matching. */
  mismatch?: string;
}

/** One character at a time, so every normalized character can be traced back to its line. */
const normChar = (c: string) =>
  c
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u201C\u201D\u201E\u2018\u2019\u201A"'`]/g, "")
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/[\u200B-\u200D\uFEFF\u00AD]/g, "");

/** Collapses spacing and unifies quote marks and dashes. lines[i] is the 1-based line of character i. */
function normalize(s: string): { text: string; lines: number[] } {
  let text = "";
  const lines: number[] = [];
  let line = 1;
  for (const c of s) {
    for (const n of normChar(c)) {
      const ch = /\s/.test(n) ? " " : n;
      if (ch === " " && (text === "" || text.endsWith(" "))) continue;
      text += ch;
      for (let i = 0; i < ch.length; i++) lines.push(line);
    }
    if (c === "\n") line++;
  }
  if (text.endsWith(" ")) {
    text = text.slice(0, -1);
    lines.pop();
  }
  return { text, lines };
}

const WORD = /[\p{L}\p{N}]/u;
/** "Net 60" must not match inside "Net 600", nor "5,000" inside "15,000" or "5,000.50". */
function endsCleanly(text: string, at: number, length: number): boolean {
  const first = text[at], last = text[at + length - 1];
  const before = text[at - 1] ?? "", after = text[at + length] ?? "";
  if (WORD.test(first) && WORD.test(before)) return false;
  if (WORD.test(last) && WORD.test(after)) return false;
  const digit = /\p{N}/u;
  if (digit.test(first) && /[.,]/.test(before) && digit.test(text[at - 2] ?? "")) return false;
  if (digit.test(last) && /[.,]/.test(after) && digit.test(text[at + length + 1] ?? "")) return false;
  return true;
}

function findAll(text: string, quote: string): number[] {
  const at: number[] = [];
  for (let i = text.indexOf(quote); i >= 0; i = text.indexOf(quote, i + 1)) if (endsCleanly(text, i, quote.length)) at.push(i);
  return at;
}

/** Longest run of whole words from the start of the quote that is in the document. */
function matchingStart(text: string, quote: string): string {
  const words = quote.split(" ");
  for (let n = words.length - 1; n > 0; n--) {
    const part = words.slice(0, n).join(" ");
    if (findAll(text, part).length) return part;
  }
  return "";
}

/**
 * Confirms that an AI citation really is in the document, from its first word to its last, and finds its line.
 * A quote with a true beginning and an invented ending is NOT verified: `mismatch` says where it departs.
 */
export function verifyCitation(text: string, citation: string, hintLine?: number): CitationCheck {
  // "L12: " is the line label the prompt adds. A leading or trailing "..." only marks a shortened quote.
  const quote = citation.trim().replace(/^L\d+:\s*/gm, "").replace(/^(?:\.{3}|…)\s*|\s*(?:\.{3}|…)$/g, "").trim();
  if (!quote) return { verified: false, line: undefined, match: "none" };
  const doc = normalize(text);
  const q = normalize(quote).text;
  if ((q.match(/[\p{L}\p{N}]/gu) ?? []).length < 3) return { verified: false, line: hintLine, match: "none", mismatch: "This quote is too short to check." };

  const found = findAll(doc.text, q);
  if (found.length) {
    const at = found.find((i) => hintLine !== undefined && doc.lines[i] === hintLine) ?? found[0];
    return { verified: true, line: doc.lines[at], match: text.includes(quote) ? "exact" : "normalized" };
  }

  const start = matchingStart(doc.text, q);
  // One or two common words in both texts say nothing useful.
  if (start.split(" ").length < 3) return { verified: false, line: hintLine, match: "none", mismatch: "This text is not in the document." };
  const rest = q.slice(start.length).trim();
  return {
    verified: false,
    line: doc.lines[findAll(doc.text, start)[0]],
    match: "none",
    mismatch: `Only the start is in the document. It stops matching at "${rest.length > 80 ? rest.slice(0, 80) + "…" : rest}".`,
  };
}

// ───────────────────────────── Privacy redaction ─────────────────────────────

/** Masks personal identifiers before text leaves the browser. GSTINs are kept (needed for the audit). */
export function redact(text: string): { text: string; count: number } {
  let count = 0;
  const sub = (re: RegExp, label: string) => (s: string) =>
    s.replace(re, () => {
      count++;
      return `[${label}]`;
    });
  let out = text;
  out = sub(/\b[2-9]\d{3}[\s-]?\d{4}[\s-]?\d{4}\b/g, "AADHAAR")(out);
  out = sub(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "EMAIL")(out);
  out = out.replace(/(^|[^\d])((?:\+91[\s-]?)?[6-9]\d{9})(?!\d)/g, (_m, pre) => {
    count++;
    return `${pre}[PHONE]`;
  });
  out = sub(/\b(?:a\/c|account)\s*(?:no\.?|number)?\s*[:\-]?\s*\d{9,18}\b/gi, "BANK A/C")(out);
  // Stand-alone PAN (not inside a GSTIN).
  out = out.replace(/(^|[^0-9A-Z])([A-Z]{5}\d{4}[A-Z])(?![0-9A-Z])/g, (_m, pre) => {
    count++;
    return `${pre}[PAN]`;
  });
  return { text: out, count };
}
