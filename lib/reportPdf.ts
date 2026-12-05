import "server-only";
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import type { Cell, Report } from "./reports";
import { LOGO_PNG_B64 } from "./logoPng";

/** The standard PDF fonts only know Latin letters; anything else becomes "?" instead of crashing the download. */
const safe = (v: unknown) => String(v ?? "").replace(/[–—−]/g, "-").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[^\x20-\x7E\u00A0-\u00FF]/g, "?");
const fmt = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 2 });

function wrap(text: string, f: PDFFont, size: number, width: number): string[] {
  const out: string[] = []; let line = "";
  for (const w of text.split(/\s+/).filter(Boolean)) {
    const t = line ? `${line} ${w}` : w;
    if (f.widthOfTextAtSize(t, size) > width && line) { out.push(line); line = w; } else line = t;
  }
  if (line) out.push(line);
  return out;
}
function clip(text: string, f: PDFFont, size: number, width: number): string {
  if (f.widthOfTextAtSize(text, size) <= width) return text;
  let t = text;
  while (t.length > 1 && f.widthOfTextAtSize(t + "...", size) > width) t = t.slice(0, -1);
  return t + "...";
}

/**
 * Any report as a PDF table. Wide reports print landscape. With `fit` the rows are squeezed (down to a small but readable size)
 * so the whole report sits on ONE page; if there are too many rows for that, it continues onto more pages instead of becoming unreadable.
 */
export async function reportPdf(rep: Report, o: { society: string; generated: string; fit?: boolean }): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const logo = await doc.embedPng(Buffer.from(LOGO_PNG_B64, "base64"));
  const cur = process.env.NEXT_PUBLIC_CURRENCY || "PKR";
  const green = rgb(0.08, 0.38, 0.29), grey = rgb(0.41, 0.44, 0.42), ink = rgb(0.11, 0.14, 0.13), rule = rgb(0.8, 0.84, 0.82), band = rgb(0.91, 0.95, 0.93), white = rgb(1, 1, 1);

  const M = 28, FOOT = 18;
  const cellText = (c: Cell, i: number) => (typeof c === "number" && rep.money.includes(i) ? fmt(c) : safe(c));
  const body = rep.rows.map((r) => r.map(cellText));
  const tot = rep.total?.map(cellText);
  const bandRows = new Set(rep.bold?.length ? rep.bold : []);
  const nRows = body.length + 1 + (tot ? 1 : 0);
  const keys = rep.summary.filter((s) => !s.label.startsWith("For:")).slice(0, 8).map((s) => `${safe(s.label)}: ${s.count ? fmt(s.value) : `${cur} ${fmt(s.value)}`}`);

  /** Page size, heading block and row height for one orientation. For `fit`, rowH is whatever lets every row land on this one page. */
  const plan = (landscape: boolean) => {
    const [PW, PH] = landscape ? [842, 595] : [595, 842], CW = PW - 2 * M;
    const sub = wrap(safe(rep.subtitle), font, 8, CW - 50).slice(0, 3);
    const sumLines = keys.length ? wrap(keys.join("   |   "), bold, 8, CW).slice(0, 2) : [];
    const headH = 44 + sub.length * 10 + sumLines.length * 11 + 8;
    const want = (PH - M - headH - M - FOOT - 6) / nRows; // 6pt of slack so the last row never lands on the margin
    return { PW, PH, CW, sub, sumLines, headH, want };
  };
  // Wide reports print landscape. A one-page report that is too long for that tries portrait (more rows), and otherwise continues onto more pages.
  let P = plan(rep.cols.length > 5), rowH = 14;
  if (o.fit) {
    if (P.want >= 8) rowH = Math.min(15, P.want);
    else if (rep.cols.length > 5) { const alt = plan(false); if (alt.want >= 6.4) { P = alt; rowH = alt.want; } }
    else if (P.want >= 6.4) rowH = P.want;
  }
  const { PW, PH, CW, sub, sumLines, headH } = P;
  const contH = 26; // slimmer heading on later pages
  const fs = Math.max(4.8, Math.min(8, rowH * 0.68));

  // Column widths: as wide as the longest text needs (capped), then stretched or shrunk to the page width.
  const nat = rep.cols.map((h, i) => {
    let w = bold.widthOfTextAtSize(safe(h), fs);
    body.forEach((r, ri) => { if (!bandRows.has(ri)) w = Math.max(w, font.widthOfTextAtSize(r[i] ?? "", fs)); }); // group headings may overflow into their empty neighbours, so they do not set the width
    if (tot) w = Math.max(w, bold.widthOfTextAtSize(tot[i] ?? "", fs));
    return Math.min(w, CW * 0.3) + 8;
  });
  const sumN = nat.reduce((a, b) => a + b, 0), FLOOR = 60;
  let cw: number[];
  if (sumN > CW) {
    // Too wide: take the space from the long text columns first, so dates, numbers and amounts are never clipped.
    const room = nat.map((w) => Math.max(0, w - FLOOR)), totalRoom = room.reduce((a, b) => a + b, 0), excess = sumN - CW;
    cw = totalRoom >= excess ? nat.map((w, i) => w - (excess * room[i]!) / totalRoom) : nat.map((w) => (w * CW) / sumN);
  } else cw = nat.map((w) => (w * CW) / sumN);
  const cx = cw.map((_, i) => M + cw.slice(0, i).reduce((a, b) => a + b, 0));

  const pages: ReturnType<typeof doc.addPage>[] = [];
  let page = doc.addPage([PW, PH]), y = 0;
  pages.push(page);
  const text = (t: string, x: number, yy: number, size: number, f: PDFFont, color = ink) => page.drawText(t, { x, y: yy, size, font: f, color });

  const tableHead = () => {
    page.drawRectangle({ x: M, y: y - rowH, width: CW, height: rowH, color: green });
    rep.cols.forEach((h, i) => {
      const t = clip(safe(h), bold, fs, cw[i]! - 6), w = bold.widthOfTextAtSize(t, fs);
      text(t, rep.money.includes(i) ? cx[i]! + cw[i]! - 3 - w : cx[i]! + 3, y - rowH / 2 - fs * 0.33, fs, bold, white);
    });
    y -= rowH;
  };
  const drawRow = (cells: string[], style: "plain" | "band" | "total") => {
    const f = style === "plain" ? font : bold;
    if (style === "band") page.drawRectangle({ x: M, y: y - rowH, width: CW, height: rowH, color: band });
    if (style === "total") page.drawLine({ start: { x: M, y }, end: { x: M + CW, y }, thickness: 1, color: ink });
    cells.forEach((c, i) => {
      if (!c) return;
      // a heading's text may run over the empty cells to its right
      let w = cw[i]! - 6;
      if (style === "band" && !rep.money.includes(i)) { for (let j = i + 1; j < cells.length && !cells[j] && !rep.money.includes(j); j++) w += cw[j]!; }
      const t = clip(c, f, fs, w), tw = f.widthOfTextAtSize(t, fs);
      text(t, rep.money.includes(i) ? cx[i]! + cw[i]! - 3 - tw : cx[i]! + 3, y - rowH / 2 - fs * 0.33, fs, f);
    });
    if (style !== "total") page.drawLine({ start: { x: M, y: y - rowH }, end: { x: M + CW, y: y - rowH }, thickness: 0.3, color: rule });
    y -= rowH;
  };
  const contHeader = () => {
    text(safe(o.society), M, PH - M - 10, 9, bold, green); text(safe(rep.title), M + 180, PH - M - 10, 9, bold);
    y = PH - M - contH;
  };

  // First page heading
  page.drawImage(logo, { x: M, y: PH - M - 34, width: 34, height: 34 });
  text(safe(o.society), M + 44, PH - M - 12, 14, bold, green);
  text(safe(rep.title), M + 44, PH - M - 27, 10.5, bold);
  const gen = `Generated ${o.generated}`; text(gen, PW - M - font.widthOfTextAtSize(gen, 8), PH - M - 12, 8, font, grey);
  let hy = PH - M - 48;
  sub.forEach((l) => { text(l, M, hy, 8, font, grey); hy -= 10; });
  sumLines.forEach((l) => { hy -= 1; text(l, M, hy, 8, bold); hy -= 10; });
  y = PH - M - headH;
  tableHead();

  body.forEach((cells, ri) => {
    if (y - rowH < M + FOOT) { page = doc.addPage([PW, PH]); pages.push(page); contHeader(); tableHead(); }
    drawRow(cells, bandRows.has(ri) ? "band" : "plain");
  });
  if (tot) {
    if (y - rowH < M + FOOT) { page = doc.addPage([PW, PH]); pages.push(page); contHeader(); tableHead(); }
    drawRow(tot, "total");
  }
  if (!body.length) { page.drawText("Nothing to show for these filters.", { x: M, y: y - 14, size: 9, font, color: grey }); }

  pages.forEach((pg, i) => {
    const t = `Page ${i + 1} of ${pages.length}`;
    pg.drawText(t, { x: PW - M - font.widthOfTextAtSize(t, 7.5), y: M - 4, size: 7.5, font, color: grey });
    pg.drawText(safe(o.society), { x: M, y: M - 4, size: 7.5, font, color: grey });
  });
  return doc.save();
}
