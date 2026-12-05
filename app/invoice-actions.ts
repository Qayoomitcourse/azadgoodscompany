"use server";
import { writer } from "@/lib/sanity";
import { requireUser } from "@/lib/guard";
import { guarded, audit, str } from "@/lib/act";
import { applyInvoice, generateInvoices } from "@/lib/invoices";
import { toPaise } from "@/lib/money";
import { dueDateOf, todayOf, validDay } from "@/lib/invoiceRules";
import { assertMonthOpen } from "@/lib/month-lock";

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Where to return after an edit/delete started from the invoice list. Only same-site /invoices URLs are accepted. */
const backOf = (fd: FormData) => { const b = str(fd, "back"); return b.startsWith("/invoices") && !b.startsWith("//") && !b.includes("://") ? b : ""; };
const withQuery = (url: string, key: string, val: string) => `${url}${url.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(val)}`;

/** Admin only. Makes invoices for the ticked flats (or every flat that owes money). */
export async function generateInvoicesAction(fd: FormData): Promise<void> {
  const period = str(fd, "month");
  await guarded(`/invoices?month=${encodeURIComponent(period)}`, async () => {
    const me = await requireUser(["admin"]);
    if (!MONTH.test(period)) throw new Error("Choose a valid month");
    await assertMonthOpen(period);
    const only = [...new Set(fd.getAll("flat").map((x) => String(x).trim()).filter(Boolean))];
    if (!only.length) throw new Error("Tick at least one flat");
    const r = await generateInvoices(period, me.username, { only, replace: !!fd.get("replace"), batchId: `batch-${Date.now()}` });
    if (!r.created && !r.rebuilt) throw new Error(r.kept ? `Those flats already have an invoice for ${period}. Tick "Rebuild" to refresh them` : "Nothing to invoice: the ticked flats owe nothing");
    return `${r.created + r.rebuilt} invoice${r.created + r.rebuilt === 1 ? "" : "s"} ready for ${period}${r.kept ? `, ${r.kept} already existed` : ""}`;
  }, (m) => `/invoices?month=${encodeURIComponent(period)}&m=${encodeURIComponent(m)}`);
}

/** Admin only. The "New invoice" form: charges ticked here are added to every flat in the chosen group, and each flat gets its invoice. */
export async function createInvoices(fd: FormData): Promise<void> {
  const period = str(fd, "month");
  await guarded(`/invoices/new`, async () => {
    const me = await requireUser(["admin"]);
    if (!MONTH.test(period)) throw new Error("Choose a valid invoice month");
    await assertMonthOpen(period);
    const year = str(fd, "year") || period.slice(0, 4);
    if (!/^\d{4}$/.test(year)) throw new Error("Choose a valid year for the development charge");
    const issueDate = str(fd, "issueDate") || todayOf(), dueDate = str(fd, "dueDate") || dueDateOf(period);
    if (!validDay(issueDate)) throw new Error("Choose a valid issue date");
    await assertMonthOpen(issueDate.slice(0,7));
    if (!validDay(dueDate)) throw new Error("Choose a valid due date");
    if (dueDate < issueDate) throw new Error("The due date cannot be before the issue date");
    const maintenance = !!fd.get("maintenance"), annual = !!fd.get("annual"), noc = !!fd.get("noc");
    const labels = fd.getAll("oLabel").map((x) => String(x).trim()), amts = fd.getAll("oAmount");
    const others: { label: string; amountPaise: number }[] = [];
    labels.forEach((label, i) => {
      const amt = toPaise(amts[i] ?? null);
      if (!label && !amt) return;
      if (!label) throw new Error("Describe each other charge");
      if (!amt || amt <= 0) throw new Error(`Enter an amount for "${label}"`);
      others.push({ label, amountPaise: amt });
    });
    if (!maintenance && !annual && !noc && !others.length) throw new Error("Select at least one charge type");
    const scope = str(fd, "scope");
    const all = await writer.fetch<{ number: string; occupancy: string; flatType: string }[]>(`*[_type=="flat" && !defined(deletedAt)]{number,occupancy,flatType}`);
    const picked = new Set(fd.getAll("flat").map((x) => String(x).trim()));
    const flats = all.filter((f) => scope === "all" || (scope === "2bhk" && f.flatType === "2BHK") || (scope === "3bhk" && f.flatType === "3BHK") || (scope === "vacant" && f.occupancy === "Vacant") || (scope === "owner" && f.occupancy === "Owner") || (scope === "tenant" && f.occupancy === "Tenant") || (scope === "selected" && picked.has(f.number))).map((f) => f.number);
    if (!flats.length) throw new Error(scope === "selected" ? "Tick at least one flat" : "No flats in that group");
    const r = await applyInvoice({ period, year, issueDate, dueDate, flats, by: me.username, maintenance, annual, noc, others, maintAmount: toPaise(fd.get("maintAmount")), annualAmount: toPaise(fd.get("annualAmount")), nocAmount: toPaise(fd.get("nocAmount")) });
    const added = r.maintenance + r.annual + r.noc + r.other;
    return `${r.invoices} invoice${r.invoices === 1 ? "" : "s"} made for ${r.flats} flat${r.flats === 1 ? "" : "s"}. ${added} charge${added === 1 ? "" : "s"} added${r.skipped ? `, ${r.skipped} skipped because already charged` : ""}`;
  }, (m) => `/invoices?month=${encodeURIComponent(period)}&m=${encodeURIComponent(m)}`);
}

/** Admin only. Remembers that a reminder was sent (WhatsApp itself always needs a manual tap on Send). */
export async function markReminded(fd: FormData): Promise<void> {
  const id = str(fd, "id"), period = str(fd, "month");
  await guarded(`/invoices?month=${encodeURIComponent(period)}`, async () => {
    const me = await requireUser(["admin"]);
    const inv = await writer.fetch<{ flat: string } | null>(`*[_type=="invoice" && _id==$id][0]{flat}`, { id });
    if (!inv) throw new Error("Invoice not found. Generate it first");
    await audit(me.username, "invoice.remind", `flat ${inv.flat}, ${period}`);
    return `Reminder for flat ${inv.flat} marked as sent`;
  }, (m) => `/invoices?month=${encodeURIComponent(period)}&m=${encodeURIComponent(m)}`);
}

/** Admin may amend any invoice. The optional reason and before/after values are kept only in the Audit Log. */
export async function updateInvoice(fd: FormData): Promise<void> {
  const no = str(fd, "no"), back = backOf(fd);
  await guarded(back || `/invoice/${encodeURIComponent(no)}`, async () => {
    const me = await requireUser(["admin"]);
    const id = str(fd, "id");
    const inv = await writer.fetch<import("@/lib/invoices").Invoice | null>(`*[_type=="invoice" && _id==$id][0]`, { id });
    if (!inv) throw new Error("Invoice not found");
    await assertMonthOpen(inv.period);

    const issueDate = str(fd, "issueDate") || inv.issueDate || inv.at.slice(0, 10);
    const dueDate = str(fd, "dueDate") || inv.dueDate;
    if (!validDay(issueDate) || !validDay(dueDate)) throw new Error("Choose valid issue and due dates");
    if (dueDate < issueDate) throw new Error("The due date cannot be before the issue date");
    await assertMonthOpen(issueDate.slice(0, 7));

    const labels = fd.getAll("lineLabel").map((x) => String(x).trim());
    const amounts = fd.getAll("lineAmount");
    const editingLines = labels.length > 0;
    let lines = inv.lines ?? [];
    let amount = toPaise(fd.get("amount"));

    if (editingLines) {
      const revised: { _key: string; label: string; amountPaise: number }[] = [];
      labels.forEach((label, i) => {
        const value = toPaise(amounts[i] ?? null);
        if (!label && (value == null || value === 0)) return;
        if (!label) throw new Error("Describe every charge line");
        if (value == null || value < 0) throw new Error(`Enter a valid amount for "${label}"`);
        revised.push({ _key: `amend-${crypto.randomUUID()}`, label, amountPaise: value });
      });
      if (!revised.length) throw new Error("An invoice must contain at least one charge line");
      lines = revised;
      amount = revised.reduce((sum, line) => sum + line.amountPaise, 0) + (inv.previousPaise || 0);
    }
    if (amount == null || amount < 0) throw new Error("Enter a valid invoice amount");
    const issued = fd.get("issued") === "on";
    const delta = amount - inv.totalPaise;
    const at = new Date().toISOString();
    const set: Record<string, unknown> = { totalPaise: amount, issued, issueDate, dueDate };
    if (editingLines) set.lines = lines;
    else if (delta !== 0) set.lines = [...(inv.lines ?? []), { _key: `invoice-amend-${crypto.randomUUID()}`, label: "Other charge", amountPaise: delta }];

    const tx = writer.transaction().patch(id, { set });
    if (delta !== 0) tx.create({
      _id: `charge.invoice-amend-${crypto.randomUUID()}.${inv.flat}`,
      _type: "charge", flat: inv.flat, occupantId: inv.occupantId, kind: "other",
      amountPaise: delta, period: inv.period, invoice: inv.period, note: `Invoice ${no} amendment`, at, by: me.username
    });
    tx.create({
      _type: "auditLog", by: me.username, action: "invoice.edit", at,
      detail: `Invoice ${no}, flat ${inv.flat}: total ${inv.totalPaise} -> ${amount} paise; issue ${inv.issueDate || inv.at.slice(0,10)} -> ${issueDate}; due ${inv.dueDate} -> ${dueDate}; issued ${inv.issued === false ? "no" : "yes"} -> ${issued ? "yes" : "no"}${str(fd, "reason") ? `; reason: ${str(fd, "reason")}` : ""}`,
      snapshot: JSON.stringify({ invoice: inv, updatedLines: editingLines ? lines : undefined, updatedTotalPaise: amount, updatedIssueDate: issueDate, updatedDueDate: dueDate, updatedIssued: issued })
    });
    await tx.commit();
    return `Invoice ${no} updated`;
  }, (m) => back ? withQuery(back, "m", m) : `/invoice/${encodeURIComponent(no)}?m=${encodeURIComponent(m)}`);
}

/** Delete an invoice and the charges raised specifically for its flat/period. Receipts remain intact. */
export async function deleteInvoice(fd: FormData): Promise<void> {
  const no = str(fd, "no"), back = backOf(fd);
  await guarded(back || `/invoice/${encodeURIComponent(no)}`, async () => {
    const me = await requireUser(["admin"]);
    if (fd.get("confirm") !== "on") throw new Error("Tick the box to confirm that you want to delete this invoice");
    const id = str(fd, "id");
    const inv = await writer.fetch<import("@/lib/invoices").Invoice | null>(`*[_type=="invoice" && _id==$id][0]`, { id });
    if (!inv) throw new Error("Invoice not found");
    await assertMonthOpen(inv.period);
    const charges = await writer.fetch<{_id:string;kind:string;amountPaise:number;note?:string}[]>(`*[_type=="charge" && flat==$flat && invoice==$period]{_id,kind,amountPaise,note}`, { flat: inv.flat, period: inv.period });
    const at = new Date().toISOString();
    const tx = writer.transaction().delete(id);
    charges.forEach(c => tx.delete(c._id));
    tx.create({ _type: "auditLog", by: me.username, action: "invoice.delete", at, detail: `Invoice ${no} deleted for flat ${inv.flat}; ${charges.length} associated charge entries removed. Receipts retained.${str(fd,"reason") ? ` Reason: ${str(fd,"reason")}` : ""}`, snapshot: JSON.stringify({ invoice: inv, charges }) });
    await tx.commit();
    return `Invoice ${no} deleted`;
  }, (m) => withQuery(back || `/invoices?month=${encodeURIComponent(awaitPeriod(fd))}`, "m", m));
}

function awaitPeriod(fd: FormData) { return str(fd, "period"); }
