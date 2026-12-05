import { describe, expect, it } from "vitest";
import { missingNumbers, topAfterRemoval, topOf, type Counter } from "../lib/receiptRules";

/** A tiny in-memory copy of how the app creates and deletes receipts, using the same rule helpers. */
class Book {
  c: Pick<Counter, "value" | "startNo" | "skips">;
  docs = new Set<number>();
  constructor(c: Pick<Counter, "value" | "startNo" | "skips"> = { value: 0 }) { this.c = { ...c }; }
  create(wanted?: number) {
    const used = [...this.docs], top = topOf(used, this.c);
    if (wanted && !missingNumbers(used, this.c).includes(wanted)) throw new Error("not a missing number");
    const no = wanted ?? top + 1;
    this.docs.add(no); this.c.value = Math.max(top, no);
    return no;
  }
  del(no: number) { this.docs.delete(no); this.c.value = topAfterRemoval([...this.docs], this.c); }
  state() {
    const u = [...this.docs].sort((a, b) => a - b);
    return { used: u, next: topOf(u, this.c) + 1, missing: missingNumbers(u, this.c) };
  }
}
const book = (n: number) => { const b = new Book(); for (let i = 0; i < n; i++) b.create(); return b; };

describe("receipt numbers", () => {
  it("are serial", () => expect(book(3).state()).toEqual({ used: [1, 2, 3], next: 4, missing: [] }));

  it("reuse the number when the LAST receipt is deleted", () => {
    const b = book(3); b.del(3);
    expect(b.state().next).toBe(3);
    expect(b.create()).toBe(3);
  });

  it("leave a missing number when a MIDDLE receipt is deleted", () => {
    const b = book(3); b.del(2);
    expect(b.state()).toEqual({ used: [1, 3], next: 4, missing: [2] });
  });

  it("let admin fill a missing number, but nothing else", () => {
    const b = book(3); b.del(2);
    expect(() => b.create(3)).toThrow();   // in use
    expect(() => b.create(9)).toThrow();   // beyond the series
    expect(b.create(2)).toBe(2);
    expect(b.state()).toEqual({ used: [1, 2, 3], next: 4, missing: [] });
  });

  it("collapse the series when the last receipt goes after a gap", () => {
    const b = book(3); b.del(2); b.del(3);
    expect(b.state()).toEqual({ used: [1], next: 2, missing: [] });
  });

  it("track several gaps and the first receipt", () => {
    const b = book(5); b.del(2); b.del(4);
    expect(b.state().missing).toEqual([2, 4]);
    b.create(4);
    expect(b.state().missing).toEqual([2]);
    const c = book(3); c.del(1);
    expect(c.state().missing).toEqual([1]);
  });

  it("do not report numbers before a custom start as missing", () => {
    const b = new Book({ value: 99, startNo: 100 });
    expect(b.state()).toEqual({ used: [], next: 100, missing: [] });
    b.create(); b.create(); b.del(100);
    expect(b.state()).toEqual({ used: [101], next: 102, missing: [100] });
    b.del(101);
    expect(b.state().next).toBe(100);
  });

  it("do not report a deliberate jump as missing, and reuse the jump target", () => {
    const b = book(50);
    b.c = { value: 99, skips: [{ from: 51, to: 99 }] };
    expect(b.state().missing).toEqual([]);
    expect(b.create()).toBe(100);
    b.del(100);
    expect(b.state().next).toBe(100);
  });
});
