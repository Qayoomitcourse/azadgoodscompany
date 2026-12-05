"use server";
import { writer } from "@/lib/sanity";
import { requireUser } from "@/lib/guard";
import { toPaise } from "@/lib/money";
import { guarded, audit, str } from "@/lib/act";
import { loadBooks, todayStr } from "@/lib/books";
import { rs } from "@/lib/format";
import type { Withdrawal } from "@/lib/types";

const validDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(new Date(s).getTime());

/** Admin only. Cash taken out of the bank (cheque, counter or ATM) and brought in as cash in hand: bank goes down, cash goes up. It is a transfer, not income or an expense. */
export async function withdrawFromBank(fd: FormData): Promise<void> {
  await guarded("/cash", async () => {
    const me = await requireUser(["admin"]);
    const amount = toPaise(fd.get("amount")), ref = str(fd, "ref"), note = str(fd, "note"), date = str(fd, "date") || todayStr();
    if (!amount || amount <= 0) throw new Error("Enter an amount greater than zero");
    if (!ref) throw new Error("Enter the cheque number, withdrawal slip or ATM reference");
    if (!validDay(date) || date > todayStr()) throw new Error("Choose a valid date that is not in the future");
    const B = await loadBooks();
    if (amount > B.bank) throw new Error(`The bank balance is ${rs(B.bank)}. You cannot withdraw more than that`);
    await writer.create({ _id: `withdrawal.${Date.now()}`, _type: "bankWithdrawal", amountPaise: amount, date, ref, note: note || undefined, by: me.username, at: new Date().toISOString() });
    await audit(me.username, "bank.withdraw", `${amount / 100} from bank to cash, ref ${ref}, dated ${date}${note ? `. ${note}` : ""}`);
    return `${rs(amount)} moved from bank to cash in hand`;
  }, (m) => `/cash?m=${encodeURIComponent(m)}`);
}

/** Admin only. Deletes a withdrawal entered by mistake. It stays on record as deleted and stops counting. Blocked if the cash has already been spent. */
export async function cancelWithdrawal(fd: FormData): Promise<void> {
  await guarded("/cash", async () => {
    const me = await requireUser(["admin"]);
    const id = str(fd, "id"), reason = str(fd, "reason");
    if (!reason) throw new Error("A reason is required");
    const w = await writer.fetch<Withdrawal | null>(`*[_type=="bankWithdrawal" && _id==$id][0]`, { id });
    if (!w) throw new Error("Withdrawal not found");
    if (w.cancelledAt) throw new Error("Already deleted");
    const B = await loadBooks();
    if (B.cash - w.amountPaise < 0) throw new Error(`Cash in hand is ${rs(B.cash)}, which is not enough to take this ${rs(w.amountPaise)} back. Record the cash deposit or correct the balance first`);
    await writer.patch(id).set({ cancelledAt: new Date().toISOString(), cancelReason: reason, cancelledBy: me.username }).commit();
    await audit(me.username, "bank.withdraw.cancel", `${w.amountPaise / 100} (ref ${w.ref}, ${w.date}): ${reason}`);
    return "Withdrawal deleted. Bank and cash balances are back to before";
  }, (m) => `/cash?m=${encodeURIComponent(m)}`);
}
