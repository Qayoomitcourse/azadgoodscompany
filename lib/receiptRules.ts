/**
 * Pure receipt-numbering rules (no database), so they can be unit tested.
 * The counter equals the highest number in use, or the number reserved by the start / jump settings.
 */
export type Skip = { from: number; to: number };
export type Counter = { _rev: string; value: number; startNo?: number; skips?: Skip[] };


export const maxOf = (a: number[], floor = 0) => a.reduce((m, n) => (n > m ? n : m), floor);


type Rules = Pick<Counter, "startNo" | "skips">;
/** Numbers reserved by the start number or by a deliberate jump forward, even when no receipt uses them. */
const reserved = (c: Rules) => Math.max((c.startNo ?? 1) - 1, ...(c.skips ?? []).map((s) => s.to));
/** Highest number in use, or reserved, or already handed out by the counter. */
export const topOf = (used: number[], c: Rules & { value: number }) => maxOf(used, Math.max(c.value, reserved(c)));
/** The counter value after a receipt is removed: the highest number still in use (the counter's old value is ignored). */
export const topAfterRemoval = (rest: number[], c: Rules) => maxOf(rest, reserved(c));

/** Numbers below the top that are not used and were not skipped on purpose. */
export function missingNumbers(used: number[], c: Rules & { value: number }, cap = 500): number[] {
  const have = new Set(used), skips = c.skips ?? [], out: number[] = [];
  const top = topOf(used, c);
  for (let n = c.startNo ?? 1; n <= top && out.length < cap; n++) {
    if (have.has(n)) continue;
    const s = skips.find((k) => n >= k.from && n <= k.to);
    if (s) { n = s.to; continue; }
    out.push(n);
  }
  return out;
}

