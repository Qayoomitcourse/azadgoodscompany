import { PDFDocument } from "pdf-lib";
import { requireUser } from "@/lib/guard";
import { getReceipt } from "@/lib/ledger";
import { rno } from "@/lib/format";
import { originOf } from "@/lib/origin";
import { langOf } from "@/lib/receiptPng";
import { receiptPdfWriter } from "@/lib/receiptPdf";

const MAX = 200;

/** The receipts the user ticked (?no=12&no=13 ...) as ONE PDF with one receipt per page, in receipt-number order. ?lang=ur for Urdu. Staff and admin. */
export async function GET(req: Request) {
  await requireUser();
  const url = new URL(req.url), lang = langOf(req);
  const nos = [...new Set(url.searchParams.getAll("no").map(Number).filter((n) => Number.isInteger(n) && n > 0))].sort((a, b) => a - b);
  if (!nos.length) return new Response("Select at least one receipt", { status: 400 });
  if (nos.length > MAX) return new Response(`Select at most ${MAX} receipts at a time`, { status: 400 });
  const doc = await PDFDocument.create();
  const add = await receiptPdfWriter(doc, originOf(req), lang);
  let pages = 0;
  for (const no of nos) { const r = await getReceipt(no); if (r) { await add(r); pages++; } } // a receipt deleted meanwhile is skipped
  if (!pages) return new Response("None of the selected receipts exist any more", { status: 404 });
  const name = nos.length === 1 ? `receipt-${rno(nos[0]!)}` : `receipts-${rno(nos[0]!)}-to-${rno(nos[nos.length - 1]!)}-${pages}-pages`;
  return new Response(new Uint8Array(await doc.save()), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${name}${lang === "ur" ? "-urdu" : ""}.pdf"`, "Cache-Control": "private, no-store" } });
}
