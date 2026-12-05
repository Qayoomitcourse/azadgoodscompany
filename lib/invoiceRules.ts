/** Pure invoice rules (no database), so they can be unit tested. An invoice is a dated snapshot of what a flat owes. */
import type { Charge, Flat, Payment } from "./types";
import { totalsOf, since } from "./ledger-pure";

export type InvLine = { label: string; amountPaise: number };
const KIND: Record<string, string> = { maintenance: "Monthly maintenance", annual: "Annual development charge", noc: "NOC fee", levy: "Extra levy", other: "Other charge", adjustment: "Adjustment" };
const TZ = process.env.SOCIETY_TZ || "Asia/Karachi";
export const monthOfAt = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: TZ }).slice(0, 7);

export const invoiceNo = (period: string, flat: string) => `INV-${period.replace("-", "")}-${flat}`;
export const invoiceId = (period: string, flat: string) => `invoice.${period}.${flat}`;
/** Today in the society's time zone, as YYYY-MM-DD. */
export const todayOf = () => new Date().toLocaleDateString("en-CA", { timeZone: TZ });
/** Issue date of an invoice. Invoices made before issue dates existed use the day they were created. */
export const issueDateOf = (inv: { issueDate?: string; at: string }) => inv.issueDate || new Date(inv.at).toLocaleDateString("en-CA", { timeZone: TZ });
export const validDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(new Date(`${s}T12:00:00Z`).getTime());
export const dueDateOf = (period: string, day = Number(process.env.INVOICE_DUE_DAY) || 10) => `${period}-${String(Math.min(Math.max(day, 1), 28)).padStart(2, "0")}`;

/**
 * Lines = charges that belong to this month (maintenance for the month, anything else raised in the month, annual charge for that year if raised in the month).
 * Total = what the flat owes now (billed - paid). Previous = the rest, i.e. arrears brought forward. A flat that owes nothing and has no charge this month gets no invoice (null).
 */
export function buildInvoice(f: Flat, charges: Charge[], pays: Payment[], period: string, occupantId?: string): { lines: InvLine[]; previousPaise: number; totalPaise: number } | null {
  const scopedCharges = occupantId ? charges.filter(c => c.occupantId === occupantId) : charges;
  const scopedPays = occupantId ? pays.filter(p => p.occupantId === occupantId) : pays;
  const { due } = totalsOf(f, scopedCharges, scopedPays);
  const mine = scopedCharges.filter((c) => c.flat === f.number && since(f)(c) && (c.invoice ? c.invoice === period : c.kind === "maintenance" ? c.period === period : monthOfAt(c.at) === period));
  if (due <= 0 && !mine.length) return null;
  const lines = mine.map((c) => ({ label: `${KIND[c.kind] ?? c.kind}${c.period ? ` ${c.period}` : ""}${c.note ? ` (${c.note})` : ""}`, amountPaise: c.amountPaise }));
  const sum = lines.reduce((a, l) => a + l.amountPaise, 0);
  return { lines, previousPaise: due - sum, totalPaise: due };
}
