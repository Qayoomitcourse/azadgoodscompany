"use client";
import { useState } from "react";
import { markShared } from "@/app/ledger-actions";

type Props = { fileUrl: string; fileName: string; message: string; whatsappUrl: string; disabled?: boolean; receiptNo?: number };

/** Shares the actual document through the device share sheet (choose WhatsApp). Desktop fallback opens the resident's WhatsApp chat; attach the downloaded PDF there. */
export default function WhatsAppFileShare({ fileUrl, fileName, message, whatsappUrl, disabled, receiptNo }: Props) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  async function share() {
    if (disabled || busy) return;
    setBusy(true); setNote("");
    try {
      const response = await fetch(fileUrl, { credentials: "same-origin" });
      if (!response.ok) throw new Error("Could not prepare the document");
      const blob = await response.blob();
      const file = new File([blob], fileName, { type: blob.type || "application/pdf" });
      if (navigator.canShare?.({ files: [file] }) && navigator.share) {
        await navigator.share({ files: [file], text: message });
        if (receiptNo) await markShared(receiptNo);
        setNote("Share sheet opened. Select WhatsApp and choose the resident to send the document.");
      } else {
        window.open(whatsappUrl, "_blank", "noopener,noreferrer");
        setNote("WhatsApp opened. Download the PDF and attach it in the chat before sending.");
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      window.open(whatsappUrl, "_blank", "noopener,noreferrer");
      setNote("WhatsApp opened. If the PDF was not attached automatically, download it and attach it in the chat.");
    } finally { setBusy(false); }
  }
  return <>
    <button type="button" onClick={share} disabled={disabled || busy} className="wa-share-btn">{busy ? "Preparing…" : "WhatsApp"}</button>
    {note && <small className="wa-share-note" role="status">{note}</small>}
  </>;
}
