import Link from "next/link";
import { requireUser } from "@/lib/guard";
import { actionLabel, loadAudit, stampOf } from "@/lib/audit";

const PER = 100;
type SP = { from?: string; to?: string; user?: string; action?: string; q?: string; page?: string };

/** A deleted receipt can be put back (into its own number, if that number is still free) with its details already filled in. */
function reAdd(snapshot?: string) {
  if (!snapshot) return null;
  try {
    const s = JSON.parse(snapshot) as { receiptNo: number; flat: string; amountPaise: number; mode: string; utr?: string; covers: string; at: string };
    const q = new URLSearchParams({ no: String(s.receiptNo), flat: s.flat, amount: String(s.amountPaise / 100), mode: s.mode, covers: s.covers, date: s.at.slice(0, 10) });
    if (s.utr) q.set("utr", s.utr);
    return <><br /><Link href={`/receive?${q}`}>Re-add this receipt</Link></>;
  } catch { return null; }
}

export default async function AuditPage({ searchParams }: { searchParams: SP }) {
  await requireUser(["admin"]);
  const f = { from: searchParams.from || undefined, to: searchParams.to || undefined, user: searchParams.user || undefined, action: searchParams.action || undefined, q: searchParams.q || undefined };
  const { list, total, users, actions } = await loadAudit(f);
  const page = Math.max(1, Number(searchParams.page) || 1), pages = Math.max(1, Math.ceil(list.length / PER));
  const shown = list.slice((page - 1) * PER, page * PER);
  const qs = (p: number) => new URLSearchParams(Object.entries({ ...f, page: String(p) }).filter(([, v]) => v) as [string, string][]).toString();
  const csv = new URLSearchParams(Object.entries(f).filter(([, v]) => v) as [string, string][]).toString();
  const filtered = Object.values(f).some(Boolean);
  return (
    <>
      <h1 style={{ margin: "0 0 4px" }}>Audit log</h1>
      <p className="k">A permanent record of every change: who did it, what and when. Entries cannot be edited or deleted. {total} entries in total.</p>
      <form method="get" className="card mrow">
        <div><label htmlFor="q">Search</label><input id="q" name="q" defaultValue={f.q} placeholder="Flat, receipt number, amount, reason…" /></div>
        <div><label htmlFor="from">From</label><input id="from" name="from" type="date" defaultValue={f.from} /></div>
        <div><label htmlFor="to">To</label><input id="to" name="to" type="date" defaultValue={f.to} /></div>
        <div><label htmlFor="user">User</label><select id="user" name="user" defaultValue={f.user ?? ""}><option value="">All users</option>{users.map((u) => <option key={u}>{u}</option>)}</select></div>
        <div><label htmlFor="action">Action</label><select id="action" name="action" defaultValue={f.action ?? ""}><option value="">All actions</option>{actions.map((a) => <option key={a} value={a}>{actionLabel(a)}</option>)}</select></div>
        <button>Search</button>
        {filtered && <Link href="/audit">Clear filters</Link>}
        <a className="btn" style={{ margin: 0 }} href={`/audit/csv?${csv}`}>Download Excel (CSV)</a>
      </form>
      <div className="card">
        <p className="k">{filtered ? `${list.length} entries match` : `Showing all ${list.length} entries`} · page {page} of {pages}</p>
        <div style={{ overflowX: "auto" }}>
          <table className="tbl">
            <thead><tr><th>Date and time</th><th>User</th><th>Action</th><th>Details</th></tr></thead>
            <tbody>{shown.map((l) => <tr key={l._id}><td style={{ whiteSpace: "nowrap" }}>{stampOf(l.at)}</td><td>{l.by}</td><td>{actionLabel(l.action)}<br /><small className="k">{l.action}</small></td><td>{l.detail}{reAdd(l.snapshot)}</td></tr>)}</tbody>
          </table>
        </div>
        {!shown.length && <p className="k">No entries match these filters.</p>}
        {pages > 1 && <div className="mrow" style={{ marginTop: 10 }}>{page > 1 && <Link href={`/audit?${qs(page - 1)}`}>← Newer</Link>}{page < pages && <Link href={`/audit?${qs(page + 1)}`}>Older →</Link>}</div>}
      </div>
    </>
  );
}
