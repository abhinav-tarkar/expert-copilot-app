# Expert Copilot — the "$15-an-hour expert"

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
1. Open the live app and tap **Load sample → Run guided audit** (works offline in Demo Mode).
2. For real AI checks, tap **🔑 Free API Keys** and add a free key from Google AI Studio, Groq or OpenRouter. Keys stay in your browser; documents go straight from your browser to the AI provider you choose.

## About this repository
This repository contains only the **compiled website** that GitHub Pages serves. The source code is private.

© 2026 abhinavspambox. All rights reserved. This tool is a checklist assistant, not legal or tax advice.
