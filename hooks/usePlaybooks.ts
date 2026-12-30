"use client";
import { useCallback, useEffect, useState } from "react";
import { BUILT_IN_PLAYBOOKS } from "@/lib/playbooks/defaults";
import { db } from "@/lib/storage/db";
import type { Playbook } from "@/lib/types";

/** Built-in playbooks + the operator's custom ones from IndexedDB. */
export function usePlaybooks() {
  const [custom, setCustom] = useState<Playbook[]>([]);
  const [loaded, setLoaded] = useState(false);
  const refresh = useCallback(async () => {
    setCustom(await db.listPlaybooks());
    setLoaded(true);
  }, []);
  useEffect(() => {
    refresh();
  }, [refresh]);
  const all = [...BUILT_IN_PLAYBOOKS, ...custom.filter((c) => !BUILT_IN_PLAYBOOKS.some((b) => b.id === c.id))];
  return { playbooks: all, custom, refresh, loaded };
}
