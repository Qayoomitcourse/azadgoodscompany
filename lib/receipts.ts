import "server-only";
import { writer } from "./sanity";

/**
 * Receipt numbering rules
 * -----------------------
 * - Numbers are serial: 1, 2, 3 ... The counter always equals the highest number in use (or the number just before the
 *   configured start, or just before a deliberate jump forward).
 * - Deleting a receipt REMOVES it. Its full details are kept only in the audit log.
 * - Delete the LAST receipt  -> the counter steps back, so the next receipt gets the same number again.
 * - Delete one in the MIDDLE -> the counter stays put, the number becomes a "missing number", and only an admin can
 *   fill it by hand from the Receive page.
 */
export const COUNTER_ID = "counter.receipt";
export type { Skip, Counter } from "./receiptRules";
export { maxOf, topOf, topAfterRemoval, missingNumbers } from "./receiptRules";
import { maxOf, topOf, missingNumbers, type Counter } from "./receiptRules";

export const LIVE = `_type=="payment" && !defined(cancelledAt)`; // legacy "cancelled" documents are never shown

export async function readCounter(): Promise<Counter | null> {
  await writer.createIfNotExists({ _id: COUNTER_ID, _type: "counter", value: 0 });
  return writer.fetch<Counter | null>(`*[_id==$id][0]{_rev,value,startNo,skips}`, { id: COUNTER_ID });
}

/** Everything the Receive and Receipts pages need to know about numbering. */
export async function numberingState() {
  const [c, used] = await Promise.all([readCounter(), writer.fetch<number[]>(`*[${LIVE}].receiptNo`)]);
  const base = c ?? { _rev: "", value: 0 };
  return { next: topOf(used, base) + 1, missing: missingNumbers(used, base), last: maxOf(used) };
}
