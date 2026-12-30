import type { Metadata, Viewport } from "next";
import "./globals.css";
import Header from "@/components/Header";

export const metadata: Metadata = {
  title: "Expert Copilot — The $15/hr Expert",
  description:
    "AI-guided, step-by-step compliance checks (GST invoices, MSME terms, rental agreements, insurance claims) for non-specialist operators. Free to run.",
  icons: { icon: `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/favicon.svg` },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#2f3a9e" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen font-sans antialiased">
        <Header />
        {children}
        <footer className="no-print mx-auto max-w-[1600px] px-5 py-6 text-center text-xs text-slate-400">
          Expert Copilot is a checklist assistant, not legal or tax advice. A qualified professional should review final filings.
        </footer>
      </body>
    </html>
  );
}
