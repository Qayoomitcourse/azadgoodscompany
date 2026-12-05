import Link from "next/link";
import { reader } from "@/lib/sanity";
import { dueOf } from "@/lib/ledger";
import { addCharge } from "@/app/ledger-actions";
import { rs, dateStr } from "@/lib/format";
import AmountInput from "./AmountInput";
import type { Charge, Flat, Payment } from "@/lib/types";

export default async function FlatAccount({ flat, admin }: { flat: Flat; admin: boolean }) {
  const [charges, pays] = await Promise.all([
    reader.fetch<Charge[]>(`*[_type=="charge" && flat==$n] | order(at desc)`, { n: flat.number }),
    reader.fetch<Payment[]>(`*[_type=="payment" && flat==$n] | order(receiptNo desc)`, { n: flat.number }),
  ]);
  const due = dueOf(flat, charges, pays);
  return (
    <>
      <div className="card">
        <h2>Account</h2>
        <div className="row"><span>{due < 0 ? "Credit" : "Outstanding"}</span><b className={due > 0 ? "err" : ""}>{rs(Math.abs(due))}</b></div>
        <div className="row"><span>Opening arrears</span><span>{rs(flat.openingArrears ?? 0)}</span></div>
        <h2 style={{ marginTop: 14 }}>Receipts</h2>
        {pays.slice(0, 8).map((p) => <div className="row" key={p._id}><div><Link href={`/receipt/${p.receiptNo}`}>#{p.receiptNo}</Link>{p.cancelledAt && <span className="err"> cancelled</span>}<small>{dateStr(p.at)} · {p.covers} · {p.mode}</small></div><b>{rs(p.amountPaise)}</b></div>)}
        {!pays.length && <p className="k">No receipts yet. <Link href={`/receive?flat=${encodeURIComponent(flat.number)}`}>Receive a payment</Link></p>}
        <h2 style={{ marginTop: 14 }}>Charges and adjustments</h2>
        {charges.slice(0, 10).map((c) => <div className="row" key={c._id}><div>{c.kind}{c.period ? ` ${c.period}` : ""}<small>{dateStr(c.at)}{c.note ? ` · ${c.note}` : ""}</small></div><b className={c.amountPaise < 0 ? "ok" : ""}>{c.amountPaise < 0 ? "-" : "+"}{rs(Math.abs(c.amountPaise))}</b></div>)}
        {!charges.length && <p className="k">No charges yet.</p>}
      </div>
      {admin && (
        <>
          <form action={addCharge} className="card">
            <h2>Add a charge to this flat</h2>
            <input type="hidden" name="flat" value={flat.number} />
            <div className="two">
              <div><label htmlFor="kind">Type</label><select id="kind" name="kind"><option value="noc">NOC fee</option><option value="levy">Extra levy</option><option value="maintenance">Maintenance</option><option value="annual">Annual charge</option><option value="other">Other / penalty</option></select></div>
              <AmountInput id="amount" name="amount" label="Amount (blank = NOC fee)" showWords />
            </div>
            <label htmlFor="note">Note</label><input id="note" name="note" />
            <button>Add charge</button>
          </form>
          <form action={addCharge} className="card">
            <h2>Adjust dues (increase or reduce)</h2>
            <input type="hidden" name="flat" value={flat.number} /><input type="hidden" name="kind" value="adjustment" />
            <div className="two">
              <div><label htmlFor="direction">Action</label><select id="direction" name="direction"><option value="increase">Increase dues</option><option value="reduce">Reduce dues</option></select></div>
              <AmountInput id="amount2" name="amount" label="Amount" required showWords />
            </div>
            <label htmlFor="note2">Reason (required)</label><input id="note2" name="note" required />
            <button>Apply adjustment</button>
            <p className="k">Every adjustment is kept with the reason and who made it. The original charges are not edited.</p>
          </form>
        </>
      )}
    </>
  );
}
