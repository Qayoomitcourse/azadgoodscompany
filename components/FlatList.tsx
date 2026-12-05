"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { waLink } from "@/lib/wa";
import { rno } from "@/lib/format";

export type Row = {
  number: string; type: string; occ: string; owner: string; ownerMobile?: string; tenant?: string; tenantMobile?: string;
  nocPending?: boolean; recent: { no: number; at: string; amt: number; mode: string }[]; billed: number; paid: number; due: number; // money in paise
};
const cur = process.env.NEXT_PUBLIC_CURRENCY || "PKR";
const m = (p: number) => `${cur} ${(Math.abs(p) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";
const occLabel = (o: string) => (o === "Owner" ? "Owner-occupied" : o === "Tenant" ? "Tenanted" : "Vacant");

export default function FlatList({ rows, admin, initialQ = "" }: { rows: Row[]; admin: boolean; initialQ?: string }) {
  const [tab, setTab] = useState("all");
  const [q, setQ] = useState(initialQ);
  const [type, setType] = useState("");
  const [sort, setSort] = useState("number");
  const [panel, setPanel] = useState(false);
  const [limit, setLimit] = useState(40);

  const count = (f: (r: Row) => boolean) => rows.filter(f).length;
  const tabs: [string, string, (r: Row) => boolean][] = [
    ["all", "All", () => true], ["Owner", "Owners", (r) => r.occ === "Owner"],
    ["Tenant", "Tenants", (r) => r.occ === "Tenant"], ["Vacant", "Vacant", (r) => r.occ === "Vacant"], ["dues", "With dues", (r) => r.due > 0],
  ];
  const list = useMemo(() => {
    const f = tabs.find((t) => t[0] === tab)![2], s = q.trim().toLowerCase();
    const out = rows.filter((r) => f(r) && (!type || r.type === type) &&
      (!s || `${r.number} ${r.owner} ${r.ownerMobile ?? ""} ${r.tenant ?? ""} ${r.tenantMobile ?? ""}`.toLowerCase().includes(s)));
    return sort === "dues" ? out.sort((a, b) => b.due - a.due) : out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, tab, q, type, sort]);

  return (
    <div className="flat-list-mobile-polish">
      <style>{`
        @media (max-width: 600px) {
          .flat-list-mobile-polish .frow { display:flex; flex-direction:column; align-items:stretch; gap:10px; padding:12px; border-radius:16px; }
          .flat-list-mobile-polish .who { display:block !important; width:100%; min-width:0; }
          .flat-list-mobile-polish .who .avatar { display:none !important; }
          .flat-list-mobile-polish .who > div { width:100%; min-width:0 !important; display:flex !important; flex-direction:column !important; align-items:flex-start !important; }
          .flat-list-mobile-polish .flat-number-title { order:1 !important; font-size:26px !important; line-height:1.12 !important; letter-spacing:.2px; margin:0 0 4px !important; white-space:normal !important; }
          .flat-list-mobile-polish .nm { order:2 !important; font-size:21px !important; line-height:1.25 !important; white-space:normal !important; overflow-wrap:anywhere; margin:0 0 4px !important; }
          .flat-list-mobile-polish .who small { order:3 !important; }
          .flat-list-mobile-polish .who small { display:block; margin-top:5px; font-size:12px; line-height:1.45; white-space:normal; }
          .flat-list-mobile-polish .chips3 { display:grid !important; grid-template-columns:repeat(3,minmax(0,1fr)); gap:6px !important; width:100%; }
          .flat-list-mobile-polish .c3 { min-width:0; padding:8px 7px !important; border-radius:10px; }
          .flat-list-mobile-polish .c3 span { display:block; font-size:11px; }
          .flat-list-mobile-polish .c3 b { display:block; font-size:12px; line-height:1.3; overflow-wrap:anywhere; }
          .flat-list-mobile-polish .fact { display:flex !important; width:100%; flex-wrap:wrap; gap:7px !important; align-items:center; }
          .flat-list-mobile-polish .fact > a.btn2 { flex:1 1 auto; min-width:0; justify-content:center; text-align:center; min-height:38px; padding:8px 10px; }
          .flat-list-mobile-polish .fact > a.icon-action { flex:0 0 42px !important; width:42px; min-width:42px !important; height:40px; padding:8px !important; display:inline-flex; align-items:center; justify-content:center; }
        }
      `}</style>
      <div className="tabs" role="tablist">
        {tabs.map(([k, label, f]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => { setTab(k); setLimit(40); }}>{label} ({count(f)})</button>)}
      </div>
      <div className="toolbar">
        <input aria-label="Search" value={q} onChange={(e) => { setQ(e.target.value); setLimit(40); }} placeholder={admin ? "Search by flat, owner, tenant or mobile" : "Search by flat, owner or tenant"} />
        <button className="ghost" onClick={() => setPanel(!panel)} aria-expanded={panel}>Filters</button>
        {admin && <Link className="btn" href="/flats/new">+ Add flat</Link>}
      </div>
      {panel && (
        <div className="fpanel">
          <div><label htmlFor="ft">Flat type</label><select id="ft" value={type} onChange={(e) => setType(e.target.value)}><option value="">All types</option><option>2BHK</option><option>3BHK</option></select></div>
          <div><label htmlFor="fs">Sort by</label><select id="fs" value={sort} onChange={(e) => setSort(e.target.value)}><option value="number">Flat number</option><option value="dues">Highest dues</option></select></div>
        </div>
      )}
      {list.slice(0, limit).map((r) => {
        const primary = r.occ === "Tenant" && r.tenant ? r.tenant : r.owner;
        const href = `/flats/${encodeURIComponent(r.number)}`;
        return (
          <div className="frow" key={r.number}>
            <div className="who">
              <Link href={href} className="avatar" aria-hidden tabIndex={-1}>{initials(primary)}</Link>
              <div style={{ minWidth: 0 }}>
                <Link href={href} className="flat-number-title" style={{ display: "block", width: "100%", fontSize: "22px", fontWeight: 800, lineHeight: 1.2, textDecoration: "none", color: "var(--tx)" }}>FLAT {r.number}</Link>
                <Link href={href} className="nm" style={{ display: "block", width: "100%", fontSize: "18px", fontWeight: 700, lineHeight: 1.35, textDecoration: "none", color: "var(--ac)" }}>{primary}</Link>
                <small>{r.type} · {occLabel(r.occ)}{r.occ === "Tenant" ? ` · Owner: ${r.owner}` : ""}{r.nocPending ? " · NOC pending" : ""}</small>
              </div>
            </div>
            <div className="chips3">
              <div className="c3"><span>Billed</span><b>{m(r.billed)}</b></div>
              <div className="c3"><span>Paid</span><b>{m(r.paid)}</b></div>
              <div className={`c3 ${r.due > 0 ? "due" : "clr"}`}><span>{r.due > 0 ? "Balance due" : r.due < 0 ? "Credit" : "Balance"}</span><b>{r.due === 0 ? "Clear" : m(r.due)}</b></div>
            </div>
            <div className="fact">
              <Link className="btn2" href={`/receive?flat=${encodeURIComponent(r.number)}`}>Receive</Link>
              {admin && <Link className="btn2" href={`/invoices/new?flat=${encodeURIComponent(r.number)}`}>Invoice</Link>}
              <Link className="btn2 icon-action view-flat-action" href={href} title="View flat" aria-label={`View flat ${r.number}`}>
                <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>
              </Link>
              {admin && <Link className="btn2 icon-action edit-flat-action" href={`${href}?tab=edit`} title="Edit flat" aria-label={`Edit flat ${r.number}`}>
                <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg>
              </Link>}
            </div>

          </div>
        );
      })}
      {!list.length && <p className="k">No flats match. Try another tab or search.</p>}
      {list.length > limit && <button className="s" style={{ background: "transparent", color: "var(--ac)", border: "1px solid var(--ln)" }} onClick={() => setLimit(limit + 40)}>Show more ({list.length - limit} left)</button>}
    </div>
  );
}
