import { describe, expect, it } from "vitest";
import { buildInvoice, dueDateOf, invoiceNo } from "../lib/invoiceRules";
import type { Charge, Flat, Payment } from "../lib/types";

const flat = { _id: "f", number: "A-1", flatType: "2BHK", occupancy: "Owner", ownerName: "X", openingArrears: 100000 } as Flat;
const ch = (kind: string, amountPaise: number, at: string, period?: string): Charge => ({ _id: kind + at, flat: "A-1", kind, amountPaise, period, at });
const pay = (amountPaise: number): Payment => ({ _id: "p", receiptNo: 1, flat: "A-1", amountPaise, mode: "cash", covers: "x", at: "2026-10-05T10:00:00Z", receivedBy: "s", balanceAfterPaise: 0 });

describe("invoice", () => {
  it("lists this month's charges and carries the rest forward", () => {
    const charges = [ch("maintenance", 500000, "2026-10-02T05:00:00Z", "2026-10"), ch("maintenance", 500000, "2026-11-02T05:00:00Z", "2026-11")];
    const inv = buildInvoice(flat, charges, [pay(300000)], "2026-11")!;
    expect(inv.totalPaise).toBe(100000 + 1000000 - 300000);
    expect(inv.lines).toHaveLength(1);
    expect(inv.previousPaise).toBe(inv.totalPaise - 500000);
  });
  it("makes no invoice for a flat that owes nothing", () => expect(buildInvoice(flat, [], [pay(100000)], "2026-11")).toBeNull());
  it("numbers and dates", () => { expect(invoiceNo("2026-11", "A-1")).toBe("INV-202611-A-1"); expect(dueDateOf("2026-11", 10)).toBe("2026-11-10"); });
});
