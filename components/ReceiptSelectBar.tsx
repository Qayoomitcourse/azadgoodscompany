"use client";
import { useEffect, useState } from "react";

/**
 * Tick receipts in the list (each row has a checkbox named "no" that belongs to the form below via its form attribute),
 * then press Download to get the ticked receipts as one PDF, one receipt per page.
 */
export default function ReceiptSelectBar({ formId, shown }: { formId: string; shown: number }) {
  const [count, setCount] = useState(0);
  const boxes = () => Array.from(document.querySelectorAll<HTMLInputElement>(`input[type=checkbox][form="${formId}"]`));
  const refresh = () => setCount(boxes().filter((b) => b.checked).length);
  useEffect(() => { const on = () => refresh(); document.addEventListener("change", on); return () => document.removeEventListener("change", on); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const setAll = (v: boolean) => { boxes().forEach((b) => { b.checked = v; }); refresh(); };
  return (
    <form id={formId} method="get" action="/receipts/bundle" className="selbar">
      <div><b>{count ? `${count} selected` : "Select receipts to download"}</b><small className="k" style={{ display: "block" }}>{count ? `One PDF, ${count} page${count === 1 ? "" : "s"}, one receipt per page.` : `Tick the boxes below (${shown} shown), then Download.`}</small></div>
      <div className="acts">
        <button type="button" className="btn2" onClick={() => setAll(true)}>Select all shown</button>
        {count > 0 && <button type="button" className="btn2" onClick={() => setAll(false)}>Clear</button>}
        <select name="lang" aria-label="Receipt language" style={{ width: "auto" }} defaultValue="en"><option value="en">English</option><option value="ur">اردو</option></select>
        <button className="btn" style={{ margin: 0 }} disabled={!count}>Download {count || ""} PDF{count > 1 ? " (" + count + " pages)" : ""}</button>
      </div>
    </form>
  );
}
