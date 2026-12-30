"use client";
import { useCallback, useEffect, useState } from "react";
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type Settings } from "@/lib/storage/settings";

/** Settings synced across components/pages via localStorage + a custom event. */
export function useSettings() {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setSettings(loadSettings());
    setReady(true);
    const sync = () => setSettings(loadSettings());
    window.addEventListener("ec-settings", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("ec-settings", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const update = useCallback((patch: Partial<Settings>) => {
    const next = { ...loadSettings(), ...patch };
    saveSettings(next);
    setSettings(next);
  }, []);

  return { settings, update, ready };
}
