"use client";
import { useMemo, useState } from "react";
import { updateInvoice } from "@/app/invoice-actions";
import type { Invoice } from "@/lib/invoices";

type Line = { label: string; amount: string };
const money = (n: number) => `PKR ${(n / 100).toLocaleString("en-PK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function InvoiceEditForm({ invoice }: { invoice: Invoice }) {
  const [lines, setLines] = useState<Line[]>(invoice.lines.map((l) => ({ label: l.label, amount: (l.amountPaise / 100).toFixed(2) })));
  const [issueDate, setIssueDate] = useState(invoice.issueDate || invoice.at.slice(0, 10));
  const [dueDate, setDueDate] = useState(invoice.dueDate);
  const [issued, setIssued] = useState(invoice.issued !== false);
  const total = useMemo(() => lines.reduce((sum, line) => sum + (Math.round((Number(line.amount) || 0) * 100)), 0) + invoice.previousPaise, [lines, invoice.previousPaise]);
  const updateLine = (index: number, patch: Partial<Line>) => setLines((old) => old.map((line, i) => i === index ? { ...line, ...patch } : line));
  return (
    <form action={updateInvoice} className="card invoice-edit-form">
      <h2>Amend invoice</h2>
      <p className="k">Edit the charge descriptions or amounts, add another charge, or correct the issue and due dates. The carried-forward arrears remain separately identified.</p>
      <input type="hidden" name="id" value={invoice._id} />
      <input type="hidden" name="no" value={invoice.invoiceNo} />
      <div className="two">
        <div><label htmlFor="editIssueDate">Issue date</label><input id="editIssueDate" name="issueDate" type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} required /></div>
        <div><label htmlFor="editDueDate">Due date</label><input id="editDueDate" name="dueDate" type="date" min={issueDate} value={dueDate} onChange={(e) => setDueDate(e.target.value)} required /></div>
      </div>
      <h3 className="invoice-subhead">Itemized charges</h3>
      {lines.map((line, i) => (
        <div className="invoice-line-editor" key={i}>
          <div><label htmlFor={`line-label-${i}`}>Description</label><input id={`line-label-${i}`} name="lineLabel" value={line.label} onChange={(e) => updateLine(i, { label: e.target.value })} required /></div>
          <div><label htmlFor={`line-amount-${i}`}>Amount (PKR)</label><input id={`line-amount-${i}`} name="lineAmount" type="number" min="0" step="0.01" value={line.amount} onChange={(e) => updateLine(i, { amount: e.target.value })} required /></div>
          <button type="button" className="s invoice-remove-line" onClick={() => setLines((old) => old.filter((_, j) => j !== i))} aria-label={`Remove charge ${i + 1}`}>Remove</button>
        </div>
      ))}
      <button type="button" className="s" onClick={() => setLines((old) => [...old, { label: "", amount: "" }])}>+ Add another charge</button>
      {invoice.previousPaise !== 0 && <div className="row"><span>Arrears brought forward (not editable here)</span><b>{money(invoice.previousPaise)}</b></div>}
      <div className="invoice-total-preview"><span>Revised total payable</span><b>{money(total)}</b></div>
      <label className="chk"><input type="checkbox" name="issued" checked={issued} onChange={(e) => setIssued(e.target.checked)} /> Invoice issued to resident</label>
      <label htmlFor="amendReason">Amendment reason (optional)</label>
      <input id="amendReason" name="reason" placeholder="e.g. corrected development charge" />
      <button style={{ width: "100%", padding: 14 }}>Save invoice amendment</button>
    </form>
  );
}
