"use client";
import { useEffect, useState } from "react";

type Cats = { group: string; items: [string, string][] }[];

/**
 * Download invoices as ONE PDF (one invoice per page): the ticked ones, or a whole category (all, unpaid, part paid, overdue, paid,
 * issued, 2BHK, 3BHK, owner-occupied, tenanted, vacant) for this month or every month. Row checkboxes belong to this form through their form attribute.
 */
export default function InvoiceSelectBar({ formId, month, filter, all, shown, categories }: { formId: string; month: string; q: string; filter: string; all: boolean; shown: number; categories: Cats }) {
  const [count, setCount] = useState(0);
  const boxes = () => Array.from(document.querySelectorAll<HTMLInputElement>(`input[type=checkbox][form="${formId}"]`));
  const refresh = () => setCount(boxes().filter((b) => b.checked).length);
  useEffect(() => { const on = () => refresh(); document.addEventListener("change", on); return () => document.removeEventListener("change", on); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const setAll = (v: boolean) => { boxes().forEach((b) => { b.checked = v; }); refresh(); };
  return (
    <form id={formId} method="get" action="/invoices/bundle" className="card" style={{ position: "sticky", top: 0, zIndex: 5 }}>
      <input type="hidden" name="month" value={month} />
      <h2 style={{ marginTop: 0 }}>Download invoices as one PDF</h2>
      <p className="k" style={{ margin: "0 0 8px" }}>One invoice per page. Tick invoices below, or pick a category.</p>
      <div className="acts" style={{ alignItems: "center" }}>
        <b>{count ? `${count} selected` : `${shown} shown`}</b>
        <button type="button" className="btn2" onClick={() => setAll(true)}>Select all shown</button>
        {count > 0 && <button type="button" className="btn2" onClick={() => setAll(false)}>Clear</button>}
        <button className="btn" style={{ margin: 0 }} name="mode" value="selected" disabled={!count}>Download selected{count ? ` (${count} page${count === 1 ? "" : "s"})` : ""}</button>
      </div>
      <div className="acts" style={{ alignItems: "center", marginTop: 10 }}>
        <span className="k">Or by category:</span>
        <select name="cat" aria-label="Invoice category" defaultValue={filter} style={{ width: "auto" }}>
          <option value="all">All invoices</option>
          {categories.map((g) => <optgroup key={g.group} label={g.group}>{g.items.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</optgroup>)}
        </select>
        <select name="scope" aria-label="Which months" defaultValue={all ? "all" : "month"} style={{ width: "auto" }}><option value="month">This month</option><option value="all">All months</option></select>
        <button className="btn" style={{ margin: 0 }} name="mode" value="category">Download category</button>
      </div>
    </form>
  );
}
