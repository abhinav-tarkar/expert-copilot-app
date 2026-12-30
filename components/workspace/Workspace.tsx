"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import IntakePanel from "./IntakePanel";
import ChecklistPanel from "./ChecklistPanel";
import SignoffPanel from "./SignoffPanel";
import DraftModal from "./DraftModal";
import ReportModal from "./ReportModal";
import { useSettings } from "@/hooks/useSettings";
import { usePlaybooks } from "@/hooks/usePlaybooks";
import { draftFix, runAudit } from "@/lib/analyze-client";
import { SAMPLE_DOCS } from "@/lib/playbooks/defaults";
import { db } from "@/lib/storage/db";
import type { AuditResult, AuditSession, DraftEmail, Signoff } from "@/lib/types";

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
const LAST_PB = "ec.lastPlaybook";
const SAMPLE_CLIENTS: Record<string, string> = {
  "gst-invoice-audit": "Sharma Precision Components Pvt Ltd",
  "rental-red-flags": "Ms. Priya Nair",
  "insurance-claim-verification": "Mr. Ramesh Iyer",
};

export default function Workspace() {
  const { settings, update } = useSettings();
  const { playbooks, loaded: customLoaded } = usePlaybooks();

  const [playbookId, setPlaybookId] = useState("gst-invoice-audit");
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState<string>();
  const [clientName, setClientName] = useState("");
  const [result, setResult] = useState<AuditResult>();
  const [notice, setNotice] = useState<string>();
  const [signoffs, setSignoffs] = useState<Record<string, Signoff>>({});
  const [running, setRunning] = useState(false);
  const [highlight, setHighlight] = useState<number>();
  const [sessionId, setSessionId] = useState(uid);
  const [history, setHistory] = useState<AuditSession[]>([]);
  const [reportOpen, setReportOpen] = useState(false);
  const [draft, setDraft] = useState<{ ruleId: string; loading: boolean; email?: DraftEmail & { via: string } }>();
  const createdAt = useRef(new Date().toISOString());

  const playbook = playbooks.find((p) => p.id === playbookId) ?? playbooks[0];

  useEffect(() => {
    try {
      const last = localStorage.getItem(LAST_PB);
      if (last) setPlaybookId(last);
    } catch {
      /* storage blocked — use the default playbook */
    }
    db.listAudits().then(setHistory);
  }, []);

  // A remembered playbook that was deleted: snap the picker back to a real one once custom playbooks have loaded.
  useEffect(() => {
    if (customLoaded && !playbooks.some((p) => p.id === playbookId)) setPlaybookId(playbooks[0].id);
  }, [customLoaded, playbooks, playbookId]);

  // Autosave the session to IndexedDB once there's a result (debounced). A pending save is
  // flushed immediately when a new session starts, so a quick switch never loses an audit.
  const pendingSave = useRef<{ timer: ReturnType<typeof setTimeout>; run: () => Promise<void> } | null>(null);
  const flushSave = useCallback(() => {
    const p = pendingSave.current;
    if (!p) return;
    clearTimeout(p.timer);
    pendingSave.current = null;
    void p.run();
  }, []);
  useEffect(() => {
    if (!result) return;
    const run = async () => {
      const s: AuditSession = {
        id: sessionId,
        title: playbook?.name ?? "Audit",
        playbookId,
        documentText: text,
        fileName,
        clientName,
        operatorName: settings.operatorName,
        result,
        signoffs,
        createdAt: createdAt.current,
        updatedAt: new Date().toISOString(),
      };
      await db.saveAudit(s).catch(() => {});
      setHistory(await db.listAudits());
    };
    if (pendingSave.current) clearTimeout(pendingSave.current.timer);
    const timer = setTimeout(() => {
      pendingSave.current = null;
      void run();
    }, 600);
    pendingSave.current = { timer, run };
  }, [result, signoffs, clientName, settings.operatorName, sessionId, playbookId, text, fileName, playbook?.name]);

  const newSession = () => {
    flushSave();
    setSessionId(uid());
    createdAt.current = new Date().toISOString();
    setResult(undefined);
    setNotice(undefined);
    setSignoffs({});
    setHighlight(undefined);
  };

  const onPlaybook = (id: string) => {
    setPlaybookId(id);
    try {
      localStorage.setItem(LAST_PB, id);
    } catch {
      /* ignore */
    }
    newSession();
  };

  const onText = (t: string, f?: string) => {
    setText(t);
    setFileName(f);
  };

  const auditedText = useRef("");
  const run = async () => {
    if (!playbook || !text.trim()) return;
    if (result && auditedText.current === text) {
      // Re-running the same document: update its saved audit instead of creating a duplicate.
      setResult(undefined);
      setNotice(undefined);
      setSignoffs({});
      setHighlight(undefined);
    } else newSession();
    auditedText.current = text;
    setRunning(true);
    try {
      const out = await runAudit(playbook, text, settings);
      setResult(out.result);
      setNotice(out.notice);
    } catch (e: any) {
      setNotice(`Audit failed: ${e.message}`);
    } finally {
      setRunning(false);
    }
  };

  const onSignoff = useCallback((ruleId: string, patch: Partial<Signoff>) => {
    setSignoffs((s) => ({ ...s, [ruleId]: { ...(s[ruleId] ?? { verified: false, note: "" }), ...patch } }));
  }, []);

  const verifyAllPass = () => {
    if (!result) return;
    setSignoffs((s) => {
      const n = { ...s };
      for (const r of result.results) if ((n[r.ruleId]?.override ?? r.status) === "PASS") n[r.ruleId] = { ...(n[r.ruleId] ?? { note: "", verified: false }), verified: true };
      return n;
    });
  };

  const openDraft = async (ruleId: string) => {
    if (!playbook || !result) return;
    const rule = playbook.rules.find((r) => r.id === ruleId);
    const res = result.results.find((r) => r.ruleId === ruleId);
    if (!rule || !res) return;
    setDraft({ ruleId, loading: true });
    const email = await draftFix(playbook, rule, res, text, clientName, settings);
    setDraft((d) => (d?.ruleId === ruleId ? { ruleId, loading: false, email } : d));
  };

  const openHistory = (a: AuditSession) => {
    flushSave();
    setPlaybookId(a.playbookId);
    setSessionId(a.id);
    createdAt.current = a.createdAt;
    setText(a.documentText);
    setFileName(a.fileName);
    setClientName(a.clientName);
    setResult(a.result);
    setSignoffs(a.signoffs);
    auditedText.current = a.documentText;
    setNotice(undefined);
  };

  const draftRule = playbook?.rules.find((r) => r.id === draft?.ruleId);
  const closeReport = useCallback(() => setReportOpen(false), []);

  return (
    <main className="mx-auto grid max-w-[1600px] gap-4 px-3 py-4 sm:px-5 lg:grid-cols-[minmax(300px,1fr)_minmax(0,1.45fr)_320px]">
      <IntakePanel
        playbooks={playbooks}
        playbookId={playbookId}
        onPlaybook={onPlaybook}
        text={text}
        onText={onText}
        fileName={fileName}
        clientName={clientName}
        onClientName={setClientName}
        highlightLine={highlight}
        hasSample={!!SAMPLE_DOCS[playbookId]}
        onLoadSample={() => {
          onText(SAMPLE_DOCS[playbookId], `sample-${playbookId}.txt`);
          setClientName(SAMPLE_CLIENTS[playbookId] ?? "Sample client");
          newSession();
        }}
        onRun={run}
        running={running}
        history={history}
        onOpenHistory={openHistory}
        onDeleteHistory={async (id) => {
          await db.deleteAudit(id);
          setHistory(await db.listAudits());
        }}
      />

      <ChecklistPanel
        playbook={playbook}
        result={result}
        notice={notice}
        running={running}
        signoffs={signoffs}
        onCite={(line) => {
          setHighlight(undefined);
          requestAnimationFrame(() => setHighlight(line));
        }}
        onDraft={openDraft}
      />

      <SignoffPanel
        playbook={playbook}
        result={result}
        signoffs={signoffs}
        onSignoff={onSignoff}
        onVerifyAllPass={verifyAllPass}
        operatorName={settings.operatorName}
        onOperatorName={(v) => update({ operatorName: v })}
        onExport={() => setReportOpen(true)}
      />

      <DraftModal
        open={!!draft}
        onClose={() => setDraft(undefined)}
        loading={!!draft?.loading}
        draft={draft?.email}
        onChange={(email) => setDraft((d) => (d ? { ...d, email } : d))}
        onRegenerate={() => draft && openDraft(draft.ruleId)}
        ruleTitle={draftRule?.title}
      />

      {playbook && result && (
        <ReportModal
          open={reportOpen}
          onClose={closeReport}
          playbook={playbook}
          result={result}
          signoffs={signoffs}
          clientName={clientName}
          operatorName={settings.operatorName}
          fileName={fileName}
        />
      )}
    </main>
  );
}
