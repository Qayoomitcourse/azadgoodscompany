import "server-only";
import crypto from "node:crypto";
import QRCode from "qrcode";
import type { Payment } from "./types";

/**
 * Receipt QR verification.
 * Each receipt carries a QR code that opens /verify/<no>?k=<signature>. The signature is an HMAC of the receipt's number, flat,
 * amount, mode and date, made with the server secret, so nobody can make a valid QR for a receipt that was never issued,
 * and a receipt whose amount or flat was changed afterwards (on paper or in the app) no longer matches.
 */
const secret = () => {
  const s = process.env.NEXTAUTH_SECRET;
  if (!s) throw new Error("NEXTAUTH_SECRET is not set");
  return s;
};
type Signed = Pick<Payment, "receiptNo" | "flat" | "amountPaise" | "mode" | "at">;
export const receiptSig = (p: Signed) =>
  crypto.createHmac("sha256", secret()).update(`receipt|${p.receiptNo}|${p.flat}|${p.amountPaise}|${p.mode}|${p.at}`).digest("hex").slice(0, 24);

export function sigOk(p: Signed, k: string): boolean {
  const a = Buffer.from(receiptSig(p)), b = Buffer.from(String(k ?? ""));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
export const verifyUrl = (origin: string, p: Signed) => `${origin}/verify/${p.receiptNo}?k=${receiptSig(p)}`;

/** QR as a PNG (data URI for the image receipt, raw bytes for the PDF). */
export const qrDataUri = (text: string) => QRCode.toDataURL(text, { margin: 1, width: 280, errorCorrectionLevel: "M" });
export const qrBytes = async (text: string) => Buffer.from((await qrDataUri(text)).split(",")[1]!, "base64");
