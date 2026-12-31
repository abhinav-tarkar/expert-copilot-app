"use client";
import { usePathname } from "next/navigation";
import NavLink, { SINGLE_PAGE, useView } from "./NavLink";
import { useEffect, useState } from "react";
import { BookOpen, ClipboardCheck, FlaskConical, KeyRound, Moon, ShieldCheck, Sun } from "lucide-react";
import KeyManagerModal from "./KeyManagerModal";
import { useSettings } from "@/hooks/useSettings";
import { hasAnyKey } from "@/lib/storage/settings";

export default function Header() {
  const routePath = usePathname();
  const view = useView();
  const path = SINGLE_PAGE ? (view === "playbooks" ? "/playbooks/" : "/") : routePath;
  const { settings, ready } = useSettings();
  const [open, setOpen] = useState(false);
  const [dark, setDark] = useState<boolean | null>(null);

  useEffect(() => {
    const h = () => setOpen(true);
    window.addEventListener("ec-open-keys", h);
    return () => window.removeEventListener("ec-open-keys", h);
  }, []);

  // The first paint is handled by a small script in layout.tsx; this only keeps the button in step.
  useEffect(() => {
    const t = document.documentElement.dataset.theme;
    setDark(t ? t === "dark" : matchMedia("(prefers-color-scheme: dark)").matches);
  }, []);
  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.dataset.theme = next ? "dark" : "light";
    try {
      localStorage.setItem("ec-theme", next ? "dark" : "light");
    } catch {
      // Private browsing: the choice lasts for this visit only.
    }
  };

  const keyed = settings.order.filter((p) => settings.keys[p]);
  const status = !ready
    ? null
    : settings.demoMode
      ? { cls: "bg-amber-100 text-amber-900", icon: <FlaskConical className="h-3.5 w-3.5" />, text: "Demo mode" }
      : hasAnyKey(settings.keys)
        ? { cls: "bg-emerald-100 text-emerald-900", icon: <ShieldCheck className="h-3.5 w-3.5" />, text: `AI: ${keyed.join(", then ")}` }
        : { cls: "bg-slate-200 text-slate-700", icon: <KeyRound className="h-3.5 w-3.5" />, text: "No key, so demo answers" };

  const link = (href: string, label: string, icon: React.ReactNode) => {
    const active = href === "/" ? path === "/" : path?.startsWith(href.replace(/\/$/, ""));
    return (
      <NavLink href={href} ariaLabel={label} className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium ${active ? "bg-ink-50 text-ink-900" : "text-slate-600 hover:bg-slate-100"}`}>
        {icon}
        <span className="hidden sm:inline">{label}</span>
      </NavLink>
    );
  };

  return (
    <header className="no-print sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-[1600px] items-center gap-3 px-3 py-2.5 sm:px-5">
        <NavLink href="/" className="flex items-center gap-2">
          <span className="grid h-9 w-9 place-items-center bg-ink-700" aria-hidden="true">
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none">
              <path d="M3 14h18v5H3z" fill="var(--color-marker)" />
              <path d="M6 12l4 4 8-10" stroke="var(--color-white)" strokeWidth="2.6" />
            </svg>
          </span>
          <span className="leading-tight">
            <span className="block text-sm font-bold text-slate-900">Expert Copilot</span>
            <span className="hidden text-xs text-slate-500 sm:block">Guided checks, signed off by you</span>
          </span>
        </NavLink>
        <nav className="ml-2 flex gap-1">
          {link("/", "Workspace", <ClipboardCheck className="h-4 w-4" />)}
          {link("/playbooks/", "Playbook Builder", <BookOpen className="h-4 w-4" />)}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <button
            onClick={toggleTheme}
            aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100"
          >
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          {status && (
            <button onClick={() => setOpen(true)} className={`hidden items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold md:inline-flex ${status.cls}`}>
              {status.icon}
              {status.text}
            </button>
          )}
          <button
            onClick={() => setOpen(true)}
            aria-label="Free API Keys"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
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
