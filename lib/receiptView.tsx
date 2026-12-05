import type { Flat, Payment } from "./types";
import { rs, dateStr, dateNum, words, rno, forLabel } from "./format";
import { invoiceMonthsLabel, invoiceNosLabel, remainingLabel, type InvoiceRef } from "./receiptInvoice";
import { UR, rtlRuns, urduFor, urduMonth, urduWords } from "./urdu";
import { LOGO_PNG_URI } from "./logoPng";
import { AR_400, AR_700, LAT_400, LAT_700 } from "./urduFont";

export type ReceiptData = { p: Payment; flat: Flat | null; occupant?: {personName:string;role:string;mobile?:string} | null; society: string; inv?: InvoiceRef | null };
export const RECEIPT_W = 800, RECEIPT_H = 660;

const GREEN = "#14604a", GREY = "#69716c", INK = "#1c2321";
const b = (s: string) => { const x = Buffer.from(s, "base64"); return x.buffer.slice(x.byteOffset, x.byteOffset + x.byteLength) as ArrayBuffer; };
/** Fonts for the Urdu receipt (Arabic-script letters plus Latin for flat numbers and names). Two families (Arabic letters, Latin letters) listed together so each character finds its glyph without any network lookup. */
export const urduFonts = () => [
  { name: "Vazir", data: b(AR_400), weight: 400 as const, style: "normal" as const },
  { name: "Vazir", data: b(AR_700), weight: 700 as const, style: "normal" as const },
  { name: "VazirLatin", data: b(LAT_400), weight: 400 as const, style: "normal" as const },
  { name: "VazirLatin", data: b(LAT_700), weight: 700 as const, style: "normal" as const },
];

const payerOf = (flat: Flat | null, ur: boolean, occupant?: {personName:string;role:string} | null) => {
  if (occupant) return occupant.role === "Tenant" ? (ur ? `${occupant.personName} · ${UR.tenant}` : `${occupant.personName} (tenant)`) : occupant.personName;
  return flat?.occupancy === "Tenant" && flat.tenant?.name ? (ur ? `${flat.tenant.name} · ${UR.tenant}` : `${flat.tenant.name} (tenant)`) : flat?.ownerName ?? "";
};

/** One line of Urdu (or mixed Urdu and Latin) text, laid out right to left. See rtlRuns. */
function Rtl({ text, size, bold, color, align = "right" }: { text: string; size?: number; bold?: boolean; color?: string; align?: "right" | "left" }) {
  const st = { fontSize: size, fontWeight: bold ? 700 : 400, color } as const;
  return (
    <div style={{ display: "flex", flexDirection: "row-reverse", justifyContent: align === "right" ? "flex-start" : "flex-end", alignItems: "baseline" }}>
      {rtlRuns(text).map((r, i) => <div key={i} style={{ ...st, marginLeft: 8, display: "flex" }}>{r.text}</div>)}
    </div>
  );
}

/** The receipt as one picture. `qr` is a PNG data URI that opens the verification page. English reads left to right, Urdu right to left. */
export function receiptElement(d: ReceiptData, qr: string, lang: "en" | "ur") {
  const { p, flat, occupant, society, inv } = d;
  const ur = lang === "ur";
  const modeText = p.mode === "cash" ? (ur ? UR.cash : "Cash") : `${ur ? UR.bank : "Bank"}${p.utr ? ` · ${ur ? UR.ref : "Ref"} ${p.utr}` : ""}`;
  const remaining = ur
    ? (p.balanceAfterPaise > 0 ? rs(p.balanceAfterPaise) : p.balanceAfterPaise < 0 ? `${UR.nilPaid} · ${UR.credit} ${rs(-p.balanceAfterPaise)}` : UR.nilPaid)
    : remainingLabel(p.balanceAfterPaise, rs);
  const flatTxt = `${p.flat}${flat ? ` (${flat.flatType})` : ""}`;
  // The invoice rows replace the "For" row when the payment names the invoice month itself; otherwise (NOC, levy, arrears ...) the purpose stays.
  const showFor = !inv || !p.forPeriod;
  const rows: [string, string][] = ur
    ? [[UR.flat, flatTxt], [UR.receivedThanks, payerOf(flat, true, occupant)],
       ...(inv ? [[UR.invoiceNo, invoiceNosLabel(inv)], [UR.invoiceMonth, inv.periods.length > 1 ? `${urduMonth(inv.periods[0]!)} - ${urduMonth(inv.periods[inv.periods.length - 1]!)}` : urduMonth(inv.periods[0]!)]] as [string, string][] : []),
       ...(showFor ? [[UR.purpose, urduFor(p)]] as [string, string][] : []),
       [UR.mode, modeText], [UR.remaining, remaining]]
    : [["Flat", flatTxt], ["Received with thanks from", payerOf(flat, false, occupant)],
       ...(inv ? [["Invoice No.", invoiceNosLabel(inv)], ["Invoice month", invoiceMonthsLabel(inv)]] as [string, string][] : []),
       ...(showFor ? [["For", forLabel(p)]] as [string, string][] : []),
       ["Mode", modeText], ["Remaining outstanding", remaining]];
  const dir = ur ? "row-reverse" : "row";
  const side = ur ? "flex-end" : "flex-start"; // where a column of text sits across the card
  /** One piece of text: plain in English, run-by-run right to left in Urdu. */
  const T = (text: string, size: number, o: { bold?: boolean; color?: string; italic?: boolean } = {}) =>
    ur ? <Rtl text={text} size={size} bold={o.bold} color={o.color} />
       : <div style={{ fontSize: size, fontWeight: o.bold ? 700 : 400, color: o.color, fontStyle: o.italic ? "italic" : "normal" }}>{text}</div>;
  return (
    <div style={{ width: RECEIPT_W, height: RECEIPT_H, display: "flex", flexDirection: "column", background: "#fffdf9", border: `6px solid ${GREEN}`, padding: 30, color: INK, position: "relative", fontFamily: ur ? "Vazir, VazirLatin" : "VazirLatin" }}>
      <div style={{ display: "flex", flexDirection: dir, justifyContent: "space-between" }}>
        <div style={{ display: "flex", flexDirection: dir, alignItems: "center" }}>
          {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
          <img src={LOGO_PNG_URI} width={68} height={68} style={ur ? { marginLeft: 16 } : { marginRight: 16 }} />
          <div style={{ display: "flex", flexDirection: "column", alignItems: side }}>
            <div style={{ display: "flex", fontSize: 27, fontWeight: 700, color: GREEN }}>{society}</div>
            {T(ur ? UR.receipt : "Payment Receipt", 18, { color: "#555" })}
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: ur ? "flex-start" : "flex-end" }}>
          {T(ur ? `${UR.receiptNo} ${rno(p.receiptNo)}` : `Receipt No. ${rno(p.receiptNo)}`, 23, { bold: true })}
          <div style={{ display: "flex", fontSize: 18 }}>{ur ? dateNum(p.at) : dateStr(p.at)}</div>
        </div>
      </div>
      <div style={{ height: 2, background: INK, margin: "14px 0 6px" }} />
      {rows.map(([k, v]) => (
        <div key={k} style={{ display: "flex", flexDirection: dir, fontSize: 20, padding: "4px 0" }}>
          <div style={{ display: "flex", flexDirection: dir, width: ur ? 230 : 270, flexShrink: 0, justifyContent: "flex-start" }}>{T(k, 20, { color: GREY })}</div>
          <div style={{ display: "flex", flexDirection: dir, flex: 1, justifyContent: "flex-start" }}>{T(v, 20, { bold: true })}</div>
        </div>
      ))}
      <div style={{ display: "flex", flexDirection: dir, alignItems: "center", background: "#e8f1ec", padding: "12px 18px", marginTop: 12 }}>
        <div style={{ display: "flex", fontSize: 34, fontWeight: 700, color: GREEN, ...(ur ? { marginLeft: 24 } : { marginRight: 24 }) }}>{rs(p.amountPaise)}</div>
        <div style={{ display: "flex", flexDirection: dir, flex: 1, justifyContent: "flex-start" }}>{ur ? T(urduWords(p.amountPaise), 21) : T(`Rupees ${words(p.amountPaise)} only`, 17, { italic: true })}</div>
      </div>
      <div style={{ display: "flex", flexDirection: dir, justifyContent: "space-between", alignItems: "flex-end", marginTop: "auto", color: GREY }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: side }}>
          {T(ur ? `${UR.receivedBy}: ${p.receivedBy}` : `Received by: ${p.receivedBy}`, 16, { color: GREY })}
          <div style={{ display: "flex", marginTop: 6 }}>{T(ur ? UR.signatory : "Authorised signatory", 16, { color: GREY })}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
          {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
          <img src={qr} width={92} height={92} />
          <div style={{ display: "flex", marginTop: 2 }}>{T(ur ? UR.scan : "Scan to verify", 12, { color: GREY })}</div>
        </div>
      </div>
    </div>
  );
}
