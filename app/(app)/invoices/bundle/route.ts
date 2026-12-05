import { PDFDocument } from "pdf-lib";
import { requireUser } from "@/lib/guard";
import { loadInvoiceList } from "@/lib/invoiceList";
import { invoicePdfWriter } from "@/lib/invoicePdf";
import type { Invoice } from "@/lib/invoices";

const MAX = 300;

/**
 * Many invoices as ONE PDF, one invoice per page (admin).
 *   ?mode=selected&no=INV-1&no=INV-2   the ticked invoices
 *   ?mode=category&cat=unpaid&month=2026-11&scope=month|all   everything in a category (all, unpaid, partial, overdue, paid, issued, not-issued, 2BHK, 3BHK, Owner, Tenant, Vacant)
 */
export async function GET(req: Request) {
  await requireUser(["admin"]);
  const sp = new URL(req.url).searchParams;
  const selected = sp.get("mode") === "selected";
  const cat = sp.get("cat") || "all", scopeAll = sp.get("scope") === "all";
  const data = await loadInvoiceList({ month: sp.get("month") ?? undefined, filter: selected ? "all" : cat, allMonths: selected || scopeAll });
  let list: Invoice[] = data.live;
  if (selected) {
    const want = new Set(sp.getAll("no"));
    if (!want.size) return new Response("Select at least one invoice", { status: 400 });
    list = list.filter((i) => want.has(i.invoiceNo));
  }
  if (!list.length) return new Response("No invoices match", { status: 404 });
  if (list.length > MAX) return new Response(`That is ${list.length} invoices. Please download at most ${MAX} at a time (choose a month or a narrower category)`, { status: 400 });
  list = [...list].sort((a, b) => a.period.localeCompare(b.period) || a.flat.localeCompare(b.flat, undefined, { numeric: true }));
  const doc = await PDFDocument.create();
  const add = await invoicePdfWriter(doc);
  for (const inv of list) await add(inv, data.rowOf.get(inv.flat) ?? null, inv.occupantId ? data.occupantOf.get(inv.occupantId) ?? null : null);
  const tag = selected ? "selected" : `${cat === "all" ? "all" : cat.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  const periods = [...new Set(list.map((i) => i.period))], when = periods.length === 1 ? periods[0] : `${periods[0]}-to-${periods[periods.length - 1]}`;
  const name = `invoices-${tag}-${when}-${list.length}`;
  return new Response(new Uint8Array(await doc.save()), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${name}.pdf"`, "Cache-Control": "private, no-store" } });
}
