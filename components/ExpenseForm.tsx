"use client";
import { useState } from "react";
import { saveExpense } from "@/app/expense-actions";
import { EXPENSE_CATS, isPaid, type Expense } from "@/lib/types";
import AmountInput from "./AmountInput";

type Suggest = { water: string[]; salary: string[]; electricity: string[]; misc: string[] };

export default function ExpenseForm({ today, initial, suggest }: { today: string; initial?: Expense; suggest: Suggest }) {
  const [cat, setCat] = useState<string>(initial?.category ?? "electricity");
  const [status, setStatus] = useState<"paid" | "outstanding">(initial ? (isPaid(initial) ? "paid" : "outstanding") : "paid");
  const [mode, setMode] = useState<"cash" | "bank">(initial?.mode ?? "cash");
  const [amount, setAmount] = useState(initial ? String(initial.amountPaise / 100) : "");
  const names = suggest[cat as keyof Suggest] ?? [];
  const L = {
    water: { payee: "Vendor name (required)", note: "Bill / invoice no. (optional)", period: "Bill month (optional)" },
    electricity: { payee: "Paid to", note: "Consumer / bill no. (optional)", period: "Bill month (required)" },
    salary: { payee: "Person name (required)", note: "Designation / remarks (optional)", period: "Salary month (required)" },
    misc: { payee: "Paid to (optional)", note: "What was it for (required)", period: "" },
  }[cat as "water"]!;
  const seg = (on: boolean) => (on ? "on" : "");
  return (
    <form action={saveExpense} className="card">
      <h2>{initial ? "Edit expense" : "Record an expense / bill"}</h2>
      {initial && <input type="hidden" name="id" value={initial._id} />}
      <label htmlFor="category">Expense for</label>
      <select id="category" name="category" value={cat} onChange={(e) => setCat(e.target.value)}>
        {EXPENSE_CATS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
      </select>

      <label htmlFor="payee">{L.payee}</label>
      <input key={`p-${cat}`} id="payee" name="payee" list="payees" required={cat === "water" || cat === "salary"} defaultValue={initial?.payee ?? (cat === "electricity" && !initial ? "K-Electric" : "")} placeholder={cat === "salary" ? "e.g. Ali Raza (security guard)" : cat === "water" ? "e.g. tanker vendor or KWSC" : ""} autoComplete="off" />
      <datalist id="payees">{names.map((n) => <option key={n} value={n} />)}</datalist>

      {cat !== "misc" && (
        <div className="two">
          <div><label htmlFor="period">{L.period}</label><input id="period" name="period" type="month" required={cat !== "water"} defaultValue={initial?.period ?? today.slice(0, 7)} /></div>
          <div><label htmlFor="date">Bill date</label><input id="date" name="date" type="date" defaultValue={initial?.date ?? today} required /></div>
        </div>
      )}
      {cat === "misc" && <><label htmlFor="date">Date</label><input id="date" name="date" type="date" defaultValue={initial?.date ?? today} required /></>}

      <div style={{ marginTop: 10 }}>
        <AmountInput id="amount" name="amount" label="Amount" value={amount} onChange={setAmount} required showWords />
      </div>

      <label htmlFor="note">{L.note}</label>
      <input key={`n-${cat}`} id="note" name="note" required={cat === "misc"} defaultValue={initial?.note ?? ""} />

      <label>Status</label>
      <div className="seg" role="radiogroup" aria-label="Status">
        {(["paid", "outstanding"] as const).map((s) => (
          <label key={s} className={seg(status === s)}><input type="radio" name="status" value={s} checked={status === s} onChange={() => setStatus(s)} />{s === "paid" ? "Paid" : "Outstanding (pay later)"}</label>
        ))}
      </div>

      {status === "paid" ? (
        <>
          <label>Paid from</label>
          <div className="seg" role="radiogroup" aria-label="Paid from">
            {(["cash", "bank"] as const).map((m) => (
              <label key={m} className={seg(mode === m)}><input type="radio" name="mode" value={m} checked={mode === m} onChange={() => setMode(m)} />{m === "cash" ? "Cash in hand" : "Bank"}</label>
            ))}
          </div>
          {mode === "bank" && <><label htmlFor="ref">Cheque no. / bank reference (required)</label><input id="ref" name="ref" required defaultValue={initial?.ref ?? ""} /></>}
          <label htmlFor="paidDate">Date paid</label><input id="paidDate" name="paidDate" type="date" defaultValue={initial?.paidDate ?? initial?.date ?? today} required />
        </>
      ) : (
        <p className="k">Saved as a bill still to be paid. Cash and bank balances do not change until you mark it paid.</p>
      )}
      <button style={{ width: "100%", padding: 14, fontSize: 16 }}>{initial ? "Save changes" : "Save"}</button>
    </form>
  );
}
