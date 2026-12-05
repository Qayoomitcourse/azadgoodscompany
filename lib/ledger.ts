import "server-only";
import { reader } from "./sanity";
import type { Charge, Flat, Payment, Settings } from "./types";
import { pickInvoices } from "./receiptInvoice";
import { ensureCurrentOccupant } from "./occupants";

export const settingsOf = async () => (await reader.fetch<Settings | null>(`*[_id=="settings"][0]`)) ?? {};

export function rateOf(f: Flat, s: Settings): number {
  if (f.monthlyOverride != null) return f.monthlyOverride;
  const base = (f.flatType === "2BHK" ? s.monthly2Bhk : s.monthly3Bhk) ?? 0;
  return f.occupancy === "Vacant" ? (s.monthlyVacant ?? Math.round((base * (s.vacantPercent ?? 100)) / 100)) : base;
}
export const annualOf = (f: Flat, s: Settings) => f.annualOverride ?? (f.occupancy === "Vacant" ? (s.annualVacant ?? (f.flatType === "2BHK" ? s.annual2Bhk : s.annual3Bhk)) : f.flatType === "2BHK" ? s.annual2Bhk : s.annual3Bhk) ?? 0;
export const nocOf = (f: Flat, s: Settings) => f.nocOverride ?? s.noc ?? 0;

/** billed = opening arrears + charges and adjustments; paid = receipts on record (deleted receipts no longer exist; old cancelled ones are ignored); due = billed - paid (positive = owes). */
export { since } from "./ledger-pure";
import { since, totalsOf as totals } from "./ledger-pure";
export const chargeId = (kind: string, period: string, f: Flat) => `charge.${kind}.${period}.${f.number}${f.startedAt ? "." + Date.parse(f.startedAt) : ""}`;
/**
 * Flat numbers (from `flats`) that already carry a charge of this kind for this period.
 * Counts bulk charges AND charges the admin added by hand, so the two can never double up.
 * Period is YYYY-MM for maintenance and YYYY for annual. A re-added flat starts fresh (see `since`).
 */
export async function chargedFlats(kind: "maintenance" | "annual" | "noc", period: string, flats: Flat[]): Promise<Set<string>> {
  const existing = await reader.fetch<{ flat: string; at: string }[]>(`*[_type=="charge" && kind==$k && period==$p]{flat,at}`, { k: kind, p: period });
  return new Set(flats.filter((f) => existing.some((c) => c.flat === f.number && since(f)(c))).map((f) => f.number));
}
export const periodWord = (kind: string, period: string) => (kind === "annual" ? `year ${period}` : `month ${period}`);
export const kindWord = (kind: string) => (kind === "annual" ? "Annual (development) charge" : "Monthly maintenance");

export const totalsOf = totals;
export const dueOf = (f: Flat, charges: Charge[], pays: Payment[]) => totalsOf(f, charges, pays).due;

export async function loadLedger() {
  const flats = await reader.fetch<Flat[]>(`*[_type=="flat" && !defined(deletedAt)] | order(number asc)`);
  const [currentOccupants,legacyRows] = await Promise.all([
    reader.fetch<{_id:string;flat:string}[]>(`*[_type=="occupant" && isCurrent==true]{_id,flat}`),
    reader.fetch<{flat:string}[]>(`*[_type in ["charge","payment","invoice"] && !defined(occupantId)]{flat}`),
  ]);
  const legacyFlats = new Set(legacyRows.map(x=>x.flat));
  const currentMap = new Map(currentOccupants.map(o=>[o.flat,o._id]));
  // One-time, non-destructive migration: legacy flat-level charges, invoices and receipts are assigned to
  // the occupant currently recorded on the flat. Subsequent handovers never rewrite these records.
  for (const f of flats) {
    if (!f.currentOccupantId || currentMap.get(f.number) !== f.currentOccupantId || (f.openingArrears ?? 0) > 0 || legacyFlats.has(f.number)) {
      const id = await ensureCurrentOccupant(f, "migration", (f.startedAt || "2000-01-01").slice(0,10));
      f.currentOccupantId = id;
      f.openingArrears = 0;
    }
  }
  const [charges, pays] = await Promise.all([
    reader.fetch<Charge[]>(`*[_type=="charge"]`),
    reader.fetch<Payment[]>(`*[_type=="payment" && !defined(cancelledAt)] | order(receiptNo desc)`),
  ]);
  const rows = flats.map((f) => ({ flat: f, ...totalsOf(f, charges, pays) }));
  return { flats, charges, pays, rows };
}

export async function flatDue(number: string): Promise<number> {
  const [f, charges, pays] = await Promise.all([
    reader.fetch<Flat | null>(`*[_type=="flat" && number==$n && !defined(deletedAt)][0]`, { n: number }),
    reader.fetch<Charge[]>(`*[_type=="charge" && flat==$n]`, { n: number }),
    reader.fetch<Payment[]>(`*[_type=="payment" && flat==$n && !defined(cancelledAt)]`, { n: number }),
  ]);
  if (!f) throw new Error("Flat not found");
  return dueOf(f, charges, pays);
}

export async function getReceipt(no: number) {
  const p = await reader.fetch<Payment | null>(`*[_type=="payment" && receiptNo==$no && !defined(cancelledAt)][0]`, { no });
  if (!p) return null;
  const [flat, s, invs, occupant] = await Promise.all([
    reader.fetch<Flat | null>(`*[_type=="flat" && number==$n][0]`, { n: p.flat }), settingsOf(),
    reader.fetch<{ invoiceNo: string; period: string; occupantId?:string }[]>(`*[_type=="invoice" && flat==$n]{invoiceNo,period,occupantId}`, { n: p.flat }),
    p.occupantId ? reader.fetch<{personName:string;role:string;mobile?:string}|null>(`*[_type=="occupant" && _id==$id][0]{personName,role,mobile}`,{id:p.occupantId}) : Promise.resolve(null),
  ]);
  return { p, flat, occupant, inv: pickInvoices(p, invs), society: s.societyName || process.env.NEXT_PUBLIC_SOCIETY_NAME || "Karachi Beach Residency" };
}
