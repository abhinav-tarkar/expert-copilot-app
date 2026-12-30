/** Operator settings & free API keys live in localStorage — they never touch our servers unless proxied. */
import type { ModelConfig, ProviderId, ProviderKeys } from "../types";
import { DEFAULT_MODELS, DEFAULT_ORDER } from "../llm/chain";

export interface Settings {
  keys: ProviderKeys;
  order: ProviderId[];
  models: ModelConfig;
  /** Offline Demo Mode: no API calls at all. */
  demoMode: boolean;
  /** "auto" = try /api/analyze proxy first, then call providers from the browser. */
  route: "auto" | "direct";
  /** Mask Aadhaar/PAN/phone/email/bank numbers before text is sent to an AI provider. */
  redact: boolean;
  operatorName: string;
  syncToken: string;
}

const KEY = "ec.settings.v1";

export const DEFAULT_SETTINGS: Settings = {
  keys: {},
  order: DEFAULT_ORDER,
  models: DEFAULT_MODELS,
  demoMode: false,
  route: "auto",
  redact: true,
  operatorName: "",
  syncToken: "",
};

export function loadSettings(): Settings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const s = JSON.parse(raw);
    return { ...DEFAULT_SETTINGS, ...s, models: { ...DEFAULT_MODELS, ...(s.models ?? {}) } };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(s: Settings) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(s));
    window.dispatchEvent(new Event("ec-settings"));
  } catch {
    /* storage full or blocked — settings stay in memory */
  }
}

export const hasAnyKey = (k: ProviderKeys) => !!(k.gemini || k.groq || k.openrouter);
