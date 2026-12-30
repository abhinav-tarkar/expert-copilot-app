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
  assert.deepEqual(verifyCitation(doc, "Payment Terms: Net 60 days from invoice date", 99), { verified: true, line: 24 });
  assert.equal(verifyCitation(doc, "Reverse Charge: No").verified, false);
});

test("Redaction masks personal IDs but keeps GSTINs", () => {
  const { text, count } = redact("Ph 9876543210, a@b.com, Aadhaar 2345 6789 0123, PAN ABCDE1234F, GSTIN 29ABCDE1234F1ZW");
  assert.equal(count, 4);
  assert.match(text, /29ABCDE1234F1ZW/);
  assert.doesNotMatch(text, /9876543210|ABCDE1234F,|a@b\.com/);
  assert.equal(findGstins(text).length, 1);
});
