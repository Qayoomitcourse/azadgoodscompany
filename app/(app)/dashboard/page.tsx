import { heldCashByReceipt, heldCashTotal } from "@/lib/cash-pure";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/guard";
import { loadLedger, settingsOf } from "@/lib/ledger";
import { loadBooks, monthStr, TZ } from "@/lib/books";
import { numberingState } from "@/lib/receipts";
import { paidMonth } from "@/lib/types";
import { rs, dateStr, rno } from "@/lib/format";
import { SOCIETY_NAME } from "@/lib/brand";
import type { Payment } from "@/lib/types";
import Msg from "@/components/Msg";
import Logo from "@/components/Logo";
import Icon from "@/components/Icons";
import { Kpi, MonthBars, Ring, SplitBar } from "@/components/Dash";
import { monthBalanceOf } from "@/lib/ledger-pure";
import { reader } from "@/lib/sanity";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: TZ });
const sum = (a: Payment[]) => a.reduce((s, p) => s + p.amountPaise, 0);

/** The last six months as YYYY-MM, oldest first, counted in society time (not server time). */
function lastMonths(now: string, n = 6) {
  let y = Number(now.slice(0, 4)), m = Number(now.slice(5, 7));
  const out: string[] = [];
  for (let i = 0; i < n; i++) { out.unshift(`${y}-${String(m).padStart(2, "0")}`); if (--m === 0) { m = 12; y--; } }
  return out;
}

export default async function Dashboard({ searchParams }: { searchParams: { e?: string; m?: string; month?: string } }) {
  const me = await requireUser();
  if (me.role !== "admin") redirect("/home");
  const [L, B, S, N] = await Promise.all([loadLedger(), loadBooks(), settingsOf(), numberingState()]);

  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(searchParams.month || "") ? searchParams.month! : monthStr(), twoDays = Date.now() - 2 * 864e5;
  const monthName = new Date(`${month}-15T12:00:00Z`).toLocaleString("en-GB", { month: "long", year:"numeric", timeZone: "UTC" });
  const [occupants, monthInvoices] = await Promise.all([
    reader.fetch<{_id:string;flat:string;startDate:string;endDate?:string;isCurrent:boolean}[]>(`*[_type=="occupant"]{_id,flat,startDate,endDate,isCurrent}`),
    reader.fetch<{flat:string;occupantId?:string}[]>(`*[_type=="invoice" && period==$month]{flat,occupantId}`,{month}),
  ]);
  const shiftMonth=(value:string,delta:number)=>{const [y,m]=value.split("-").map(Number);const d=new Date(Date.UTC(y!,m!-1+delta,15));return `${d.getUTCFullYear()}-${String(d.getUTCMonth()+1).padStart(2,"0")}`};
  const hour = Number(new Date().toLocaleString("en-GB", { hour: "numeric", hour12: false, timeZone: TZ })) % 24;
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const today = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: TZ });

  const inMonth = L.pays.filter((p) => day(p.at).slice(0, 7) === month);
  const spent = B.paid.filter((e) => paidMonth(e) === month).reduce((s, e) => s + e.amountPaise, 0);
  const undeposited = L.pays.filter((p) => p.mode === "cash" && !p.depositId);
  // Cash that was spent on bills is no longer in hand, so it must not be flagged as "not deposited".
  const held = heldCashByReceipt(undeposited, B.cash), heldTotal = heldCashTotal(undeposited, B.cash);
  const oldCash = undeposited.filter((p) => (held.get(p._id) ?? 0) > 0 && new Date(p.at).getTime() < twoDays);
  const unsent = L.pays.filter((p) => !p.sharedAt);
  const monthRows = L.flats.map(f => {
    const invoiceOccupant = monthInvoices.find(i=>i.flat===f.number)?.occupantId;
    const monthEnd = `${month}-31`, monthStart = `${month}-01`;
    const occupantDuringMonth = occupants.filter(o=>o.flat===f.number && o.startDate<=monthEnd && (!o.endDate || o.endDate>=monthStart)).sort((a,b)=>b.startDate.localeCompare(a.startDate))[0];
    const accountId = invoiceOccupant || occupantDuringMonth?._id || f.currentOccupantId;
    return { flat:f, ...monthBalanceOf(f,L.charges,L.pays,month,accountId) };
  });
  const billed = monthRows.reduce((s, r) => s + r.currentCharge + r.carryForward, 0), paid = monthRows.reduce((s, r) => s + r.currentPayments, 0);
  const outstanding = monthRows.reduce((s, r) => s + Math.max(r.currentBalance, 0), 0);
  const owing = monthRows.filter((r) => r.currentBalance > 0).length;
  const count = (o: string) => L.flats.filter((f) => f.occupancy === o).length;

  const months = lastMonths(month).map((m) => ({
    label: new Date(`${m}-15T12:00:00Z`).toLocaleString("en-GB", { month: "short", timeZone: "UTC" }),
    a: sum(L.pays.filter((p) => day(p.at).slice(0, 7) === m)),
    b: B.paid.filter((e) => paidMonth(e) === m).reduce((s, e) => s + e.amountPaise, 0),
  }));

  const society = S.societyName || SOCIETY_NAME;
  const attention = oldCash.length + unsent.length + (N.missing.length ? 1 : 0);

  return (
    <>
      <Msg e={searchParams.e} m={searchParams.m} />
      <section className="dashboard-monthbar" aria-label="Accounting month navigation">
        <div className="dashboard-month-title"><span className="dashboard-month-eyebrow">ACCOUNTING PERIOD</span><strong>{monthName}</strong><small>Monthly dashboard summary</small></div>
        <div className="dashboard-month-actions">
          <Link className="month-nav-btn" href={`/dashboard?month=${shiftMonth(month,-1)}`} aria-label="Previous month">‹ <span>Previous</span></Link>
          <Link className="month-nav-btn" href={`/dashboard?month=${shiftMonth(month,1)}`} aria-label="Next month"><span>Next</span> ›</Link>
          <Link href={`/accounting/months?period=${month}`} className="month-review-btn"><Icon name="calendar" size={16}/> Review &amp; close</Link>
        </div>
      </section>

      <section className="db-hero" aria-label="Total funds">
        <div className="db-hero-id">
          <Logo size={46} uid="dh" />
          <div><div className="db-hello">{greet}, {me.name.split(" ")[0]}</div><div className="db-date">{society} · {today}</div></div>
        </div>
        <div className="db-funds-l">Total funds</div>
        <div className="db-funds">{rs(B.total)}</div>
        <SplitBar parts={[
          { label: "Cash in hand", value: B.cash, text: rs(B.cash), cls: "c-cash" },
          { label: "Bank", value: B.bank, text: rs(B.bank), cls: "c-bank" },
        ]} />
        {heldTotal > 0 && <div className="db-hint"><Icon name="alert" size={15} />{rs(heldTotal)} of the cash in hand is collected but not yet deposited</div>}
        <svg className="db-waves" viewBox="0 0 400 60" preserveAspectRatio="none" aria-hidden="true"><path d="M0 30c40-22 80-22 120 0s80 22 120 0 80-22 120 0 40 11 40 11v19H0z" /></svg>
      </section>

      <div className="kpis">
        <Kpi tone="sea" icon="down" label={`Collected in ${monthName}`} value={rs(sum(inMonth))} sub={`${inMonth.length} receipt${inMonth.length === 1 ? "" : "s"}`} className="span2" href={`/receipts?from=${month}-01&to=${month}-31`}>
          <SplitBar parts={[
            { label: "Cash", value: sum(inMonth.filter((p) => p.mode === "cash")), text: rs(sum(inMonth.filter((p) => p.mode === "cash"))), cls: "c-cash" },
            { label: "Bank", value: sum(inMonth.filter((p) => p.mode === "bank")), text: rs(sum(inMonth.filter((p) => p.mode === "bank"))), cls: "c-bank" },
          ]} />
        </Kpi>
        <Kpi tone="gold" icon="up" label={`Paid out in ${monthName}`} value={rs(spent)} sub={B.payable > 0 ? `${rs(B.payable)} in bills still to pay` : "No bills outstanding"} className="span2" href="/expenses" />

        <Link href="/flats" className="kpi rose dues span4 tap">
          <div className="dues-in">
            <Ring pct={billed > 0 ? (paid / billed) * 100 : 0} label="received" />
            <div className="dues-t">
              <div className="kpi-h"><span className="kpi-ico"><Icon name="scale" size={20} /></span><span className="kpi-l">Dues outstanding</span></div>
              <div className="kpi-v">{rs(outstanding)}</div>
              <div className="kpi-s">{owing === 0 ? "Every flat is clear" : `${owing} of ${L.flats.length} flats owe money`}</div>
              <div className="dues-n"><span>Billed <b>{rs(billed)}</b></span><span>Received <b>{rs(paid)}</b></span></div>
            </div>
          </div>
        </Link>

        <Kpi tone="leaf" icon="wallet" label="Cash in hand" value={rs(B.cash)} sub={heldTotal > 0 ? `${rs(heldTotal)} not yet deposited` : "No cash waiting to be deposited"} className="span2" href="/cash" />
        <Kpi tone="sea" icon="cash" label="Bank balance" value={rs(B.bank)} className="span2" href="/cash" />
        <Kpi tone="leaf" icon="flat" label="Flats" value={String(L.flats.length)} className="span4" href="/flats">
          <SplitBar parts={[
            { label: "Owners", value: count("Owner"), text: String(count("Owner")), cls: "c-cash" },
            { label: "Tenants", value: count("Tenant"), text: String(count("Tenant")), cls: "c-bank" },
            { label: "Vacant", value: count("Vacant"), text: String(count("Vacant")), cls: "c-vac" },
          ]} />
        </Kpi>
      </div>

      <section className="card chart">
        <div className="chart-h">
          <h2>Last six months</h2>
          <div className="split-key"><span><i className="c-bank" />Collected</span><span><i className="c-gold" />Paid out</span></div>
        </div>
        <MonthBars data={months} />
      </section>

      <section className="card attn">
        <h2>Needs attention {attention > 0 && <span className="pill err">{attention}</span>}</h2>
        {N.missing.length > 0 && (
          <div className="row"><div>Missing receipt numbers<small>{N.missing.slice(0, 6).map(rno).join(", ")}{N.missing.length > 6 ? ` and ${N.missing.length - 6} more` : ""}</small></div><Link href="/receipts">Fill</Link></div>
        )}
        {oldCash.map((p) => <div className="row" key={p._id}><div className="err">Cash not deposited for over 2 days<small>Receipt No. {rno(p.receiptNo)} · {p.flat} · {dateStr(p.at)}{(held.get(p._id) ?? 0) < p.amountPaise ? " · part of it was spent" : ""}</small></div><b>{rs(held.get(p._id) ?? p.amountPaise)}</b></div>)}
        {unsent.slice(0, 8).map((p) => <div className="row" key={p._id}><div>Receipt not sent<small>{rno(p.receiptNo)} · {p.flat} · {dateStr(p.at)}</small></div><Link href={`/receipt/${p.receiptNo}`}>Open</Link></div>)}
        {unsent.length > 8 && <p className="k">and {unsent.length - 8} more unsent receipts.</p>}
        {attention === 0 && <p className="k">All clear. Cash is deposited, receipts are sent and the numbers are in order.</p>}
      </section>
    </>
  );
}
