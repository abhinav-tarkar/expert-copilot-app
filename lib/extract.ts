/** Client-side document intake: .txt / .csv / .md / .json / .pdf — no server compute at all. */

export const ACCEPT = ".txt,.csv,.tsv,.md,.json,.pdf,text/plain,text/csv,application/pdf";
const MAX_BYTES = 15 * 1024 * 1024;

export async function extractText(file: File): Promise<{ text: string; note?: string }> {
  if (file.size > MAX_BYTES) throw new Error("File is larger than 15 MB.");
  const name = file.name.toLowerCase();
  if (name.endsWith(".pdf") || file.type === "application/pdf") return extractPdf(file);
  const raw = await file.text();
  if (name.endsWith(".csv") || name.endsWith(".tsv")) return { text: csvToLines(raw, name.endsWith(".tsv") ? "\t" : ",") };
  return { text: raw };
}

/** Turns CSV rows into readable "a | b | c" lines so citations stay line-addressable. */
function csvToLines(raw: string, sep: string): string {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let q = false;
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (q) {
      if (c === '"' && raw[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === sep) { row.push(cell.trim()); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && raw[i + 1] === "\n") i++;
      row.push(cell.trim()); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell.trim()); rows.push(row); }
  return rows.filter((r) => r.some(Boolean)).map((r) => r.join(" | ")).join("\n");
}

async function extractPdf(file: File): Promise<{ text: string; note?: string }> {
  const pdfjs = await import("pdfjs-dist");
  // Resolved against the page so it also works when the site is served from a sub-path.
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    process.env.NEXT_PUBLIC_SINGLE_PAGE === "1" ? "pdf.worker.min.mjs" : `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/pdf.worker.min.mjs`,
    document.baseURI,
  ).href;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const out: string[] = [];
  const maxPages = Math.min(doc.numPages, 50);
  for (let p = 1; p <= maxPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    // Group text runs into visual lines by their y-coordinate.
    const rows = new Map<number, { x: number; s: string }[]>();
    for (const it of content.items as any[]) {
      if (typeof it.str !== "string" || !it.str.trim()) continue;
      const y = Math.round(it.transform[5] / 3) * 3;
      if (!rows.has(y)) rows.set(y, []);
      rows.get(y)!.push({ x: it.transform[4], s: it.str });
    }
    const lines = [...rows.entries()]
      .sort((a, b) => b[0] - a[0])
      .map(([, runs]) => runs.sort((a, b) => a.x - b.x).map((r) => r.s).join(" ").replace(/\s+/g, " ").trim());
    if (doc.numPages > 1) out.push(`--- Page ${p} ---`);
    out.push(...lines);
  }
  const text = out.join("\n").trim();
  const notes: string[] = [];
  if (doc.numPages > maxPages) notes.push(`Only the first ${maxPages} of ${doc.numPages} pages were read.`);
  if (text.replace(/--- Page \d+ ---/g, "").trim().length < 20)
    notes.push("This PDF has no text layer (probably a scan). Paste the text manually or run it through a free OCR tool first.");
  return { text, note: notes.join(" ") || undefined };
}
