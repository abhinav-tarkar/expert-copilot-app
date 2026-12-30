import { test } from "node:test";
import assert from "node:assert/strict";
import { gstinCheckChar, validateGstin, runDeterministic, verifyCitation, redact, findGstins } from "../lib/engine";
import { GST_PLAYBOOK, SAMPLE_DOCS } from "../lib/playbooks/defaults";

const rule = (id: string) => GST_PLAYBOOK.rules.find((r) => r.id === id)!;
const check = (id: string, doc: string) => runDeterministic(rule(id), doc);

test("GSTIN checksum matches known valid GSTINs", () => {
  assert.equal(validateGstin("27AAPFU0939F1ZV").valid, true);
  assert.equal(gstinCheckChar("29AAGCB7383J1Z"), "4");
});

test("GSTIN typo is caught", () => {
  const v = validateGstin("27AAPFU0939F1ZX");
  assert.equal(v.valid, false);
  assert.match(v.problems.join(), /checksum/);
  assert.equal(check("gstin_valid", "GSTIN: 27AAPFU0939F1ZX").status, "FAIL");
});

test("Invalid state code is caught", () => {
  assert.equal(validateGstin("45AAPFU0939F1ZV").valid, false);
});

test("No GSTIN → FAIL", () => {
  assert.equal(check("gstin_valid", "Tax invoice without any registration").status, "FAIL");
});

test("Invoice number rules", () => {
  assert.equal(check("invoice_number", "Invoice No: SPC/2026-27/0457").status, "PASS");
  assert.equal(check("invoice_number", "Invoice No: ABCDEFGHIJ/2026-27/00001").status, "FAIL"); // > 16 chars
  assert.equal(check("invoice_number", "Invoice No: INV#2026*1").status, "FAIL"); // bad characters
  assert.equal(check("invoice_number", "Invoice Notes delivered in lots\nNo number here").status, "WARNING");
});

test("Inter-state supply charged CGST+SGST → FAIL (sample invoice)", () => {
  assert.equal(check("gst_tax_type", SAMPLE_DOCS["gst-invoice-audit"]).status, "FAIL");
});

test("Buyer GSTIN listed first is still read correctly (regression)", () => {
  const doc = `Bill To: Bangalore Buyer Ltd\nGSTIN: 29ABCDE1234F1ZW\n\nFrom: Mumbai Parts Pvt Ltd\nGSTIN: 27AAPFU0939F1ZV\nPlace of Supply: 29-Karnataka\nIGST 18%`;
  assert.equal(check("gst_tax_type", doc).status, "PASS");
});

test("Intra-state supply charged IGST → FAIL", () => {
  const doc = `Seller GSTIN: 27AAPFU0939F1ZV\nBuyer GSTIN: 27PQRSX5678K1ZY\nPlace of Supply: Maharashtra\nIGST @18%`;
  assert.equal(check("gst_tax_type", doc).status, "FAIL");
});

test("Place of supply written as a state name", () => {
  const doc = `GSTIN: 29ABCDE1234F1ZW\nBill To: X\nGSTIN: 27PQRSX5678K1ZY\nPlace of Supply: Maharashtra\nCGST 9% SGST 9%`;
  assert.equal(check("gst_tax_type", doc).status, "FAIL");
});

test("Citation verification finds the right line and rejects invented quotes", () => {
  const doc = SAMPLE_DOCS["gst-invoice-audit"];
  assert.deepEqual(verifyCitation(doc, "Payment Terms: Net 60 days from invoice date", 99), { verified: true, line: 24, match: "exact" });
  assert.equal(verifyCitation(doc, "Reverse Charge: No").verified, false);
});

const RENT = "RENT AGREEMENT\nThe tenant shall pay a security deposit equal to two months of rent before moving in.\nThe  landlord\u2019s consent \u2013 in writing \u2013 is needed\nfor any sub-letting.\nLate fee: Rs 5,000.50 per month. Net 600 days.";

test("Whole quote, character for character → exact", () => {
  assert.deepEqual(verifyCitation(RENT, "The tenant shall pay a security deposit equal to two months of rent before moving in."), { verified: true, line: 2, match: "exact" });
});

test("Same words with other spacing, case, quote marks or dashes → normalized", () => {
  assert.deepEqual(verifyCitation(RENT, "the landlord's consent - in writing - is needed for any sub-letting"), { verified: true, line: 3, match: "normalized" });
  assert.equal(verifyCitation(RENT, "The tenant shall\n pay a security\u00a0deposit").match, "normalized");
  assert.equal(verifyCitation(RENT, "L2: The tenant shall pay a security deposit ...").verified, true);
  assert.equal(verifyCitation(RENT, "L3: consent - in writing - is needed\nL4: for any sub-letting.").verified, true);
});

test("Quote with a true start and an invented ending is rejected (regression)", () => {
  // The first 78 characters are real. The old check compared only the first 60, so it passed this.
  const v = verifyCitation(RENT, "The tenant shall pay a security deposit equal to two months of rent refundable with 12% interest.");
  assert.equal(v.verified, false);
  assert.equal(v.match, "none");
  assert.equal(v.line, 2);
  assert.match(v.mismatch!, /stops matching at "refundable with 12% interest\."/);
});

test("Quotes changed in the middle, or invented, are rejected", () => {
  assert.equal(verifyCitation(RENT, "The tenant shall pay a security deposit equal to six months of rent before moving in.").verified, false);
  assert.match(verifyCitation(RENT, "Landlord may evict without notice.").mismatch!, /not in the document/);
  assert.equal(verifyCitation(RENT, "").verified, false);
});

test("A number is never matched inside a longer number or word", () => {
  assert.equal(verifyCitation(RENT, "Net 60").verified, false);
  assert.equal(verifyCitation(RENT, "Late fee: Rs 5,000").verified, false);
  assert.equal(verifyCitation(RENT, "Late fee: Rs 5,000.50").verified, true);
  assert.equal(verifyCitation(RENT, "enant shall pay").verified, false);
});

test("A repeated quote uses the line the AI pointed to", () => {
  const doc = "Tax: IGST 18%\nitem\nTax: IGST 18%";
  assert.equal(verifyCitation(doc, "Tax: IGST 18%", 3).line, 3);
  assert.equal(verifyCitation(doc, "Tax: IGST 18%", 2).line, 1);
});

test("Redaction masks personal IDs but keeps GSTINs", () => {
  const { text, count } = redact("Ph 9876543210, a@b.com, Aadhaar 2345 6789 0123, PAN ABCDE1234F, GSTIN 29ABCDE1234F1ZW");
  assert.equal(count, 4);
  assert.match(text, /29ABCDE1234F1ZW/);
  assert.doesNotMatch(text, /9876543210|ABCDE1234F,|a@b\.com/);
  assert.equal(findGstins(text).length, 1);
});
