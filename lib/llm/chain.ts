/**
 * Free-tier LLM fallback chain.
 *
 * Runtime-agnostic: uses only `fetch`, so the SAME code runs
 *   • inside the Cloudflare Pages Function  (functions/api/analyze.ts), and
 *   • directly in the browser (when /api/analyze isn't deployed, e.g. a pure static host).
 *
 * Order (configurable): Gemini free tier → GroqCloud free tier → OpenRouter `:free` models.
 * Within each provider several models are tried, so one model's quota running out
 * simply moves on to the next. Nothing here can ever create a bill: free keys from
 * Google AI Studio / Groq / OpenRouter have no card attached.
 */
import type { AnalyzeRequest, AnalyzeResponse, Attempt, ModelConfig, ProviderId, ProviderKeys } from "../types";
import { buildMessages } from "./prompt";
import { extractJson } from "./parse";

export const DEFAULT_ORDER: ProviderId[] = ["gemini", "groq", "openrouter"];

// Model ids current as of Dec 2026. All are editable in the app's "Free API Keys" modal.
export const DEFAULT_MODELS: ModelConfig = {
  gemini: ["gemini-3.5-flash", "gemini-2.5-flash", "gemini-2.5-flash-lite"],
  // Groq shut down llama-3.3-70b-versatile on 16 Aug 2026; gpt-oss-120b is its replacement.
  groq: ["openai/gpt-oss-120b", "openai/gpt-oss-20b"],
  // OpenRouter's free list rotates often — if all of these vanish the chain auto-discovers
  // whatever `:free` models currently exist.
  openrouter: ["meta-llama/llama-3.3-70b-instruct:free", "google/gemma-4-31b-it:free", "openai/gpt-oss-120b:free"],
};

export const KEY_LINKS: Record<ProviderId, { label: string; url: string; note: string }> = {
  gemini: {
    label: "Google AI Studio",
    url: "https://aistudio.google.com/apikey",
    note: "Free tier, no card. Note: free-tier prompts may be used by Google to improve products.",
  },
  groq: {
    label: "GroqCloud Console",
    url: "https://console.groq.com/keys",
    note: "Free tier, no card. ~1,000 requests/day per model.",
  },
  openrouter: {
    label: "OpenRouter",
    url: "https://openrouter.ai/settings/keys",
    note: "Free `:free` models, no card. 50 requests/day, 20/minute.",
  },
};

const TIMEOUT_MS = 45_000;
/** Whole-chain budget so a bad day across providers can't hang the operator for minutes. */
const CHAIN_BUDGET_MS = 110_000;

/** A bad/revoked key: skip the provider's other models (Gemini answers 400 "API key not valid", not 401). */
const isKeyError = (status: number, msg: string) =>
  status === 401 || ((status === 400 || status === 403) && /api[ _-]?key|unauthori[sz]ed|invalid.*key|key.*invalid/i.test(msg));

class ProviderError extends Error {
  constructor(
    message: string,
    public status?: number,
    /** true => stop trying other models of this provider (bad key, account-wide cap) */
    public skipProvider = false,
  ) {
    super(message);
  }
}

async function fetchWithTimeout(url: string, init: RequestInit, ms = TIMEOUT_MS): Promise<Response> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

async function readError(res: Response): Promise<string> {
  const txt = await res.text().catch(() => "");
  try {
    const j = JSON.parse(txt);
    return (j?.error?.message || j?.error || j?.message || txt).toString().slice(0, 300);
  } catch {
    return txt.slice(0, 300) || res.statusText;
  }
}

// ───────────────────────────── Providers ─────────────────────────────

async function callGemini(key: string, model: string, system: string, user: string): Promise<string> {
  const isGemini3 = /gemini-3/.test(model);
  const res = await fetchWithTimeout(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: {
          responseMimeType: "application/json",
          // Google recommends leaving temperature at the default for Gemini 3 models.
          ...(isGemini3 ? {} : { temperature: 0.1 }),
        },
      }),
    },
  );
  if (!res.ok) {
    const msg = await readError(res);
    throw new ProviderError(msg, res.status, isKeyError(res.status, msg));
  }
  const json: any = await res.json();
  const parts: any[] = json?.candidates?.[0]?.content?.parts ?? [];
  const text = parts
    .filter((p) => !p.thought && typeof p.text === "string")
    .map((p) => p.text)
    .join("");
  if (!text) throw new ProviderError(`Empty response (finishReason: ${json?.candidates?.[0]?.finishReason ?? "unknown"})`);
  return text;
}

async function callOpenAICompatible(
  provider: "groq" | "openrouter",
  key: string,
  model: string,
  system: string,
  user: string,
): Promise<string> {
  const url =
    provider === "groq"
      ? "https://api.groq.com/openai/v1/chat/completions"
      : "https://openrouter.ai/api/v1/chat/completions";
  const headers: Record<string, string> = { "Content-Type": "application/json", Authorization: `Bearer ${key}` };
  if (provider === "openrouter") {
    headers["HTTP-Referer"] = "https://github.com/expert-copilot";
    headers["X-Title"] = "Expert Copilot";
  }

  const send = (jsonMode: boolean) =>
    fetchWithTimeout(url, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model,
        temperature: 0.1,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
        ...(provider === "groq" && model.includes("gpt-oss") ? { reasoning_effort: "low" } : {}),
      }),
    });

  // Groq supports JSON mode; free OpenRouter models often don't, so we parse defensively instead.
  let res = await send(provider === "groq");
  if (res.status === 400 && provider === "groq") res = await send(false);

  if (!res.ok) {
    const msg = await readError(res);
    const accountWide = provider === "openrouter" && res.status === 429 && /per-day|daily|free-models/i.test(msg);
    throw new ProviderError(msg, res.status, isKeyError(res.status, msg) || accountWide);
  }
  const json: any = await res.json();
  if (json?.error) throw new ProviderError(String(json.error.message ?? json.error), json.error.code);
  const text: string = json?.choices?.[0]?.message?.content ?? "";
  if (!text) throw new ProviderError("Empty response");
  return text;
}

// OpenRouter's free roster changes frequently: discover live `:free` models as a last resort.
let discovered: { at: number; ids: string[] } | null = null;
async function discoverOpenRouterFree(exclude: string[]): Promise<string[]> {
  if (!discovered || Date.now() - discovered.at > 3_600_000) {
    try {
      const res = await fetchWithTimeout("https://openrouter.ai/api/v1/models", {}, 10_000);
      const json: any = await res.json();
      const ids: string[] = (json?.data ?? [])
        .filter((m: any) => typeof m.id === "string" && m.id.endsWith(":free") && (m.context_length ?? 0) >= 32_000)
        .sort((a: any, b: any) => (b.context_length ?? 0) - (a.context_length ?? 0))
        .map((m: any) => m.id);
      discovered = { at: Date.now(), ids };
    } catch {
      discovered = { at: Date.now(), ids: [] };
    }
  }
  return discovered.ids.filter((id) => !exclude.includes(id)).slice(0, 3);
}

export async function listOpenRouterFreeModels(): Promise<string[]> {
  discovered = null;
  return discoverOpenRouterFree([]);
}

// ───────────────────────────── Chain ─────────────────────────────

export async function runChain(
  req: AnalyzeRequest,
  keys: ProviderKeys,
  order: ProviderId[] = DEFAULT_ORDER,
  models: Partial<ModelConfig> = {},
): Promise<AnalyzeResponse> {
  const { system, user } = buildMessages(req);
  const attempts: Attempt[] = [];
  const started = Date.now();
  const usable = order.filter((p) => keys[p]);
  if (usable.length === 0) {
    return { ok: false, attempts, code: "NO_KEYS", error: "No API key available for any provider." };
  }

  for (const provider of usable) {
    const key = keys[provider]!;
    const list = (models[provider]?.length ? models[provider]! : DEFAULT_MODELS[provider]).filter(Boolean);
    let candidates = [...list];
    let discoveredOnce = false;

    for (let i = 0; i < candidates.length; i++) {
      if (Date.now() - started > CHAIN_BUDGET_MS) {
        return { ok: false, attempts, code: "ALL_FAILED", error: "Free providers are too slow right now. Try again in a minute, or use Demo Mode." };
      }
      const model = candidates[i];
      const t0 = Date.now();
      try {
        const text =
          provider === "gemini"
            ? await callGemini(key, model, system, user)
            : await callOpenAICompatible(provider, key, model, system, user);
        const data = extractJson(text);
        attempts.push({ provider, model, ok: true, ms: Date.now() - t0 });
        return { ok: true, data, provider, model, attempts };
      } catch (e: any) {
        const err = e as ProviderError;
        attempts.push({
          provider,
          model,
          ok: false,
          status: err.status,
          error: e?.name === "AbortError" ? "Timed out" : String(err.message ?? e).slice(0, 300),
          ms: Date.now() - t0,
        });
        if (err.skipProvider) break;
      }
      // Ran out of configured OpenRouter models? Try live-discovered free ones once.
      if (provider === "openrouter" && i === candidates.length - 1 && !discoveredOnce) {
        discoveredOnce = true;
        candidates = candidates.concat(await discoverOpenRouterFree(candidates));
      }
    }
  }
  return { ok: false, attempts, code: "ALL_FAILED", error: "Every free provider failed or is rate-limited. Try again in a minute, add another free key, or use Demo Mode." };
}

/** Validates an incoming request body (used by the server function). */
export function validateAnalyzeRequest(body: any): string | null {
  if (!body || typeof body !== "object") return "Body must be JSON";
  if (body.task !== "audit" && body.task !== "draft") return "task must be 'audit' or 'draft'";
  if (!body.playbook || typeof body.playbook.name !== "string") return "playbook missing";
  if (typeof body.documentText !== "string") return "documentText missing";
  if (body.documentText.length > 200_000) return "documentText too large";
  if (body.task === "audit" && (!Array.isArray(body.rules) || body.rules.length === 0)) return "rules missing";
  if (body.task === "draft" && !body.finding) return "finding missing";
  return null;
}
