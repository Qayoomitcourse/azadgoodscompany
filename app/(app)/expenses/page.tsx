import Link from "next/link";
import { requireUser } from "@/lib/guard";
import { reader } from "@/lib/sanity";
import { loadBooks, monthStr, todayStr } from "@/lib/books";
import { cancelExpense } from "@/app/expense-actions";
import { rs, dateStr } from "@/lib/format";
import { catLabel, isPaid, paidMonth, type Expense } from "@/lib/types";
import Msg from "@/components/Msg";
import MonthExpenseForm from "@/components/MonthExpenseForm";
import ExpensePaymentForm from "@/components/ExpensePaymentForm";
import Stat from "@/components/Stat";

const monthLabel = (m: string) => new Date(`${m}-01T12:00:00Z`).toLocaleString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const shift = (m: string, by: number) => { const d = new Date(`${m}-01T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + by); return d.toISOString().slice(0, 7); };

/** Expense control centre: record bills, track payments and review outstanding liabilities. */
export default async function Expenses({ searchParams }: { searchParams: { e?: string; m?: string; month?: string } }) {
  await requireUser(["admin"]);
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(searchParams.month ?? "") ? searchParams.month! : monthStr();
  // An expense belongs to the month of its bill / salary month; older entries without one belong to the month of their date.
  const [list, named, books] = await Promise.all([
    reader.fetch<Expense[]>(`*[_type=="expense" && !defined(cancelledAt) && (period==$m || (!defined(period) && date match $dm))] | order(date asc, at asc)`, { m: month, dm: `${month}*` }),
    reader.fetch<{ category: string; payee: string }[]>(`*[_type=="expense" && !defined(cancelledAt) && defined(payee)]{category,payee}`),
    loadBooks(),
  ]);
  const suggest: Record<string, string[]> = {};
  for (const x of named) (suggest[x.category] ??= []).push(x.payee);
  for (const k of Object.keys(suggest)) suggest[k] = [...new Set(suggest[k])].sort();
  const totalRecorded = list.reduce((n, e) => n + e.amountPaise, 0);
  const paidAgainstBills = list.filter(isPaid).reduce((n, e) => n + e.amountPaise, 0);
  const outstandingForMonth = list.filter((e) => !isPaid(e)).reduce((n, e) => n + e.amountPaise, 0);
  const paidThisMonth = books.paid.filter((e) => paidMonth(e) === month).reduce((n, e) => n + e.amountPaise, 0);
  const money = (n: number) => rs(n);
  return (
    <>
      <Msg e={searchParams.e} m={searchParams.m} />
      <div className="hero" style={{ marginBottom: 10 }}>
        <div><h1>Expenses</h1><p className="k">Record payments and monitor outstanding bills.</p></div>
        <Link className="btn" style={{ margin: 0 }} href="/expenses/new">+ Add expense</Link>
      </div>
      <form method="get" className="card mrow">
        <Link className="btn2" href={`/expenses?month=${shift(month, -1)}`} aria-label="Previous month">←</Link>
        <div><label htmlFor="month">Month</label><input id="month" name="month" type="month" defaultValue={month} /></div>
        <button className="s">Show</button>
        <Link className="btn2" href={`/expenses?month=${shift(month, 1)}`} aria-label="Next month">→</Link>
      </form>

      <div className="stats expense-stats">
        <Stat icon="▤" label={`Bills recorded · ${monthLabel(month)}`} value={money(totalRecorded)} sub={`${list.length} expense entries`} />
        <Stat icon="↗" label="Paid against these bills" value={money(paidAgainstBills)} sub="Payments recorded for selected bill month" />
        <Stat icon="◷" label="Paid during selected month" value={money(paidThisMonth)} sub="Actual cash / bank outflow" />
        <Stat icon="!" label="Outstanding bills · all months" value={money(books.payable)} sub={`${money(outstandingForMonth)} from ${monthLabel(month)} · ${books.outstanding.length} unpaid / part-paid entries`} tone="bad" />
      </div>
      <div className="expense-layout">
        <MonthExpenseForm key={month} month={month} today={todayStr()} suggest={suggest} />
        <section className="card expense-list">
        <h2>Bill register · {monthLabel(month)}</h2>
        <p className="k">Bills remain listed under their original bill month, even when they are paid in a later month.</p>
        {list.map((e) => (
          <div className="row" key={e._id}>
            <div>
              {catLabel(e.category)}{e.payee ? ` · ${e.payee}` : ""}
              <span className={`pill ${isPaid(e) ? "ok" : "err"}`} style={{ marginLeft: 6 }}>{isPaid(e) ? "Paid" : "Outstanding · liability"}</span>
              <small>Bill date: {dateStr(e.date)}{isPaid(e) ? ` · Paid ${e.paidDate ? dateStr(e.paidDate) : ""} · ${e.mode === "bank" ? `Bank${e.ref ? ` ${e.ref}` : ""}` : "Cash"}` : " · No cash / bank impact yet"}{e.note ? ` · ${e.note}` : ""}</small>
              {!isPaid(e) && <div className="k">Balance still payable: <b>{money(e.amountPaise)}</b></div>}
              <div className="eacts">
                {!isPaid(e) && <ExpensePaymentForm id={e._id} month={month} balancePaise={e.amountPaise} today={todayStr()} />}
                <Link className="editbtn" href={`/expenses/${encodeURIComponent(e._id)}`}>Edit</Link>
                <details className="cx"><summary className="delbtn">Delete</summary>
                  <form action={cancelExpense}>
                    <input type="hidden" name="id" value={e._id} /><input type="hidden" name="month" value={month} />
                    <input name="reason" placeholder="Reason, e.g. entered twice (required)" required /><button className="s">Confirm delete</button>
                  </form>
                </details>
              </div>
            </div>
            <b>{rs(e.amountPaise)}</b>
          </div>
        ))}
        {!list.length && <p className="k">Nothing added for {monthLabel(month)} yet.</p>}
        </section>
      </div>
    </>
  );
}
