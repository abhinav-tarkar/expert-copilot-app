/**
 * POST /api/analyze  — free-tier LLM proxy with automatic provider fallback.
 * GET  /api/analyze  — health check: which server-side keys are configured.
 *
 * Runs as a Cloudflare Pages Function (free plan: 100,000 requests/day; time spent
 * waiting on the LLM does not count toward the 10 ms CPU limit).
 * Keys come from the request (Bring-Your-Own-Free-Key) first, then from env secrets.
 * Keys are never logged or stored.
 */
import { runChain, validateAnalyzeRequest } from "../../lib/llm/chain";
import type { AnalyzeRequest, ProviderKeys } from "../../lib/types";

interface Env {
  GEMINI_API_KEY?: string;
  GROQ_API_KEY?: string;
  OPENROUTER_API_KEY?: string;
  ALLOW_SERVER_KEYS?: string;
}

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

/**
 * Server keys are only spent on requests from this site's own pages, so other sites
 * can't use this deployment as a free proxy that burns your quota.
 * (Requests carrying the visitor's own key are always allowed.)
 */
function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("Origin");
  if (!origin) return true; // same-origin GETs and non-browser tools
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

function serverKeys(env: Env): ProviderKeys {
  // Visitors bring their own free key unless the owner opts in to sharing theirs.
  if (env.ALLOW_SERVER_KEYS !== "true") return {};
  return { gemini: env.GEMINI_API_KEY, groq: env.GROQ_API_KEY, openrouter: env.OPENROUTER_API_KEY };
}

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  const k = serverKeys(env);
  return json({ ok: true, serverKeys: { gemini: !!k.gemini, groq: !!k.groq, openrouter: !!k.openrouter } });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  let body: AnalyzeRequest;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, attempts: [], code: "BAD_REQUEST", error: "Invalid JSON" }, 400);
  }
  const invalid = validateAnalyzeRequest(body);
  if (invalid) return json({ ok: false, attempts: [], code: "BAD_REQUEST", error: invalid }, 400);

  const srv = sameOrigin(request) ? serverKeys(env) : {};
  const user = body.keys ?? {};
  const keys: ProviderKeys = {
    gemini: user.gemini?.trim() || srv.gemini,
    groq: user.groq?.trim() || srv.groq,
    openrouter: user.openrouter?.trim() || srv.openrouter,
  };

  const result = await runChain(body, keys, body.order, body.models);
  return json(result, result.ok ? 200 : result.code === "NO_KEYS" ? 400 : 502);
};
