import "server-only";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { rs, dateStr, words, rno, forLabel } from "./format";
import { LOGO_PNG_B64 } from "./logoPng";
import { qrBytes, verifyUrl } from "./verify";
import { invoiceMonthsLabel, invoiceNosLabel, remainingLabel } from "./receiptInvoice";
import { receiptPng } from "./receiptPng";
import type { getReceipt } from "./ledger";

export type ReceiptRecord = NonNullable<Awaited<ReturnType<typeof getReceipt>>>;

/**
 * Adds receipts to a PDF, one page each, in the same design as the single receipt PDF.
 * The English receipt is drawn as text (A5). The Urdu receipt cannot be shaped by the PDF fonts, so its picture is placed on the page.
 */
export async function receiptPdfWriter(doc: PDFDocument, origin: string, lang: "en" | "ur") {
  const font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const logo = await doc.embedPng(Buffer.from(LOGO_PNG_B64, "base64"));
  const green = rgb(0.08, 0.38, 0.29), grey = rgb(0.41, 0.44, 0.42), ink = rgb(0.11, 0.14, 0.13);

  return async function addReceipt(r: ReceiptRecord) {
    const { p, flat, occupant, society, inv } = r;
    const qr = await qrBytes(verifyUrl(origin, p));
    if (lang === "ur") {
      const img = await doc.embedPng(await receiptPng(r, `data:image/png;base64,${qr.toString("base64")}`, "ur"));
      doc.addPage([600, 495]).drawImage(img, { x: 0, y: 0, width: 600, height: 495 });
      return;
    }
    const page = doc.addPage([420, 595]); // A5
    const t = (s: string, x: number, y: number, size = 11, f = font, color = ink) => page.drawText(s, { x, y, size, font: f, color });
    page.drawRectangle({ x: 14, y: 14, width: 392, height: 567, borderColor: green, borderWidth: 2 });
    page.drawImage(logo, { x: 34, y: 523, width: 44, height: 44 });
    t(society, 88, 545, 15, bold, green); t("Payment Receipt", 88, 527, 11, font, grey);
    t(`Receipt No. ${rno(p.receiptNo)}`, 290, 545, 13, bold); t(dateStr(p.at), 290, 527, 10);
    page.drawLine({ start: { x: 34, y: 512 }, end: { x: 386, y: 512 }, thickness: 1, color: ink });
    const payer = occupant ? (occupant.role === "Tenant" ? `${occupant.personName} (tenant)` : occupant.personName) : flat?.occupancy === "Tenant" && flat.tenant?.name ? `${flat.tenant.name} (tenant)` : flat?.ownerName ?? "";
    const flatTxt = `${p.flat}${flat ? ` (${flat.flatType})` : ""}`;
    const forTxt = forLabel(p).length > 40 ? forLabel(p).slice(0, 39) + "..." : forLabel(p);
    const showFor = !inv || !p.forPeriod; // the invoice rows already say which month, unless the payment is for NOC, levy, arrears ...
    const rows: [string, string][] = [["Flat", flatTxt], ["Received with thanks from", payer],
      ...(inv ? [["Invoice No.", invoiceNosLabel(inv)], ["Invoice month", invoiceMonthsLabel(inv)]] as [string, string][] : []),
      ...(showFor ? [["For", forTxt]] as [string, string][] : []),
      ["Mode", p.mode === "cash" ? "Cash" : `Bank${p.utr ? ` - Ref ${p.utr}` : ""}`],
      ["Remaining outstanding", remainingLabel(p.balanceAfterPaise, rs)]];
    rows.forEach(([k, v], i) => {
      const size = bold.widthOfTextAtSize(v, 12) > 226 ? 10 : 12; // long values (invoice ranges) shrink to fit the page
      t(k, 34, 488 - i * 26, 10, font, grey); t(v, 160, 488 - i * 26, size, bold);
    });
    const boxY = 488 - (rows.length - 1) * 26 - 72; // the amount box sits under the last row
    page.drawRectangle({ x: 34, y: boxY, width: 352, height: 56, color: rgb(0.91, 0.95, 0.93) });
    t(rs(p.amountPaise), 46, boxY + 23, 20, bold, green);
    const w = `Rupees ${words(p.amountPaise)} only`;
    t(w.length > 44 ? w.slice(0, 44) + "..." : w, 46, boxY + 8, 8, font, ink);
    t("Thank you for your payment.", 34, boxY - 22, 10, font, grey);
    t(`Received by: ${p.receivedBy}`, 34, 96, 9, font, grey); t("Authorised signatory", 34, 80, 9, font, grey);
    page.drawImage(await doc.embedPng(qr), { x: 300, y: 70, width: 86, height: 86 });
    t("Scan to verify", 318, 58, 8, font, grey);
  };
}
