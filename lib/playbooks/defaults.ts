import type { Playbook } from "../types";

/**
 * Built-in playbooks. These are plain JSON-shaped objects — the Playbook Builder
 * (/playbooks) lets operators duplicate and edit them, or create new verticals,
 * without touching code. Rules reflect Indian law as of Dec 2026; always confirm
 * against current notifications before relying on them.
 */

export const GST_PLAYBOOK: Playbook = {
  id: "gst-invoice-audit",
  name: "GST Invoice Audit (India) + MSME",
  vertical: "Indian GST & MSME compliance",
  version: "2026.12",
  builtIn: true,
  description:
    "Checks a B2B tax invoice against Rule 46 of the CGST Rules 2017, GST 2.0 rate slabs (from 22 Sep 2025), e-invoicing and MSME payment-term rules.",
  systemContext:
    "Indian GST. Tax invoice contents are prescribed by Rule 46 of the CGST Rules, 2017. Since 22 Sep 2025 (GST 2.0) the main slabs are 0%, 5%, 18% and 40% (luxury/sin goods); most items formerly at 12% or 28% moved to 5%, 18% or 40%, so a 12% or 28% rate on an invoice dated on/after 22 Sep 2025 needs verification. Intra-state supply → CGST + SGST/UTGST (equal halves); inter-state supply → IGST. E-invoicing (IRN + signed QR code from the IRP) is mandatory for B2B invoices when aggregate annual turnover (AATO) exceeded ₹5 crore in any FY since 2017-18; taxpayers with AATO ≥ ₹10 crore must report to the IRP within 30 days of the invoice date. HSN: 4 digits if AATO ≤ ₹5 crore (mandatory for B2B), 6 digits if AATO > ₹5 crore. MSME: under s.15 MSMED Act 2006 buyers must pay micro/small enterprises within 15 days, or the agreed period capped at 45 days; late payments are disallowed as a tax deduction until paid (s.43B(h) Income-tax Act 1961 / s.37(2)(g) Income-tax Act 2025 from tax year 2026-27). Amounts are in INR (₹).",
  emailSignature: "GST Compliance Desk",
  rules: [
    {
      id: "gstin_valid",
      title: "GSTINs present & valid",
      severity: "critical",
      instruction: "Supplier GSTIN must be present; every GSTIN must have a valid format, state code and checksum.",
      guidance: "A single wrong character makes the buyer lose input tax credit. The engine verifies the checksum digit mathematically.",
      reference: "Rule 46(a), (d) CGST Rules 2017",
      keywords: ["GSTIN"],
      check: { type: "builtin", name: "gstin_checksum" },
    },
    {
      id: "invoice_number",
      title: "Invoice serial number format",
      severity: "critical",
      instruction: "Consecutive serial number, max 16 characters, only letters, digits, '-' and '/', unique for the financial year.",
      guidance: "Long or oddly formatted invoice numbers get rejected in GSTR-1 and on the e-invoice portal.",
      reference: "Rule 46(b) CGST Rules 2017",
      keywords: ["Invoice No", "Invoice Number"],
      check: { type: "builtin", name: "invoice_number" },
    },
    {
      id: "invoice_date",
      title: "Date of issue",
      severity: "critical",
      instruction: "The invoice must show its date of issue. Flag WARNING if the date is ambiguous or in the future.",
      reference: "Rule 46(c) CGST Rules 2017",
      keywords: ["Date", "Invoice Date"],
    },
    {
      id: "supplier_details",
      title: "Supplier name & address",
      severity: "critical",
      instruction: "The supplier's legal/trade name and address must be shown alongside the supplier GSTIN.",
      reference: "Rule 46(a) CGST Rules 2017",
      keywords: ["Pvt", "Ltd", "Address"],
    },
    {
      id: "recipient_details",
      title: "Recipient name, address & GSTIN",
      severity: "critical",
      instruction:
        "Recipient name and address must be present, plus recipient GSTIN/UIN if registered. If the recipient is unregistered and taxable value ≥ ₹50,000, the delivery address with state name and code is required.",
      reference: "Rule 46(d), (e) CGST Rules 2017",
      keywords: ["Bill To", "Buyer", "Recipient"],
    },
    {
      id: "gst_tax_type",
      title: "IGST vs CGST+SGST matches place of supply",
      severity: "critical",
      instruction: "Inter-state supplies must charge IGST; intra-state supplies must charge CGST + SGST/UTGST.",
      guidance: "Charging the wrong tax type means the buyer cannot claim credit and the supplier must pay again and seek a refund.",
      reference: "ss. 7–8 IGST Act 2017; Rule 46(m)",
      keywords: ["IGST", "CGST", "SGST", "Place of Supply"],
      check: { type: "builtin", name: "gst_tax_type" },
    },
    {
      id: "place_of_supply",
      title: "Place of supply with state name",
      severity: "major",
      instruction: "For inter-state supplies the place of supply must be stated with the name of the State; delivery address must be shown if different.",
      reference: "Rule 46(m), (n) CGST Rules 2017",
      keywords: ["Place of Supply"],
    },
    {
      id: "hsn_sac",
      title: "HSN / SAC codes",
      severity: "major",
      instruction:
        "Every line item needs an HSN (goods) or SAC (services) code: at least 4 digits if AATO ≤ ₹5 crore, 6 digits if AATO > ₹5 crore. If AATO is not stated and codes are 4-digit, return WARNING asking the operator to confirm turnover.",
      reference: "Rule 46(f); Notification 78/2020-Central Tax",
      keywords: ["HSN", "SAC"],
    },
    {
      id: "line_items",
      title: "Description, quantity & unit",
      severity: "major",
      instruction: "Each line item must have a description, quantity and unit of measure (for goods), and total value.",
      reference: "Rule 46(g), (h), (i) CGST Rules 2017",
      keywords: ["Qty", "Quantity", "Description", "Unit"],
    },
    {
      id: "tax_rate",
      title: "GST rate valid for the invoice date",
      severity: "major",
      instruction:
        "Each item must show the rate of tax. If the invoice is dated on/after 22 Sep 2025 and uses 12% or 28%, return WARNING: most such items moved to 5%, 18% or 40% under GST 2.0 — the operator must verify the HSN-wise rate.",
      reference: "Rule 46(k); GST Council 56th meeting rate rationalisation (eff. 22 Sep 2025)",
      keywords: ["Rate", "%"],
    },
    {
      id: "arithmetic",
      title: "Taxable value, tax and total add up",
      severity: "major",
      instruction:
        "Recompute: quantity × rate = line value; taxable value after discount; tax = taxable value × rate; CGST and SGST must be equal halves; grand total = taxable value + taxes (± rounding ≤ ₹1). Show your arithmetic.",
      reference: "Rule 46(i), (j), (l) CGST Rules 2017",
      keywords: ["Total", "Taxable Value", "Grand Total"],
    },
    {
      id: "reverse_charge",
      title: "Reverse-charge declaration",
      severity: "major",
      instruction: "The invoice must state whether tax is payable on reverse charge basis (e.g., 'Reverse Charge: No'). Missing = FAIL.",
      reference: "Rule 46(o) CGST Rules 2017",
      keywords: ["Reverse Charge"],
    },
    {
      id: "e_invoice",
      title: "E-invoice IRN / QR code (if applicable)",
      severity: "major",
      instruction:
        "If the supplier's AATO exceeds ₹5 crore (or the document indicates e-invoicing), a B2B invoice must carry the IRN and signed QR code. If AATO is unknown and no IRN is shown, return WARNING asking the operator to confirm turnover.",
      reference: "Rule 48(4) CGST Rules; Notification 10/2023-CT; GSTN advisory 5 Nov 2024 (30-day reporting for AATO ≥ ₹10 cr)",
      keywords: ["IRN", "Ack No", "QR"],
    },
    {
      id: "signature",
      title: "Signature / digital signature",
      severity: "minor",
      instruction: "Signed or digitally signed by the supplier or authorised representative. Not required for e-invoices with an IRN.",
      reference: "Rule 46(p) and proviso",
      keywords: ["Authorised Signatory", "Signature", "For "],
    },
    {
      id: "msme_udyam",
      title: "MSME (Udyam) status disclosed",
      severity: "minor",
      instruction:
        "If the supplier claims MSME status, check that a Udyam Registration Number (format UDYAM-XX-00-0000000) and category (micro/small/medium) appear. If no MSME mention exists, PASS with a note that MSME status is not claimed.",
      reference: "MSMED Act 2006; Udyam registration",
      keywords: ["UDYAM", "MSME", "Micro", "Small Enterprise"],
    },
    {
      id: "msme_payment_terms",
      title: "MSME payment terms ≤ 45 days",
      severity: "major",
      instruction:
        "If the supplier is a micro or small enterprise, payment terms longer than 45 days (or 15 days with no written agreement) must be WARNING: the buyer must still pay within the statutory limit or lose the tax deduction for that year. PASS if terms ≤ 45 days or supplier is not micro/small.",
      reference: "s.15 MSMED Act 2006; s.43B(h) IT Act 1961 / s.37(2)(g) IT Act 2025",
      keywords: ["Payment Terms", "Due", "days", "Net"],
    },
  ],
};

export const RENTAL_PLAYBOOK: Playbook = {
  id: "rental-red-flags",
  name: "Rental Agreement Red-Flag Check (India)",
  vertical: "Residential & commercial leasing",
  version: "2026.12",
  builtIn: true,
  description: "Spots missing essentials and tenant/landlord red flags in an Indian rent or leave-and-licence agreement.",
  systemContext:
    "Indian rental agreements. Leases for a term exceeding 11 months/one year generally require registration under s.17 of the Registration Act 1908 and stamp duty under the relevant State Stamp Act (this is why many agreements are 11 months). Where a State has adopted the Model Tenancy Act 2021, security deposit is capped at 2 months' rent for residential premises (6 months for non-residential). State rules vary — when the State is unclear, use WARNING rather than FAIL.",
  emailSignature: "Lease Review Desk",
  rules: [
    { id: "parties", title: "Parties fully identified", severity: "critical", instruction: "Full names and addresses of landlord/licensor and tenant/licensee are stated.", keywords: ["Landlord", "Tenant", "Licensor", "Licensee"] },
    { id: "property", title: "Property described", severity: "critical", instruction: "Complete property address and description (unit, floor, area, furnishing).", keywords: ["Premises", "Flat", "Property", "Address"] },
    { id: "term_registration", title: "Term & registration", severity: "critical", instruction: "Start date and duration are clear. If term exceeds 11 months, check the document mentions registration and stamp duty; otherwise WARNING.", reference: "s.17 Registration Act 1908; State Stamp Act", keywords: ["months", "term", "commencing", "period"] },
    { id: "rent", title: "Rent amount, due date & mode", severity: "critical", instruction: "Monthly rent in figures, due date and payment mode are stated.", keywords: ["Rent", "per month", "due"] },
    { id: "deposit", title: "Security deposit & refund timeline", severity: "major", instruction: "Deposit amount and refund timeline/conditions are clear. WARNING if deposit exceeds 2 months' rent for residential (Model Tenancy Act states) or if there is no refund timeline.", reference: "s.11 Model Tenancy Act 2021 (where adopted)", keywords: ["deposit", "refund"] },
    { id: "escalation", title: "Rent escalation is capped", severity: "major", instruction: "Any escalation clause states a fixed % and interval. Uncapped or landlord-discretion escalation = FAIL.", keywords: ["escalation", "increase", "%"] },
    { id: "lockin_notice", title: "Lock-in & notice period are balanced", severity: "major", instruction: "Lock-in and notice periods are stated and apply to both parties. One-sided termination rights = WARNING.", keywords: ["lock-in", "notice"] },
    { id: "maintenance", title: "Maintenance & repairs allocated", severity: "minor", instruction: "Who pays for major/minor repairs, society maintenance and utilities is stated.", keywords: ["maintenance", "repairs", "electricity", "water"] },
    { id: "forfeiture", title: "No unfair forfeiture / penalty", severity: "major", instruction: "FAIL if the full deposit can be forfeited for minor breaches, or penalties are unlimited/unspecified.", keywords: ["forfeit", "penalty"] },
    { id: "use_sublet", title: "Permitted use & subletting", severity: "minor", instruction: "Permitted use (residential/commercial) and subletting rules are stated.", keywords: ["sublet", "use"] },
    { id: "signatures", title: "Signatures & two witnesses", severity: "major", instruction: "Both parties sign; two witnesses with names and addresses.", keywords: ["Witness", "Signature", "Signed"] },
  ],
};

export const INSURANCE_PLAYBOOK: Playbook = {
  id: "insurance-claim-verification",
  name: "Insurance Claim Verification",
  vertical: "Health & general insurance claims",
  version: "2026.12",
  builtIn: true,
  description: "Pre-submission check of a reimbursement claim file so it is not rejected for missing documents or mismatches.",
  systemContext:
    "Insurance claim pre-check for a claims assistant in India. Compare the claim narrative and bills against the policy details present in the document. Do not guess policy wording that is not in the document — use WARNING and tell the operator what to verify in the policy schedule.",
  emailSignature: "Claims Assistance Desk",
  rules: [
    { id: "policy_match", title: "Policy number & insured name match", severity: "critical", instruction: "Policy number present; claimant/insured name matches the policy holder or a listed insured member.", keywords: ["Policy No", "Policy Number", "Insured"] },
    { id: "within_period", title: "Date of loss within policy period", severity: "critical", instruction: "Date of loss/admission falls within the policy start and end dates.", keywords: ["Period", "From", "To", "Date of Admission", "Date of Loss"] },
    { id: "intimation", title: "Claim intimated on time", severity: "major", instruction: "Claim intimation date is within the timeline stated in the document (commonly 24–48 h for emergencies / before planned admission). WARNING if timeline is not stated.", keywords: ["intimation", "intimated", "informed"] },
    { id: "sum_insured", title: "Claim within sum insured", severity: "major", instruction: "Claimed amount does not exceed sum insured / available balance / sub-limits shown.", keywords: ["Sum Insured", "Claim Amount", "Balance"] },
    { id: "documents", title: "Mandatory documents listed", severity: "critical", instruction: "Claim form, ID proof, original bills/receipts, discharge summary or loss report, and (theft/accident) FIR are present or listed.", keywords: ["Discharge Summary", "FIR", "Bills", "Claim Form"] },
    { id: "waiting_exclusions", title: "Waiting periods & exclusions", severity: "major", instruction: "Flag if the ailment/loss may fall under an initial waiting period, pre-existing disease waiting period or listed exclusion.", keywords: ["waiting period", "pre-existing", "exclusion"] },
    { id: "bill_math", title: "Bill totals add up", severity: "major", instruction: "Itemised bill lines add up to the claimed total; flag non-payable consumables separately. Show arithmetic.", keywords: ["Total", "Amount"] },
    { id: "bank_details", title: "Bank details match claimant", severity: "minor", instruction: "Bank account holder name matches the claimant; IFSC present.", keywords: ["IFSC", "Account", "Bank"] },
    { id: "declaration", title: "Signed declaration", severity: "minor", instruction: "Claimant declaration is signed and dated.", keywords: ["Declaration", "Signature", "Signed"] },
  ],
};

export const BUILT_IN_PLAYBOOKS: Playbook[] = [GST_PLAYBOOK, RENTAL_PLAYBOOK, INSURANCE_PLAYBOOK];

/** Sample documents (fictional data) so the app can be demoed with one click. */
export const SAMPLE_DOCS: Record<string, string> = {
  "gst-invoice-audit": `TAX INVOICE
Sharma Precision Components Pvt Ltd
Plot 14, Peenya Industrial Area, Bengaluru, Karnataka 560058
GSTIN: 29ABCDE1234F1ZW
UDYAM-KR-03-0012345 (Small Enterprise)

Invoice No: SPC/2026-27/0457
Invoice Date: 18-11-2026
Bill To: Deccan Auto Assemblies Ltd
Survey No 22, Chakan MIDC, Pune, Maharashtra 410501
GSTIN: 27PQRSX5678K1ZY
Place of Supply: 27-Maharashtra

| # | Description              | HSN  | Qty | Unit | Rate (₹) | Taxable Value (₹) | GST % |
| 1 | Machined steel bushings  | 8483 | 500 | Nos  | 120.00   | 60,000.00         | 12%   |
| 2 | Hydraulic seal kits      | 4016 | 200 | Sets | 250.00   | 50,000.00         | 18%   |

Taxable Value: ₹1,10,000.00
CGST @6% on item 1: ₹3,600.00   SGST @6% on item 1: ₹3,600.00
CGST @9% on item 2: ₹4,500.00   SGST @9% on item 2: ₹4,500.00
Total Tax: ₹16,200.00
Grand Total: ₹1,26,200.00 (Rupees One Lakh Twenty-Six Thousand Two Hundred Only)

Payment Terms: Net 60 days from invoice date
Bank: Canara Bank, A/c No 1234567890123, IFSC CNRB0001234

For Sharma Precision Components Pvt Ltd
Authorised Signatory`,
  "rental-red-flags": `RENTAL AGREEMENT
This agreement is made on 1 December 2026 between Mr. Anil Kapoor, residing at 12 MG Road, Pune (Landlord) and Ms. Priya Nair, residing at 45 Lake View, Kochi (Tenant).
The Landlord lets Flat No. 702, 7th Floor, Silver Oaks, Baner, Pune 411045 (2BHK, semi-furnished) to the Tenant.
Term: 24 months commencing 1 January 2027.
Rent: Rs. 35,000 per month payable by the 5th of every month by bank transfer.
Security Deposit: Rs. 2,10,000 (six months' rent), refundable at the Landlord's discretion.
Rent shall be increased every year as decided by the Landlord.
Lock-in period: 12 months for the Tenant. The Landlord may terminate at any time with 7 days' notice.
In case of any breach, the entire security deposit shall be forfeited.
Electricity and water charges shall be paid by the Tenant.
Signed by Landlord and Tenant.`,
  "insurance-claim-verification": `CLAIM FORM – REIMBURSEMENT
Policy No: HLT/2026/778812   Insured: Ramesh Iyer   Sum Insured: ₹5,00,000   Balance available: ₹3,20,000
Policy Period: 15-03-2026 to 14-03-2027
Patient: Ramesh Iyer (Self)
Hospital: City Care Hospital, Chennai
Date of Admission: 02-11-2026  Date of Discharge: 06-11-2026
Diagnosis: Acute appendicitis – laparoscopic appendectomy
Claim intimated to insurer on: 09-11-2026
Bills:
 Room rent 4 days x ₹4,000 = ₹16,000
 Surgery charges = ₹85,000
 Medicines & consumables = ₹21,500
 Investigations = ₹12,500
Total claimed: ₹1,40,000
Documents enclosed: Claim form, Discharge summary, Original bills, Aadhaar copy
Bank: HDFC Bank, Account holder: Ramesh Iyer, IFSC HDFC0000456
Declaration: I declare the information is true. Signed: Ramesh Iyer, 12-11-2026`,
};
