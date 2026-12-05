"use client";
import { useMemo, useState } from "react";
import { generateCharges } from "@/app/ledger-actions";

export type BulkFlat = { number: string; owner: string; tenant?: string; occ: string; type: string; monthly: number; annual: number }; // rupees
/** charged["maintenance:2026-11"] = flat numbers that already have that charge (bulk or manual). */
export type ChargedMap = Record<string, string[]>;
const cur = process.env.NEXT_PUBLIC_CURRENCY || "PKR";
const money = (n: number) => `${cur} ${n.toLocaleString("en-IN")}`;

export default function BulkCharge({ flats, charged, month, year }: { flats: BulkFlat[]; charged: ChargedMap; month: string; year: string }) {
  const [kind, setKind] = useState<"maintenance" | "annual">("maintenance");
  const [mon, setMon] = useState(month);
  const [yr, setYr] = useState(year);
  const [picked, setPicked] = useState<Set<string>>(() => new Set(flats.map((f) => f.number)));
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [occ, setOcc] = useState("");

  const period = kind === "annual" ? yr : mon;
  const done = useMemo(() => new Set(charged[`${kind}:${period}`] ?? []), [charged, kind, period]);
  const rate = (f: BulkFlat) => (kind === "annual" ? f.annual : f.monthly);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return [...flats].sort((a, b) => (a.type === "3BHK" ? 0 : 1) - (b.type === "3BHK" ? 0 : 1) || a.number.localeCompare(b.number, undefined, { numeric: true })).filter((f) => (!type || f.type === type) && (!occ || f.occ === occ) && (!s || `${f.number} ${f.owner} ${f.tenant ?? ""}`.toLowerCase().includes(s)));
  }, [flats, q, type, occ]);

  const eligible = (f: BulkFlat) => !done.has(f.number) && rate(f) > 0;
  const toCharge = flats.filter((f) => picked.has(f.number) && eligible(f));
  const total = toCharge.reduce((a, f) => a + rate(f), 0);
  const alreadyPicked = flats.filter((f) => picked.has(f.number) && done.has(f.number)).length;
  const toggle = (n: string) => setPicked((p) => { const x = new Set(p); if (x.has(n)) x.delete(n); else x.add(n); return x; });
  const setMany = (list: BulkFlat[], on: boolean) => setPicked((p) => { const x = new Set(p); list.forEach((f) => (on ? x.add(f.number) : x.delete(f.number))); return x; });

  return (
    <form action={generateCharges} className="card">
      <h2>Charge selected flats</h2>
      <div className="chips">
        <button type="button" onClick={() => setKind("maintenance")} style={kind === "maintenance" ? { background: "var(--ac)", color: "var(--bg)" } : undefined}>Monthly maintenance</button>
        <button type="button" onClick={() => setKind("annual")} style={kind === "annual" ? { background: "var(--ac)", color: "var(--bg)" } : undefined}>Annual development charge</button>
      </div>
      <input type="hidden" name="kind" value={kind} />
      {kind === "maintenance"
        ? <><label htmlFor="month">Month</label><input id="month" name="month" type="month" value={mon} onChange={(e) => setMon(e.target.value)} required /></>
        : <><label htmlFor="year">Year</label><input id="year" name="year" type="number" min={2020} max={2100} value={yr} onChange={(e) => setYr(e.target.value)} required /></>}
      <p className="k">Each flat is charged its own rate, or the standard rate (vacant flats pay the vacant percentage). Flats that already have this {kind === "annual" ? "year" : "month"} charged, whether by bulk run or added by hand, are marked and skipped. Only the remaining selected flats are charged.</p>

      <div className="toolbar">
        <input aria-label="Search flats" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search flat, owner or tenant" />
        <select aria-label="Flat type" value={type} onChange={(e) => setType(e.target.value)}><option value="">All types</option><option>2BHK</option><option>3BHK</option></select>
        <select aria-label="Occupancy" value={occ} onChange={(e) => setOcc(e.target.value)}><option value="">All occupancy</option><option>Owner</option><option>Tenant</option><option>Vacant</option></select>
      </div>
      <div className="acts" style={{ margin: "8px 0" }}>
        <button type="button" className="s" onClick={() => setMany(shown, true)}>Select shown ({shown.length})</button>
        <button type="button" className="s" onClick={() => setMany(shown, false)}>Clear shown</button>
        <button type="button" className="s" onClick={() => setMany(flats.filter(eligible), true)}>Select all not yet charged</button>
        <button type="button" className="s" onClick={() => setPicked(new Set())}>Clear all</button>
      </div>

      <div style={{ maxHeight: 420, overflowY: "auto", border: "1px solid var(--ln)", borderRadius: 8 }}>
        {shown.map((f) => {
          const isDone = done.has(f.number), noRate = !isDone && rate(f) <= 0, on = picked.has(f.number) && !isDone && !noRate;
          return (
            <label key={f.number} className="row" style={{ display: "flex", gap: 8, alignItems: "center", margin: 0, padding: "8px 10px", color: "inherit", fontSize: 15, opacity: isDone || noRate ? 0.6 : 1 }}>
              <input type="checkbox" name="flat" value={f.number} checked={on} disabled={isDone || noRate} onChange={() => toggle(f.number)} style={{ width: "auto" }} />
              <span style={{ flex: 1, minWidth: 0 }}>
                <b>{f.number}</b> · {f.occ === "Tenant" && f.tenant ? f.tenant : f.owner}
                <small className="k"> {f.type} · {f.occ}</small>
              </span>
              {isDone ? <small className="err">Already charged for {period}</small> : noRate ? <small className="err">No rate set</small> : <b>{money(rate(f))}</b>}
            </label>
          );
        })}
        {!shown.length && <p className="k" style={{ padding: 10 }}>No flats match.</p>}
      </div>

      <div className="info" style={{ marginTop: 10 }}>
        <div><b>{toCharge.length}</b> flat{toCharge.length === 1 ? "" : "s"} will be charged · total <b>{money(total)}</b></div>
        {alreadyPicked > 0 && <div className="err">{alreadyPicked} selected flat{alreadyPicked === 1 ? " is" : "s are"} already charged for {period} and will be skipped.</div>}
        {done.size > 0 && toCharge.length === 0 && <div className="err">Everything you selected is already charged for {period}. Please revise the {kind === "annual" ? "year" : "month"}.</div>}
      </div>
      <button style={{ width: "100%", padding: 14, fontSize: 16 }} disabled={!toCharge.length}>Charge {toCharge.length} flat{toCharge.length === 1 ? "" : "s"}</button>
    </form>
  );
}
