// Shared types — used by the browser app AND the Cloudflare Pages Functions.

export type Status = "PASS" | "WARNING" | "FAIL";
export type Severity = "critical" | "major" | "minor";
export type ProviderId = "gemini" | "groq" | "openrouter";

export type BuiltinCheck = "gstin_checksum" | "invoice_number" | "gst_tax_type";

export type RuleCheck =
  | { type: "ai" }
  | {
      type: "regex";
      pattern: string;
      flags?: string;
      /** true = the pattern MUST appear (missing => fail); false = it must NOT appear */
      mustMatch: boolean;
      failStatus?: Exclude<Status, "PASS">;
    }
  | { type: "builtin"; name: BuiltinCheck };

export interface Rule {
  id: string;
  title: string;
  severity: Severity;
  /** What the checker must verify (sent to the AI for "ai" rules). */
  instruction: string;
  /** Plain-English coaching for a junior operator. */
  guidance?: string;
  /** Legal/SOP reference, e.g. "Rule 46(b), CGST Rules 2017". */
  reference?: string;
  /** Used by Demo Mode and to pre-highlight evidence. */
  keywords?: string[];
  check?: RuleCheck;
}

export interface Playbook {
  id: string;
  name: string;
  vertical: string;
  version: string;
  description: string;
  /** Domain context injected into the AI system prompt. */
  systemContext: string;
  /** Who fixes things — used when drafting the client email. */
  emailSignature?: string;
  rules: Rule[];
  builtIn?: boolean;
  updatedAt?: string;
}

export interface RuleResult {
  ruleId: string;
  status: Status;
  /** Verbatim quote from the document (or "" if nothing relevant exists). */
  citation: string;
  /** 1-based line number of the citation, if known. */
  line?: number;
  explanation: string;
  suggestedFix?: string;
  /** "engine" = deterministic local check, "ai" = LLM, "demo" = offline mock */
  source: "engine" | "ai" | "demo";
  /** Is the AI's whole citation in the document? */
  citationVerified?: boolean;
  /** "normalized" = the same words; only spacing, letter case, or quote and dash style differ. */
  citationMatch?: "exact" | "normalized" | "none";
  /** Why the citation could not be verified, in plain words. */
  citationMismatch?: string;
}

export interface AuditResult {
  summary: string;
  documentType?: string;
  results: RuleResult[];
  provider?: string;
  model?: string;
  attempts?: Attempt[];
  ranAt: string;
}

export interface Attempt {
  provider: ProviderId;
  model: string;
  ok: boolean;
  status?: number;
  error?: string;
  ms: number;
}

export interface ProviderKeys {
  gemini?: string;
  groq?: string;
  openrouter?: string;
}

export interface ModelConfig {
  gemini: string[];
  groq: string[];
  openrouter: string[];
}

/** Body of POST /api/analyze */
export interface AnalyzeRequest {
  task: "audit" | "draft";
  playbook: Pick<Playbook, "name" | "vertical" | "systemContext" | "emailSignature">;
  /** Only the AI-evaluated rules (deterministic ones run in the browser). */
  rules: Pick<Rule, "id" | "title" | "severity" | "instruction" | "reference">[];
  /** Document text (already redacted if the operator enabled redaction). */
  documentText: string;
  /** For task = "draft": the finding to turn into a client email. */
  finding?: { ruleTitle: string; status: Status; explanation: string; citation: string; suggestedFix?: string };
  clientName?: string;
  keys?: ProviderKeys;
  order?: ProviderId[];
  models?: Partial<ModelConfig>;
}

export interface AnalyzeResponse {
  ok: boolean;
  /** Parsed JSON produced by the model. */
  data?: unknown;
  provider?: ProviderId;
  model?: string;
  attempts: Attempt[];
  error?: string;
  code?: "NO_KEYS" | "ALL_FAILED" | "BAD_REQUEST";
}

export interface DraftEmail {
  subject: string;
  body: string;
}

export interface Signoff {
  verified: boolean;
  note: string;
  /** Operator may override the AI status after checking. */
  override?: Status;
}

export interface AuditSession {
  id: string;
  title: string;
  playbookId: string;
  documentText: string;
  fileName?: string;
  clientName: string;
  operatorName: string;
  result?: AuditResult;
  signoffs: Record<string, Signoff>;
  createdAt: string;
  updatedAt: string;
}
