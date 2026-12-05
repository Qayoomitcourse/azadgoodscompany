import "server-only";
import { reader } from "./sanity";
import { loadLedger, since, rateOf, settingsOf } from "./ledger";
import { loadBooks, TZ } from "./books";
import { catLabel, isPaid, paidMonth, expMonth, EXPENSE_CATS, type Charge, type Flat, type Payment } from "./types";
import { rno, forLabel } from "./format";
import { bucketOf, periodsBetween, type Group } from "./periods";
import { monthBalanceOf } from "./ledger-pure";
import { monthStr } from "./books";

export type Cell = string | number;
export type Report = {
  title: string; subtitle: string; cols: string[]; money: number[]; // money = indexes of columns that hold rupee amounts
  rows: Cell[][]; total?: Cell[]; bold?: number[]; /* row numbers drawn as group headings */ summary: { label: string; value: number; count?: boolean }[];
};
export type Query = { type: string; from: string; to: string; flat?: string; occupant?: string; category?: string; view?: string; group?: string; mode?: string };
export const REPORTS = [
  ["overview", "Current month balances"], ["dues", "Occupant outstanding"], ["statement", "Flat statement"], ["charges", "Charges"], ["collection", "Collections"],
  ["expenses", "Expenses"], ["payables", "Bills outstanding"], ["income", "Income vs expenses"],
] as const;
/** Reports that can be shown month by month (default) or as a full list. */
export const HAS_VIEW = ["charges", "collection", "expenses"];

export const day = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: TZ });
const r = (p: number) => p / 100;
const sum = <T,>(a: T[], f: (x: T) => number) => a.reduce((s, x) => s + f(x), 0);
const group = <T,>(a: T[], key: (x: T) => string, val: (x: T) => number) => {
  const m = new Map<string, number>();
  a.forEach((x) => m.set(key(x), (m.get(key(x)) ?? 0) + val(x)));
  return [...m.entries()].sort((x, y) => y[1] - x[1]).map(([label, value]) => ({ label, value: r(value) }));
};
const mon = (m: string) => new Date(`${m}-01`).toLocaleString("en-GB", { month: "short", year: "numeric" });
const rangeText = (q: Query) => `${q.from} to ${q.to}`;
const effDate = (e: { period?: string; date: string }) => (e.period ? `${e.period}-01` : e.date); // bills sit in the month they belong to


export type ReceiptLookups = { owner: Map<string, string>; occupantNames: Map<string, string> };
export async function receiptLookups(): Promise<ReceiptLookups> {
  const [flats, occupants] = await Promise.all([reader.fetch<{ number: string; ownerName: string }[]>(`*[_type=="flat"]{number,ownerName}`), reader.fetch<{ _id: string; personName: string; role: string }[]>(`*[_type=="occupant"]{_id,personName,role}`)]);
  return { owner: new Map(flats.map((f) => [f.number, f.ownerName])), occupantNames: new Map(occupants.map((o) => [o._id, `${o.personName} (${o.role})`])) };
}

const money2 = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
const RCOLS = ["Date", "Receipt No.", "Flat", "Paid by", "For", "Mode", "Reference", "Received by", "Amount"];
const RMODE = 5; // index of the Mode column, where a group heading shows its cash / bank split

/**
 * Every receipt with its flat, number, date, mode and reference. With `group` the receipts sit under a heading for each
 * day, week or month (count, cash, bank and total); without it they are one list in receipt-number order.
 */
export function receiptDetailReport(list: Payment[], lk: ReceiptLookups, o: { title: string; subtitle: string; group?: Group }): Report {
  const line = (p: Payment): Cell[] => [day(p.at), rno(p.receiptNo), p.flat, lk.occupantNames.get(p.occupantId ?? "") ?? `${lk.owner.get(p.flat) ?? ""} (flat account)`.trim(), forLabel(p), p.mode === "cash" ? "Cash" : "Bank", p.utr ?? "", p.receivedBy ?? "", r(p.amountPaise)];
  const total = sum(list, (p) => p.amountPaise), cash = sum(list.filter((p) => p.mode === "cash"), (p) => p.amountPaise), bank = total - cash;
  const rows: Cell[][] = [], bold: number[] = [];
  if (!o.group) {
    [...list].sort((a, b) => a.receiptNo - b.receiptNo).forEach((p) => rows.push(line(p)));
  } else {
    const g = o.group, groups = new Map<string, { label: string; items: Payment[] }>();
    [...list].sort((a, b) => day(a.at).localeCompare(day(b.at)) || a.receiptNo - b.receiptNo).forEach((p) => {
      const b = bucketOf(day(p.at), g); const e = groups.get(b.key) ?? { label: b.label, items: [] }; e.items.push(p); groups.set(b.key, e);
    });
    [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0])).forEach(([, e]) => {
      const c = sum(e.items.filter((p) => p.mode === "cash"), (p) => p.amountPaise), t = sum(e.items, (p) => p.amountPaise);
      const head: Cell[] = RCOLS.map(() => ""); head[0] = `${e.label}  (${e.items.length} receipt${e.items.length === 1 ? "" : "s"})`; head[RMODE] = `Cash ${money2(r(c))} / Bank ${money2(r(t - c))}`; head[8] = r(t);
      bold.push(rows.length); rows.push(head);
      e.items.forEach((p) => rows.push(line(p)));
    });
  }
  return {
    title: o.title, subtitle: o.subtitle, cols: RCOLS, money: [8], rows, bold,
    total: ["Total", `${list.length} receipt${list.length === 1 ? "" : "s"}`, "", "", "", "", "", "", r(total)],
    summary: [{ label: "Total received", value: r(total) }, { label: "Receipts", value: list.length, count: true }, { label: "Cash", value: r(cash) }, { label: "Bank", value: r(bank) },
      ...group(list, (p) => p.covers, (p) => p.amountPaise).map((x) => ({ label: `For: ${x.label}`, value: x.value }))],
  };
}

export async function buildReport(q: Query): Promise<Report> {
  const inRange = (s: string) => s >= q.from && s <= q.to;
  const monthsIn = () => {
    const out: string[] = [];
    let [y, m] = q.from.slice(0, 7).split("-").map(Number);
    while (out.length < 36) { const k = `${y}-${String(m).padStart(2, "0")}`; if (k > q.to.slice(0, 7)) break; out.push(k); if (++m > 12) { m = 1; y++; } }
    return out;
  };
  const colTotals = (rows: Cell[][], idx: number[]) => idx.map((i) => rows.reduce((s, x) => s + (x[i] as number), 0));

  const cm = (c: Charge) => (/^\d{4}-\d{2}$/.test(c.period ?? "") ? c.period! : day(c.at).slice(0, 7));
  /** Only what is live today: flats that still exist, records since a flat was re-added, and no cancelled receipts. */
  const current = (L: Awaited<ReturnType<typeof loadLedger>>) => {
    const fm = new Map(L.flats.map((f) => [f.number, f]));
    return {
      charges: L.charges.filter((c) => { const f = fm.get(c.flat); return !!f && since(f)(c); }),
      pays: L.pays.filter((p) => { const f = fm.get(p.flat); return !!f && !p.cancelledAt && since(f)(p); }),
    };
  };

  if (q.type === "dues") {
    const L = await loadLedger();
    const occupants = await reader.fetch<{_id:string;flat:string;personName:string;role:string;isCurrent:boolean}[]>(`*[_type=="occupant"]{_id,flat,personName,role,isCurrent}`);
    const rows = occupants.map(o=>{const charges=L.charges.filter(c=>c.occupantId===o._id), pays=L.pays.filter(p=>p.occupantId===o._id);const billed=sum(charges,c=>c.amountPaise),paid=sum(pays,p=>p.amountPaise);return {o,billed,paid,due:billed-paid}}).filter(x=>x.due>0).sort((a,b)=>b.due-a.due);
    return { title:"Outstanding dues by occupant", subtitle:`Current and former occupant accounts with an unpaid balance. Former occupants remain separately collectible unless responsibility was transferred. ${rows.length} accounts.`, cols:["Flat","Occupant","Role","Account","Charged","Paid","Balance due"], money:[4,5,6], rows:rows.map(x=>[x.o.flat,x.o.personName,x.o.role,x.o.isCurrent?"Current":"Former",r(x.billed),r(x.paid),r(x.due)]), total:["Total","","","",r(sum(rows,x=>x.billed)),r(sum(rows,x=>x.paid)),r(sum(rows,x=>x.due))], summary:[{label:"Occupant accounts with dues",value:rows.length,count:true},{label:"Total outstanding",value:r(sum(rows,x=>x.due))}] };
  }

  if (q.type === "overview") {
    const L = await loadLedger(), st = await settingsOf(), month=monthStr();
    const rows = L.flats.map(f=>{const b=monthBalanceOf(f,L.charges,L.pays,month,f.currentOccupantId);return [f.number,f.ownerName,f.tenant?.name??"",f.flatType,f.occupancy,r(rateOf(f,st)),r(b.currentCharge),r(b.carryForward),r(b.currentPayments),r(b.currentBalance)] as Cell[]});
    return { title:"Current month charges and outstanding", subtitle:`Current occupant balances for ${month}: current charges plus only unpaid carry-forward, less payments received this month. Historical paid invoices are excluded.`, cols:["Flat","Owner","Tenant","Type","Occupancy","Monthly rate","Current charge","Carry forward","Received this month","Current outstanding"], money:[5,6,7,8,9], rows, total:["Total","","","","","",...colTotals(rows,[6,7,8,9])], summary:[{label:"Current charges",value:sum(rows,x=>x[6] as number)},{label:"Carry forward",value:sum(rows,x=>x[7] as number)},{label:"Collected this month",value:sum(rows,x=>x[8] as number)},{label:"Current outstanding",value:sum(rows,x=>Math.max(x[9] as number,0))}] };
  }

  if (q.type === "statement") {
    const no = (q.flat ?? "").trim().toUpperCase().split(/[ ·]/)[0];
    const L = await loadLedger();
    const occupants = await reader.fetch<{_id:string;flat:string;personName:string;role:string;isCurrent:boolean}[]>(`*[_type=="occupant"]{_id,flat,personName,role,isCurrent}`);
    const selectedFlatNo = no || (q.occupant ? occupants.find(o=>o._id===q.occupant)?.flat ?? "" : "");
    const { charges, pays } = current(L);
    if (selectedFlatNo) {
      const f = L.flats.find((x) => x.number === selectedFlatNo);
      const base = { title: `Flat statement ${selectedFlatNo}`, cols: ["Date", "Particulars", "Charged", "Received", "Balance"], money: [2, 3, 4], rows: [] as Cell[][], summary: [] as Report["summary"] };
      if (!f) return { ...base, subtitle: "Flat not found. It may have been deleted." };
      const selectedOccupant = q.occupant ? occupants.find(o=>o._id===q.occupant && o.flat===selectedFlatNo) : undefined;
      const accountCharges = charges.filter(c=>c.flat===selectedFlatNo && (!q.occupant || c.occupantId===q.occupant));
      const accountPays = pays.filter(p=>p.flat===selectedFlatNo && (!q.occupant || p.occupantId===q.occupant));
      const personName = (id?:string) => occupants.find(o=>o._id===id)?.personName || "Legacy flat account";
      const lines: { at: string; text: string; ch: number; rc: number }[] = [];
      if (!q.occupant && f.openingArrears) lines.push({ at: "", text: "Opening balance (brought forward)", ch: f.openingArrears, rc: 0 });
      accountCharges.forEach((c) => lines.push({ at: c.at, text: `${personName(c.occupantId)} · ${c.kind}${c.period ? ` ${c.period}` : ""}${c.note ? ` · ${c.note}` : ""}`, ch: c.amountPaise, rc: 0 }));
      accountPays.forEach((p) => lines.push({ at: p.at, text: `${personName(p.occupantId)} · Receipt No. ${rno(p.receiptNo)} · ${p.covers} · ${p.mode}`, ch: 0, rc: p.amountPaise }));
      lines.sort((a, b) => a.at.localeCompare(b.at));
      let bal = 0;
      const rows = lines.map((l) => { bal += l.ch - l.rc; return [l.at ? day(l.at) : "", l.text, l.ch ? r(l.ch) : "", l.rc ? r(l.rc) : "", r(bal)] as Cell[]; });
      const tc = sum(lines, (l) => l.ch), trc = sum(lines, (l) => l.rc);
      return { ...base, rows, subtitle: `${selectedOccupant ? `${selectedOccupant.personName} (${selectedOccupant.role}) · ` : "All occupant accounts · "}${f.ownerName}${f.tenant?.name ? ` · Tenant ${f.tenant.name}` : ""} · ${f.flatType} · ${f.occupancy}. Current entries only: cancelled receipts and entries from before a flat was re-added are not shown.`, total: ["Total", "", r(tc), r(trc), r(tc - trc)], summary: [{ label: tc - trc >= 0 ? "Balance due" : "Credit", value: r(Math.abs(tc - trc)) }] };
    }
    // No flat chosen: every flat, so a flat that was never charged cannot hide.
    const st = await settingsOf(), months = monthsIn(), lo = q.from.slice(0, 7), hi = q.to.slice(0, 7);
    let okN = 0, badN = 0;
    const rows = L.flats.map((f) => {
      const fc = charges.filter((c) => c.flat === f.number), fp = pays.filter((p) => p.flat === f.number);
      const open = (f.openingArrears ?? 0) + sum(fc.filter((c) => cm(c) < lo), (c) => c.amountPaise) - sum(fp.filter((p) => day(p.at).slice(0, 7) < lo), (p) => p.amountPaise);
      const chg = sum(fc.filter((c) => cm(c) >= lo && cm(c) <= hi), (c) => c.amountPaise), rec = sum(fp.filter((p) => day(p.at).slice(0, 7) >= lo && day(p.at).slice(0, 7) <= hi), (p) => p.amountPaise);
      const have = new Set(fc.filter((c) => c.kind === "maintenance").map(cm)), missing = months.filter((k) => !have.has(k));
      const status = !missing.length ? "Charged" : missing.length === months.length ? "NOT CHARGED" : `Missing: ${missing.map(mon).join(", ")}`;
      if (missing.length) badN++; else okN++;
      return [f.number, f.ownerName, f.tenant?.name ?? "", f.flatType, f.occupancy, r(rateOf(f, st)), r(open), r(chg), r(rec), r(open + chg - rec), status] as Cell[];
    });
    return {
      title: "Flat statement: all flats", subtitle: `Every current flat for ${rangeText(q)}: opening balance, charged, received and closing balance, with a check that monthly maintenance was charged for each month. Type a flat number above for its full ledger. ${rows.length} flats.`,
      cols: ["Flat", "Owner", "Tenant", "Type", "Occupancy", "Monthly rate", "Opening balance", "Charged", "Received", "Closing balance", "Maintenance charge"], money: [5, 6, 7, 8, 9], rows, total: ["Total", "", "", "", "", "", ...colTotals(rows, [6, 7, 8, 9]), ""],
      summary: [{ label: "Flats", value: rows.length, count: true }, { label: "Fully charged", value: okN, count: true }, { label: "Not charged or missing a month", value: badN, count: true },
        { label: "Charged", value: sum(rows, (x) => x[7] as number) }, { label: "Received", value: sum(rows, (x) => x[8] as number) }, { label: "Closing balance", value: sum(rows, (x) => x[9] as number) }],
    };
  }

  if (q.type === "charges") {
    const L = await loadLedger();
    const [flats, occupants] = await Promise.all([reader.fetch<Flat[]>(`*[_type=="flat"]{number,ownerName}`), reader.fetch<{_id:string;personName:string;role:string}[]>(`*[_type=="occupant"]{_id,personName,role}`)]);
    const occupantNames = new Map(occupants.map(o=>[o._id,`${o.personName} (${o.role})`]));
    const KINDS: [string, string][] = [["maintenance", "Monthly maintenance"], ["annual", "Annual / development"], ["noc", "NOC fee"], ["levy", "Extra levy"], ["adjustment", "Adjustments (+/−)"], ["other", "Other"]];
    const kindOf = (c: Charge) => (KINDS.some((k) => k[0] === c.kind) ? c.kind : "other");
    const kindName = (c: Charge) => KINDS.find((k) => k[0] === kindOf(c))![1];
    const lo = q.from.slice(0, 7), hi = q.to.slice(0, 7);
    const list = current(L).charges.filter((c) => cm(c) >= lo && cm(c) <= hi);
    if (q.view === "detail") {
      const owner = new Map(flats.map((f) => [f.number, f.ownerName]));
      const rows = [...list].sort((a, b) => cm(a).localeCompare(cm(b)) || a.flat.localeCompare(b.flat)).map((c) => [cm(c), c.flat, owner.get(c.flat) ?? "", occupantNames.get(c.occupantId ?? "") ?? "Legacy flat account", kindName(c), c.note ?? "", c.by ?? "", day(c.at), r(c.amountPaise)] as Cell[]);
      return { title: "Charges list", subtitle: `Every charge for ${rangeText(q)}, by the month it belongs to and the occupant account responsible.`, cols: ["For month", "Flat", "Owner", "Occupant account", "Type", "Note", "Added by", "Added on", "Amount"], money: [8], rows, total: ["Total", "", "", "", "", "", "", "", r(sum(list, (c) => c.amountPaise))], summary: [{ label: "Total charged", value: r(sum(list, (c) => c.amountPaise)) }, ...group(list, kindName, (c) => c.amountPaise)] };
    }
    const rows = monthsIn().map((k) => { const mc = list.filter((c) => cm(c) === k); return [mon(k), ...KINDS.map(([kk]) => r(sum(mc.filter((c) => kindOf(c) === kk), (c) => c.amountPaise))), r(sum(mc, (c) => c.amountPaise))] as Cell[]; });
    const idx = KINDS.map((_, i) => i + 1).concat(KINDS.length + 1);
    return { title: "Charges for the months", subtitle: `Amounts billed to flats, month by month (${rangeText(q)}). Choose "Full list" to see flat-wise charges.`, cols: ["Month", ...KINDS.map((k) => k[1]), "Total charged"], money: idx, rows, total: ["Total", ...colTotals(rows, idx)], summary: [{ label: "Total charged", value: r(sum(list, (c) => c.amountPaise)) }, ...group(list, kindName, (c) => c.amountPaise)] };
  }

  if (q.type === "expenses" && q.view !== "detail") {
    const B = await loadBooks();
    const live = B.live.filter((e) => { const m = expMonth(e); return m >= q.from.slice(0, 7) && m <= q.to.slice(0, 7); });
    const cats = ["salary", "electricity", "water", "misc"].map((k) => EXPENSE_CATS.find((c) => c.key === k)!);
    const rows = monthsIn().map((k) => { const me = live.filter((e) => expMonth(e) === k); return [mon(k), ...cats.map((c) => r(sum(me.filter((e) => e.category === c.key), (e) => e.amountPaise))), r(sum(me, (e) => e.amountPaise)), r(sum(me.filter(isPaid), (e) => e.amountPaise)), r(sum(me.filter((e) => !isPaid(e)), (e) => e.amountPaise))] as Cell[]; });
    const idx = [1, 2, 3, 4, 5, 6, 7];
    return {
      title: "Expenses for the months", subtitle: `Salary, electricity, water and other bills month by month (${rangeText(q)}), by the month each bill belongs to. Cancelled entries are left out. Choose "Full list" for every bill.`,
      cols: ["Month", "Salary", "Electricity", "Water", "Other", "Total bills", "Paid", "Outstanding"], money: idx, rows, total: ["Total", ...colTotals(rows, idx)],
      summary: [...cats.map((c) => ({ label: c.label, value: r(sum(live.filter((e) => e.category === c.key), (e) => e.amountPaise)) })), { label: "Total bills", value: r(sum(live, (e) => e.amountPaise)) }, { label: "Paid", value: r(sum(live.filter(isPaid), (e) => e.amountPaise)) }, { label: "Outstanding", value: r(sum(live.filter((e) => !isPaid(e)), (e) => e.amountPaise)) },
        { label: "Paid from cash", value: r(sum(live.filter((e) => isPaid(e) && e.mode === "cash"), (e) => e.amountPaise)) }, { label: "Paid from bank", value: r(sum(live.filter((e) => isPaid(e) && e.mode === "bank"), (e) => e.amountPaise)) },
        ...group(live.filter((e) => e.category === "salary"), (e) => `Salary: ${e.payee || "(no name)"}`, (e) => e.amountPaise),
        ...group(live.filter((e) => e.category === "electricity"), (e) => `Electricity: ${e.payee || "(no name)"}`, (e) => e.amountPaise),
        ...group(live.filter((e) => e.category === "water"), (e) => `Water: ${e.payee || "(no name)"}`, (e) => e.amountPaise)],
    };
  }

  if (q.type === "expenses" || q.type === "payables") {
    const B = await loadBooks();
    const payables = q.type === "payables";
    const cat = q.category && q.category !== "all" ? q.category : "";
    const list = B.live.filter((e) => (payables ? !isPaid(e) : inRange(effDate(e))) && (!cat || e.category === cat))
      .sort((a, b) => effDate(a).localeCompare(effDate(b)));
    const paid = list.filter(isPaid), out = list.filter((e) => !isPaid(e));
    const summary = payables
      ? [{ label: "Total outstanding", value: r(sum(out, (e) => e.amountPaise)) }, ...group(out, (e) => catLabel(e.category), (e) => e.amountPaise)]
      : [
        { label: "Total bills", value: r(sum(list, (e) => e.amountPaise)) }, { label: "Paid", value: r(sum(paid, (e) => e.amountPaise)) },
        { label: "Outstanding", value: r(sum(out, (e) => e.amountPaise)) },
        ...group(list, (e) => catLabel(e.category), (e) => e.amountPaise),
        { label: "Paid from cash", value: r(sum(paid.filter((e) => e.mode === "cash"), (e) => e.amountPaise)) }, { label: "Paid from bank", value: r(sum(paid.filter((e) => e.mode === "bank"), (e) => e.amountPaise)) },
        ...group(list, (e) => `${catLabel(e.category)}: ${e.payee || "(no name)"}`, (e) => e.amountPaise),
      ];
    return {
      title: payables ? "Bills outstanding" : `Expenses${cat ? `: ${catLabel(cat)}` : ""}`,
      subtitle: payables ? `Unpaid bills as of today${cat ? `, ${catLabel(cat)} only` : ""}.` : `Bills for ${rangeText(q)} (by bill month). Cancelled entries are left out.`,
      cols: ["Bill date", "Category", "Vendor / person / paid to", "For month", "Details", "Status", "Paid on", "Paid from", "Reference", "Entered by", "Amount"], money: [10],
      rows: list.map((e) => [e.date, catLabel(e.category), e.payee ?? "", e.period ? mon(e.period) : "", e.note ?? "", isPaid(e) ? "Paid" : "Outstanding", isPaid(e) ? e.paidDate || e.date : "", isPaid(e) ? (e.mode === "bank" ? "Bank" : "Cash") : "", e.ref ?? "", e.by ?? "", r(e.amountPaise)]),
      total: ["Total", "", "", "", "", "", "", "", "", "", r(sum(list, (e) => e.amountPaise))], summary,
    };
  }

  if (q.type === "income") {
    const [L, B] = await Promise.all([loadLedger(), loadBooks()]);
    const months: string[] = [];
    let [y, m] = q.from.slice(0, 7).split("-").map(Number);
    while (months.length < 36) {
      const k = `${y}-${String(m).padStart(2, "0")}`;
      if (k > q.to.slice(0, 7)) break;
      months.push(k); if (++m > 12) { m = 1; y++; }
    }
    const pays = L.pays.filter((p) => !p.cancelledAt);
    const rows = months.map((k) => {
      const pm = pays.filter((p) => day(p.at).startsWith(k)), em = B.paid.filter((e) => paidMonth(e) === k);
      const cI = sum(pm.filter((p) => p.mode === "cash"), (p) => p.amountPaise), bI = sum(pm.filter((p) => p.mode === "bank"), (p) => p.amountPaise);
      const cO = sum(em.filter((e) => e.mode === "cash"), (e) => e.amountPaise), bO = sum(em.filter((e) => e.mode === "bank"), (e) => e.amountPaise);
      return [mon(k), cI, bI, cI + bI, cO, bO, cO + bO, cI + bI - cO - bO];
    });
    const col = (i: number) => rows.reduce((s, x) => s + (x[i] as number), 0);
    return {
      title: "Income vs expenses", subtitle: `Money actually received from flats against bills actually paid, month by month (${rangeText(q)}). This is the cash and bank movement, so it matches the Cash & Bank page. Balances below are as of today.`,
      cols: ["Month", "Cash received", "Bank received", "Total received", "Cash paid out", "Bank paid out", "Total paid out", "Net"], money: [1, 2, 3, 4, 5, 6, 7],
      rows: rows.map((x) => [x[0], ...x.slice(1).map((n) => r(n as number))]),
      total: ["Total", ...[1, 2, 3, 4, 5, 6, 7].map((i) => r(col(i)))],
      summary: [
        ...EXPENSE_CATS.map((c) => ({ label: `${c.label} paid in range`, value: r(sum(B.paid.filter((e) => e.category === c.key && paidMonth(e) >= q.from.slice(0, 7) && paidMonth(e) <= q.to.slice(0, 7)), (e) => e.amountPaise)) })),
        { label: "Moved from bank to cash in range (not income or expense)", value: r(sum(B.liveWd.filter((w) => w.date.slice(0, 7) >= q.from.slice(0, 7) && w.date.slice(0, 7) <= q.to.slice(0, 7)), (w) => w.amountPaise)) },
        { label: "Cash in hand now", value: r(B.cash) }, { label: "Bank balance now", value: r(B.bank) }, { label: "Total funds", value: r(B.total) },
        ...(B.adjCash || B.adjBank ? [{ label: "Admin balance corrections (cash)", value: r(B.adjCash) }, { label: "Admin balance corrections (bank)", value: r(B.adjBank) }] : []),
        { label: "Bills outstanding", value: r(B.payable) }],
    };
  }

  // collection (default)
  const L = await loadLedger();
  const lk = await receiptLookups();
  const flatNo = (q.flat ?? "").trim().toUpperCase().split(/[ ·]/)[0];
  const list = current(L).pays.filter((p) => inRange(day(p.at)) && (!q.mode || p.mode === q.mode) && (!flatNo || p.flat === flatNo));
  const g: string = q.group ?? (q.view === "detail" ? "none" : "month");
  const scope = `${rangeText(q)}${flatNo ? ` · Flat ${flatNo}` : " · all flats"}${q.mode ? ` · ${q.mode === "cash" ? "cash" : "bank"} only` : ""}`;
  if (q.view === "detail") {
    const grp = g === "day" || g === "week" || g === "month" ? (g as Group) : undefined;
    const names: Record<string, string> = { day: "Date-wise", week: "Weekly", month: "Monthly" };
    return receiptDetailReport(list, lk, { group: grp, title: grp ? `${names[grp]} collection report` : "Receipts register",
      subtitle: `Every receipt for ${scope}${grp ? `, grouped ${grp === "day" ? "by date" : grp === "week" ? "by week (Monday to Sunday)" : "by month"}` : ""}. Cancelled receipts and deleted flats are left out.` });
  }
  const live = list;
  if (g === "day" || g === "week") {
    const buckets = new Map<string, { label: string; items: Payment[] }>();
    (g === "week" ? periodsBetween(q.from, q.to, "week") : []).forEach((b) => buckets.set(b.key, { label: b.label, items: [] }));
    live.forEach((p) => { const b = bucketOf(day(p.at), g as Group); const e = buckets.get(b.key) ?? { label: b.label, items: [] }; e.items.push(p); buckets.set(b.key, e); });
    const rows = [...buckets.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([, e]) => { const c = sum(e.items.filter((p) => p.mode === "cash"), (p) => p.amountPaise), t = sum(e.items, (p) => p.amountPaise); return [e.label, e.items.length, r(c), r(t - c), r(t)] as Cell[]; });
    return {
      title: g === "day" ? "Collections date-wise" : "Collections week by week", subtitle: `Money received from flats ${g === "day" ? "each day" : "each week (Monday to Sunday)"} for ${scope}.${g === "day" ? " Days with no receipts are not listed." : ""} Choose "Every receipt" to see each flat and receipt.`,
      cols: [g === "day" ? "Date" : "Week", "Receipts", "Cash", "Bank", "Total collected"], money: [2, 3, 4], rows, total: ["Total", ...colTotals(rows, [1, 2, 3, 4])],
      summary: [{ label: "Total collected", value: r(sum(live, (p) => p.amountPaise)) }, ...group(live, (p) => p.covers, (p) => p.amountPaise).map((s) => ({ label: `For: ${s.label}`, value: s.value }))],
    };
  }
  const rows = monthsIn().map((k) => { const mp = live.filter((p) => day(p.at).startsWith(k)), c = sum(mp.filter((p) => p.mode === "cash"), (p) => p.amountPaise), b = sum(mp.filter((p) => p.mode === "bank"), (p) => p.amountPaise); return [mon(k), mp.length, r(c), r(b), r(c + b)] as Cell[]; });
  return {
    title: "Collections for the months", subtitle: `Money received from flats, month by month (${scope}). Cancelled receipts are not counted. Choose "Every receipt" to see each flat and receipt.`,
    cols: ["Month", "Receipts", "Cash", "Bank", "Total collected"], money: [2, 3, 4], rows, total: ["Total", ...colTotals(rows, [1, 2, 3, 4])],
    summary: [{ label: "Total collected", value: r(sum(live, (p) => p.amountPaise)) }, ...group(live, (p) => p.covers, (p) => p.amountPaise).map((s) => ({ label: `For: ${s.label}`, value: s.value }))],
  };
}

export function parseQuery(sp: Record<string, string | undefined>, today: string): Query {
  const ok = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : undefined);
  const type = REPORTS.some((x) => x[0] === sp.type) ? sp.type! : "overview";
  const group = ["day", "week", "month", "none"].includes(sp.group ?? "") ? sp.group : undefined;
  const mode = sp.mode === "cash" || sp.mode === "bank" ? sp.mode : undefined;
  // Month-by-month totals default to the whole year; everything else (a list, days, weeks) to this month.
  const monthly = (HAS_VIEW.includes(type) && sp.view !== "detail" && (type !== "collection" || !group || group === "month")) || type === "income";
  return { type, from: ok(sp.from) ?? (monthly ? `${today.slice(0, 4)}-01-01` : `${today.slice(0, 7)}-01`), to: ok(sp.to) ?? today, flat: sp.flat, occupant: sp.occupant, category: sp.category, view: sp.view === "detail" ? "detail" : undefined, group, mode };
}

export function toCsv(rep: Report): string {
  const esc = (v: Cell) => { const s = String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const lines = [[rep.title], [rep.subtitle], [], rep.cols, ...rep.rows, ...(rep.total ? [rep.total] : []), [], ...rep.summary.map((s) => [s.label, s.value])];
  return "\uFEFF" + lines.map((l) => l.map(esc).join(",")).join("\r\n");
}
