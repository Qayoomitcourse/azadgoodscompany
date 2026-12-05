"use client";
export default function PrintButton() {
  return <button type="button" className="s" onClick={() => window.print()}>Print / Save as PDF</button>;
}
