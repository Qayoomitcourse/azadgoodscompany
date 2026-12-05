"use server";
import { writer } from "@/lib/sanity";
import { requireUser } from "@/lib/guard";
import { toPaise } from "@/lib/money";
import { guarded, audit, str } from "@/lib/act";
import { todayStr } from "@/lib/books";
import { EXPENSE_CATS, catLabel, isPaid, type Expense } from "@/lib/types";
import { assertMonthOpen } from "@/lib/month-lock";

const MONTH = /^\d{4}-\d{2}$/;
const validDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(new Date(s).getTime());

/** Creates or edits an expense (id present = edit). Status "outstanding" is a bill not yet paid: it does not touch cash or bank until it is marked paid. */
export async function saveExpense(fd: FormData): Promise<void> {
  const id = str(fd, "id");
  const month = () => str(fd, "period") || (str(fd, "date") || todayStr()).slice(0, 7);
  await guarded(id ? `/expenses/${encodeURIComponent(id)}` : "/expenses", async () => {
    const me = await requireUser(["admin"]);
    const category = str(fd, "category");
    if (!EXPENSE_CATS.some((c) => c.key === category)) throw new Error("Choose what the expense is for");
    const amount = toPaise(fd.get("amount"));
    if (!amount || amount <= 0) throw new Error("Enter an amount greater than zero");
    const status = fd.get("status") === "outstanding" ? "outstanding" : "paid";
    const payee = str(fd, "payee"), period = str(fd, "period"), note = str(fd, "note"), ref = str(fd, "ref");
    const date = str(fd, "date") || todayStr(), paidDate = str(fd, "paidDate") || todayStr();
    const mode = fd.get("mode") === "bank" ? "bank" : "cash";
    if (!validDay(date) || (status === "paid" && !validDay(paidDate))) throw new Error("Choose a valid date");
    if (period && !MONTH.test(period)) throw new Error("Choose a valid month");
    await assertMonthOpen(period || date.slice(0,7));
    if (status === "paid") await assertMonthOpen(paidDate.slice(0,7));
    if (category === "water" && !payee) throw new Error("Enter the vendor name for the water bill");
    if (category === "electricity" && !period) throw new Error("Choose the month this electricity bill is for");
    if (category === "salary" && (!payee || !period)) throw new Error("Enter the person's name and the salary month");
    if (category === "misc" && !note) throw new Error("Describe what this expense was for");
    if (status === "paid" && mode === "bank" && !ref) throw new Error("Enter the cheque number or bank reference for a bank payment");

    const set: Record<string, unknown> = { category, amountPaise: amount, status, date };
    const unset: string[] = [];
    const opt = (k: string, v: string) => (v ? (set[k] = v) : unset.push(k));
    opt("payee", payee); opt("period", period); opt("note", note);
    if (status === "paid") { set.mode = mode; set.paidDate = paidDate; opt("ref", ref); } else unset.push("mode", "paidDate", "ref");

    if (id) {
      const e = await writer.fetch<{ cancelledAt?: string;date?:string;period?:string;paidDate?:string } | null>(`*[_type=="expense" && _id==$id][0]{cancelledAt,date,period,paidDate}`, { id });
      if (!e) throw new Error("Expense not found");
      if (e.cancelledAt) throw new Error("A deleted expense cannot be edited");
      await assertMonthOpen(e.period || (e.date || date).slice(0,7));
      if (e.paidDate) await assertMonthOpen(e.paidDate.slice(0,7));
      await writer.patch(id).set(set).unset(unset).commit();
    } else {
      await writer.create({ _type: "expense", ...set, by: me.username, at: new Date().toISOString() });
    }
    await audit(me.username, id ? "expense.edit" : "expense.create", `${catLabel(category)} ${amount / 100} ${status} ${payee} ${period} ${note}`.trim());
    return `${catLabel(category)} ${id ? "updated" : "saved"} (${status})`;
  }, (m) => `/expenses?month=${month()}&m=${encodeURIComponent(m)}`);
}

/**
 * Pays an outstanding bill, in full or in part. A part payment SPLITS the bill: a new PAID entry for the amount paid now, and the
 * original entry shrinks to the balance and stays outstanding. Both share a billGroup, so the total bill is never lost, and cash, bank
 * and every report keep working with no special cases.
 */
export async function markExpensePaid(fd: FormData): Promise<void> {
  const id = str(fd, "id"), month = str(fd, "month");
  await guarded(`/expenses?tab=pay&month=${encodeURIComponent(month)}`, async () => {
    const me = await requireUser(["admin"]);
    const mode = fd.get("mode") === "bank" ? "bank" : "cash", ref = str(fd, "ref"), paidDate = str(fd, "paidDate") || todayStr();
    if (!validDay(paidDate)) throw new Error("Choose a valid date");
    await assertMonthOpen(paidDate.slice(0,7));
    if (mode === "bank" && !ref) throw new Error("Enter the cheque number or bank reference for a bank payment");
    const e = await writer.fetch<Expense | null>(`*[_type=="expense" && _id==$id][0]`, { id });
    if (!e || e.cancelledAt) throw new Error("Expense not found");
    if (e.status !== "outstanding") throw new Error("Already paid");
    const asked = toPaise(fd.get("amount"));
    const amount = asked == null ? e.amountPaise : asked;
    if (amount <= 0) throw new Error("Enter an amount greater than zero");
    if (amount > e.amountPaise) throw new Error(`The balance of this bill is ${e.amountPaise / 100}. You cannot pay more than that`);
    if (amount === e.amountPaise) {
      await writer.patch(id).set({ status: "paid", mode, paidDate, ...(ref ? { ref } : {}) }).commit();
      await audit(me.username, "expense.paid", `${catLabel(e.category)} ${e.amountPaise / 100} ${mode} ${paidDate}`);
      return "Marked as paid";
    }
    const group = e.billGroup ?? e._id, total = e.billTotalPaise ?? e.amountPaise;
    const left = e.amountPaise - amount;
    await writer.transaction()
      .create({
        _id: `expense.${Date.now()}`, _type: "expense", category: e.category, amountPaise: amount, status: "paid", date: e.date, mode, paidDate,
        ...(e.payee ? { payee: e.payee } : {}), ...(e.period ? { period: e.period } : {}), ...(e.note ? { note: e.note } : {}), ...(ref ? { ref } : {}),
        billGroup: group, billTotalPaise: total, by: me.username, at: new Date().toISOString(),
      })
      .patch(id, { set: { amountPaise: left, billGroup: group, billTotalPaise: total } })
      .commit();
    await audit(me.username, "expense.part", `${catLabel(e.category)}${e.payee ? " " + e.payee : ""}: paid ${amount / 100} of ${total / 100} (${mode}, ${paidDate}); balance ${left / 100}`);
    return `Paid ${amount / 100}. Balance still to pay: ${left / 100}`;
  }, (m) => `/expenses?tab=pay&month=${encodeURIComponent(month)}&m=${encodeURIComponent(m)}`);
}

export async function cancelExpense(fd: FormData): Promise<void> {
  const id = str(fd, "id"), month = str(fd, "month"), tab = str(fd, "tab") || "history";
  await guarded(`/expenses?tab=${tab}&month=${encodeURIComponent(month)}`, async () => {
    const me = await requireUser(["admin"]);
    const reason = str(fd, "reason");
    if (!reason) throw new Error("A reason is required to delete an expense");
    const e = await writer.fetch<Expense | null>(`*[_type=="expense" && _id==$id][0]`, { id });
    if (!e) throw new Error("Expense not found");
    if (e.cancelledAt) throw new Error("Already deleted");
    await assertMonthOpen(e.period || e.date.slice(0,7));
    if (e.paidDate) await assertMonthOpen(e.paidDate.slice(0,7));
    const tx = writer.transaction().patch(id, { set: { cancelledAt: new Date().toISOString(), cancelReason: reason, cancelledBy: me.username } });
    let back = "";
    if (e.billGroup && isPaid(e)) {
      // Deleting a part payment puts that amount back on the bill as still to pay.
      const open = await writer.fetch<Expense | null>(`*[_type=="expense" && billGroup==$g && status=="outstanding" && !defined(cancelledAt)][0]`, { g: e.billGroup });
      if (open) tx.patch(open._id, { inc: { amountPaise: e.amountPaise } });
      else tx.create({ _id: `expense.${Date.now()}`, _type: "expense", category: e.category, amountPaise: e.amountPaise, status: "outstanding", date: e.date, ...(e.payee ? { payee: e.payee } : {}), ...(e.period ? { period: e.period } : {}), ...(e.note ? { note: e.note } : {}), billGroup: e.billGroup, billTotalPaise: e.billTotalPaise ?? e.amountPaise, by: me.username, at: new Date().toISOString() });
      back = " The amount is back on the bill as still to pay.";
    }
    await tx.commit();
    await audit(me.username, "expense.cancel", `${catLabel(e.category)} ${e.amountPaise / 100}: ${reason}`);
    return `Entry deleted. It no longer counts in cash, bank or totals.${back}`;
  }, (m) => `/expenses?tab=${tab}&month=${encodeURIComponent(month)}&m=${encodeURIComponent(m)}`);
}
