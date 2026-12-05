/**
 * Cash that was received but never banked is not necessarily still in the drawer: some of it may have been spent on bills.
 * The books already know how much cash is really in hand, so only that much can still be "waiting to be deposited".
 * Spent cash is assumed to come out of the OLDEST receipts first, so what is still held belongs to the newest receipts.
 * Returns, per receipt id, how much of it is still held (0 if it was spent). Pure, so it can be tested.
 */
export function heldCashByReceipt(undeposited: { _id: string; amountPaise: number; at: string }[], cashInHandPaise: number): Map<string, number> {
  let left = Math.max(cashInHandPaise, 0);
  const held = new Map<string, number>();
  for (const p of [...undeposited].sort((a, b) => b.at.localeCompare(a.at))) { // newest first
    const take = Math.min(p.amountPaise, left);
    held.set(p._id, take);
    left -= take;
  }
  return held;
}

/** Total cash still waiting to be banked: never more than the cash actually in hand. */
export const heldCashTotal = (undeposited: { amountPaise: number }[], cashInHandPaise: number) =>
  Math.min(undeposited.reduce((s, p) => s + p.amountPaise, 0), Math.max(cashInHandPaise, 0));
