import { reader } from "@/lib/sanity";
import { requireUser } from "@/lib/guard";
import { todayStr } from "@/lib/books";
import { settingsOf } from "@/lib/ledger";
import { LIVE } from "@/lib/receipts";
import { rno, forLabel } from "@/lib/format";
import { day, receiptDetailReport, receiptLookups } from "@/lib/reports";
import { reportPdf } from "@/lib/reportPdf";
import type { Group } from "@/lib/periods";
import type { Payment } from "@/lib/types";

/**
 * The Receipts list (with the same search, dates and cash / bank filters) as one PDF.
 * By default every receipt is squeezed onto a single page; ?fit=0 prints it at a normal size over as many pages as needed.
 * ?group=day|week|month puts the receipts under date, week or month headings. Open to staff and admin; it never shows mobile numbers.
 */
export async function GET(req: Request) {
  await requireUser();
  const sp = new URL(req.url).searchParams;
  const ok = (s: string | null) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : "");
  const from = ok(sp.get("from")), to = ok(sp.get("to")), q = (sp.get("q") ?? "").trim().toLowerCase();
  const mode = sp.get("mode") === "cash" || sp.get("mode") === "bank" ? sp.get("mode")! : "";
  const g = sp.get("group"), group = g === "day" || g === "week" || g === "month" ? (g as Group) : undefined;
  const [pays, flats, lk, s] = await Promise.all([
    reader.fetch<Payment[]>(`*[${LIVE}] | order(receiptNo asc)`),
    reader.fetch<{ number: string; ownerName: string; occupancy: string; tenant?: { name?: string } }[]>(`*[_type=="flat"]{number,ownerName,occupancy,tenant}`),
    receiptLookups(), settingsOf(),
  ]);
  const who = new Map(flats.map((f) => [f.number, f.occupancy === "Tenant" && f.tenant?.name ? f.tenant.name : f.ownerName]));
  const list = pays.filter((p) => {
    const d = day(p.at);
    if ((from && d < from) || (to && d > to) || (mode && p.mode !== mode)) return false;
    return !q || `${rno(p.receiptNo)} ${p.receiptNo} ${p.flat} ${who.get(p.flat) ?? ""} ${forLabel(p)} ${p.utr ?? ""} ${p.receivedBy}`.toLowerCase().includes(q);
  });
  const bits = [from || to ? `dated ${from || "start"} to ${to || "today"}` : "all dates", mode ? `${mode} only` : "cash and bank", q ? `matching "${sp.get("q")}"` : ""].filter(Boolean).join(" · ");
  const rep = receiptDetailReport(list, lk, { group, title: "Receipts", subtitle: `${list.length} receipt${list.length === 1 ? "" : "s"}: ${bits}.` });
  const today = todayStr();
  const bytes = await reportPdf(rep, { society: s.societyName || process.env.NEXT_PUBLIC_SOCIETY_NAME || "Karachi Beach Residency", generated: today, fit: sp.get("fit") !== "0" });
  const dl = sp.get("download") ? "attachment" : "inline";
  return new Response(new Uint8Array(bytes), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `${dl}; filename="receipts-${from || "all"}${to ? `-to-${to}` : ""}.pdf"`, "Cache-Control": "private, no-store" } });
}
