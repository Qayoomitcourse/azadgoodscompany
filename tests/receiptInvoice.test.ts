import { describe, expect, it } from "vitest";
import { invoiceMonthsLabel, invoiceNosLabel, monthsOf, pickInvoices, remainingLabel } from "../lib/receiptInvoice";
import { issueDateOf, validDay } from "../lib/invoiceRules";

const invs = [{ invoiceNo: "INV-202609-A-1", period: "2026-09" }, { invoiceNo: "INV-202610-A-1", period: "2026-10" }, { invoiceNo: "INV-202611-A-1", period: "2026-11" }];
const rs = (p: number) => `PKR ${p / 100}`;

describe("receipt and invoice", () => {
  it("lists the months a payment covers", () => expect(monthsOf({ covers: "Monthly maintenance", forPeriod: "2026-10", forPeriodTo: "2026-11" })).toEqual(["2026-10", "2026-11"]));
  it("points a monthly payment at that month's invoice", () => {
    const r = pickInvoices({ covers: "Monthly maintenance", forPeriod: "2026-10", at: "2026-11-02T05:00:00Z" }, invs)!;
    expect(r.nos).toEqual(["INV-202610-A-1"]);
    expect(invoiceMonthsLabel(r)).toBe("October 2026");
  });
  it("shows a range for several months", () => {
    const r = pickInvoices({ covers: "Monthly maintenance", forPeriod: "2026-09", forPeriodTo: "2026-11", at: "2026-11-20T05:00:00Z" }, invs)!;
    expect(invoiceNosLabel(r)).toBe("INV-202609-A-1 to INV-202611-A-1");
  });
  it("uses the latest invoice so far for NOC, levy and other payments", () => expect(pickInvoices({ covers: "NOC fee", at: "2026-10-20T05:00:00Z" }, invs)!.nos).toEqual(["INV-202610-A-1"]));
  it("prints no invoice when the named month has none", () => expect(pickInvoices({ covers: "Monthly maintenance", forPeriod: "2026-12", at: "2026-11-20T05:00:00Z" }, invs)).toBeNull());
  it("says what is still outstanding", () => {
    expect(remainingLabel(150000, rs)).toBe("PKR 1500");
    expect(remainingLabel(0, rs)).toBe("Nil - fully paid");
    expect(remainingLabel(-5000, rs)).toBe("Nil - fully paid (Credit PKR 50)");
  });
});

describe("invoice dates", () => {
  it("uses the stored issue date, or the creation day for older invoices", () => {
    expect(issueDateOf({ issueDate: "2026-11-05", at: "2026-11-21T20:00:00Z" })).toBe("2026-11-05");
    expect(issueDateOf({ at: "2026-11-21T20:00:00Z" })).toBe("2026-11-22"); // 20:00 UTC is already the next day in Karachi
  });
  it("checks a day", () => { expect(validDay("2026-11-10")).toBe(true); expect(validDay("2026-13-10")).toBe(false); });
});
