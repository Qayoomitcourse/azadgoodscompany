import Link from "next/link";
import { reader } from "@/lib/sanity";
import { requireUser } from "@/lib/guard";
import { depositCash, updateBalance } from "@/app/ledger-actions";
import { cancelWithdrawal, withdrawFromBank } from "@/app/bank-actions";
import { rs, dateStr, rno } from "@/lib/format";
import type { Payment } from "@/lib/types";
import { heldCashTotal, heldCashByReceipt } from "@/lib/cash-pure";
import Msg from "@/components/Msg";
import Stat from "@/components/Stat";
import { loadBooks, todayStr } from "@/lib/books";
import { settingsOf } from "@/lib/ledger";
import { toPaise, rupees } from "@/lib/money";
import AmountInput from "@/components/AmountInput";

export default async function Cash({ searchParams }: { searchParams: { e?: string; m?: string; cash?: string; bank?: string } }) {
  const me = await requireUser();
  const [B, S] = await Promise.all([loadBooks(), settingsOf()]);
  const oc = S.openingCash ?? 0, ob = S.openingBank ?? 0;
  const cCount = toPaise(searchParams.cash ?? null), bStmt = toPaise(searchParams.bank ?? null);
  const L = (label: string, v: number, sign = "") => <div className="row"><div>{label}</div><b>{sign}{rs(v)}</b></div>;
  const [pend, deps] = await Promise.all([
    reader.fetch<Payment[]>(`*[_type=="payment" && mode=="cash" && !defined(depositId) && !defined(cancelledAt)] | order(receiptNo asc)`),
    reader.fetch<{ _id: string; slip: string; amountPaise: number; at: string; by: string; paymentIds: string[] }[]>(`*[_type=="cashDeposit"] | order(at desc)[0...15]`),
  ]);
  const total = heldCashTotal(pend, B.cash), held = heldCashByReceipt(pend, B.cash), old = Date.now() - 2 * 864e5;
  return (
    <>
      <Msg e={searchParams.e} m={searchParams.m} />
      <div className="stats">
        <Stat icon="▣" label="Cash in hand" value={rs(B.cash)} sub={`${rs(total)} collected, not yet deposited`} tone="soft" />
        <Stat icon="▤" label="Bank balance" value={rs(B.bank)} tone="soft" />
        <Stat icon="Σ" label="Total funds" value={rs(B.total)} sub="Cash + bank" />
      </div>
      <div className="card"><h2>Cash reconciliation</h2>
        {L("Opening cash", oc)}{L("Cash receipts from flats", B.cashIn, "+")}{L("Cash expenses paid", B.cashOut, "−")}{L("Cash deposited to bank", B.deposited, "−")}{!!B.withdrawn && L("Withdrawn from bank", B.withdrawn, "+")}{!!B.adjCash && L("Admin balance corrections", Math.abs(B.adjCash), B.adjCash > 0 ? "+" : "−")}
        <div className="row"><div><b>Cash in hand (book)</b></div><b>{rs(B.cash)}</b></div>
      </div>
      <div className="card"><h2>Bank reconciliation</h2>
        {L("Opening bank", ob)}{L("Bank receipts from flats", B.bankIn, "+")}{L("Cash deposited to bank", B.deposited, "+")}{!!B.withdrawn && L("Withdrawn to cash", B.withdrawn, "−")}{L("Bank expenses paid", B.bankOut, "−")}{!!B.adjBank && L("Admin balance corrections", Math.abs(B.adjBank), B.adjBank > 0 ? "+" : "−")}
        <div className="row"><div><b>Bank balance (book)</b></div><b>{rs(B.bank)}</b></div>
      </div>
      {me.role === "admin" && (
        <div className="card">
          <h2>Update current balance (admin only)</h2>
          <p className="k">Type the real balance, for example from today&apos;s bank statement or a cash count. The app records the difference as a dated correction with your reason, and logs it in the Audit log. Receipts and expenses are not changed.</p>
          <div className="two">
            {(["bank", "cash"] as const).map((acc) => (
              <form key={acc} action={updateBalance}>
                <input type="hidden" name="account" value={acc} />
                <AmountInput id={`bal-${acc}`} name="balance" label={`${acc === "bank" ? "Bank" : "Cash in hand"} balance now (books show ${rs(acc === "bank" ? B.bank : B.cash)})`} defaultValue={rupees(acc === "bank" ? B.bank : B.cash)} step={500} required showWords />
                <label htmlFor={`note-${acc}`}>Reason (required)</label><input id={`note-${acc}`} name="note" required placeholder={acc === "bank" ? "e.g. Bank statement 21 Nov" : "e.g. Physical cash count"} />
                <button style={{ marginTop: 10 }}>Update {acc} balance</button>
              </form>
            ))}
          </div>
        </div>
      )}
      {me.role === "admin" && (
        <form action={withdrawFromBank} className="card">
          <h2>Withdraw cash from bank (admin only)</h2>
          <p className="k">Use this when cash is taken out of the bank (cheque, counter slip or ATM). Bank goes down and cash in hand goes up by the same amount. It is not income or an expense. Bank balance now: <b>{rs(B.bank)}</b>.</p>
          <AmountInput id="wd-amount" name="amount" label="Amount withdrawn" step={5000} required showWords />
          <div className="two">
            <div><label htmlFor="wd-ref">Cheque no. / slip / ATM reference (required)</label><input id="wd-ref" name="ref" required /></div>
            <div><label htmlFor="wd-date">Date</label><input id="wd-date" name="date" type="date" defaultValue={todayStr()} max={todayStr()} required /></div>
          </div>
          <label htmlFor="wd-note">Reason (optional)</label><input id="wd-note" name="note" placeholder="e.g. Salaries for November" />
          <button style={{ marginTop: 10 }}>Withdraw from bank</button>
        </form>
      )}
      <form method="get" className="card">
        <h2>Check against real money</h2>
        <p className="k">Enter what you counted in hand and what your bank statement shows. The difference is shown below.</p>
        <div className="two"><div><label htmlFor="cc">Cash counted</label><input id="cc" name="cash" inputMode="decimal" defaultValue={searchParams.cash} /></div><div><label htmlFor="bs">Bank statement balance</label><input id="bs" name="bank" inputMode="decimal" defaultValue={searchParams.bank} /></div></div>
        <button className="s">Check</button>
        {cCount != null && <div className={`row ${cCount === B.cash ? "" : "err"}`}><div>Cash {cCount === B.cash ? "matches" : cCount > B.cash ? "is more than the books" : "is short"}</div><b>{rs(Math.abs(cCount - B.cash))}</b></div>}
        {bStmt != null && <div className={`row ${bStmt === B.bank ? "" : "err"}`}><div>Bank {bStmt === B.bank ? "matches" : bStmt > B.bank ? "is more than the books" : "is short"}<small>Cheques not yet cleared can explain a gap</small></div><b>{rs(Math.abs(bStmt - B.bank))}</b></div>}
      </form>
      <form action={depositCash} className="card">
        <h2>Collected, not yet deposited: {rs(total)}</h2>
        {pend.map((p) => (
          <div className="row" key={p._id}>
            <label style={{ display: "flex", gap: 8, alignItems: "center", margin: 0, color: "inherit", fontSize: 15 }}>
              <input type="checkbox" name="pay" value={p._id} defaultChecked={(held.get(p._id) ?? 0) > 0} style={{ width: "auto" }} />
              <span><Link href={`/receipt/${p.receiptNo}`}>{rno(p.receiptNo)}</Link> · {p.flat}<small className={(held.get(p._id) ?? 0) > 0 && new Date(p.at).getTime() < old ? "err" : "k"}>{dateStr(p.at)}{(held.get(p._id) ?? 0) === 0 ? " · cash already spent on bills" : (held.get(p._id) ?? 0) < p.amountPaise ? " · part already spent" : new Date(p.at).getTime() < old ? " · over 2 days" : ""}</small></span>
            </label>
            <b>{rs(p.amountPaise)}</b>
          </div>
        ))}
        {!pend.length && <p className="k">All cash is deposited.</p>}
        {!!pend.length && <><label htmlFor="slip">Bank deposit slip number</label><input id="slip" name="slip" required /><button>Mark selected as deposited to bank</button></>}
      </form>
      {!!B.adjs.length && (
        <div className="card">
          <h2>Balance corrections</h2>
          {B.adjs.slice(0, 15).map((a) => <div className="row" key={a._id}><div>{a.account === "bank" ? "Bank" : "Cash"}: {rs(a.previousPaise)} → {rs(a.newPaise)}<small>{dateStr(a.at)} · {a.by} · {a.note}</small></div><b className={a.deltaPaise < 0 ? "err" : ""}>{a.deltaPaise > 0 ? "+" : "−"}{rs(Math.abs(a.deltaPaise))}</b></div>)}
        </div>
      )}
      {!!B.wds.length && (
        <div className="card">
          <h2>Bank withdrawals</h2>
          {B.wds.slice(0, 15).map((w) => (
            <div className={`row${w.cancelledAt ? " x" : ""}`} key={w._id}>
              <div>Ref {w.ref}{w.cancelledAt && <span className="pill err" style={{ marginLeft: 6 }}>deleted</span>}<small>{dateStr(w.date)} · {w.by}{w.note ? ` · ${w.note}` : ""}</small>
                {me.role === "admin" && !w.cancelledAt && (
                  <details className="cx"><summary className="delbtn">Delete</summary>
                    <form action={cancelWithdrawal}><input type="hidden" name="id" value={w._id} /><input name="reason" placeholder="Reason, e.g. entered twice (required)" required /><button className="s">Confirm delete</button></form>
                  </details>
                )}
              </div>
              <b>{rs(w.amountPaise)}</b>
            </div>
          ))}
        </div>
      )}
      <div className="card">
        <h2>Deposit history</h2>
        {deps.map((d) => <div className="row" key={d._id}><div>Slip {d.slip}<small>{dateStr(d.at)} · {d.paymentIds.length} receipts · {d.by}</small></div><b>{rs(d.amountPaise)}</b></div>)}
        {!deps.length && <p className="k">No deposits yet.</p>}
      </div>
    </>
  );
}
