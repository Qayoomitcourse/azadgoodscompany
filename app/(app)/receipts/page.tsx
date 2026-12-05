import Link from "next/link";
import { reader } from "@/lib/sanity";
import { requireUser } from "@/lib/guard";
import { rs, dateStr, rno, forLabel } from "@/lib/format";
import { TZ, todayStr } from "@/lib/books";
import type { Payment } from "@/lib/types";
import Stat from "@/components/Stat";
import { editReceipt, deleteReceipt } from "@/app/ledger-actions";
import { LIVE, numberingState } from "@/lib/receipts";
import WhatsAppFileShare from "@/components/WhatsAppFileShare";
import ReceiptSelectBar from "@/components/ReceiptSelectBar";
import { waLink } from "@/lib/wa";

type Q = { q?: string; from?: string; to?: string; mode?: string; n?: string };
const day = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: TZ });
const PAGE = 50;

/** All receipts, newest first. Open to staff and admin. Shows names only, never mobile numbers. */
export default async function Receipts({ searchParams }: { searchParams: Q }) {
  const me = await requireUser();
  const [pays, flats, occupants, nums] = await Promise.all([
    reader.fetch<Payment[]>(`*[${LIVE}] | order(receiptNo desc)`),
    reader.fetch<{ number: string; ownerName: string; ownerMobile?: string; occupancy: string; tenant?: { name?: string; mobile?: string } }[]>(`*[_type=="flat"]{number,ownerName,ownerMobile,occupancy,tenant}`),
    reader.fetch<{_id:string;flat:string;personName:string;role:string;mobile?:string}[]>(`*[_type=="occupant"]{_id,flat,personName,role,mobile}`),
    me.role === "admin" ? numberingState() : Promise.resolve(null),
  ]);
  const flatOf = new Map(flats.map((f) => [f.number, f]));
  const occupantOf = new Map(occupants.map((o) => [o._id, o]));
  const who = new Map(flats.map((f) => [f.number, f.occupancy === "Tenant" && f.tenant?.name ? f.tenant.name : f.ownerName]));

  const q = (searchParams.q ?? "").trim().toLowerCase();
  const from = /^\d{4}-\d{2}-\d{2}$/.test(searchParams.from ?? "") ? searchParams.from! : "";
  const to = /^\d{4}-\d{2}-\d{2}$/.test(searchParams.to ?? "") ? searchParams.to! : "";
  const mode = searchParams.mode === "cash" || searchParams.mode === "bank" ? searchParams.mode : "";
  const shown = Math.max(PAGE, Number(searchParams.n) || PAGE);

  const list = pays.filter((p) => {
    const d = day(p.at);
    if (from && d < from) return false;
    if (to && d > to) return false;
    if (mode && p.mode !== mode) return false;
    if (q && !`${rno(p.receiptNo)} ${p.receiptNo} ${p.flat} ${who.get(p.flat) ?? ""} ${forLabel(p)} ${p.utr ?? ""} ${p.receivedBy}`.toLowerCase().includes(q)) return false;
    return true;
  });
  const sum = (a: Payment[]) => a.reduce((s, p) => s + p.amountPaise, 0);

  const today = todayStr(), month = today.slice(0, 7);
  const href = (o: Q) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries({ q: searchParams.q, mode, ...o })) if (v) sp.set(k, String(v));
    return `/receipts?${sp}`;
  };
  const filtered = !!(q || from || to || mode);
  // The same filters, as a PDF. By default everything is squeezed onto one page.
  const pdf = (extra: Record<string, string> = {}) => `/receipts/pdf?${new URLSearchParams(Object.entries({ q: searchParams.q ?? "", from, to, mode, download: "1", ...extra }).filter(([, v]) => v) as [string, string][])}`;
  const isAdmin = me.role === "admin";
  const back = href({ from, to, n: searchParams.n && Number(searchParams.n) > PAGE ? String(shown) : "" });

  return (
    <>
      <div className="hero" style={{ marginBottom: 10 }}>
        <h1>Receipts</h1>
        <Link className="btn" style={{ margin: 0 }} href="/receive">+ New receipt</Link>
      </div>

      <div className="stats">
        <Stat icon="#" label="Receipts" value={String(list.length)} sub={filtered ? "matching your filters" : "all time"} tone="soft" />
        <Stat icon="₨" label="Total received" value={rs(sum(list))} tone="soft" />
        <Stat icon="▣" label="Cash / Bank" value={`${rs(sum(list.filter((p) => p.mode === "cash")))} / ${rs(sum(list.filter((p) => p.mode === "bank")))}`} tone="soft" />
      </div>

      {nums && nums.missing.length > 0 && (
        <div className="card gap" role="region" aria-label="Missing receipt numbers">
          <h2>Missing receipt numbers</h2>
          <p className="k">These numbers were deleted from the middle of the series. Tap one to add a receipt with that exact number. Deleted receipts are kept only in the <Link href="/audit?action=payment.delete">audit log</Link>.</p>
          <div className="chips">{nums.missing.map((n) => <Link key={n} className="btn2" href={`/receive?no=${n}`}>{rno(n)}</Link>)}</div>
        </div>
      )}

      <div className="chips" style={{ marginBottom: 8 }}>
        <Link className="btn2" href={href({ from: today, to: today })}>Today</Link>
        <Link className="btn2" href={href({ from: `${month}-01`, to: `${month}-31` })}>This month</Link>
        <Link className="btn2" href="/receipts">All</Link>
      </div>

      <div className="card" style={{ padding: "10px 12px", marginBottom: 8 }}>
        <b style={{ fontSize: 14 }}>Download this list as PDF</b>
        <small className="k" style={{ display: "block", marginTop: 2 }}>Uses the search, dates and cash / bank filter below. {list.length} receipt{list.length === 1 ? "" : "s"}, {rs(sum(list))}.</small>
        <div className="chips" style={{ marginTop: 8 }}>
          <a className="btn" style={{ margin: 0 }} href={pdf()}>PDF on one page</a>
          <a className="btn2" href={pdf({ group: "day" })}>By date</a>
          <a className="btn2" href={pdf({ group: "week" })}>By week</a>
          <a className="btn2" href={pdf({ group: "month" })}>By month</a>
          {isAdmin && <Link className="btn2" href="/reports?type=collection&view=detail&group=month">More reports</Link>}
        </div>
      </div>

      <form method="get" className="toolbar">
        <input name="q" defaultValue={searchParams.q ?? ""} placeholder="Search receipt no, flat, name, reference" aria-label="Search receipts" />
        <input name="from" type="date" defaultValue={from} aria-label="From date" style={{ flex: "0 0 150px", minWidth: 0, borderRadius: 10 }} />
        <input name="to" type="date" defaultValue={to} aria-label="To date" style={{ flex: "0 0 150px", minWidth: 0, borderRadius: 10 }} />
        <select name="mode" defaultValue={mode} aria-label="Mode" style={{ width: "auto" }}><option value="">Cash + bank</option><option value="cash">Cash</option><option value="bank">Bank</option></select>
        <button>Search</button>
        {filtered && <Link className="btn ghost" href="/receipts" style={{ margin: 0 }}>Clear</Link>}
      </form>

      <ReceiptSelectBar formId="selform" shown={Math.min(shown, list.length)} />

      <div className="card">
        {list.slice(0, shown).map((p) => {
          const flat = flatOf.get(p.flat), occupant = p.occupantId ? occupantOf.get(p.occupantId) : undefined;
          const recipientName = occupant?.personName || who.get(p.flat) || "Resident";
          const mobile = occupant ? (occupant.mobile || "") : ((flat?.occupancy === "Tenant" ? flat.tenant?.mobile : flat?.ownerMobile) || "");
          const receiptMessage = `Dear ${recipientName}, we acknowledge receipt of ${rs(p.amountPaise)} against Flat ${p.flat}. Receipt No. ${rno(p.receiptNo)}, dated ${dateStr(p.at)}, payment by ${p.mode}. Please find your receipt attached. Regards, Karachi Beach Residency Association.`;
          return (
          <div key={p._id} className="document-row">
            <div className="document-main">
              <div className="document-title"><input type="checkbox" form="selform" name="no" value={p.receiptNo} aria-label={`Select receipt ${rno(p.receiptNo)}`} style={{ width: 18, height: 18, margin: 0, flex: "none" }} /><Link href={`/receipt/${p.receiptNo}`}>Receipt #{rno(p.receiptNo)}</Link><span className="pill ok">Received</span>{p.sharedAt && <span className="pill">Shared</span>}</div>
              <div className="document-person">{recipientName}</div>
              <small className="document-meta">Flat {p.flat} · {dateStr(p.at)} · {forLabel(p)} · {p.mode === "bank" ? `Bank${p.utr ? ` · ${p.utr}` : ""}` : "Cash"}{!mobile ? " · Mobile not added" : ""}</small>
            </div>
            <div className="document-amount ok">{rs(p.amountPaise)}<small className="document-meta">Received</small></div>
            <div className="document-actions">
              <Link className="btn2" href={`/receipt/${p.receiptNo}`}>View</Link>
              <a className="btn2" href={`/receipt/${p.receiptNo}/pdf?download=1`}>Download PDF</a>
              <WhatsAppFileShare fileUrl={`/receipt/${p.receiptNo}/pdf?download=1`} fileName={`Receipt-${rno(p.receiptNo)}.pdf`} message={receiptMessage} whatsappUrl={waLink(mobile, receiptMessage)} receiptNo={p.receiptNo} />
            </div>
            {isAdmin && (
              <details className="document-manage">
                <summary>Manage receipt · Edit or delete</summary>
                <div className="acts" style={{ marginTop: 6 }}>
                <details className="cx">
                  <summary className="btn2">Edit</summary>
                  <form action={editReceipt} className="stack">
                    <input type="hidden" name="no" value={p.receiptNo} /><input type="hidden" name="back" value={back} />
                    <input type="hidden" name="flat" value={p.flat} /><input type="hidden" name="occupantId" value={p.occupantId ?? ""} />
                    <input type="hidden" name="covers" value={p.covers} /><input type="hidden" name="forPeriod" value={p.forPeriod ?? ""} /><input type="hidden" name="forPeriodTo" value={p.forPeriodTo ?? ""} />
                    <label htmlFor={`ra-${p._id}`}>Amount (PKR)</label>
                    <input id={`ra-${p._id}`} name="amount" type="number" min="0.01" step="0.01" defaultValue={String(p.amountPaise / 100)} required />
                    <label htmlFor={`rd-${p._id}`}>Receipt date</label>
                    <input id={`rd-${p._id}`} name="date" type="date" defaultValue={day(p.at)} required />
                    <label htmlFor={`rm-${p._id}`}>Mode</label>
                    <select id={`rm-${p._id}`} name="mode" defaultValue={p.mode}><option value="cash">Cash</option><option value="bank">Bank / online</option></select>
                    <input name="utr" defaultValue={p.utr ?? ""} placeholder="Bank reference (needed for bank)" aria-label="Bank reference" />
                    <button className="s">Save</button>
                    <small className="k">To change the flat, person or month, open the receipt.</small>
                  </form>
                </details>
                <details className="cx">
                  <summary className="btn2" style={{ color: "var(--bad)" }}>Delete</summary>
                  <form action={deleteReceipt} className="stack">
                    <input type="hidden" name="no" value={p.receiptNo} /><input type="hidden" name="back" value={back} />
                    <p className="k">Removes receipt {rno(p.receiptNo)} from the flat&apos;s paid total{p.depositId ? " and from its bank deposit" : ""}. It is kept only in the audit log.</p>
                    <input name="reason" placeholder="Reason (required), e.g. wrong flat" aria-label="Reason" required />
                    <label className="chk"><input type="checkbox" name="confirm" required /> Yes, delete receipt {rno(p.receiptNo)}</label>
                    <button className="s" style={{ color: "var(--bad)" }}>Delete receipt</button>
                  </form>
                </details>
                </div>
              </details>
            )}
          </div>
          );
        })}
        {!list.length && <p className="k">{filtered ? "No receipts match these filters." : "No receipts yet."}</p>}
        {list.length > shown && <Link className="btn2" style={{ display: "inline-block", marginTop: 10 }} href={href({ q: searchParams.q, from, to, n: String(shown + PAGE) })}>Show more ({list.length - shown} left)</Link>}
      </div>
    </>
  );
}
