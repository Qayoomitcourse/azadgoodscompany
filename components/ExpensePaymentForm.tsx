"use client";
import { useState } from "react";
import { markExpensePaid } from "@/app/expense-actions";
import { rs } from "@/lib/format";

export default function ExpensePaymentForm({ id, month, balancePaise, today }: { id: string; month: string; balancePaise: number; today: string }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"cash" | "bank">("cash");
  return <div className="paylater">
    <button type="button" className="s" onClick={() => setOpen((v) => !v)}>{open ? "Close payment" : "Pay now"}</button>
    {open && <form action={markExpensePaid} className="payform">
      <input type="hidden" name="id" value={id} /><input type="hidden" name="month" value={month} />
      <label>Amount to pay (leave blank to pay full balance)</label><input name="amount" type="number" min="0.01" max={balancePaise / 100} step="0.01" placeholder={`Full balance ${rs(balancePaise)}`} />
      <label>Payment from</label><div className="seg"><label className={mode === "cash" ? "on" : ""}><input type="radio" name="mode" value="cash" checked={mode === "cash"} onChange={() => setMode("cash")} />Cash</label><label className={mode === "bank" ? "on" : ""}><input type="radio" name="mode" value="bank" checked={mode === "bank"} onChange={() => setMode("bank")} />Bank</label></div>
      {mode === "bank" && <><label>Cheque no. / bank reference</label><input name="ref" required /></>}
      <label>Date paid</label><input name="paidDate" type="date" defaultValue={today} required />
      <button>Confirm payment</button>
    </form>}
  </div>;
}
