"use client";
import { useMemo, useState } from "react";
import { createInvoices } from "@/app/invoice-actions";

export type InvFlat = { number: string; owner: string; tenant?: string; occ: string; type: string; monthly: number; annual: number; noc: number; due: number }; // rupees
const money = (n: number) => `${process.env.NEXT_PUBLIC_CURRENCY || "PKR"} ${n.toLocaleString("en-IN")}`;
const SCOPES = [["all", "All flats"], ["selected", "Selected flats"], ["2bhk", "2 BHK"], ["3bhk", "3 BHK"], ["vacant", "Vacant flats"], ["owner", "Owner-occupied"], ["tenant", "Tenanted"]] as const;

/** One form for every invoice: pick the charges, pick who gets them (all, selected, vacant ...), and it makes the invoices. */
export default function InvoiceForm({ flats, initialFlat = "", month, year, today, dueDay }: { flats: InvFlat[]; initialFlat?: string; month: string; year: string; today: string; dueDay: number }) {
  const start = flats.some((f) => f.number === initialFlat);
  const [mode, setMode] = useState<"single" | "bulk">(start ? "single" : "bulk");
  const [singleFlat, setSingleFlat] = useState(start ? initialFlat : flats[0]?.number ?? "");
  const [scope, setScope] = useState<string>(start ? "selected" : "all");
  const [picked, setPicked] = useState<Set<string>>(new Set(start ? [initialFlat] : []));
  const [q, setQ] = useState("");
  const [maint, setMaint] = useState(true), [dev, setDev] = useState(false), [noc, setNoc] = useState(false);
  const [others, setOthers] = useState([{ label: "", amount: "" }]);
  const [mon, setMon] = useState(month), [issue, setIssue] = useState(today), [dueEdited, setDueEdited] = useState<string | null>(null);
  const [review, setReview] = useState(false);
  const due = dueEdited ?? `${mon || month}-${String(Math.min(Math.max(dueDay, 1), 28)).padStart(2, "0")}`; // follows the invoice month until the admin picks a date himself

  const targets = useMemo(() => mode === "single" ? flats.filter((f) => f.number === singleFlat) : flats.filter((f) => scope === "all" || (scope === "2bhk" && f.type === "2BHK") || (scope === "3bhk" && f.type === "3BHK") || (scope === "vacant" && f.occ === "Vacant") || (scope === "owner" && f.occ === "Owner") || (scope === "tenant" && f.occ === "Tenant") || (scope === "selected" && picked.has(f.number))), [flats, mode, singleFlat, scope, picked]);
  const shown = [...flats].sort((a, b) => (a.type === "3BHK" ? 0 : 1) - (b.type === "3BHK" ? 0 : 1) || a.number.localeCompare(b.number, undefined, { numeric: true })).filter((f) => !q.trim() || `${f.number} ${f.owner} ${f.tenant ?? ""}`.toLowerCase().includes(q.trim().toLowerCase()));
  const otherSum = others.reduce((s, o) => s + (Number(o.amount) || 0), 0);
  const est = targets.reduce((s, f) => s + (maint ? f.monthly : 0) + (dev ? f.annual : 0) + (noc ? f.noc : 0) + otherSum, 0);
  const toggle = (n: string) => setPicked((p) => { const x = new Set(p); x.has(n) ? x.delete(n) : x.add(n); return x; });

  return (
    <form action={createInvoices} className="card" onSubmit={(e) => { if (!review) { e.preventDefault(); setReview(true); } }}>
      <h2>New invoice</h2>
      <p className="k">Tick the charges, choose which flats get them, and press Create. Each flat&apos;s invoice also shows its arrears brought forward, so one invoice covers maintenance, development charge, arrears and other charges.</p>
      <div className="two">
        <div><label htmlFor="month">Invoice month</label><input id="month" name="month" type="month" value={mon} onChange={(e) => setMon(e.target.value)} required /></div>
        <div><label htmlFor="year">Development charge year</label><input id="year" name="year" type="number" min={2000} max={2100} defaultValue={year} /></div>
        <div><label htmlFor="issueDate">Issue date</label><input id="issueDate" name="issueDate" type="date" value={issue} onChange={(e) => setIssue(e.target.value)} required /></div>
        <div><label htmlFor="dueDate">Due date</label><input id="dueDate" name="dueDate" type="date" value={due} min={issue} onChange={(e) => setDueEdited(e.target.value)} required /></div>
      </div>

      <h2 style={{ marginTop: 14 }}>Charges on this invoice</h2>
      <label className="chk"><input type="checkbox" name="maintenance" checked={maint} onChange={(e) => setMaint(e.target.checked)} />Monthly maintenance <span className="k">(each flat&apos;s own rate)</span></label>
      {maint && <input name="maintAmount" inputMode="decimal" placeholder="Same amount for every flat (blank = each flat's rate)" aria-label="Maintenance amount for every flat" />}
      <label className="chk"><input type="checkbox" name="annual" checked={dev} onChange={(e) => setDev(e.target.checked)} />Development charge <span className="k">(annual)</span></label>
      {dev && <input name="annualAmount" inputMode="decimal" placeholder="Same amount for every flat (blank = each flat's rate)" aria-label="Development charge for every flat" />}
      <label className="chk"><input type="checkbox" name="noc" checked={noc} onChange={(e) => setNoc(e.target.checked)} />NOC fee <span className="k">(one-time; each flat&apos;s configured NOC rate)</span></label>
      {noc && <input name="nocAmount" inputMode="decimal" placeholder="Same NOC amount for every flat (blank = configured rate)" aria-label="NOC amount for every flat" />}
      <div className="chk" style={{ display: "block" }}><b>Other one-time charges</b> <span className="k">(description and amount)</span></div>
      {others.map((o, i) => (
        <div className="two" key={i}>
          <input name="oLabel" value={o.label} onChange={(e) => setOthers(others.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} placeholder="Description, e.g. Lift repair share" aria-label="Other charge description" />
          <input name="oAmount" inputMode="decimal" value={o.amount} onChange={(e) => setOthers(others.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} placeholder="Amount" aria-label="Other charge amount" />
        </div>
      ))}
      <button type="button" className="s" onClick={() => setOthers([...others, { label: "", amount: "" }])}>+ Another charge</button>
      <p className="k">Arrears: any balance a flat already owes is carried onto its invoice automatically.</p>

      <h2 style={{ marginTop: 14 }}>Apply to</h2>
      <div className="seg" role="radiogroup" aria-label="Invoice mode">
        <label className={mode === "single" ? "on" : ""}><input type="radio" checked={mode === "single"} onChange={() => { setMode("single"); setReview(false); }} />Single invoice</label>
        <label className={mode === "bulk" ? "on" : ""}><input type="radio" checked={mode === "bulk"} onChange={() => { setMode("bulk"); setReview(false); }} />Bulk invoices</label>
      </div>
      {mode === "single" ? <div style={{ marginTop: 10 }}><label htmlFor="singleFlat">Select flat</label><select id="singleFlat" value={singleFlat} onChange={(e) => setSingleFlat(e.target.value)}>{[...flats].sort((a, b) => (a.type === "3BHK" ? 0 : 1) - (b.type === "3BHK" ? 0 : 1) || a.number.localeCompare(b.number, undefined, { numeric: true })).map((f) => <option key={f.number} value={f.number}>{f.number} · {f.owner}</option>)}</select><input type="hidden" name="flat" value={singleFlat} /><input type="hidden" name="scope" value="selected" /></div> : <>
      <div className="seg" role="radiogroup" aria-label="Apply to" style={{ flexWrap: "wrap" }}>
        {SCOPES.map(([k, label]) => <label key={k} className={scope === k ? "on" : ""}><input type="radio" name="scope" value={k} checked={scope === k} onChange={() => setScope(k)} />{label}</label>)}
      </div>
      {scope === "selected" && (
        <>
          <div className="toolbar" style={{ marginTop: 8 }}>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search flat or name" aria-label="Search flats" />
            <button type="button" className="s" onClick={() => setPicked(new Set([...picked, ...shown.map((f) => f.number)]))}>Tick shown</button>
            <button type="button" className="s" onClick={() => setPicked(new Set())}>Clear</button>
          </div>
          <div className="pickbox">
            {shown.map((f) => (
              <label key={f.number} className="chk" style={{ margin: 0 }}>
                <input type="checkbox" name="flat" value={f.number} checked={picked.has(f.number)} onChange={() => toggle(f.number)} />
                <span>{f.number} · {f.tenant && f.occ === "Tenant" ? f.tenant : f.owner}<small className="k"> {f.type} · {f.occ}{f.due > 0 ? ` · owes ${money(f.due)}` : ""}</small></span>
              </label>
            ))}
          </div>
        </>
      )}
      </>}
      <div className="info" style={{ marginTop: 10 }}>
        <b>{targets.length}</b> flat{targets.length === 1 ? "" : "s"} will get an invoice{est > 0 && <> · new charges about <b>{money(est)}</b> (flats already charged for the month are skipped)</>}
      </div>
      {review && <div className="card" style={{ marginTop: 12, background: "var(--bg)" }}><h2>Review before generation</h2><p className="k">Check the selected flats and estimated charges. No invoices have been created yet.</p>{targets.map((f) => <div className="row" key={f.number}><div>Flat {f.number}<small>{f.type} · {f.occ}</small></div><b>{money((maint ? f.monthly : 0) + (dev ? f.annual : 0) + (noc ? f.noc : 0) + otherSum)}</b></div>)}<button type="button" className="s" onClick={() => setReview(false)}>Back to edit</button></div>}
      <button style={{ width: "100%", padding: 14, fontSize: 16 }} disabled={!targets.length}>{review ? `Confirm and create ${targets.length} invoice${targets.length === 1 ? "" : "s"}` : "Review invoices"}</button>
    </form>
  );
}
