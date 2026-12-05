import Link from "next/link";
import { requireUser } from "@/lib/guard";
import { loadInvoiceList, CATEGORIES } from "@/lib/invoiceList";
import { issueDateOf, todayOf } from "@/lib/invoiceRules";
import { rs, dateStr, periodWord } from "@/lib/format";
import { waLink } from "@/lib/wa";
import { SOCIETY_NAME } from "@/lib/brand";
import { generateInvoicesAction, markReminded, updateInvoice, deleteInvoice } from "@/app/invoice-actions";
import { monthBalanceOf } from "@/lib/ledger-pure";
import type { Invoice } from "@/lib/invoices";
import Stat from "@/components/Stat";
import InvoiceSelectBar from "@/components/InvoiceSelectBar";
import Msg from "@/components/Msg";
import WhatsAppFileShare from "@/components/WhatsAppFileShare";

export default async function Invoices({ searchParams }: { searchParams: { e?: string; m?: string; month?: string; q?: string; filter?: string; all?: string } }) {
  await requireUser(["admin"]);
  const { month, q, filter, L, S, rowOf, occupantOf, dueForInvoice, alive, live, invs } = await loadInvoiceList({ month: searchParams.month, q: searchParams.q, filter: searchParams.filter, allMonths: searchParams.all === "1" });
  const society = S.societyName || SOCIETY_NAME;
  const have = new Set(invs.filter((i) => i.period === month).map((i) => i.flat));
  const missing = L.flats.filter(f=>!have.has(f.number) && monthBalanceOf(f,L.charges,L.pays,month,f.currentOccupantId).currentBalance>0);
  const back = `/invoices?month=${encodeURIComponent(month)}${q ? `&q=${encodeURIComponent(searchParams.q ?? "")}` : ""}${searchParams.filter ? `&filter=${encodeURIComponent(searchParams.filter)}` : ""}`;
  const thisMonth = alive.filter((i) => i.period === month);
  const billed = thisMonth.reduce((s, i) => s + i.totalPaise, 0);
  const owedNow = thisMonth.reduce((s, i) => s + Math.max(dueForInvoice(i), 0), 0);
  return (
    <>
      <Msg e={searchParams.e} m={searchParams.m} />
      <div className="hero" style={{ marginBottom: 10 }}>
        <h1>Maintenance bills</h1>
        <Link className="btn" style={{ margin: 0 }} href="/invoices/new">+ New bill</Link>
      </div>
      <form method="get" className="card mrow">
        <div><label htmlFor="month">Month</label><input id="month" name="month" type="month" defaultValue={month} /></div>
        <div><label htmlFor="q">Find an invoice (any month)</label><input id="q" name="q" defaultValue={searchParams.q ?? ""} placeholder="Flat, name or invoice no." /></div>
        <div><label htmlFor="filter">Filter invoices</label><select id="filter" name="filter" defaultValue={filter}><option value="all">All invoices</option>{CATEGORIES.map((g) => <optgroup key={g.group} label={g.group}>{g.items.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</optgroup>)}</select></div>
        <button className="s">Show</button>
      </form>
      <div className="stats">
        <Stat icon="#" label={`Bills for ${periodWord(month)}`} value={String(thisMonth.length)} tone="soft" />
        <Stat icon="↗" label="Invoiced" value={rs(billed)} tone="soft" />
        <Stat icon="⚖" label="Still owed on these" value={rs(owedNow)} tone={owedNow > 0 ? "bad" : "soft"} />
      </div>

      <InvoiceSelectBar formId="invsel" month={month} q={searchParams.q ?? ""} filter={filter} all={searchParams.all === "1"} shown={live.length} categories={CATEGORIES} />

      <div className="card">
        <h2>{q ? `Bills matching "${searchParams.q}" (all months)` : searchParams.all === "1" ? "Bills for all months" : periodWord(month)}</h2>
        <p className="k">Each invoice has quick View, PDF and WhatsApp actions. On supported phones, WhatsApp sharing includes the PDF attachment.</p>
        {live.map((inv) => {
          const f = rowOf.get(inv.flat)!, due = Math.max(dueForInvoice(inv), 0);
          const recipient = inv.occupantId ? occupantOf.get(inv.occupantId) : undefined;
          const who = recipient?.personName || (f.occupancy === "Tenant" ? f.tenant?.name : f.ownerName) || f.ownerName;
          const to = recipient?.mobile || (f.occupancy === "Tenant" ? f.tenant?.mobile : f.ownerMobile) || "";
          const overdue = due > 0 && todayOf() > inv.dueDate;
          const status = due === 0 ? "Paid" : overdue ? "Overdue" : due < inv.totalPaise ? "Part paid" : "Unpaid";
          return (
            <div className="document-row" key={inv._id}>
              <div className="document-main">
                <div className="document-title">
                  <input type="checkbox" form="invsel" name="no" value={inv.invoiceNo} aria-label={`Select invoice ${inv.invoiceNo}`} style={{ width: 18, height: 18, margin: 0, flex: "none" }} />
                  <Link href={`/invoice/${inv.invoiceNo}`}>{inv.invoiceNo}</Link>
                  <span className={`pill ${due === 0 ? "ok" : "err"}`}>{status}</span>
                  {inv.issued === false && <span className="pill">Not issued</span>}
                </div>
                <div className="document-person">{who}</div>
                <small className="document-meta">Flat {f.number} · {periodWord(inv.period)} · Due {dateStr(inv.dueDate)}{!to ? " · Mobile not added" : ""}</small>
              </div>
              <div className="document-amount"><span className={due > 0 ? "err" : "ok"}>{due > 0 ? rs(due) : "Clear"}</span><small className="document-meta">{due > 0 ? "Outstanding" : "Balance"}</small></div>
              <div className="document-actions">
                <Link className="btn2" href={`/invoice/${inv.invoiceNo}`}>View</Link>
                <a className="btn2" href={`/invoice/${inv.invoiceNo}/pdf?download=1`}>Download PDF</a>
                <WhatsAppFileShare fileUrl={`/invoice/${encodeURIComponent(inv.invoiceNo)}/pdf?download=1`} fileName={`${inv.invoiceNo}.pdf`} message={`Dear ${who}, please find attached your maintenance invoice ${inv.invoiceNo} for ${periodWord(inv.period)}. Total payable: ${rs(inv.totalPaise)}. Due date: ${dateStr(inv.dueDate)}. Regards, ${society}.`} whatsappUrl={waLink(to, `Dear ${who}, your maintenance invoice ${inv.invoiceNo} for ${periodWord(inv.period)} is ready. Total payable: ${rs(inv.totalPaise)}. Please find the invoice attached. Regards, ${society}.`)} />
                {due > 0 && <form action={markReminded} style={{ display: "inline" }}><input type="hidden" name="id" value={inv._id} /><input type="hidden" name="month" value={inv.period} /><button className="btn2" style={{ margin: 0 }}>Mark reminder sent</button></form>}
              </div>
              <details className="document-manage">
                <summary>Manage invoice · Edit or delete</summary>
                <div className="acts" style={{ marginTop: 6 }}>
                  <details className="cx">
                    <summary className="btn2">Edit</summary>
                    <form action={updateInvoice} className="stack">
                      <input type="hidden" name="id" value={inv._id} /><input type="hidden" name="no" value={inv.invoiceNo} /><input type="hidden" name="back" value={back} />
                      <label htmlFor={`amt-${inv._id}`}>Invoice total (PKR)</label>
                      <input id={`amt-${inv._id}`} name="amount" type="number" min="0" step="0.01" defaultValue={(inv.totalPaise / 100).toFixed(2)} required />
                      <label className="chk"><input type="checkbox" name="issued" defaultChecked={inv.issued !== false} /> Issued to resident</label>
                      <input name="reason" placeholder="Reason (optional)" aria-label="Reason (optional)" />
                      <button className="s">Save</button>
                    </form>
                  </details>
                  <details className="cx">
                    <summary className="btn2" style={{ color: "var(--bad)" }}>Delete</summary>
                    <form action={deleteInvoice} className="stack">
                      <input type="hidden" name="id" value={inv._id} /><input type="hidden" name="no" value={inv.invoiceNo} /><input type="hidden" name="period" value={inv.period} /><input type="hidden" name="back" value={back} />
                      <p className="k">Removes this invoice and its charges for the flat and month. Receipts are kept.</p>
                      <label className="chk"><input type="checkbox" name="confirm" required /> Yes, delete {inv.invoiceNo}</label>
                      <input name="reason" placeholder="Reason (optional)" aria-label="Reason (optional)" />
                      <button className="s" style={{ color: "var(--bad)" }}>Delete invoice</button>
                    </form>
                  </details>
                </div>
              </details>
            </div>
          );
        })}
        {!live.length && <p className="k">{q ? "No bill matches that search." : <>No bills for this month yet. Use <b>+ New bill</b>.</>}</p>}
      </div>

      {!!missing.length && (
        <form action={generateInvoicesAction} className="card">
          <h2>{missing.length} flat{missing.length === 1 ? "" : "s"} owe money but have no invoice for {periodWord(month)}</h2>
          <input type="hidden" name="month" value={month} />
          {missing.map((f) => <input key={f.number} type="hidden" name="flat" value={f.number} />)}
          <p className="k">{missing.slice(0, 12).map((f) => f.number).join(", ")}{missing.length > 12 ? ` and ${missing.length - 12} more` : ""}. This makes an invoice from their current balance, without adding any new charge. This also runs by itself on the 3rd of each month.</p>
          <button>Make their invoices</button>
        </form>
      )}
    </>
  );
}
