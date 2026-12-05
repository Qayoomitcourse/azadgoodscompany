import "server-only";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { rs, dateStr, periodWord } from "./format";
import { LOGO_PNG_B64 } from "./logoPng";
import { issueDateOf } from "./invoiceRules";
import type { Invoice } from "./invoices";
import type { Flat } from "./types";

/** The formal invoice must always carry the association's complete legal display name. */
const societyTitle = "Karachi Beach Residency Association";

/** Adds invoices to a PDF, each starting on its own page (an invoice with many lines continues onto extra pages). Fonts and logo are embedded once. */
export async function invoicePdfWriter(doc: PDFDocument) {
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const logo = await doc.embedPng(Buffer.from(LOGO_PNG_B64, "base64"));
  return async function addInvoice(inv: Invoice, f: Flat | null, occupant: { personName: string; role: string } | null) {
    const who = occupant?.personName || (f?.occupancy === "Tenant" && f.tenant?.name ? f.tenant.name : f?.ownerName) || "Resident";
    const green = rgb(0.08, 0.34, 0.25), pale = rgb(0.92, 0.96, 0.93), grey = rgb(0.39, 0.44, 0.41), ink = rgb(0.12, 0.15, 0.13);
    const W = 595, H = 842, left = 48, rightEdge = 547;
    const safe = (v: string) => v.replace(/[^\x20-\x7E]/g, " ");
    let page = doc.addPage([W, H]);
    let y = H - 52;
    const drawHeader = async (first: boolean) => {
      page.drawRectangle({ x: 24, y: 24, width: W - 48, height: H - 48, borderColor: green, borderWidth: 1.5 });
      if (first) {
        page.drawImage(logo, { x: left, y: H - 112, width: 48, height: 48 });
        page.drawText(safe(societyTitle), { x: 108, y: H - 80, size: 17, font: bold, color: green });
        page.drawText("OFFICIAL MAINTENANCE INVOICE", { x: 109, y: H - 100, size: 9, font: bold, color: grey });
        page.drawText("INVOICE NUMBER", { x: 390, y: H - 100, size: 7, font: bold, color: grey });
        page.drawText(safe(inv.invoiceNo), { x: 390, y: H - 116, size: 11, font: bold, color: ink });
        page.drawLine({ start: { x: left, y: H - 130 }, end: { x: rightEdge, y: H - 130 }, thickness: 1.2, color: green });
        y = H - 162;
        const meta = [
          ["BILL TO", safe(who || "Resident")],
          ["FLAT NUMBER", safe(`${inv.flat}${f ? ` (${f.flatType})` : ""}`)],
          ["INVOICE MONTH", safe(periodWord(inv.period))]
        ];
        for (const [label, value] of meta) {
          page.drawText(label, { x: left, y, size: 8, font: bold, color: grey });
          page.drawText(value, { x: 165, y: y - 1, size: 11, font: bold, color: ink });
          y -= 22;
        }
        const boxY = y - 5;
        page.drawRectangle({ x: left, y: boxY - 44, width: rightEdge - left, height: 54, color: pale });
        page.drawText("DATE OF ISSUE", { x: left + 12, y: boxY - 10, size: 8, font: bold, color: grey });
        page.drawText(dateStr(issueDateOf(inv)), { x: left + 12, y: boxY - 28, size: 11, font: bold, color: ink });
        page.drawText("PAYMENT DUE DATE", { x: 300, y: boxY - 10, size: 8, font: bold, color: grey });
        page.drawText(dateStr(inv.dueDate), { x: 300, y: boxY - 28, size: 11, font: bold, color: ink });
        y = boxY - 70;
      } else {
        page.drawText(safe(societyTitle), { x: left, y: H - 65, size: 13, font: bold, color: green });
        page.drawText(`Invoice ${safe(inv.invoiceNo)}  ·  continued`, { x: left, y: H - 84, size: 9, font, color: grey });
        page.drawLine({ start: { x: left, y: H - 98 }, end: { x: rightEdge, y: H - 98 }, thickness: 1, color: green });
        y = H - 125;
      }
    };
    await drawHeader(true);

    const drawTableHeader = () => {
      page.drawRectangle({ x: left, y: y - 7, width: rightEdge - left, height: 25, color: green });
      page.drawText("SR. NO.", { x: left + 10, y: y + 1, size: 8, font: bold, color: rgb(1,1,1) });
      page.drawText("DESCRIPTION OF CHARGES", { x: left + 66, y: y + 1, size: 8, font: bold, color: rgb(1,1,1) });
      const amountLabel = "AMOUNT (PKR)";
      page.drawText(amountLabel, { x: rightEdge - 12 - bold.widthOfTextAtSize(amountLabel, 8), y: y + 1, size: 8, font: bold, color: rgb(1,1,1) });
      y -= 29;
    };
    drawTableHeader();

    const rows = [
      ...(inv.previousPaise !== 0 ? [{ label: "Arrears brought forward from previous period", amount: inv.previousPaise }] : []),
      ...inv.lines.map((line) => ({ label: line.label, amount: line.amountPaise }))
    ];
    for (let index = 0; index < rows.length; index++) {
      if (y < 165) {
        page = doc.addPage([W, H]);
        await drawHeader(false);
        drawTableHeader();
      }
      const row = rows[index]!;
      const label = safe(row.label);
      const labelMaxWidth = 300;
      const labelSize = Math.max(7, Math.min(10, labelMaxWidth / Math.max(font.widthOfTextAtSize(label, 10), 1) * 10));
      page.drawText(String(index + 1), { x: left + 16, y, size: 9, font, color: ink });
      page.drawText(label, { x: left + 66, y, size: labelSize, font, color: ink });
      const amount = rs(row.amount);
      page.drawText(amount, { x: rightEdge - 12 - font.widthOfTextAtSize(amount, 10), y, size: 10, font: bold, color: ink });
      page.drawLine({ start: { x: left, y: y - 9 }, end: { x: rightEdge, y: y - 9 }, thickness: 0.35, color: rgb(0.85,0.87,0.85) });
      y -= 25;
    }
    if (y < 190) {
      page = doc.addPage([W, H]);
      await drawHeader(false);
    }
    page.drawRectangle({ x: left, y: y - 32, width: rightEdge - left, height: 42, color: pale });
    page.drawText("TOTAL AMOUNT PAYABLE", { x: left + 12, y: y - 7, size: 10, font: bold, color: green });
    const total = rs(inv.totalPaise);
    page.drawText(total, { x: rightEdge - 14 - bold.widthOfTextAtSize(total, 16), y: y - 10, size: 16, font: bold, color: green });
    y -= 68;

    page.drawText("Please pay by the due date at the society office. An official receipt will be issued for every payment.", {
      x: left, y, size: 8, font, color: grey, maxWidth: rightEdge - left
    });
    y -= 48;
    page.drawLine({ start: { x: 365, y: y + 15 }, end: { x: rightEdge, y: y + 15 }, thickness: 0.8, color: grey });
    page.drawText("Admin", { x: 365, y, size: 10, font: bold, color: ink });
    page.drawText("Karachi Beach Residency Association", { x: 365, y: y - 14, size: 8, font, color: grey });
    page.drawText("Authorized signature", { x: 365, y: y - 27, size: 7, font, color: grey });
    page.drawText("Thank you for your cooperation.", { x: left, y: 46, size: 8, font, color: grey });
  };
}
