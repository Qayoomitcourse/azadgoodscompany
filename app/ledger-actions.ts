"use server";
import { revalidatePath } from "next/cache";
import { writer } from "@/lib/sanity";
import { requireUser } from "@/lib/guard";
import { toPaise } from "@/lib/money";
import { guarded, audit, str } from "@/lib/act";
import { rno } from "@/lib/format";
import { readFor } from "@/lib/receiptFor";
import { annualOf, chargeId, chargedFlats, flatDue, kindWord, periodWord, rateOf, settingsOf, totalsOf } from "@/lib/ledger";
import { loadBooks, todayStr } from "@/lib/books";
import { COUNTER_ID, LIVE, missingNumbers, readCounter, topAfterRemoval, topOf } from "@/lib/receipts";
import type { Charge, Flat, Payment } from "@/lib/types";
import { ensureCurrentOccupant, occupantDue, occupantForDate } from "@/lib/occupants";
import { assertMonthOpen } from "@/lib/month-lock";


/** Records that a WhatsApp reminder was started. The message is never sent automatically. */
export async function markReminded(flat: string): Promise<void> {
  const me = await requireUser();
  const number = flat.trim().toUpperCase();
  if (!number) throw new Error("Flat number is required");

  const f = await writer.fetch<Flat | null>(
    `*[_type=="flat" && number==$number && !defined(deletedAt)][0]`,
    { number }
  );
  if (!f) throw new Error("Flat not found");

  const at = new Date().toISOString();
  await writer.transaction()
    .patch(f._id, { set: { remindedAt: at, remindedBy: me.username } })
    .create({
      _type: "auditLog",
      by: me.username,
      action: "reminder.started",
      at,
      detail: `WhatsApp reminder started for flat ${number}`,
    })
    .commit();

  revalidatePath("/reminders");
}

/**
 * Allocate a receipt number and create the payment in ONE transaction, guarded by the counter's revision.
 * - No number asked for: the next serial number (highest in use + 1).
 * - `wanted` (admin only): fill a missing number left by a deleted receipt. It must really be free.
 */
async function createPaymentWithNumber(build: (no: number) => Record<string, unknown>, wanted?: number): Promise<number> {
  for (let i = 0; i < 4; i++) {
    const c = await readCounter();
    if (!c) throw new Error("Could not read the receipt counter. Try again");
    const used = await writer.fetch<number[]>(`*[${LIVE}].receiptNo`);
    const top = topOf(used, c);
    if (wanted && !missingNumbers(used, c).includes(wanted)) throw new Error(`Receipt No. ${rno(wanted)} is not a missing number. Pick one from the list`);
    const no = wanted ?? top + 1;
    const id = `payment.${no}`;
    const tx = writer.transaction().patch(COUNTER_ID, { ifRevisionID: c._rev, set: { value: Math.max(top, no) } });
    // An old "cancelled" receipt from before this rule may still sit on this number: archive it to the audit log, then free the number.
    const old = await writer.fetch<Payment | null>(`*[_id==$id][0]`, { id });
    if (old?.cancelledAt) {
      tx.create({ _type: "auditLog", by: "system", action: "payment.delete", at: new Date().toISOString(), detail: `Old cancelled Receipt No. ${rno(no)} (flat ${old.flat}, ${old.amountPaise / 100}, ${old.mode}) archived so the number could be reused. Reason it was cancelled: ${old.cancelReason ?? "not recorded"}` });
      tx.delete(id);
    }
    tx.create({ _id: id, _type: "payment", receiptNo: no, ...build(no) });
    try { await tx.commit(); return no; } catch (e) { if (i === 3) throw e; }
  }
  throw new Error("Could not allocate a receipt number. Try again");
}

export async function recordPayment(fd: FormData): Promise<void> {
  await guarded("/receive", async () => {
    const me = await requireUser();
    const flat = str(fd, "flat").toUpperCase().split(/[ ·]/)[0];
    const amount = toPaise(fd.get("amount"));
    const mode = fd.get("mode") === "bank" ? "bank" : "cash";
    const utr = str(fd, "utr"), forx = readFor((k) => str(fd, k)), covers = forx.covers;
    if (!amount || amount <= 0) throw new Error("Enter an amount greater than zero");
    if (mode === "bank" && !utr) throw new Error("Enter the UTR or reference for a bank payment");
    // Choosing a receipt number (to fill a gap) is an admin-only action, enforced here and not just hidden in the form.
    const pick = str(fd, "no");
    const wanted = pick ? Number(pick) : undefined;
    if (wanted !== undefined) {
      if (me.role !== "admin") throw new Error("Only admin can choose a receipt number");
      if (!Number.isInteger(wanted) || wanted < 1) throw new Error("Choose a valid receipt number");
    }
    // A filled-in receipt can carry the date it was really received. Otherwise the receipt is dated now.
    const day = str(fd, "date");
    if (day && (!wanted || !/^\d{4}-\d{2}-\d{2}$/.test(day) || day > todayStr())) throw new Error("Choose a valid receipt date that is not in the future");
    const at = day ? new Date(`${day}T12:00:00+05:00`).toISOString() : new Date().toISOString(); // society time is Asia/Karachi (UTC+5)
    await assertMonthOpen(at.slice(0,7));
    const flatDoc = await writer.fetch<Flat | null>(`*[_type=="flat" && number==$flat && !defined(deletedAt)][0]`, { flat });
    if (!flatDoc) throw new Error("Flat not found");
    const currentOccupantId = await ensureCurrentOccupant(flatDoc, me.username, at.slice(0,10));
    const requestedOccupant = str(fd,"occupantId");
    const occupantId = me.role === "admin" && requestedOccupant ? requestedOccupant : currentOccupantId;
    const validOccupant = await writer.fetch<{_id:string}|null>(`*[_type=="occupant" && _id==$id && flat==$flat][0]{_id}`,{id:occupantId,flat});
    if (!validOccupant) throw new Error("The selected occupant does not belong to this flat");
    const due = await occupantDue(occupantId);
    const no = await createPaymentWithNumber(() => ({
      flat, occupantId, amountPaise: amount, mode, utr: utr || undefined, ...forx, receivedBy: me.name, at, balanceAfterPaise: due - amount,
    }), wanted);
    await audit(me.username, "payment.create", `Receipt No. ${rno(no)} ${flat} ${amount / 100} ${mode}${wanted ? " (added by admin into a missing number)" : ""}`);
    return no;
  }, (no) => `/receipt/${no}?m=${encodeURIComponent(`Payment added. Receipt No. ${rno(no)} created`)}`);
}

export async function markShared(no: number): Promise<void> {
  const me = await requireUser();
  const at = new Date().toISOString();
  await writer.transaction()
    .patch(`payment.${no}`, { set: { sharedAt: at, sharedBy: me.username } })
    .create({ _type: "auditLog", by: me.username, action: "payment.share", at, detail: `Receipt No. ${rno(no)} marked as shared` })
    .commit();
  revalidatePath(`/receipt/${no}`);
}

/** Where to return after an edit/delete started from the receipts list. Only same-site /receipts URLs are accepted. */
const backOf = (fd: FormData) => { const b = str(fd, "back"); return b.startsWith("/receipts") && !b.startsWith("//") && !b.includes("://") ? b : ""; };
const withQuery = (url: string, key: string, val: string) => `${url}${url.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(val)}`;

export async function depositCash(fd: FormData): Promise<void> {
  await guarded("/cash", async () => {
    const me = await requireUser();
    const ids = fd.getAll("pay").map(String), slip = str(fd, "slip");
    if (!ids.length) throw new Error("Select at least one receipt");
    if (!slip) throw new Error("Enter the deposit slip number");
    const pays = await writer.fetch<{ _id: string; amountPaise: number }[]>(
      `*[_type=="payment" && _id in $ids && mode=="cash" && !defined(depositId) && !defined(cancelledAt)]{_id,amountPaise}`, { ids });
    if (pays.length !== ids.length) throw new Error("Some receipts are already deposited or cancelled. Reload and try again");
    const total = pays.reduce((a, p) => a + p.amountPaise, 0);
    const { cash } = await (await import("@/lib/books")).loadBooks();
    if (total > cash) throw new Error(`You are depositing ${(total / 100).toLocaleString("en-PK")} but the books show only ${(Math.max(cash, 0) / 100).toLocaleString("en-PK")} cash in hand. Part of this cash was probably spent on bills. Untick those receipts, or correct the cash balance first`);
    const depId = `deposit.${Date.now()}`;
    const tx = writer.transaction().create({ _id: depId, _type: "cashDeposit", slip, amountPaise: total, paymentIds: ids, by: me.username, at: new Date().toISOString() });
    ids.forEach((id) => tx.patch(id, { set: { depositId: depId } }));
    await tx.commit();
    await audit(me.username, "cash.deposit", `Slip ${slip}, ${ids.length} receipts, ${total / 100}`);
    return `Deposited ${ids.length} receipts (slip ${slip})`;
  }, (m) => `/cash?m=${encodeURIComponent(m)}`);
}

/**
 * Admin delete. The receipt is REMOVED from the app (receipts list, flat ledger, cash, bank, reports) and kept only in the audit log,
 * written in the same transaction so the two can never disagree. Works on deposited cash too: the bank deposit is reduced to match.
 * Last receipt deleted -> its number is handed out again. A receipt in the middle -> its number becomes a missing number the admin can fill.
 */
export async function deleteReceipt(fd: FormData): Promise<void> {
  const no = str(fd, "no"), back = backOf(fd);
  await guarded(back || `/receipt/${no}`, async () => {
    const me = await requireUser(["admin"]);
    if (back && fd.get("confirm") !== "on") throw new Error("Tick the box to confirm that you want to delete this receipt");
    const reason = str(fd, "reason");
    if (!reason) throw new Error("A reason is required");
    const id = `payment.${no}`;
    const p = await writer.fetch<Payment | null>(`*[_id==$id][0]`, { id });
    if (!p || p.cancelledAt) throw new Error("Receipt not found");
    await assertMonthOpen(p.at.slice(0,7));
    for (let i = 0; i < 4; i++) {
      const c = await readCounter();
      if (!c) throw new Error("Could not read the receipt counter. Try again");
      const rest = await writer.fetch<number[]>(`*[${LIVE} && _id!=$id].receiptNo`, { id });
      const top = topOf([...rest, p.receiptNo], c), newTop = topAfterRemoval(rest, c);
      const wasLast = newTop < top;
      const freed = wasLast ? `Number ${rno(p.receiptNo)} will be given to the next receipt.` : `Number ${rno(p.receiptNo)} is now a missing number. Admin can add a receipt with this number from the Receive page.`;
      const detail = `Receipt No. ${rno(p.receiptNo)} deleted. Flat ${p.flat}, ${p.amountPaise / 100}, ${p.mode}${p.utr ? ` (ref ${p.utr})` : ""}, for ${p.covers}, dated ${p.at.slice(0, 10)}, received by ${p.receivedBy}. Reason: ${reason}.${p.depositId ? " It was in a bank deposit; the deposit was reduced." : ""} ${freed}`;
      const snapshot = JSON.stringify({ receiptNo: p.receiptNo, flat: p.flat, amountPaise: p.amountPaise, mode: p.mode, utr: p.utr, covers: p.covers, at: p.at, receivedBy: p.receivedBy });
      const tx = writer.transaction()
        .delete(id)
        .patch(COUNTER_ID, { ifRevisionID: c._rev, set: { value: newTop } })
        .create({ _type: "auditLog", by: me.username, action: "payment.delete", at: new Date().toISOString(), detail, snapshot });
      if (p.depositId) {
        const dep = await writer.fetch<{ paymentIds?: string[] } | null>(`*[_id==$d][0]{paymentIds}`, { d: p.depositId });
        if (dep && (dep.paymentIds ?? []).filter((x) => x !== id).length === 0) tx.delete(p.depositId); // that was the only receipt in the deposit slip
        else tx.patch(p.depositId, { inc: { amountPaise: -p.amountPaise }, unset: [`paymentIds[@=="${id}"]`] });
      }
      try { await tx.commit(); return wasLast ? `Receipt deleted. The next receipt will be No. ${rno(p.receiptNo)}` : `Receipt deleted. No. ${rno(p.receiptNo)} is now a missing number`; } catch (e) { if (i === 3) throw e; }
    }
    throw new Error("Could not delete the receipt. Try again");
  }, (m) => back ? withQuery(back, "m", m) : `/receipts?m=${encodeURIComponent(m)}`);
}

/** Admin edit of amount, mode, reference and purpose. A deposited cash receipt must stay cash; its deposit total follows the new amount. */
export async function editReceipt(fd: FormData): Promise<void> {
  const no = str(fd, "no"), back = backOf(fd);
  await guarded(back || `/receipt/${no}`, async () => {
    const me = await requireUser(["admin"]);
    const amount = toPaise(fd.get("amount")), mode = fd.get("mode") === "bank" ? "bank" : "cash";
    const utr = str(fd, "utr"), forx = readFor((k) => str(fd, k)), covers = forx.covers;
    const flat = str(fd, "flat").toUpperCase();
    const day = str(fd, "date");
    if (!amount || amount <= 0) throw new Error("Enter an amount greater than zero");
    if (!flat) throw new Error("Select a flat");
    if (day && !/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error("Choose a valid receipt date");
    if (mode === "bank" && !utr) throw new Error("Enter the UTR or reference for a bank payment");
    const id = `payment.${no}`;
    const p = await writer.fetch<Payment | null>(`*[_id==$id][0]`, { id });
    if (!p) throw new Error("Receipt not found");
    if (p.cancelledAt) throw new Error("A deleted receipt cannot be edited");
    if (p.depositId && mode !== "cash") throw new Error("This cash is already deposited, so it must stay as cash");
    const delta = amount - p.amountPaise;
    const at = day ? new Date(`${day}T12:00:00+05:00`).toISOString() : p.at;
    await assertMonthOpen(at.slice(0,7));
    let occupantId = p.occupantId;
    const target = await writer.fetch<Flat | null>(`*[_type=="flat" && number==$flat && !defined(deletedAt)][0]`,{flat});
    if (!target) throw new Error("Flat not found");
    const requestedOccupantId = str(fd,"occupantId");
    if (requestedOccupantId) {
      const selected = await writer.fetch<{_id:string}|null>(`*[_type=="occupant" && _id==$id && flat==$flat][0]{_id}`,{id:requestedOccupantId,flat});
      if (selected) occupantId = selected._id;
      else if (flat !== p.flat) occupantId = await ensureCurrentOccupant(target,me.username,at.slice(0,10));
      else throw new Error("Selected occupant does not belong to the selected flat");
    } else if (flat !== p.flat || !occupantId) {
      occupantId = await ensureCurrentOccupant(target,me.username,at.slice(0,10));
    }
    const sameAccount = flat === p.flat && occupantId === p.occupantId;
    const balanceAfterPaise = sameAccount ? p.balanceAfterPaise - delta : (await occupantDue(occupantId!)) - amount;
    const set: Record<string, unknown> = { flat, occupantId, amountPaise: amount, mode, covers, at, balanceAfterPaise };
    const unset: string[] = ["editedAt", "editedBy"];
    if (mode === "bank") set.utr = utr; else unset.push("utr");
    if (forx.forPeriod) set.forPeriod = forx.forPeriod; else unset.push("forPeriod");
    if (forx.forPeriodTo) set.forPeriodTo = forx.forPeriodTo; else unset.push("forPeriodTo");
    const tx = writer.transaction().patch(id, { set, unset });
    if (p.depositId && delta) tx.patch(p.depositId, { inc: { amountPaise: delta } });
    tx.create({ _type: "auditLog", by: me.username, action: "payment.edit", at: new Date().toISOString(), detail: `Receipt No. ${rno(Number(no))} updated: flat ${p.flat} -> ${flat}; amount ${p.amountPaise / 100} -> ${amount / 100}; mode ${p.mode} -> ${mode}; date ${p.at.slice(0,10)} -> ${at.slice(0,10)}`, snapshot: JSON.stringify({ before: p, after: { ...p, ...set } }) });
    await tx.commit();
    return "Receipt updated";
  }, (m) => back ? withQuery(back, "m", m) : `/receipt/${no}?m=${encodeURIComponent(m)}`);
}

/** Admin delete of a whole flat row. Soft delete: receipts and charges stay on record, so cash and bank balances do not change. */
export async function deleteFlat(fd: FormData): Promise<void> {
  const number = str(fd, "number");
  await guarded(`/flats/${encodeURIComponent(number)}?tab=edit`, async () => {
    const me = await requireUser(["admin"]);
    const reason = str(fd, "reason");
    if (str(fd, "confirm").toUpperCase() !== number.toUpperCase()) throw new Error("Type the flat number exactly to confirm");
    if (!reason) throw new Error("A reason is required");
    const f = await writer.fetch<Flat | null>(`*[_type=="flat" && number==$n && !defined(deletedAt)][0]`, { n: number });
    if (!f) throw new Error("Flat not found");
    const [oldCharges, oldPayments] = await Promise.all([
      writer.fetch<Charge[]>(`*[_type=="charge" && flat==$n]`, { n: number }), writer.fetch<Payment[]>(`*[_type=="payment" && flat==$n && !defined(cancelledAt)]`, { n: number }),
    ]);
    const old = totalsOf(f, oldCharges, oldPayments);
    if (fd.get("recreate")) {
      // Same flat, same people, old dues wiped. Old receipts and charges stay on record; cash and bank do not change.
      const open = toPaise(fd.get("arrears")) ?? 0;
      await writer.patch(f._id).set({ startedAt: new Date().toISOString(), openingArrears: open }).commit();
      await audit(me.username, "flat.reset", `${number}: old due ${old.due / 100} cleared, new opening ${open / 100}. ${reason}`);
      return `Flat ${number} re-created with the same owner. New opening balance ${open / 100}`;
    }
    await writer.patch(f._id).set({ deletedAt: new Date().toISOString(), deletedBy: me.username, deleteReason: reason }).commit();
    await audit(me.username, "flat.delete", `${number}: ${reason} (due was ${old.due / 100})`);
    return `Flat ${number} deleted`;
  }, (m) => `/flats?m=${encodeURIComponent(m)}`);
}

export async function addCharge(fd: FormData): Promise<void> {
  const flat = str(fd, "flat");
  await guarded(`/flats/${encodeURIComponent(flat)}`, async () => {
    const me = await requireUser(["admin"]);
    const f = await writer.fetch<Flat | null>(`*[_type=="flat" && number==$n && !defined(deletedAt)][0]`, { n: flat });
    if (!f) throw new Error("Flat not found");
    const kind = str(fd, "kind");
    if (kind === "maintenance" || kind === "annual") throw new Error("Monthly maintenance and annual charges need a month or year. Use the Add charge page, which also stops duplicates");
    const adj = kind === "adjustment";
    let amt = toPaise(fd.get("amount"));
    const s = await settingsOf();
    if (amt == null && kind === "noc") amt = f.nocOverride ?? s.noc ?? 0;
    if (!amt || amt <= 0) throw new Error("Enter an amount greater than zero");
    const note = str(fd, "note");
    if (adj && !note) throw new Error("A reason is required for an adjustment");
    const sign = adj && fd.get("direction") === "reduce" ? -1 : 1;
    const occupantId = f.occupancy === "Vacant" ? undefined : await ensureCurrentOccupant(f,me.username);
    const at = new Date().toISOString(); await assertMonthOpen(at.slice(0,7));
    await writer.create({ _type: "charge", flat, ...(occupantId?{occupantId}:{}), kind, amountPaise: sign * amt, note, by: me.username, at });
    if (kind === "noc") await writer.patch(f._id).set({ nocPending: false }).commit();
    await audit(me.username, adj ? "dues.adjust" : "charge.add", `${flat} ${kind} ${sign * amt / 100} ${note}`);
    return adj ? "Adjustment applied" : "Charge added";
  }, (m) => `/flats/${encodeURIComponent(flat)}?m=${encodeURIComponent(m)}`);
}

/** Admin only. Removes ONE wrong charge or adjustment from a flat's history (e.g. a duplicate arrears entry). The removed entry is kept in the audit log. */
export async function deleteCharge(fd: FormData): Promise<void> {
  const flat = str(fd, "flat");
  await guarded(`/flats/${encodeURIComponent(flat)}?tab=ledger`, async () => {
    const me = await requireUser(["admin"]);
    if (fd.get("confirm") !== "on") throw new Error("Tick the box to confirm that you want to remove this entry");
    const reason = str(fd, "reason");
    if (!reason) throw new Error("A reason is required");
    const c = await writer.fetch<(Charge & { transferId?: string }) | null>(`*[_type=="charge" && _id==$id && flat==$f][0]`, { id: str(fd, "id"), f: flat });
    if (!c) throw new Error("Entry not found. It may already be removed");
    if (c.transferId) throw new Error("This entry is part of a balance transfer between people, so it cannot be removed on its own");
    await assertMonthOpen(c.invoice || (/^\d{4}-\d{2}$/.test(c.period || "") ? c.period! : c.at.slice(0, 7)));
    await writer.transaction()
      .delete(c._id)
      .create({ _type: "auditLog", by: me.username, action: "charge.delete", at: new Date().toISOString(), detail: `Flat ${flat}: removed ${c.kind}${c.period ? " " + c.period : ""} ${c.amountPaise / 100}${c.note ? ` (${c.note})` : ""}. Reason: ${reason}`, snapshot: JSON.stringify(c) })
      .commit();
    return "Entry removed from the flat's history";
  }, (m) => `/flats/${encodeURIComponent(flat)}?tab=ledger&m=${encodeURIComponent(m)}`);
}

/** Admin only. Brings what one person still owes to zero by writing off the whole outstanding amount. The history stays visible; a dated "written off" entry with the reason is added. */
export async function clearDues(fd: FormData): Promise<void> {
  const flat = str(fd, "flat");
  await guarded(`/flats/${encodeURIComponent(flat)}?tab=ledger`, async () => {
    const me = await requireUser(["admin"]);
    if (fd.get("confirm") !== "on") throw new Error("Tick the box to confirm that you want to clear these dues");
    const reason = str(fd, "reason");
    if (!reason) throw new Error("A reason is required, e.g. waived by committee");
    const f = await writer.fetch<Flat | null>(`*[_type=="flat" && number==$n && !defined(deletedAt)][0]`, { n: flat });
    if (!f) throw new Error("Flat not found");
    const given = str(fd, "occupantId");
    const occ = given ? await writer.fetch<{ _id: string; personName: string } | null>(`*[_type=="occupant" && _id==$id && flat==$n][0]{_id,personName}`, { id: given, n: flat }) : null;
    if (given && !occ) throw new Error("That person does not belong to this flat");
    const occupantId = occ?._id ?? (await ensureCurrentOccupant(f, me.username));
    const due = await occupantDue(occupantId);
    if (due <= 0) throw new Error("Nothing is outstanding for this person");
    const at = new Date().toISOString();
    await assertMonthOpen(at.slice(0, 7));
    await writer.transaction()
      .create({ _type: "charge", flat, occupantId, kind: "adjustment", amountPaise: -due, note: `Dues written off · ${reason}`, by: me.username, at })
      .create({ _type: "auditLog", by: me.username, action: "dues.clear", at, detail: `Flat ${flat}: outstanding ${due / 100} written off${occ ? ` for ${occ.personName}` : ""}. Reason: ${reason}` })
      .commit();
    return `Outstanding ${(due / 100).toLocaleString("en-PK")} cleared. The balance is now 0`;
  }, (m) => `/flats/${encodeURIComponent(flat)}?tab=ledger&m=${encodeURIComponent(m)}`);
}

/** Bulk charge for the SELECTED flats only. Flats that already have this charge for the period (bulk or manual) are skipped and reported; the rest are charged. */
async function generate(kind: "maintenance" | "annual", period: string, by: string, selected: string[]): Promise<{ added: string[]; skipped: string[]; missing: string[] }> {
  const [flats, s] = await Promise.all([writer.fetch<Flat[]>(`*[_type=="flat" && !defined(deletedAt)]`), settingsOf()]);
  const want = new Set(selected);
  const chosen = flats.filter((f) => want.has(f.number));
  const missing = selected.filter((n) => !chosen.some((f) => f.number === n));
  const done = await chargedFlats(kind, period, chosen);
  const skipped = chosen.filter((f) => done.has(f.number)).map((f) => f.number);
  const tx = writer.transaction();
  const added: string[] = [];
  const at = new Date().toISOString(); await assertMonthOpen(kind === "maintenance" ? period : at.slice(0,7));
  for (const f of chosen) {
    if (done.has(f.number)) continue;
    const amt = kind === "maintenance" ? rateOf(f, s) : annualOf(f, s);
    if (amt <= 0) continue;
    const occupantId = await occupantForDate(f, kind === "maintenance" ? `${period}-01` : at.slice(0,10), by);
    tx.create({ _id: chargeId(kind, period, f), _type: "charge", flat: f.number, ...(occupantId?{occupantId}:{}), kind, amountPaise: amt, period, by, at });
    added.push(f.number);
  }
  if (added.length) {
    try { await tx.commit(); } catch (e) {
      if (/already exists/i.test((e as Error).message)) throw new Error(`Another user charged some of these flats for ${periodWord(kind, period)} a moment ago. Reload this page and try again`);
      throw e;
    }
  }
  return { added, skipped, missing };
}

const list = (a: string[]) => (a.length > 12 ? `${a.slice(0, 12).join(", ")} and ${a.length - 12} more` : a.join(", "));

export async function generateCharges(fd: FormData): Promise<void> {
  await guarded("/charges", async () => {
    const me = await requireUser(["admin"]);
    const kind = fd.get("kind") === "annual" ? "annual" : "maintenance";
    const period = kind === "annual" ? str(fd, "year") : str(fd, "month");
    if (!/^\d{4}(-\d{2})?$/.test(period) || (kind === "maintenance" && period.length !== 7)) throw new Error("Choose a valid month or year");
    const selected = [...new Set(fd.getAll("flat").map((x) => String(x).trim()).filter(Boolean))];
    if (!selected.length) throw new Error("Select at least one flat to charge");
    const { added, skipped, missing } = await generate(kind, period, me.username, selected);
    await audit(me.username, "charges.generate", `${kind} ${period}: charged ${added.length} of ${selected.length} selected flats${added.length ? ` (${list(added)})` : ""}${skipped.length ? `; already charged, skipped: ${list(skipped)}` : ""}${missing.length ? `; not found: ${list(missing)}` : ""}`);
    if (!added.length && skipped.length) throw new Error(`${kindWord(kind)} is already charged for ${periodWord(kind, period)} on ${skipped.length === 1 ? "flat" : "all " + skipped.length + " selected flats"}: ${list(skipped)}. Please revise the ${kind === "annual" ? "year" : "month"}`);
    if (!added.length) throw new Error("Nothing was charged. The selected flats have no rate set, or were not found");
    return `Charged ${kindWord(kind).toLowerCase()} for ${periodWord(kind, period)} to ${added.length} flat${added.length === 1 ? "" : "s"}.${skipped.length ? ` Skipped ${skipped.length} already charged for this period: ${list(skipped)}.` : ""}`;
  }, (m) => `/charges?m=${encodeURIComponent(m)}`);
}

const CHARGE_KINDS: Record<string, string> = { maintenance: "Monthly maintenance", annual: "Development charge", noc: "NOC fee", levy: "Extra levy", other: "Other charge" };

/** One charge for one flat, from the "Other" button. Maintenance and annual use the same IDs as the bulk generator, so a month or year can never be charged twice. */
export async function chargeFlat(fd: FormData): Promise<void> {
  const flat = str(fd, "flat").toUpperCase().split(/[ ·]/)[0];
  await guarded(`/charge?flat=${encodeURIComponent(flat)}`, async () => {
    const me = await requireUser();
    const f = await writer.fetch<Flat | null>(`*[_type=="flat" && number==$n && !defined(deletedAt)][0]`, { n: flat });
    if (!f) throw new Error("Flat not found");
    const kind = str(fd, "kind");
    if (!CHARGE_KINDS[kind]) throw new Error("Choose a charge type");
    const amt = toPaise(fd.get("amount"));
    if (!amt || amt <= 0) throw new Error("Enter an amount greater than zero");
    const note = str(fd, "note");
    if ((kind === "levy" || kind === "other") && !note) throw new Error("Add a note describing the charge");
    let period: string | undefined, _id: string | undefined;
    if (kind === "maintenance") {
      period = str(fd, "month");
      if (!/^\d{4}-\d{2}$/.test(period)) throw new Error("Choose a valid month");
    } else if (kind === "annual") {
      period = str(fd, "year");
      if (!/^\d{4}$/.test(period)) throw new Error("Choose a valid year");
    }
    if (period) {
      _id = chargeId(kind, period, f);
      if ((await chargedFlats(kind as "maintenance" | "annual", period, [f])).has(f.number))
        throw new Error(`${CHARGE_KINDS[kind]} for ${periodWord(kind, period)} is already charged to flat ${f.number}. Please revise the ${kind === "annual" ? "year" : "month"}`);
    }
    const at = new Date().toISOString();
    await assertMonthOpen(kind === "maintenance" && period ? period : at.slice(0,7));
    const occupantId = await occupantForDate(f, kind === "maintenance" && period ? `${period}-01` : at.slice(0,10), me.username);
    try {
      await writer.create({ ...(_id ? { _id } : {}), _type: "charge", flat: f.number, occupantId, kind, amountPaise: amt, period, note: note || undefined, by: me.username, at });
    } catch (e) {
      if (_id && /already exists/i.test((e as Error).message)) throw new Error(`${CHARGE_KINDS[kind]} for ${periodWord(kind, period!)} is already charged to flat ${f.number}. Please revise the ${kind === "annual" ? "year" : "month"}`);
      throw e;
    }
    if (kind === "noc") await writer.patch(f._id).set({ nocPending: false }).commit();
    await audit(me.username, "charge.add", `${f.number} ${kind}${period ? " " + period : ""} ${amt / 100} ${note}`.trim());
    return `${CHARGE_KINDS[kind]} of ${amt / 100} added to ${f.number}`;
  }, (m) => `/flats/${encodeURIComponent(flat)}?tab=ledger&m=${encodeURIComponent(m)}`);
}

/** Admin only. Types the REAL balance (e.g. from the bank statement); the app stores the difference as a dated correction with a reason, so the history is never lost. */
export async function updateBalance(fd: FormData): Promise<void> {
  await guarded("/cash", async () => {
    const me = await requireUser(["admin"]);
    const account = fd.get("account") === "bank" ? "bank" : "cash";
    const target = toPaise(fd.get("balance"));
    const note = str(fd, "note");
    if (target == null) throw new Error("Enter the current balance");
    if (!note) throw new Error("A reason is required, e.g. bank statement of 21 Nov");
    const B = await loadBooks();
    const prev = account === "bank" ? B.bank : B.cash;
    const delta = target - prev;
    if (delta === 0) throw new Error(`The ${account} balance already shows ${prev / 100}. Nothing to change`);
    const at = new Date().toISOString();
    await writer.create({ _id: `balanceadj.${Date.now()}`, _type: "balanceAdjustment", account, previousPaise: prev, newPaise: target, deltaPaise: delta, note, by: me.username, at });
    await audit(me.username, "balance.update", `${account} balance ${prev / 100} -> ${target / 100} (${delta > 0 ? "+" : ""}${delta / 100}). ${note}`);
    return `${account === "bank" ? "Bank" : "Cash"} balance updated to ${target / 100}`;
  }, (m) => `/cash?m=${encodeURIComponent(m)}`);
}
