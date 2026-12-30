import { test } from "node:test";
import assert from "node:assert/strict";
import { runChain } from "../lib/llm/chain";
import { extractJson } from "../lib/llm/parse";

const req: any = { task: "audit", playbook: { name: "x", vertical: "y", systemContext: "z" }, rules: [{ id: "a", title: "t", severity: "major", instruction: "i" }], documentText: "hello" };
const ok = (content: string) => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });

function mockFetch(handler: (url: string, body: any) => Response) {
  const calls: string[] = [];
  (globalThis as any).fetch = async (url: string, init: any) => {
    const body = init?.body ? JSON.parse(init.body) : {};
    const label = url.includes("googleapis") ? "gemini:" + url.split("models/")[1].split(":")[0] : (url.includes("groq") ? "groq:" : "openrouter:") + body.model;
    calls.push(label);
    return handler(url, body);
  };
  return calls;
}

test("Falls back Gemini (429) → Groq (bad key) → OpenRouter", async () => {
  const calls = mockFetch((url, body) => {
    if (url.includes("googleapis")) return new Response(JSON.stringify({ error: { message: "Resource exhausted" } }), { status: 429 });
    if (url.includes("groq")) return new Response(JSON.stringify({ error: { message: "Invalid API Key" } }), { status: 401 });
    return ok('```json\n{"summary":"ok","results":[]}\n```');
  });
  const r = await runChain(req, { gemini: "g", groq: "q", openrouter: "o" });
  assert.equal(r.ok, true);
  assert.equal(r.provider, "openrouter");
  // all 3 Gemini models tried (per-model quotas), only 1 Groq model (bad key skips the provider)
  assert.equal(calls.filter((c) => c.startsWith("gemini")).length, 3);
  assert.equal(calls.filter((c) => c.startsWith("groq")).length, 1);
});

test("Gemini 'API key not valid' (HTTP 400) skips the remaining Gemini models", async () => {
  const calls = mockFetch((url) =>
    url.includes("googleapis")
      ? new Response(JSON.stringify({ error: { message: "API key not valid. Please pass a valid API key." } }), { status: 400 })
      : ok('{"summary":"ok","results":[]}'),
  );
  const r = await runChain(req, { gemini: "bad", groq: "q" });
  assert.equal(r.ok, true);
  assert.equal(calls.filter((c) => c.startsWith("gemini")).length, 1);
});

test("No keys → NO_KEYS without any network call", async () => {
  const calls = mockFetch(() => ok("{}"));
  const r = await runChain(req, {});
  assert.equal(r.code, "NO_KEYS");
  assert.equal(calls.length, 0);
});

test("JSON extraction copes with fences, chatter and trailing commas", () => {
  assert.deepEqual(extractJson('Sure! ```json\n{"a":1,}\n```'), { a: 1 });
  assert.deepEqual(extractJson('<think>hmm</think>{"b":[1,2,]}'), { b: [1, 2] });
  assert.throws(() => extractJson("no json here"));
});
