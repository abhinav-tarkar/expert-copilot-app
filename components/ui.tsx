"use client";
import { AlertTriangle, CheckCircle2, X, XCircle } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import type { Severity, Status } from "@/lib/types";

export const btn = {
  primary:
    "inline-flex items-center justify-center gap-2 rounded-lg bg-ink-700 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-ink-900 disabled:opacity-50 disabled:cursor-not-allowed",
  secondary:
    "inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50",
  ghost: "inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-sm text-slate-600 hover:bg-slate-100",
  danger:
    "inline-flex items-center justify-center gap-2 rounded-lg border border-rose-200 bg-white px-3 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50",
};

export const input =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-ink-600 focus:ring-2 focus:ring-ink-100";

export const STATUS_STYLE: Record<Status, { cls: string; icon: ReactNode; label: string }> = {
  PASS: { cls: "bg-emerald-50 text-emerald-700 ring-emerald-200", icon: <CheckCircle2 className="h-3.5 w-3.5" />, label: "PASS" },
  WARNING: { cls: "bg-amber-50 text-amber-800 ring-amber-200", icon: <AlertTriangle className="h-3.5 w-3.5" />, label: "WARNING" },
  FAIL: { cls: "bg-rose-50 text-rose-700 ring-rose-200", icon: <XCircle className="h-3.5 w-3.5" />, label: "FAIL" },
};

export function StatusBadge({ status }: { status: Status }) {
  const s = STATUS_STYLE[status];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold tracking-wide ring-1 ${s.cls}`}>
      {s.icon}
      {s.label}
    </span>
  );
}

const SEV: Record<Severity, string> = {
  critical: "bg-slate-900 text-white",
  major: "bg-slate-200 text-slate-800",
  minor: "bg-slate-100 text-slate-500",
};
export function SeverityChip({ severity }: { severity: Severity }) {
  return <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${SEV[severity]}`}>{severity}</span>;
}

export function Modal({
  open,
  onClose,
  title,
  children,
  wide,
  footer,
  className = "",
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  wide?: boolean;
  footer?: ReactNode;
  className?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className={`print-root fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4 ${className}`} role="dialog" aria-modal="true">
      <div className={`print-area flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl ${wide ? "sm:max-w-4xl" : "sm:max-w-xl"}`}>
        <div className="no-print flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          <button onClick={onClose} className={btn.ghost} aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="print-area scroll-thin flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="no-print flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

/**
 * Comma-separated list input. Keeps the raw text while typing (so a trailing ", " isn't
 * eaten mid-word) and only splits into an array when the text changes meaningfully / on blur.
 */
export function ListInput({ value, onChange, className = "" }: { value: string[]; onChange: (v: string[]) => void; className?: string }) {
  const joined = value.join(", ");
  const [text, setText] = useState(joined);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setText(joined);
  }, [joined, focused]);
  const split = (t: string) => t.split(",").map((s) => s.trim()).filter(Boolean);
  return (
    <input
      className={`${input} ${className}`}
      value={text}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        onChange(split(text));
      }}
      onChange={(e) => {
        setText(e.target.value);
        onChange(split(e.target.value));
      }}
    />
  );
}

export const openKeyManager = () => window.dispatchEvent(new Event("ec-open-keys"));
