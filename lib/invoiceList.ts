import "server-only";
import { loadLedger, settingsOf } from "./ledger";
import { reader } from "./sanity";
import { monthStr } from "./books";
import { todayOf } from "./invoiceRules";
import { monthBalanceOf } from "./ledger-pure";
import type { Invoice } from "./invoices";
import type { Flat } from "./types";

export type OccupantRow = { _id: string; flat: string; personName: string; role: string; mobile?: string; startDate: string; endDate?: string; isCurrent: boolean };

/** Invoice categories: by payment status, by whether it was issued, and by the flat's type or occupancy. */
export const CATEGORIES: { group: string; items: [string, string][] }[] = [
  { group: "Payment status", items: [["unpaid", "Unpaid"], ["partial", "Part paid"], ["overdue", "Overdue"], ["paid", "Paid"]] },
  { group: "Issue", items: [["issued", "Issued"], ["not-issued", "Not issued"]] },
  { group: "Flat category", items: [["2BHK", "2BHK flats"], ["3BHK", "3BHK flats"], ["Owner", "Owner-occupied"], ["Tenant", "Tenanted"], ["Vacant", "Vacant"]] },
];
export const categoryLabel = (c: string) => (c === "all" ? "All invoices" : CATEGORIES.flatMap((g) => g.items).find((x) => x[0] === c)?.[1] ?? c);

/**
 * The invoices of one month (or, with a search or `allMonths`, of every month), narrowed by search text and by one category.
 * Invoices of deleted flats are left out. Used by the Invoices page and by the bulk PDF download, so both agree on what each category means.
 */
export async function loadInvoiceList(o: { month?: string; q?: string; filter?: string; allMonths?: boolean }) {
  const month = /^\d{4}-\d{2}$/.test(o.month ?? "") ? o.month! : monthStr();
  const q = (o.q ?? "").trim().toLowerCase();
  const filter = o.filter ?? "all";
  const wide = !!q || !!o.allMonths; // a search (or "all months") looks through every month
  const L = await loadLedger();
  const [S, invs, occupants] = await Promise.all([
    settingsOf(),
    reader.fetch<Invoice[]>(wide ? `*[_type=="invoice"] | order(period desc, flat asc)` : `*[_type=="invoice" && period==$p] | order(flat asc)`, { p: month }),
    reader.fetch<OccupantRow[]>(`*[_type=="occupant"]{_id,flat,personName,role,mobile,startDate,endDate,isCurrent}`),
  ]);
  const rowOf = new Map<string, Flat>(L.flats.map((f) => [f.number, f] as [string, Flat]));
  const occupantOf = new Map<string, OccupantRow>(occupants.map((x) => [x._id, x] as [string, OccupantRow]));
  const dueForInvoice = (i: Invoice) => i.occupantId
    ? L.charges.filter((c) => c.occupantId === i.occupantId).reduce((a, c) => a + c.amountPaise, 0) - L.pays.filter((p) => p.occupantId === i.occupantId).reduce((a, p) => a + p.amountPaise, 0)
    : (rowOf.get(i.flat) ? monthBalanceOf(rowOf.get(i.flat)!, L.charges, L.pays, i.period).currentBalance : 0);
  const alive = invs.filter((i) => rowOf.has(i.flat));
  const searched = q ? alive.filter((i) => { const f = rowOf.get(i.flat)!; return `${i.invoiceNo} ${i.flat} ${i.period} ${f.ownerName} ${f.tenant?.name ?? ""} ${occupantOf.get(i.occupantId ?? "")?.personName ?? ""}`.toLowerCase().includes(q); }) : alive;
  const live = searched.filter((i) => {
    const due = Math.max(dueForInvoice(i), 0), f = rowOf.get(i.flat)!;
    switch (filter) {
      case "issued": return i.issued !== false;
      case "not-issued": return i.issued === false;
      case "paid": return due === 0;
      case "partial": return due > 0 && due < i.totalPaise;
      case "unpaid": return due >= i.totalPaise;
      case "overdue": return due > 0 && todayOf() > i.dueDate;
      case "2BHK": case "3BHK": return f.flatType === filter;
      case "Owner": case "Tenant": case "Vacant": return f.occupancy === filter;
      default: return true;
    }
  });
  return { month, q, filter, L, S, rowOf, occupantOf, dueForInvoice, alive, live, invs };
}
