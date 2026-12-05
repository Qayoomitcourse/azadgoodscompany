/** Database-free copies of the ledger sums, so tests and pure rules can import them without the server-only Sanity client. */
import type { Charge, Flat, Payment } from "./types";
export const since = (f: Flat) => (x: { at: string }) => !f.startedAt || x.at >= f.startedAt;
export function totalsOf(f: Flat, charges: Charge[], pays: Payment[]) {
  const billed = (f.openingArrears ?? 0) + charges.filter((x) => x.flat === f.number && since(f)(x)).reduce((a, x) => a + x.amountPaise, 0);
  const paid = pays.filter((x) => x.flat === f.number && !x.cancelledAt && since(f)(x)).reduce((a, x) => a + x.amountPaise, 0);
  return { billed, paid, due: billed - paid };
}


/** Dashboard-only balance: current month charges plus unpaid balance brought forward.
 * Historical paid invoices are excluded from the payable figure. Payments in the selected
 * month reduce the carried/current balance, but historical totals remain available separately.
 */
export function monthBalanceOf(f: Flat, charges: Charge[], pays: Payment[], month: string, occupantId?: string) {
  const liveCharges = charges.filter((x) => x.flat === f.number && since(f)(x) && (!occupantId || x.occupantId === occupantId));
  const livePays = pays.filter((x) => x.flat === f.number && !x.cancelledAt && since(f)(x) && (!occupantId || x.occupantId === occupantId));
  const chargeMonth = (x: Charge) => x.invoice || (/^\d{4}-\d{2}$/.test(x.period || "") ? x.period! : x.at.slice(0, 7));
  const opening = (f.openingArrears ?? 0) + liveCharges.filter((x) => chargeMonth(x) < month).reduce((a, x) => a + x.amountPaise, 0) - livePays.filter((x) => x.at.slice(0, 7) < month).reduce((a, x) => a + x.amountPaise, 0);
  const carryForward = Math.max(0, opening);
  const currentCharge = liveCharges.filter((x) => chargeMonth(x) === month).reduce((a, x) => a + x.amountPaise, 0);
  const currentPayments = livePays.filter((x) => x.at.slice(0, 7) === month).reduce((a, x) => a + x.amountPaise, 0);
  const currentBalance = carryForward + currentCharge - currentPayments;
  return { carryForward, currentCharge, currentPayments, currentBalance, credit: Math.max(0, -currentBalance) };
}
