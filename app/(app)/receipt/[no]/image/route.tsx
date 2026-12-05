import { requireUser } from "@/lib/guard";
import { getReceipt } from "@/lib/ledger";
import { rno } from "@/lib/format";
import { originOf } from "@/lib/origin";
import { qrDataUri, verifyUrl } from "@/lib/verify";
import { langOf, receiptPng } from "@/lib/receiptPng";

/** Receipt picture. ?lang=ur gives the Urdu receipt, ?download=1 saves it. Every receipt carries a QR code that opens the public verification page. */
export async function GET(req: Request, { params }: { params: { no: string } }) {
  await requireUser();
  const r = await getReceipt(Number(params.no));
  if (!r) return new Response("Not found", { status: 404 });
  const lang = langOf(req);
  const png = await receiptPng(r, await qrDataUri(verifyUrl(originOf(req), r.p)), lang);
  const dl = new URL(req.url).searchParams.get("download") ? "attachment" : "inline";
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png", "Content-Disposition": `${dl}; filename="receipt-${rno(r.p.receiptNo)}${lang === "ur" ? "-urdu" : ""}.png"`, "Cache-Control": "private, no-store" } });
}
