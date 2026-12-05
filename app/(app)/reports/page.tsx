import Link from "next/link";
import { requireUser } from "@/lib/guard";
import { reader } from "@/lib/sanity";
import { todayStr } from "@/lib/books";
import { settingsOf, loadLedger } from "@/lib/ledger";
import { buildReport, parseQuery, REPORTS, HAS_VIEW, type Query } from "@/lib/reports";
import { EXPENSE_CATS } from "@/lib/types";
import PrintButton from "@/components/PrintButton";
import { quickRanges } from "@/lib/periods";

const qs = (q: Partial<Query>) => new URLSearchParams(Object.entries(q).filter(([, v]) => v) as [string, string][]).toString();
const fmt = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 2 });

export default async function Reports({ searchParams }: { searchParams: Record<string, string | undefined> }) {
  await requireUser(["admin"]);
  const today = todayStr();
  const q = parseQuery(searchParams, today);
  await loadLedger(); // run the one-time legacy occupant attribution before listing occupant filters
  const [rep, s, flats, occupants] = await Promise.all([buildReport(q), settingsOf(), reader.fetch<{ number: string }[]>(`*[_type=="flat" && !defined(deletedAt)]{number} | order(number asc)`), reader.fetch<{_id:string;flat:string;personName:string;role:string;isCurrent:boolean}[]>(`*[_type=="occupant"]{_id,flat,personName,role,isCurrent}`)]);
  const cur = process.env.NEXT_PUBLIC_CURRENCY || "PKR";
  const ranges = quickRanges(today);
  const usesRange = ["collection", "charges", "expenses", "income", "statement"].includes(q.type);
  return (
    <>
      <div className="tabs noprint">
        {REPORTS.map(([k, l]) => <Link key={k} href={`/reports?${qs({ ...q, type: k })}`} className={q.type === k ? "on" : ""}>{l}</Link>)}
      </div>
      {usesRange && <div className="chips noprint" style={{ marginBottom: 8 }}>{ranges.map((x) => <Link key={x.label} className="btn2" href={`/reports?${qs({ ...q, from: x.from, to: x.to })}`}>{x.label}</Link>)}</div>}
      <form method="get" className="card mrow noprint">
        <input type="hidden" name="type" value={q.type} />
        {usesRange && <><div><label htmlFor="from">From</label><input id="from" name="from" type="date" defaultValue={q.from} /></div><div><label htmlFor="to">To</label><input id="to" name="to" type="date" defaultValue={q.to} /></div></>}
        {HAS_VIEW.includes(q.type) && q.type !== "collection" && <div><label htmlFor="view">Show</label><select id="view" name="view" defaultValue={q.view ?? "month"}><option value="month">By month</option><option value="detail">Full list</option></select></div>}
        {q.type === "collection" && <>
          <div><label htmlFor="group">Group by</label><select id="group" name="group" defaultValue={q.group ?? (q.view === "detail" ? "none" : "month")}><option value="day">Date-wise (each day)</option><option value="week">Weekly (Mon to Sun)</option><option value="month">Monthly</option><option value="none">No grouping (one list)</option></select></div>
          <div><label htmlFor="view">Show</label><select id="view" name="view" defaultValue={q.view ?? "month"}><option value="month">Totals only</option><option value="detail">Every receipt (flat, no., date, mode)</option></select></div>
          <div><label htmlFor="cflat">Flat</label><input id="cflat" name="flat" list="fl" defaultValue={q.flat ?? ""} placeholder="Blank = all flats" /><datalist id="fl">{flats.map((f) => <option key={f.number} value={f.number} />)}</datalist></div>
          <div><label htmlFor="cmode">Mode</label><select id="cmode" name="mode" defaultValue={q.mode ?? ""}><option value="">Cash + bank</option><option value="cash">Cash only</option><option value="bank">Bank only</option></select></div>
        </>}
        {((q.type === "expenses" && q.view === "detail") || q.type === "payables") && (
          <div><label htmlFor="category">Category</label><select id="category" name="category" defaultValue={q.category ?? "all"}><option value="all">All</option>{EXPENSE_CATS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</select></div>
        )}
        {q.type === "statement" && <><div><label htmlFor="flat">Flat</label><input id="flat" name="flat" list="fl" defaultValue={q.flat ?? ""} placeholder="Blank = all flats" /><datalist id="fl">{flats.map((f) => <option key={f.number} value={f.number} />)}</datalist></div><div><label htmlFor="occupant">Occupant account</label><select id="occupant" name="occupant" defaultValue={q.occupant ?? ""}><option value="">All occupants / full flat history</option>{occupants.filter(o=>!q.flat || o.flat===q.flat).map(o=><option key={o._id} value={o._id}>{o.flat} · {o.personName} · {o.role}{o.isCurrent?" · Current":" · Former"}</option>)}</select></div></>}
        <button>Show report</button>
        <PrintButton />
        <a className="btn" style={{ margin: 0 }} href={`/reports/pdf?${qs(q)}&download=1`}>Download PDF</a>
        {q.type === "collection" && <a className="btn" style={{ margin: 0 }} href={`/reports/pdf?${qs(q)}&fit=1&download=1`}>PDF on one page</a>}
        <a className="btn" style={{ margin: 0 }} href={`/reports/csv?${qs(q)}`}>Download Excel (CSV)</a>
      </form>
      <div className="card">
        <div className="k">{s.societyName || process.env.NEXT_PUBLIC_SOCIETY_NAME || "Karachi Beach Residency"} · generated {today}</div>
        <h1 style={{ margin: "2px 0" }}>{rep.title}</h1>
        <p className="k">{rep.subtitle}</p>
        {!!rep.summary.length && <div className="chips3" style={{ marginBottom: 12 }}>{rep.summary.map((x) => <div className="c3" key={x.label}><span>{x.label}</span><b>{x.count ? fmt(x.value) : `${cur} ${fmt(x.value)}`}</b></div>)}</div>}
        <div style={{ overflowX: "auto" }}>
          <table className="tbl">
            <thead><tr>{rep.cols.map((c, i) => <th key={c} className={rep.money.includes(i) ? "n" : ""}>{c}</th>)}</tr></thead>
            <tbody>
              {rep.rows.map((row, ri) => {
                const grp = !!rep.bold?.includes(ri); // a group heading: its label spans the empty cells to its right
                const cells: React.ReactNode[] = [];
                for (let i = 0; i < row.length; i++) {
                  const c = row[i]!; let span = 1;
                  if (grp && !rep.money.includes(i)) while (i + span < row.length && row[i + span] === "" && !rep.money.includes(i + span)) span++;
                  cells.push(<td key={i} colSpan={span > 1 ? span : undefined} className={rep.money.includes(i) ? "n" : ""}>{typeof c === "number" && rep.money.includes(i) ? fmt(c) : /^(NOT CHARGED|Missing)/.test(String(c)) ? <b className="err">{c}</b> : c}</td>);
                  i += span - 1;
                }
                return <tr key={ri} className={grp ? "grp" : undefined}>{cells}</tr>;
              })}
              {rep.total && <tr className="tot">{rep.total.map((c, i) => <td key={i} className={rep.money.includes(i) ? "n" : ""}>{typeof c === "number" ? fmt(c) : c}</td>)}</tr>}
            </tbody>
          </table>
        </div>
        {!rep.rows.length && <p className="k">Nothing to show for these filters.</p>}
      </div>
    </>
  );
}
