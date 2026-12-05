"use client";
import { useState } from "react";
import { saveExpense } from "@/app/expense-actions";
import { EXPENSE_CATS } from "@/lib/types";
import AmountInput from "./AmountInput";

type Suggest = Record<string, string[]>;
const monthLabel = (m: string) => new Date(`${m}-01T12:00:00Z`).toLocaleString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

/** Add a bill as paid immediately or record it as an unpaid liability for later payment. */
export default function MonthExpenseForm({ month, today, suggest }: { month: string; today: string; suggest: Suggest }) {
  const first = `${month}-01`, last = `${month}-${String(new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate()).padStart(2, "0")}`;
  const [cat, setCat] = useState<string>("salary");
  const [status, setStatus] = useState<"paid" | "outstanding">("paid");
  const [mode, setMode] = useState<"cash" | "bank">("cash");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today.slice(0, 7) === month ? today : first);
  const names = suggest[cat] ?? [];
  const L = {
    salary: { label: "Person name", hint: "e.g. Ali Raza" },
    electricity: { label: "Vendor / utility", hint: "e.g. K-Electric" },
    water: { label: "Vendor name", hint: "e.g. tanker vendor or KWSC" },
    misc: { label: "Paid to (optional)", hint: "e.g. repair vendor" },
  }[cat as "salary"]!;
  const seg = (on: boolean) => (on ? "on" : "");
  return (
    <form action={saveExpense} className="card">
      <h2>Record expense / bill · {monthLabel(month)}</h2>
      <input type="hidden" name="period" value={month} />
      <div className="two">
        <div><label htmlFor="category">Type</label><select id="category" name="category" value={cat} onChange={(e) => setCat(e.target.value)}>{EXPENSE_CATS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</select></div>
        <div><label htmlFor="date">Bill / expense date</label><input id="date" name="date" type="date" min={first} max={last} value={date} onChange={(e) => setDate(e.target.value)} required /></div>
      </div>
      <label htmlFor="who">{L.label}</label>
      <input key={cat} id="who" name={cat === "misc" ? "payee" : "payee"} list="payees" placeholder={L.hint} defaultValue={cat === "electricity" ? "K-Electric" : ""} autoComplete="off" required={cat !== "misc"} />
      <datalist id="payees">{names.map((n) => <option key={n} value={n} />)}</datalist>
      <div style={{ marginTop: 10 }}><AmountInput id="amount" name="amount" label="Total bill amount" value={amount} onChange={setAmount} required showWords /></div>
      {cat === "misc" && <><label htmlFor="note">Description (required)</label><input id="note" name="note" required placeholder="e.g. Lift repair" /></>}
      <label>Payment status</label>
      <div className="seg" role="radiogroup" aria-label="Payment status">
        <label className={seg(status === "paid")}><input type="radio" name="status" value="paid" checked={status === "paid"} onChange={() => setStatus("paid")} />Paid now</label>
        <label className={seg(status === "outstanding")}><input type="radio" name="status" value="outstanding" checked={status === "outstanding"} onChange={() => setStatus("outstanding")} />Pay later · Liability</label>
      </div>
      {status === "paid" ? <>
        <input type="hidden" name="paidDate" value={date} />
        <label>Paid from</label><div className="seg" role="radiogroup" aria-label="Paid from">
          {(["cash", "bank"] as const).map((m) => <label key={m} className={seg(mode === m)}><input type="radio" name="mode" value={m} checked={mode === m} onChange={() => setMode(m)} />{m === "cash" ? "Cash in hand" : "Bank"}</label>)}
        </div>
        {mode === "bank" && <><label htmlFor="ref">Cheque no. / bank reference (required)</label><input id="ref" name="ref" required /></>}
      </> : <div className="info"><b>Saved as an outstanding bill / liability.</b><div className="k">No cash or bank balance will be reduced now. You can record full or partial payment later from the bill list.</div></div>}
      <button style={{ width: "100%", padding: 14, fontSize: 16, marginTop: 10 }}>{status === "paid" ? "Save paid expense" : "Record unpaid bill"}</button>
    </form>
  );
}
