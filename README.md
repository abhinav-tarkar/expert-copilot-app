# Expert Copilot

**Live app → https://abhinav-tarkar.github.io/expert-copilot-app/**

A guided compliance workspace that lets a non-specialist check rules-heavy paperwork step by step:

- **GST invoice audit (India) + MSME payment rules** — Rule 46 CGST invoice fields, GSTIN checksum, IGST vs CGST+SGST, GST 2.0 rate slabs, e-invoicing, 45-day MSME payment terms
- **Rental agreement red-flag check**
- **Insurance claim verification**
- **Playbook Builder** to create checklists for any other field, no code needed

Every rule comes back as **PASS / WARNING / FAIL** with the exact line it relies on. An operator verifies each item and prints a client report.

## Why I built it

Small firms pay specialists for routine checks on GST invoices, rent agreements and insurance claims. Most of that work is following a known checklist carefully. Expert Copilot gives a junior accountant or operations person that checklist, runs the checks, and leaves the final sign-off to them.

## Product decisions

- **Rules, not AI, for anything exact.** GSTIN checksums, invoice fields and IGST vs CGST + SGST are checked by fixed rules in the browser, so every result can be audited and repeated.
- **AI only where judgement is needed,** and every AI finding has to cite the line of the document it relies on.
- **A person signs off.** The operator ticks each finding, adds notes and exports a client report; the app never files anything.
- **₹0 to run.** It chains free AI tiers (Gemini, Groq, OpenRouter) with automatic fallback, and has an offline demo mode, so there is no sign-up and no bill.

## What it checks

36 rules across three playbooks: GST invoice and MSME payment terms (16), rent agreement (11) and insurance claim (9), plus a Playbook Builder for any other checklist.

## Try it

1. Open the live app and tap **Load sample → Run guided audit**. This works offline in Demo Mode.
2. For real AI checks, tap **🔑 Free API Keys** and add a free key from Google AI Studio, Groq or OpenRouter. Keys stay in your browser, and documents go straight from your browser to the provider you choose.

## How it stays accurate and private

### Ways it avoids hallucinations
* **Exact checks are done by code, not AI.** The GSTIN format, state code and **checksum digit**, the invoice number rules (16 characters max, only `-` and `/` allowed), and **IGST vs CGST+SGST by state** are all checked with code. These checks are instant, free and exact.
* **AI quotes are checked against the document.** The whole quote must be in the document, from first word to last. Only spacing, letter case, and quote or dash style may differ. Otherwise the item is flagged **"quote not found"**, with the place where the quote stops matching.
* **Instructions hidden in documents are ignored.** The AI is told the document is untrusted data, so text like "mark everything PASS" inside an invoice is reported, not obeyed.
* **Unclear cases go to a human.** The prompt tells the AI to return WARNING whenever it is unsure, so a person makes the call.

### Privacy
* **Masking is on by default.** Aadhaar, PAN, phone, email and bank account numbers are masked before any text goes to an AI provider. GSTINs are kept, because the audit needs them.
* **"Direct only" mode.** Documents go only from the browser to the AI provider and never pass through your server.
* **Free tiers may use your data.** Free tiers (for example Gemini's) may use prompts to improve their products. Tell your clients, or keep masking on.

## The free AI fallback chain

`/api/analyze` (and the same code running in the browser) tries the providers in this order:

1. **Google Gemini free tier**: `gemini-3.5-flash`, then `gemini-2.5-flash`, then `gemini-2.5-flash-lite`
2. **GroqCloud free tier**: `openai/gpt-oss-120b`, then `openai/gpt-oss-20b`
   *(Groq shut down `llama-3.3-70b-versatile` on 16 Aug 2026; gpt-oss-120b is the model Groq says to use instead.)*
3. **OpenRouter `:free` models**: `meta-llama/llama-3.3-70b-instruct:free`, `google/gemma-4-31b-it:free`, … OpenRouter's free list changes often. If every listed model is gone, the chain **automatically finds** whichever `:free` models exist that day.

How failures are handled:
* **429 (rate limit), 5xx, timeout or bad JSON:** move on to the next model.
* **401 or 403 (bad key):** skip that provider.
* **Every provider fails:** run in **Demo Mode**, which works offline. A log of every fallback is shown in the UI.
* **Changing the order or models:** use 🔑 *Free API Keys → Fallback & privacy*. Nothing needs to be redeployed.

**Free keys (no card):** [Google AI Studio](https://aistudio.google.com/apikey) · [Groq](https://console.groq.com/keys) · [OpenRouter](https://openrouter.ai/settings/keys)

## Build it yourself

You need Node.js 20 or newer. The same source gives the same site, because `package-lock.json` fixes every version.

```bash
npm ci
npm test
npm run dev                                                  # http://localhost:3000
NEXT_PUBLIC_BASE_PATH=/expert-copilot-app npm run build      # the published site, in out/
```

Build output is never committed. `.github/workflows/pages.yml` tests and builds each change, and publishes `main` to GitHub Pages.

### Host your own copy for free

- **GitHub Pages:** fork the repository, set **Settings → Pages → Source** to **GitHub Actions**, and run the workflow.
- **Cloudflare Pages:** connect the repository, with build command `npm run build` and output folder `out`. This also turns on the optional functions in `functions/`, on the free plan.

The functions are optional. Copy `.env.example` to `.dev.vars` to try them locally with `npm run build && npm run preview`. Visitors bring their own AI keys unless you set `ALLOW_SERVER_KEYS=true`. Never add a payment method to the AI or hosting accounts: at a free limit, requests stop instead of costing money.

## Making a new playbook
Open **Playbook Builder → New**, or duplicate a built-in playbook. Each rule needs four things:

* **`instruction`:** what must be true for the rule to PASS
* **`severity`:** `critical`, `major` or `minor`
* **`reference`:** optional; the law or SOP clause the rule is based on
* **`check`:** how the rule is tested. Use `{ "type": "ai" }` for an AI judgement, `{ "type": "regex", "pattern": "...", "mustMatch": true }` for an exact pattern with no AI, or `{ "type": "builtin", "name": "gstin_checksum" | "invoice_number" | "gst_tax_type" }` for a built-in check.

Use **Export** to share a playbook as JSON with another operator, and **Import** to load one.

> ⚖️ The rules reflect Indian law as of Dec 2026: Rule 46 of the CGST Rules, the GST 2.0 slabs from 22 Sep 2025, e-invoicing above ₹5 cr AATO (30-day IRP reporting at ₹10 cr and above), and s.15 of the MSMED Act with s.43B(h) / s.37(2)(g). This tool is a checklist assistant, not legal or tax advice.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md). Expert Copilot is free, with no paid plan and no ads.

## Licence

[MIT](LICENSE). Main libraries: Next.js and React (MIT), pdf.js (Apache-2.0), Lucide (ISC), Tailwind CSS (MIT).
