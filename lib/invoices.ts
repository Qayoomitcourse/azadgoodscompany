import "server-only";
import { writer } from "./sanity";
import { annualOf, chargeId, chargedFlats, loadLedger, nocOf, rateOf, settingsOf, since } from "./ledger";
import type { Flat } from "./types";
import { buildInvoice, dueDateOf, invoiceId, invoiceNo, todayOf } from "./invoiceRules";
import { audit } from "./act";
import { ensureCurrentOccupant, occupantForDate } from "./occupants";

export type Invoice = {
  _id: string; flat: string; occupantId?: string; period: string; invoiceNo: string; issueDate?: string; dueDate: string; lines: { label: string; amountPaise: number }[];
  previousPaise: number; totalPaise: number; by: string; at: string; issued?: boolean; batchId?: string;
};

/**
 * Makes the invoice for each flat that owes money. A flat that already has this month's invoice is left alone unless `replace` is set
 * (then the invoice is rebuilt from today's figures and its reminder mark is kept). `only` limits the run to some flats.
 */
export async function generateInvoices(period: string, by: string, opts: { only?: string[]; replace?: boolean; issueDate?: string; dueDate?: string; batchId?: string } = {}) {
  const [L, existing] = await Promise.all([loadLedger(), writer.fetch<Invoice[]>(`*[_type=="invoice" && period==$p]`, { p: period })]);
  const have = new Map<string, Invoice>(existing.map((i) => [i.flat, i]));
  const want = opts.only ? new Set(opts.only) : null;
  const tx = writer.transaction();
  const occupantRows = await writer.fetch<{_id:string;flat:string}[]>(`*[_type=="occupant" && isCurrent==true]{_id,flat}`);
  const currentOccupant = new Map(occupantRows.map(o => [o.flat, o._id]));
  for (const f of L.flats) currentOccupant.set(f.number, await occupantForDate(f, opts.issueDate ?? todayOf(), by));
  let created = 0, kept = 0, clear = 0, rebuilt = 0;
  for (const f of L.flats) {
    if (want && !want.has(f.number)) continue;
    const old = have.get(f.number);
    const invoiceOccupantId = old?.occupantId ?? currentOccupant.get(f.number) ?? f.currentOccupantId;
    const b = buildInvoice(f, L.charges, L.pays, period, invoiceOccupantId);
    if (!b) { clear++; continue; }
    if (old && !opts.replace) { kept++; continue; }
    tx.createOrReplace({
      _id: invoiceId(period, f.number), _type: "invoice", flat: f.number, occupantId: old?.occupantId ?? currentOccupant.get(f.number) ?? f.currentOccupantId, period, invoiceNo: invoiceNo(period, f.number),
      issueDate: opts.issueDate ?? old?.issueDate ?? todayOf(), dueDate: opts.dueDate ?? old?.dueDate ?? dueDateOf(period),
      lines: b.lines.map((l, i) => ({ _key: `l${i}`, ...l })), previousPaise: b.previousPaise, totalPaise: b.totalPaise, issued: old?.issued ?? true, batchId: opts.batchId ?? old?.batchId, by, at: new Date().toISOString(),
    });
    if (old) rebuilt++; else created++;
  }
  if (created + rebuilt) await tx.commit();
  await audit(by, "invoice.generate", `${period}: ${created} created, ${rebuilt} rebuilt, ${kept} already had one, ${clear} owe nothing`);
  return { created, rebuilt, kept, clear };
}

export type InvoiceRequest = {
  period: string; year: string; flats: string[]; by: string;
  issueDate?: string; dueDate?: string; maintenance: boolean; annual: boolean; noc?: boolean; maintAmount?: number | null; annualAmount?: number | null; nocAmount?: number | null; others: { label: string; amountPaise: number }[];
};

/**
 * One "add invoice" for many flats. For each chosen flat it raises the charges that are ticked (monthly maintenance, development charge,
 * other charges) and then writes the invoice, which also shows the flat's arrears brought forward. Maintenance and development charges
 * are never raised twice for the same flat and month / year; an identical other charge in the same invoice month is not added twice.
 */
export async function applyInvoice(o: InvoiceRequest) {
  const [flats, s] = await Promise.all([writer.fetch<Flat[]>(`*[_type=="flat" && !defined(deletedAt)]`), settingsOf()]);
  const want = new Set(o.flats), chosen = flats.filter((f) => want.has(f.number));
  if (!chosen.length) throw new Error("No flats match. Choose which flats to invoice");
  const [doneM, doneA, sameOther] = await Promise.all([
    o.maintenance ? chargedFlats("maintenance", o.period, chosen) : Promise.resolve(new Set<string>()),
    o.annual ? chargedFlats("annual", o.year, chosen) : Promise.resolve(new Set<string>()),
    o.others.length ? writer.fetch<{ flat: string; note: string; amountPaise: number; at: string }[]>(`*[_type=="charge" && kind=="other" && invoice==$p]{flat,note,amountPaise,at}`, { p: o.period }) : Promise.resolve([]),
  ]);
  const tx = writer.transaction(), at = new Date().toISOString();
  const occupantRows = await writer.fetch<{_id:string;flat:string}[]>(`*[_type=="occupant" && isCurrent==true]{_id,flat}`);
  const currentOccupant = new Map(occupantRows.map(o => [o.flat, o._id]));
  for (const f of chosen) currentOccupant.set(f.number, await occupantForDate(f, o.issueDate ?? todayOf(), o.by));
  const n = { maintenance: 0, annual: 0, noc: 0, other: 0, skipped: 0 };
  const doneNoc = o.noc ? await chargedFlats("noc", o.period, chosen) : new Set<string>();
  chosen.forEach((f) => {
    const base = { _type: "charge", flat: f.number, occupantId: currentOccupant.get(f.number) ?? f.currentOccupantId, invoice: o.period, by: o.by, at };
    if (o.maintenance) {
      const amt = o.maintAmount ?? rateOf(f, s);
      if (doneM.has(f.number)) n.skipped++; else if (amt > 0) { tx.create({ ...base, _id: chargeId("maintenance", o.period, f), kind: "maintenance", amountPaise: amt, period: o.period }); n.maintenance++; }
    }
    if (o.annual) {
      const amt = o.annualAmount ?? annualOf(f, s);
      if (doneA.has(f.number)) n.skipped++; else if (amt > 0) { tx.create({ ...base, _id: chargeId("annual", o.year, f), kind: "annual", amountPaise: amt, period: o.year }); n.annual++; }
    }
    if (o.noc) {
      const amt = o.nocAmount ?? nocOf(f, s);
      if (doneNoc.has(f.number)) n.skipped++; else if (amt > 0) { tx.create({ ...base, _id: chargeId("noc", o.period, f), kind: "noc", amountPaise: amt, period: o.period, note: "NOC fee" }); n.noc++; }
    }
    o.others.forEach((x, i) => {
      if (sameOther.some((c) => c.flat === f.number && c.note === x.label && c.amountPaise === x.amountPaise && since(f)(c))) { n.skipped++; return; }
      tx.create({ ...base, _id: `charge.other.${o.period}.${f.number}.${Date.now()}.${i}`, kind: "other", amountPaise: x.amountPaise, note: x.label });
      n.other++;
    });
  });
  if (n.maintenance + n.annual + n.noc + n.other) {
    try { await tx.commit(); } catch (e) {
      if (/already exists/i.test((e as Error).message)) throw new Error("Another user charged some of these flats a moment ago. Reload and try again");
      throw e;
    }
  }
  const inv = await generateInvoices(o.period, o.by, { only: chosen.map((f) => f.number), replace: true, issueDate: o.issueDate, dueDate: o.dueDate, batchId: `batch-${Date.now()}` });
  await audit(o.by, "invoice.create", `${o.period}: ${chosen.length} flats; maintenance ${n.maintenance}, development ${n.annual}, other ${n.other} charges added${n.skipped ? `; ${n.skipped} already charged, skipped` : ""}`);
  return { flats: chosen.length, ...n, invoices: inv.created + inv.rebuilt };
}
