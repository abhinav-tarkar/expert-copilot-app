import type { Metadata, Viewport } from "next";
import "./globals.css";
import Header from "@/components/Header";

const url = "https://abhinav-tarkar.github.io/expert-copilot-app/";

export const metadata: Metadata = {
  title: "Expert Copilot: guided checks for invoices, rent and claims",
  description:
    "AI-guided, step-by-step compliance checks (GST invoices, MSME terms, rental agreements, insurance claims) for non-specialist operators. Free to run.",
  alternates: { canonical: url },
  openGraph: { type: "website", url, title: "Expert Copilot", description: "Guided checks for GST invoices, rent agreements and insurance claims, with human sign-off.", images: [{ url: "https://abhinav-tarkar.github.io/docs/og/expert-copilot.jpg", width: 1200, height: 630, alt: "Expert Copilot workspace: document, findings and sign-off" }] },
  twitter: { card: "summary_large_image" },
  icons: { icon: `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/favicon.svg` },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#2f535b" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{const t=localStorage.getItem("ec-theme");if(t)document.documentElement.dataset.theme=t}catch(e){}`,
          }}
        />
      </head>
      <body className="min-h-screen font-sans antialiased">
        <Header />
        {children}
        <footer className="no-print mx-auto max-w-[1600px] px-5 py-6 text-center text-xs text-slate-500">
          Expert Copilot is a checklist assistant, not legal or tax advice. A qualified professional should review final filings.
        </footer>
      </body>
    </html>
  );
}
