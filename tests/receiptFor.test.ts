import { describe, expect, it } from "vitest";
import { readFor } from "../lib/receiptFor";
import { forLabel } from "../lib/format";
import { buildInvoice } from "../lib/invoiceRules";
import type { Charge, Flat } from "../lib/types";

const form = (o: Record<string, string>) => (k: string) => o[k] ?? "";
describe("what a receipt is for", () => {
  it("keeps the month for maintenance", () => expect(readFor(form({ covers: "Monthly maintenance", forPeriod: "2026-11" }))).toEqual({ covers: "Monthly maintenance", forPeriod: "2026-11" }));
  it("accepts several months", () => expect(readFor(form({ covers: "Monthly maintenance", forPeriod: "2026-09", forPeriodTo: "2026-11" })).forPeriodTo).toBe("2026-11"));
  it("rejects a backwards range", () => expect(() => readFor(form({ covers: "Monthly maintenance", forPeriod: "2026-11", forPeriodTo: "2026-09" }))).toThrow());
  it("uses typed text for Other, and needs it", () => {
    expect(readFor(form({ covers: "Other", coversOther: "Parking fee" })).covers).toBe("Parking fee");
    expect(() => readFor(form({ covers: "Other" }))).toThrow();
  });
  it("labels", () => expect(forLabel({ covers: "Monthly maintenance", forPeriod: "2026-11" })).toBe("Monthly maintenance · November 2026"));
});
describe("invoice with a charge raised for a past month", () => {
  const flat = { _id: "f", number: "A-1", flatType: "2BHK", occupancy: "Vacant", ownerName: "X", openingArrears: 50000 } as Flat;
  it("lists charges tagged with the invoice month and shows arrears separately", () => {
    const c: Charge = { _id: "c", flat: "A-1", kind: "annual", amountPaise: 200000, period: "2026", at: "2026-11-22T05:00:00Z", invoice: "2026-09" };
    const inv = buildInvoice(flat, [c], [], "2026-09")!;
    expect(inv.lines).toHaveLength(1);
    expect(inv.previousPaise).toBe(50000);
    expect(inv.totalPaise).toBe(250000);
  });
});
