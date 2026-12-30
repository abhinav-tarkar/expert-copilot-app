"use client";
/**
 * Link that works in both builds:
 *  • normal build  → Next.js <Link> between real routes (/ and /playbooks/)
 *  • NEXT_PUBLIC_SINGLE_PAGE=1 → one-page build with #workspace / #playbooks hash views
 *    (used for the hosted preview, where only a single HTML page is served).
 */
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";

export const SINGLE_PAGE = process.env.NEXT_PUBLIC_SINGLE_PAGE === "1";

export const toHash = (href: string) => (href.startsWith("/playbooks") ? "#playbooks" : href === "/" ? "#workspace" : href);

export function useView(): "workspace" | "playbooks" {
  const [v, setV] = useState<"workspace" | "playbooks">("workspace");
  useEffect(() => {
    const read = () => setV(location.hash === "#playbooks" ? "playbooks" : "workspace");
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  return v;
}

export default function NavLink({ href, className, ariaLabel, children }: { href: string; className?: string; ariaLabel?: string; children: ReactNode }) {
  if (SINGLE_PAGE)
    return (
      <a href={toHash(href)} className={className} aria-label={ariaLabel}>
        {children}
      </a>
    );
  return (
    <Link href={href} className={className} aria-label={ariaLabel}>
      {children}
    </Link>
  );
}
