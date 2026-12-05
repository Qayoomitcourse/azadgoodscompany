import { describe, it, expect } from "vitest";
import { heldCashByReceipt, heldCashTotal } from "@/lib/cash-pure";

const pays = [
  { _id: "a", amountPaise: 500000, at: "2026-11-01T10:00:00Z" },
  { _id: "b", amountPaise: 300000, at: "2026-11-20T10:00:00Z" },
];

describe("held cash", () => {
  it("is everything when no cash was spent", () => {
    expect(heldCashTotal(pays, 800000)).toBe(800000);
    expect([...heldCashByReceipt(pays, 800000).values()]).toEqual([300000, 500000]);
  });
  it("is zero when all the received cash was spent on bills", () => {
    expect(heldCashTotal(pays, 0)).toBe(0);
    expect([...heldCashByReceipt(pays, 0).values()].every((v) => v === 0)).toBe(true);
  });
  it("assumes the oldest receipts were spent first", () => {
    const m = heldCashByReceipt(pays, 400000);
    expect(m.get("b")).toBe(300000);
    expect(m.get("a")).toBe(100000);
  });
  it("never goes below zero or above what was received", () => {
    expect(heldCashTotal(pays, -50000)).toBe(0);
    expect(heldCashTotal(pays, 9999999)).toBe(800000);
  });
});
