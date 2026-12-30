"use client";
import { usePathname } from "next/navigation";
import NavLink, { SINGLE_PAGE, useView } from "./NavLink";
import { useEffect, useState } from "react";
import { BookOpen, ClipboardCheck, FlaskConical, KeyRound, ShieldCheck } from "lucide-react";
import KeyManagerModal from "./KeyManagerModal";
import { useSettings } from "@/hooks/useSettings";
import { hasAnyKey } from "@/lib/storage/settings";

export default function Header() {
  const routePath = usePathname();
  const view = useView();
  const path = SINGLE_PAGE ? (view === "playbooks" ? "/playbooks/" : "/") : routePath;
  const { settings, ready } = useSettings();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const h = () => setOpen(true);
    window.addEventListener("ec-open-keys", h);
    return () => window.removeEventListener("ec-open-keys", h);
  }, []);

  const keyed = settings.order.filter((p) => settings.keys[p]);
  const status = !ready
    ? null
    : settings.demoMode
      ? { cls: "bg-amber-100 text-amber-900", icon: <FlaskConical className="h-3.5 w-3.5" />, text: "Demo Mode" }
      : hasAnyKey(settings.keys)
        ? { cls: "bg-emerald-100 text-emerald-900", icon: <ShieldCheck className="h-3.5 w-3.5" />, text: `AI: ${keyed.join(" → ")}` }
        : { cls: "bg-slate-200 text-slate-700", icon: <KeyRound className="h-3.5 w-3.5" />, text: "No key · demo fallback" };

  const link = (href: string, label: string, icon: React.ReactNode) => {
    const active = href === "/" ? path === "/" : path?.startsWith(href.replace(/\/$/, ""));
    return (
      <NavLink href={href} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium ${active ? "bg-ink-50 text-ink-900" : "text-slate-600 hover:bg-slate-100"}`}>
        {icon}
        <span className="hidden sm:inline">{label}</span>
      </NavLink>
    );
  };

  return (
    <header className="no-print sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-[1600px] items-center gap-3 px-3 py-2.5 sm:px-5">
        <NavLink href="/" className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-ink-700 text-sm font-black text-white">$15</span>
          <span className="leading-tight">
            <span className="block text-sm font-bold text-slate-900">Expert Copilot</span>
            <span className="hidden text-[11px] text-slate-500 sm:block">Guided compliance for non-specialists</span>
          </span>
        </NavLink>
        <nav className="ml-2 flex gap-1">
          {link("/", "Workspace", <ClipboardCheck className="h-4 w-4" />)}
          {link("/playbooks/", "Playbook Builder", <BookOpen className="h-4 w-4" />)}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          {status && (
            <button onClick={() => setOpen(true)} className={`hidden items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold md:inline-flex ${status.cls}`}>
              {status.icon}
              {status.text}
            </button>
          )}
          <button
            onClick={() => setOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <KeyRound className="h-4 w-4 text-ink-700" />
            <span className="hidden sm:inline">Free API Keys</span>
          </button>
        </div>
      </div>
      <KeyManagerModal open={open} onClose={() => setOpen(false)} />
    </header>
  );
}
