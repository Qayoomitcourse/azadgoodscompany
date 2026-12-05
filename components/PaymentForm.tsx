"use client";
import { useState } from "react";
import { recordPayment } from "@/app/ledger-actions";
import AmountInput from "./AmountInput";
import { rno } from "@/lib/format";

export type FlatOpt = { number: string; owner: string; tenant?: string; occ: string; type: string; due: number; occupants?: {id:string;name:string;role:string;current:boolean;due:number}[] }; // due in rupees (may be negative = credit)
const money = (n: number) => `${process.env.NEXT_PUBLIC_CURRENCY || "PKR"} ${Math.abs(n).toLocaleString("en-IN")}`;

export type Prefill = { no?: number; amount?: string; mode?: "cash" | "bank"; utr?: string; covers?: string; date?: string };
const COVERS = ["Monthly maintenance", "Annual development charge", "NOC fee", "Extra levy", "Arrears"];
const known = (c?: string) => (c && COVERS.includes(c) ? c : c ? "Other" : COVERS[0]!);

export default function PaymentForm({ flats, initialFlat = "", admin = false, nextNo, missing = [], today, initial = {} }:
  { flats: FlatOpt[]; initialFlat?: string; admin?: boolean; nextNo: number; missing?: number[]; today: string; initial?: Prefill }) {
  const [flat, setFlat] = useState(initialFlat);
  const [amount, setAmount] = useState(initial.amount ?? "");
  const [mode, setMode] = useState<"cash" | "bank">(initial.mode ?? "cash");
  const [no, setNo] = useState(initial.no && missing.includes(initial.no) ? String(initial.no) : "");
  const [covers, setCovers] = useState<string>(known(initial.covers));
  const [occupantId,setOccupantId]=useState("");
  const f = flats.find((x) => x.number.toLowerCase() === flat.trim().toLowerCase());
  const selectedOccupant = f?.occupants?.find(o=>o.id===(occupantId || f.occupants?.find(x=>x.current)?.id));
  const accountDue = selectedOccupant?.due ?? f?.due ?? 0;
  return (
    <form action={recordPayment} className="card">
      <h2>Receive payment</h2>
      {admin ? (
        <div className="numpick">
          <label htmlFor="no">Receipt number</label>
          <select id="no" name="no" value={no} onChange={(e) => setNo(e.target.value)}>
            <option value="">Next number · {rno(nextNo)}</option>
            {missing.map((n) => <option key={n} value={n}>{rno(n)} · missing number</option>)}
          </select>
          {no && (
            <>
              <label htmlFor="date">Date this payment was received</label>
              <input id="date" name="date" type="date" defaultValue={initial.date && initial.date <= today ? initial.date : today} max={today} required />
              <p className="k">You are filling a number that was deleted from the series. The receipt is dated as chosen here.</p>
            </>
          )}
          {!missing.length && <p className="k">Numbers are serial. If a receipt in the middle is ever deleted, its number will appear here so you can fill it.</p>}
        </div>
      ) : (
        <p className="k numnote">This receipt will be <b>No. {rno(nextNo)}</b></p>
      )}
      <label htmlFor="flat">Flat (type to search)</label>
      <input id="flat" name="flat" list="flats" value={flat} onChange={(e) => {setFlat(e.target.value);setOccupantId("")}} autoComplete="off" required placeholder="e.g. A-105" />
      <datalist id="flats">{[...flats].sort((a, b) => (a.type === "3BHK" ? 0 : 1) - (b.type === "3BHK" ? 0 : 1) || a.number.localeCompare(b.number, undefined, { numeric: true })).map((x) => <option key={x.number} value={x.number}>{x.owner}{x.tenant ? ` / ${x.tenant}` : ""} · {x.type} · {x.occ}</option>)}</datalist>
      {f && (
        <div className="info">
          <div>{f.owner}{f.tenant ? ` · Tenant: ${f.tenant}` : ""} <span className="k">· {f.type} · {f.occ}</span></div>
          <div>{accountDue < 0 ? "Credit" : "Selected account outstanding"}: <b className={accountDue > 0 ? "due err" : "due"}>{money(accountDue)}</b></div>
        </div>
      )}
      {admin && f?.occupants && f.occupants.length > 0 && <><label htmlFor="occupantId">Credit payment to occupant account</label><select id="occupantId" name="occupantId" value={occupantId || (f.occupants.find(o=>o.current)?.id ?? "")} onChange={e=>setOccupantId(e.target.value)}>{f.occupants.map(o=><option key={o.id} value={o.id}>{o.name} · {o.role}{o.current?" · Current":" · Former"}</option>)}</select><p className="k">Former occupant payments remain in that person's ledger.</p></>}
      <div style={{ marginTop: 10 }}>
        <AmountInput id="amount" name="amount" label="Amount received" value={amount} onChange={setAmount} required showWords />
        <div className="chips">
          {f && accountDue > 0 && <button type="button" onClick={() => setAmount(String(accountDue))}>Full dues · {accountDue.toLocaleString("en-IN")}</button>}
          {[500, 1000, 5000].map((d) => <button type="button" key={d} onClick={() => setAmount(String((Number(amount) || 0) + d))}>+{d.toLocaleString("en-IN")}</button>)}
          <button type="button" onClick={() => setAmount("")}>Clear</button>
        </div>
      </div>
      <label>Mode</label>
      <div className="seg" role="radiogroup" aria-label="Payment mode">
        {(["cash", "bank"] as const).map((m) => (
          <label key={m} className={mode === m ? "on" : ""}>
            <input type="radio" name="mode" value={m} checked={mode === m} onChange={() => setMode(m)} />{m === "cash" ? "Cash" : "Bank / online"}
          </label>
        ))}
      </div>
      {mode === "bank" && <><label htmlFor="utr">Bank reference / transaction ID (required)</label><input id="utr" name="utr" required defaultValue={initial.utr ?? ""} placeholder="e.g. 4281 9921 0033" /></>}
      <label htmlFor="covers">This payment is for</label>
      <select id="covers" name="covers" value={covers} onChange={(e) => setCovers(e.target.value)}>{[...COVERS, "Other"].map((c) => <option key={c}>{c}</option>)}</select>
      {covers === "Monthly maintenance" && (
        <div className="two">
          <div><label htmlFor="forPeriod">For the month of</label><input id="forPeriod" name="forPeriod" type="month" defaultValue={today.slice(0, 7)} /></div>
          <div><label htmlFor="forPeriodTo">Up to month (only if paying several months)</label><input id="forPeriodTo" name="forPeriodTo" type="month" /></div>
        </div>
      )}
      {covers === "Annual development charge" && <><label htmlFor="forPeriod">For the year</label><input id="forPeriod" name="forPeriod" type="number" min={2000} max={2100} defaultValue={today.slice(0, 4)} /></>}
      {covers === "Other" && <><label htmlFor="coversOther">Describe the payment</label><input id="coversOther" name="coversOther" required defaultValue={initial.covers && !COVERS.includes(initial.covers) ? initial.covers : ""} placeholder="e.g. Generator share, parking fee" /></>}
      <button style={{ width: "100%", padding: 14, fontSize: 16 }}>Save and create receipt</button>
      <p className="k">The receipt acknowledges this payment, says what it is for, and prints the balance after payment. You can send it on WhatsApp next.</p>
    </form>
  );
}
