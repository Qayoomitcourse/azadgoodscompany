/** Pure rules that tie a receipt to the invoice(s) it pays. No database, so they can be unit tested. */
import type { Payment } from "./types";
import { monthOfAt } from "./invoiceRules";
import { periodWord } from "./format";

export type InvoiceRef = { nos: string[]; periods: string[] };
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/** The invoice months a payment says it covers (monthly maintenance only). Empty when it names no month. */
export function monthsOf(p: Pick<Payment, "covers" | "forPeriod" | "forPeriodTo">): string[] {
  if (p.covers !== "Monthly maintenance" || !p.forPeriod || !MONTH.test(p.forPeriod)) return [];
  const to = p.forPeriodTo && MONTH.test(p.forPeriodTo) && p.forPeriodTo >= p.forPeriod ? p.forPeriodTo : p.forPeriod;
  const out: string[] = [];
  let [y, m] = p.forPeriod.split("-").map(Number) as [number, number];
  while (out.length < 36) {
    const s = `${y}-${String(m).padStart(2, "0")}`;
    if (s > to) break;
    out.push(s);
    if (++m > 12) { m = 1; y++; }
  }
  return out;
}

/**
 * Which invoice(s) a payment was made against. A payment for named months points at those months' invoices.
 * Any other payment (NOC, levy, arrears, development charge, custom) points at the flat's latest invoice issued up to the payment month.
 * Returns null when the flat has no matching invoice, so old receipts simply print without invoice details.
 */
export function pickInvoices(p: Pick<Payment, "covers" | "forPeriod" | "forPeriodTo" | "at"> & { occupantId?: string }, invs: { invoiceNo: string; period: string; occupantId?: string }[]): InvoiceRef | null {
  const want = monthsOf(p);
  let hit: { invoiceNo: string; period: string }[];
  const sameAccount = (i: {occupantId?:string}) => !p.occupantId || i.occupantId === p.occupantId;
  if (want.length) hit = invs.filter((i) => want.includes(i.period) && sameAccount(i));
  else {
    const upTo = monthOfAt(p.at);
    const best = invs.filter((i) => i.period <= upTo && sameAccount(i)).sort((a, b) => b.period.localeCompare(a.period))[0];
    hit = best ? [best] : [];
  }
  if (!hit.length) return null;
  hit = [...hit].sort((a, b) => a.period.localeCompare(b.period));
  return { nos: hit.map((i) => i.invoiceNo), periods: hit.map((i) => i.period) };
}

const span = (a: string[]) => (a.length > 1 ? `${a[0]} to ${a[a.length - 1]}` : a[0] ?? "");
export const invoiceNosLabel = (r: InvoiceRef) => span(r.nos);
export const invoiceMonthsLabel = (r: InvoiceRef) => span(r.periods.map(periodWord));

/** What is still owed after this receipt. */
export const remainingLabel = (balancePaise: number, money: (p: number) => string, credit = "Credit", nil = "Nil - fully paid") =>
  balancePaise > 0 ? money(balancePaise) : balancePaise < 0 ? `${nil} (${credit} ${money(-balancePaise)})` : nil;
