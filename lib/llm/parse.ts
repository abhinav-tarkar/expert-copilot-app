/** Robustly pull a JSON object out of a model reply (free models sometimes add fences or chatter). */
export function extractJson(text: string): unknown {
  if (!text) throw new Error("Empty model response");
  const cleaned = text
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/```(?:json)?/gi, "")
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    /* fall through */
  }
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start >= 0 && end > start) {
    const slice = cleaned.slice(start, end + 1);
    try {
      return JSON.parse(slice);
    } catch {
      // Last resort: remove trailing commas.
      return JSON.parse(slice.replace(/,\s*([}\]])/g, "$1"));
    }
  }
  throw new Error("Model did not return JSON");
}
