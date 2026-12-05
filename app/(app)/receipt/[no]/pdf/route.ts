import { PDFDocument } from "pdf-lib";
import { requireUser } from "@/lib/guard";
import { getReceipt } from "@/lib/ledger";
import { rno } from "@/lib/format";
import { originOf } from "@/lib/origin";
import { langOf } from "@/lib/receiptPng";
import { receiptPdfWriter } from "@/lib/receiptPdf";

export async function GET(req: Request, { params }: { params: { no: string } }) {
  await requireUser();
  const r = await getReceipt(Number(params.no));
  if (!r) return new Response("Not found", { status: 404 });
  const lang = langOf(req);
  const doc = await PDFDocument.create();
  await (await receiptPdfWriter(doc, originOf(req), lang))(r);
  const dl = new URL(req.url).searchParams.get("download") ? "attachment" : "inline";
  return new Response(new Uint8Array(await doc.save()), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `${dl}; filename="receipt-${rno(r.p.receiptNo)}${lang === "ur" ? "-urdu" : ""}.pdf"`, "Cache-Control": "private, no-store" } });
}
