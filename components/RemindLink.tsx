"use client";
import { markReminded } from "@/app/ledger-actions";

/** Opens WhatsApp with the reminder typed in, and records that a reminder was started. WhatsApp always needs a manual tap on Send. */
export default function RemindLink({ flat, url, className = "btn2", label = "WhatsApp reminder" }: { flat: string; url: string; className?: string; label?: string }) {
  return (
    <a className={className} href={url} target="_blank" rel="noopener" onClick={() => { void markReminded(flat); }} style={{ background: "#1c9a50", color: "#fff", borderColor: "#1c9a50" }}>{label}</a>
  );
}
