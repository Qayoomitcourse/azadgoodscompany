import { describe, expect, it } from "vitest";
import { monthBalanceOf } from "../lib/ledger-pure";
import type { Flat, Charge, Payment } from "../lib/types";

const flat: Flat = { _id: "flat.A-1", number: "A-1", flatType: "2BHK", occupancy: "Owner", ownerName: "Test" };
const charge = (period: string, amountPaise: number): Charge => ({ _id: period, flat: "A-1", kind: "maintenance", period, invoice: period, amountPaise, at: `${period}-01T00:00:00.000Z` });
const payment = (period: string, amountPaise: number): Payment => ({ _id: period, receiptNo: Number(period.slice(-2)), flat: "A-1", amountPaise, mode: "cash", covers: period, at: `${period}-15T00:00:00.000Z`, receivedBy: "admin", balanceAfterPaise: 0 });

describe("flat dashboard month balance", () => {
  it("does not show six cleared months as current payable", () => {
    const charges = Array.from({ length: 6 }, (_, i) => charge(`2026-0${i + 1}`, 2_000_000));
    const pays = Array.from({ length: 6 }, (_, i) => payment(`2026-0${i + 1}`, 2_000_000));
    expect(monthBalanceOf(flat, charges, pays, "2026-06")).toMatchObject({ carryForward: 0, currentCharge: 2_000_000, currentPayments: 2_000_000, currentBalance: 0 });
  });
  it("shows only the current charge when all previous months are cleared", () => {
    const charges = Array.from({ length: 6 }, (_, i) => charge(`2026-0${i + 1}`, 2_000_000));
    const pays = Array.from({ length: 5 }, (_, i) => payment(`2026-0${i + 1}`, 2_000_000));
    expect(monthBalanceOf(flat, charges, pays, "2026-06")).toMatchObject({ carryForward: 0, currentCharge: 2_000_000, currentPayments: 0, currentBalance: 2_000_000 });
  });
  it("carries only the unpaid previous amount", () => {
    const charges = [charge("2026-04", 2_000_000), charge("2026-05", 2_000_000), charge("2026-06", 2_000_000)];
    const pays = [payment("2026-04", 2_000_000), payment("2026-05", 1_000_000)];
    expect(monthBalanceOf(flat, charges, pays, "2026-06")).toMatchObject({ carryForward: 1_000_000, currentCharge: 2_000_000, currentBalance: 3_000_000 });
  });
});


describe("occupant-specific dashboard balances", () => {
  it("does not transfer a former occupant's arrears to the new occupant unless an explicit transfer posting exists", () => {
    const former: Flat = {...flat, currentOccupantId:"occ-new"};
    const charges: Charge[] = [
      {...charge("2026-04", 2_000_000), occupantId:"occ-old"},
      {...charge("2026-06", 2_000_000), occupantId:"occ-new"},
    ];
    expect(monthBalanceOf(former, charges, [], "2026-06", "occ-new")).toMatchObject({carryForward:0,currentCharge:2_000_000,currentBalance:2_000_000});
  });
  it("brings an explicitly transferred responsibility into the new occupant account", () => {
    const current: Flat = {...flat, currentOccupantId:"occ-new"};
    const charges: Charge[] = [
      {...charge("2026-06", 2_000_000), occupantId:"occ-new"},
      {...charge("2026-06", 500_000), _id:"transfer-in", kind:"adjustment", occupantId:"occ-new", note:"Transferred balance"},
    ];
    expect(monthBalanceOf(current, charges, [], "2026-06", "occ-new")).toMatchObject({currentCharge:2_500_000,currentBalance:2_500_000});
  });
});
