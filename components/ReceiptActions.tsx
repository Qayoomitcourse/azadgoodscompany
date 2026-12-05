"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { markShared } from "@/app/ledger-actions";

export default function ReceiptActions({ no, chats, shared, lang = "en" }: { no: number; chats: { label: string; url: string }[]; shared: boolean; lang?: "en" | "ur" }) {
  const q = lang === "ur" ? "lang=ur&" : "";
  const router = useRouter();
  const [msg, setMsg] = useState("");
  const mark = async () => { await markShared(no); setMsg("Marked as sent"); router.refresh(); };
  async function share() {
    try {
      const blob = await (await fetch(`/receipt/${no}/image${q ? "?" + q.slice(0, -1) : ""}`)).blob();
      const file = new File([blob], `receipt-${no}${lang === "ur" ? "-urdu" : ""}.png`, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text: `Receipt #${no}` }); await mark(); }
      else setMsg("This browser cannot share files. Use Download image, then attach it in WhatsApp, and tap Mark as sent.");
    } catch { /* share sheet closed */ }
  }
  return (
    <>
      <div className="acts">
        <button onClick={share} style={{ background: "#1c9a50", color: "#fff", margin: 0 }}>Share on WhatsApp</button>
        <a className="btn" style={{ margin: 0 }} href={`/receipt/${no}/image?${q}download=1`}>Download image</a>
        <a className="btn" style={{ margin: 0 }} href={`/receipt/${no}/pdf?${q}download=1`}>Download PDF</a>
        {chats.map((c) => <a key={c.label} className="btn" style={{ margin: 0 }} href={c.url} target="_blank" rel="noopener">{c.label}</a>)}
        {!shared && <button className="s" onClick={mark}>Mark as sent</button>}
      </div>
      {msg && <p role="status" className="k">{msg}</p>}
      <p className="k">Share on WhatsApp sends the receipt picture itself: choose the owner in your contacts. Staff cannot see owner numbers, so Share is how staff send to owners. On a computer, download it, attach it in the chat, then tap Mark as sent. WhatsApp always needs a manual tap on Send.</p>
    </>
  );
}
