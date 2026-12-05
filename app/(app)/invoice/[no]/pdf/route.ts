import { PDFDocument } from "pdf-lib";
import { requireUser } from "@/lib/guard";
import { reader } from "@/lib/sanity";
import { invoicePdfWriter } from "@/lib/invoicePdf";
import type { Invoice } from "@/lib/invoices";
import type { Flat } from "@/lib/types";

export async function GET(req: Request, { params }: { params: { no: string } }) {
  await requireUser(["admin"]);
  const inv = await reader.fetch<Invoice | null>(`*[_type=="invoice" && invoiceNo==$n][0]`, { n: decodeURIComponent(params.no) });
  if (!inv) return new Response("Not found", { status: 404 });
  const [f, occupant] = await Promise.all([
    reader.fetch<Flat | null>(`*[_type=="flat" && number==$n][0]`, { n: inv.flat }),
    inv.occupantId ? reader.fetch<{personName:string;role:string}|null>(`*[_type=="occupant" && _id==$id][0]{personName,role}`,{id:inv.occupantId}) : Promise.resolve(null)
  ]);
  const doc = await PDFDocument.create();
  await (await invoicePdfWriter(doc))(inv, f, occupant);
  const bytes = await doc.save();
  const dl = new URL(req.url).searchParams.get("download") ? "attachment" : "inline";
  return new Response(new Uint8Array(bytes), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `${dl}; filename="${inv.invoiceNo}.pdf"`, "Cache-Control": "private, no-store" } });
}
