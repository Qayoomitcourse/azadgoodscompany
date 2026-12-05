import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/guard";
import { reader } from "@/lib/sanity";
import { rs, dateStr, periodWord } from "@/lib/format";
import { flatDue } from "@/lib/ledger";
import { occupantDue } from "@/lib/occupants";
import { SOCIETY_NAME } from "@/lib/brand";
import { waLink } from "@/lib/wa";
import { reminderText } from "@/lib/reminder";
import { issueDateOf, todayOf } from "@/lib/invoiceRules";
import type { Invoice } from "@/lib/invoices";
import type { Flat } from "@/lib/types";
import { deleteInvoice } from "@/app/invoice-actions";
import InvoiceEditForm from "@/components/InvoiceEditForm";
import WhatsAppFileShare from "@/components/WhatsAppFileShare";

export default async function InvoicePage({ params }: { params: { no: string } }) {
  await requireUser(["admin"]);
  const inv = await reader.fetch<Invoice | null>(`*[_type=="invoice" && invoiceNo==$n][0]`, { n: decodeURIComponent(params.no) });
  if (!inv) notFound();
  const [f, occupant] = await Promise.all([reader.fetch<Flat | null>(`*[_type=="flat" && number==$n][0]`, { n: inv.flat }), inv.occupantId ? reader.fetch<{personName:string;role:string;mobile?:string}|null>(`*[_type=="occupant" && _id==$id][0]{personName,role,mobile}`,{id:inv.occupantId}) : Promise.resolve(null)]);
  const society = "Karachi Beach Residency Association";
  const dueNow = inv.occupantId ? await occupantDue(inv.occupantId).catch(()=>inv.totalPaise) : await flatDue(inv.flat).catch(() => inv.totalPaise);
  const to = occupant?.mobile || (f?.occupancy === "Tenant" ? f.tenant?.mobile : f?.ownerMobile) || "";
  const who = occupant?.personName || (f?.occupancy === "Tenant" ? f.tenant?.name : f?.ownerName) || "";
  const issue = issueDateOf(inv);
  const status = dueNow <= 0 ? "Paid" : todayOf() > inv.dueDate ? "Overdue" : dueNow < inv.totalPaise ? "Part paid" : "Unpaid";
  const base = { name: who, flat: inv.flat, dueP: Math.max(dueNow, 0), society, invoiceNo: inv.invoiceNo };
  return (
    <>
      <div className="acts"><Link href={`/invoices?month=${inv.period}`}>← Maintenance bills</Link></div>
      <div className="card">
        <h2>Invoice {inv.invoiceNo} <span className={`pill ${status === "Paid" ? "ok" : "err"}`}>{status}</span></h2>
        <p className="k">{society} · {periodWord(inv.period)}</p>
        <div className="row"><div>Issue date</div><b>{dateStr(issue)}</b></div>
        <div className="row"><div>Due date</div><b className={status === "Overdue" ? "err" : ""}>{dateStr(inv.dueDate)}</b></div>
        <div className="invoice-parties">
          <div><span className="k">BILL TO</span><strong>{who || "Resident"}</strong></div>
          <div><span className="k">FLAT NUMBER</span><strong>{inv.flat}{f ? ` · ${f.flatType}` : ""}</strong></div>
          <div><span className="k">INVOICE MONTH</span><strong>{periodWord(inv.period)}</strong></div>
          <div><span className="k">INVOICE NUMBER</span><strong>{inv.invoiceNo}</strong></div>
        </div>
        <div className="invoice-table-wrap">
          <table className="tbl invoice-document-table">
            <thead><tr><th>Sr. No.</th><th>Description of charges</th><th className="n">Amount (PKR)</th></tr></thead>
            <tbody>
              {inv.previousPaise !== 0 && <tr><td>1</td><td>Arrears brought forward from previous period</td><td className="n">{rs(inv.previousPaise)}</td></tr>}
              {inv.lines.map((l, i) => <tr key={i}><td>{i + (inv.previousPaise !== 0 ? 2 : 1)}</td><td>{l.label}</td><td className="n">{rs(l.amountPaise)}</td></tr>)}
            </tbody>
            <tfoot><tr className="tot"><td colSpan={2}>TOTAL AMOUNT PAYABLE</td><td className="n">{rs(inv.totalPaise)}</td></tr></tfoot>
          </table>
        </div>
        <div className="row"><div>Issue status</div><b>{inv.issued === false ? "Not issued" : "Issued"}</b></div>
        {dueNow < 0 ? <p className="info">Credit / refund due: <b>{rs(Math.abs(dueNow))}</b></p> : dueNow !== inv.totalPaise && <p className="k">Outstanding balance: <b>{rs(dueNow)}</b>.</p>}
        <div className="invoice-signature">
          <div><span className="k">Issued by</span><b>Admin</b><strong>Karachi Beach Residency Association</strong></div>
          <span className="k">Authorized signature</span>
        </div>
        <div className="acts" style={{ marginTop: 10 }}>
          <a className="btn" style={{ margin: 0 }} href={`/invoice/${inv.invoiceNo}/pdf`} target="_blank" rel="noopener">Open PDF</a>
          <a className="btn" style={{ margin: 0 }} href={`/invoice/${inv.invoiceNo}/pdf?download=1`}>Download PDF</a>
          <WhatsAppFileShare fileUrl={`/invoice/${encodeURIComponent(inv.invoiceNo)}/pdf?download=1`} fileName={`${inv.invoiceNo}.pdf`} message={`Dear ${who}, please find attached your maintenance invoice ${inv.invoiceNo} for ${periodWord(inv.period)}. Total payable: ${rs(inv.totalPaise)}. Due date: ${dateStr(inv.dueDate)}. Regards, ${society}.`} whatsappUrl={waLink(to, `Dear ${who}, your maintenance invoice ${inv.invoiceNo} for ${periodWord(inv.period)} is ready. Total payable: ${rs(inv.totalPaise)}. Please find the invoice attached. Regards, ${society}.`)} />
          {to && dueNow > 0 && <a className="btn" style={{ margin: 0 }} lang="ur" href={waLink(to, reminderText("ur", base))} target="_blank" rel="noopener">اردو پیغام</a>}
        </div>
      </div>
      <InvoiceEditForm invoice={inv} />\n      <form action={deleteInvoice} className="card">
        <h2>Delete invoice</h2>
        <input type="hidden" name="id" value={inv._id} /><input type="hidden" name="no" value={inv.invoiceNo} /><input type="hidden" name="period" value={inv.period} />
        <label htmlFor="deleteReason">Reason (optional)</label><input id="deleteReason" name="reason" placeholder="Optional" />
        <p className="k">Deleting removes this invoice and its charge entries for the flat and billing period. Existing receipts are retained.</p>
        <label className="chk"><input type="checkbox" name="confirm" required /> Yes, delete this invoice</label>
        <button className="s" style={{ color: "var(--bad)" }}>Delete invoice</button>
      </form>
    </>
  );
}
