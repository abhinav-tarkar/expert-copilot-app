"use client";
import { useState } from "react";
import { Check, Copy, Loader2, Mail, RotateCcw } from "lucide-react";
import { Modal, btn, input } from "../ui";
import type { DraftEmail } from "@/lib/types";

interface Props {
  open: boolean;
  onClose: () => void;
  loading: boolean;
  draft?: DraftEmail & { via: string };
  onChange: (d: DraftEmail & { via: string }) => void;
  onRegenerate: () => void;
  ruleTitle?: string;
}

export default function DraftModal({ open, onClose, loading, draft, onChange, onRegenerate, ruleTitle }: Props) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    if (!draft) return;
    await navigator.clipboard.writeText(`Subject: ${draft.subject}\n\n${draft.body}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Client email · ${ruleTitle ?? ""}`}
      footer={
        <>
          <button className={btn.ghost} onClick={onRegenerate} disabled={loading}>
            <RotateCcw className="h-4 w-4" /> Regenerate
          </button>
          <button className={btn.secondary} onClick={copy} disabled={!draft}>
            {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />} {copied ? "Copied" : "Copy"}
          </button>
          <a
            className={`${btn.primary} ${!draft ? "pointer-events-none opacity-50" : ""}`}
            href={draft ? `mailto:?subject=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(draft.body)}` : undefined}
          >
            <Mail className="h-4 w-4" /> Open in email app
          </a>
        </>
      }
    >
      {loading || !draft ? (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Drafting a polite, specific fix request…
        </div>
      ) : (
        <div className="space-y-3">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600">Subject</span>
            <input className={input} value={draft.subject} onChange={(e) => onChange({ ...draft, subject: e.target.value })} />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600">Body (edit freely before sending)</span>
            <textarea className={`${input} min-h-[280px] leading-relaxed`} value={draft.body} onChange={(e) => onChange({ ...draft, body: e.target.value })} />
          </label>
          <p className="text-[11px] text-slate-400">Drafted by: {draft.via}. Always read before sending.</p>
        </div>
      )}
    </Modal>
  );
}
