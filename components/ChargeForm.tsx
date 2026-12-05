"use client";
import { useState } from "react";
import { chargeFlat } from "@/app/ledger-actions";
import AmountInput from "./AmountInput";

export type ChargeFlat = { number: string; owner: string; tenant?: string; occ: string; type: string; due: number; monthly: number; annual: number; noc: number }; // rupees
const KINDS = [
  { key: "maintenance", label: "Monthly maintenance" }, { key: "annual", label: "Development charge (annual)" },
  { key: "noc", label: "NOC fee" }, { key: "levy", label: "Extra levy" }, { key: "other", label: "Other / penalty" },
] as const;
const money = (n: number) => `${process.env.NEXT_PUBLIC_CURRENCY || "PKR"} ${Math.abs(n).toLocaleString("en-IN")}`;

export default function ChargeForm({ flats, initialFlat = "", month, year, charged = {} }: { flats: ChargeFlat[]; initialFlat?: string; month: string; year: string; charged?: Record<string, string[]> }) {
  const find = (v: string) => flats.find((x) => x.number.toLowerCase() === v.trim().toLowerCase());
  const std = (f: ChargeFlat | undefined, k: string) => (!f ? 0 : k === "maintenance" ? f.monthly : k === "annual" ? f.annual : k === "noc" ? f.noc : 0);
  const show = (n: number) => (n > 0 ? String(n) : "");
  const [flat, setFlat] = useState(initialFlat);
  const [kind, setKind] = useState<string>("maintenance");
  const [amount, setAmount] = useState(show(std(find(initialFlat), "maintenance")));
  const [mon, setMon] = useState(month);
  const [yr, setYr] = useState(year);
  const f = find(flat);
  const period = kind === "annual" ? yr : mon;
  const dup = !!f && (kind === "maintenance" || kind === "annual") && (charged[`${kind}:${period}`] ?? []).includes(f.number);
  const pickFlat = (v: string) => { setFlat(v); setAmount(show(std(find(v), kind))); };
  const pickKind = (k: string) => { setKind(k); setAmount(show(std(f, k))); };
  return (
    <form action={chargeFlat} className="card">
      <h2>Add a charge to a flat</h2>
      <label htmlFor="flat">Flat (type to search)</label>
      <input id="flat" name="flat" list="flats" value={flat} onChange={(e) => pickFlat(e.target.value)} autoComplete="off" required placeholder="e.g. A-105" />
      <datalist id="flats">{[...flats].sort((a, b) => (a.type === "3BHK" ? 0 : 1) - (b.type === "3BHK" ? 0 : 1) || a.number.localeCompare(b.number, undefined, { numeric: true })).map((x) => <option key={x.number} value={x.number}>{x.owner}{x.tenant ? ` / ${x.tenant}` : ""} · {x.type} · {x.occ}</option>)}</datalist>
      {f && (
        <div className="info">
          <div>{f.owner}{f.tenant ? ` · Tenant: ${f.tenant}` : ""} <span className="k">· {f.type} · {f.occ}</span></div>
          <div>{f.due < 0 ? "Credit" : "Outstanding"}: <b className={f.due > 0 ? "due err" : "due"}>{money(f.due)}</b></div>
        </div>
      )}
      <label>Charge type</label>
      <div className="chips">
        {KINDS.map((k) => <button type="button" key={k.key} onClick={() => pickKind(k.key)} style={kind === k.key ? { background: "var(--ac)", color: "var(--bg)" } : undefined}>{k.label}</button>)}
      </div>
      <input type="hidden" name="kind" value={kind} />
      {kind === "maintenance" && <><label htmlFor="month">For month</label><input id="month" name="month" type="month" value={mon} onChange={(e) => setMon(e.target.value)} required /></>}
      {kind === "annual" && <><label htmlFor="year">For year</label><input id="year" name="year" type="number" min={2020} max={2100} value={yr} onChange={(e) => setYr(e.target.value)} required /></>}
      {dup && <div className="warn" role="alert">{kind === "annual" ? "Annual charge" : "Monthly maintenance"} for {period} is already charged to flat {f!.number}. Please revise the {kind === "annual" ? "year" : "month"}.</div>}
      <div style={{ marginTop: 10 }}>
        <AmountInput id="amount" name="amount" label={std(f, kind) > 0 ? "Amount (standard rate filled in, you can change it)" : "Amount"} value={amount} onChange={setAmount} required showWords />
      </div>
      <label htmlFor="note">{kind === "levy" || kind === "other" ? "Note (required)" : "Note (optional)"}</label>
      <input id="note" name="note" required={kind === "levy" || kind === "other"} />
      <button style={{ width: "100%", padding: 14, fontSize: 16 }} disabled={dup}>Add charge</button>
      <p className="k">Charges are added to the flat&apos;s dues. A month or year can only be charged once per flat.</p>
    </form>
  );
}
