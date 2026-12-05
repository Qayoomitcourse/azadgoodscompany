import "server-only";
import { ImageResponse } from "next/og";
import { receiptElement, urduFonts, RECEIPT_H, RECEIPT_W, type ReceiptData } from "./receiptView";

/** The receipt as PNG bytes, in English or Urdu. Used by the image download, the WhatsApp share and the Urdu PDF. */
export async function receiptPng(d: ReceiptData, qr: string, lang: "en" | "ur"): Promise<Uint8Array> {
  // Always provide bundled fonts. Otherwise next/og resolves its default Noto Sans
  // through import.meta.url; on Windows paths containing spaces this can become
  // an invalid file: URL and fail with ERR_INVALID_URL.
  const res = new ImageResponse(receiptElement(d, qr, lang), { width: RECEIPT_W, height: RECEIPT_H, fonts: urduFonts() });
  return new Uint8Array(await res.arrayBuffer());
}
export const langOf = (req: Request): "en" | "ur" => (new URL(req.url).searchParams.get("lang") === "ur" ? "ur" : "en");
