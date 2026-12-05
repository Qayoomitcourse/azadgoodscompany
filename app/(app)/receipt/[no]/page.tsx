import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/guard";
import { getReceipt } from "@/lib/ledger";
import { rs, dateStr, dateNum, rno, forLabel } from "@/lib/format";
import { waLink } from "@/lib/wa";
import { invoiceMonthsLabel, invoiceNosLabel } from "@/lib/receiptInvoice";
import { urduMonth } from "@/lib/urdu";
import { deleteReceipt, editReceipt } from "@/app/ledger-actions";
import AmountInput from "@/components/AmountInput";
import ReceiptActions from "@/components/ReceiptActions";
import Msg from "@/components/Msg";
import { reader } from "@/lib/sanity";

export default async function ReceiptPage({ params, searchParams }: { params: { no: string }; searchParams: { e?: string; m?: string; lang?: string } }) {
  const me = await requireUser();
  const r = await getReceipt(Number(params.no));
  if (!r) notFound();
  const { p, flat, occupant, inv } = r;
  const isAdmin = me.role === "admin";
  const [allFlats, flatOccupants] = isAdmin ? await Promise.all([reader.fetch<{ number: string; ownerName: string; flatType: string }[]>(`*[_type=="flat" && !defined(deletedAt)]{number,ownerName,flatType}`),reader.fetch<{_id:string;personName:string;role:string;isCurrent:boolean}[]>(`*[_type=="occupant" && flat==$flat]{_id,personName,role,isCurrent}|order(startDate desc)`,{flat:p.flat})]) : [[],[]];
  const receiptDay = new Date(p.at).toLocaleDateString("en-CA", { timeZone: "Asia/Karachi" });
  // Staff never receive the owner's number, not even inside a link. They get the tenant's number if the flat is tenanted, otherwise WhatsApp opens without a contact.
  // Admin can open the chat of the owner or the tenant. Staff never receive the owner's number; they send with Share, or open the tenant's chat.
  const tenantMobile = occupant?.role === "Tenant" ? occupant.mobile ?? "" : "";
  const lang = searchParams.lang === "ur" ? "ur" : "en";
  const left = p.balanceAfterPaise;
  const msg = lang === "ur"
    ? `بصد شکریہ، رسید نمبر ${rno(p.receiptNo)}، فلیٹ ${p.flat}: ${rs(p.amountPaise)} مورخہ ${dateNum(p.at)} کو وصول ہوئے (${p.mode === "cash" ? "نقد" : "بینک"})۔${inv ? ` بل نمبر ${invoiceNosLabel(inv)}، مہینہ ${inv.periods.map(urduMonth).join(" - ")}۔` : ""} ${left > 0 ? `باقی بقایا رقم: ${rs(left)}۔` : "کوئی بقایا نہیں۔"} شکریہ۔`
    : `Received with thanks: Receipt No. ${rno(p.receiptNo)} for flat ${p.flat}, ${rs(p.amountPaise)} on ${dateStr(p.at)} (${p.mode}).${inv ? ` Invoice ${invoiceNosLabel(inv)} (${invoiceMonthsLabel(inv)}).` : ""} ${left > 0 ? `Remaining outstanding: ${rs(left)}.` : "Nothing outstanding."} Thank you.`;
  return (
    <>
      <div className="acts"><Link href="/receipts">← All receipts</Link><Link href="/receive">+ New payment</Link></div>
      <Msg e={searchParams.e} m={searchParams.m} />
      <div className="card">
        <h2>Receipt No. {rno(p.receiptNo)} <span className="k">· {forLabel(p)}</span> {p.sharedAt ? <span className="pill ok">sent</span> : <span className="pill">not sent yet</span>}</h2>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <div className="tabs" style={{ marginBottom: 10 }}>
          <Link href={`/receipt/${p.receiptNo}`} className={lang === "en" ? "on" : ""}>English</Link>
          <Link href={`/receipt/${p.receiptNo}?lang=ur`} className={lang === "ur" ? "on" : ""} lang="ur">اردو</Link>
        </div>
        <img className="rc" src={`/receipt/${p.receiptNo}/image${lang === "ur" ? "?lang=ur" : ""}`} alt={`Receipt No. ${rno(p.receiptNo)}`} />
        <div style={{ marginTop: 12 }}><ReceiptActions no={p.receiptNo} shared={!!p.sharedAt} lang={lang}
          chats={isAdmin ? (occupant?.mobile ? [{ label: `Chat with ${occupant.role.toLowerCase()}`, url: waLink(occupant.mobile, msg) }] : flat?.ownerMobile ? [{ label: "Chat with owner", url: waLink(flat.ownerMobile, msg) }] : []) : tenantMobile ? [{ label: "Chat with tenant", url: waLink(tenantMobile, msg) }] : [{ label: "Open WhatsApp", url: waLink("", msg) }]} /></div>
        <p className="k">Every receipt carries a QR code. Anyone who scans it sees whether the receipt is genuine, without signing in.</p>
      </div>
      {me.role === "admin" && (
        <>
          <form action={editReceipt} className="card" id="edit">
            <h2>Edit this receipt (admin)</h2>
            <input type="hidden" name="no" value={p.receiptNo} />
            <div className="two">
              <div><label htmlFor="flat">Flat</label><select id="flat" name="flat" defaultValue={p.flat}>{[...allFlats].sort((a, b) => (a.flatType === "3BHK" ? 0 : 1) - (b.flatType === "3BHK" ? 0 : 1) || a.number.localeCompare(b.number, undefined, { numeric: true })).map((f) => <option key={f.number} value={f.number}>{f.number} · {f.flatType} · {f.ownerName}</option>)}</select></div>
              <div><label htmlFor="date">Receipt date</label><input id="date" name="date" type="date" defaultValue={receiptDay} /></div>
              <div><label htmlFor="occupantId">Occupant account</label><select id="occupantId" name="occupantId" defaultValue={p.occupantId ?? ""}>{flatOccupants.map(o=><option key={o._id} value={o._id}>{o.personName} · {o.role}{o.isCurrent?" · Current":" · Former"}</option>)}</select></div>
            </div>
            <AmountInput id="amount" name="amount" label="Amount" defaultValue={String(p.amountPaise / 100)} required showWords />
            <div className="two">
              <div><label htmlFor="mode">Mode</label><select id="mode" name="mode" defaultValue={p.mode}><option value="cash">Cash</option><option value="bank">Bank / online</option></select></div>
              <div><label htmlFor="utr">Bank reference (needed for bank)</label><input id="utr" name="utr" defaultValue={p.utr ?? ""} /></div>
            </div>
            <label htmlFor="covers">For</label>
            <select id="covers" name="covers" defaultValue={p.covers}>
              {[...new Set(["Monthly maintenance", "Annual development charge", "NOC fee", "Extra levy", "Arrears", p.covers])].map((c) => <option key={c}>{c}</option>)}
            </select>
            <div className="two">
              <div><label htmlFor="forPeriod">Month (YYYY-MM) or year</label><input id="forPeriod" name="forPeriod" defaultValue={p.forPeriod ?? ""} placeholder="2026-11" /></div>
              <div><label htmlFor="forPeriodTo">Up to month (optional)</label><input id="forPeriodTo" name="forPeriodTo" defaultValue={p.forPeriodTo ?? ""} placeholder="2026-12" /></div>
            </div>
            <button style={{ marginTop: 10 }}>Save changes</button>
            <p className="k">{p.depositId ? "This cash is already in a bank deposit: it must stay cash, and the deposit total follows the new amount." : "The flat's paid total updates immediately."}</p>
          </form>
          <form action={deleteReceipt} className="card">
            <h2>Delete this receipt (admin)</h2>
            <input type="hidden" name="no" value={p.receiptNo} />
            <label htmlFor="reason">Reason (required)</label><input id="reason" name="reason" placeholder="e.g. Wrong flat, wrong amount" />
            <button className="s danger" style={{ marginTop: 10 }}>Delete receipt</button>
            <p className="k">The receipt disappears from the app and is kept only in the audit log. It is removed from the flat&apos;s paid total{p.depositId ? " and from its bank deposit" : ""}. If this is the last receipt, its number is used again for the next one. If it is in the middle, the number becomes a missing number that you can fill later from Receive.</p>
          </form>
        </>
      )}
    </>
  );
}
