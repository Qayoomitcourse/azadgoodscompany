/** Urdu wording for receipts: labels, the amount in words, and the purpose of the payment. Pure functions, no database. */

const U0_99 = [
  "صفر", "ایک", "دو", "تین", "چار", "پانچ", "چھ", "سات", "آٹھ", "نو",
  "دس", "گیارہ", "بارہ", "تیرہ", "چودہ", "پندرہ", "سولہ", "سترہ", "اٹھارہ", "انیس",
  "بیس", "اکیس", "بائیس", "تئیس", "چوبیس", "پچیس", "چھبیس", "ستائیس", "اٹھائیس", "انتیس",
  "تیس", "اکتیس", "بتیس", "تینتیس", "چونتیس", "پینتیس", "چھتیس", "سینتیس", "اڑتیس", "انتالیس",
  "چالیس", "اکتالیس", "بیالیس", "تینتالیس", "چوالیس", "پینتالیس", "چھیالیس", "سینتالیس", "اڑتالیس", "انچاس",
  "پچاس", "اکیاون", "باون", "ترپن", "چون", "پچپن", "چھپن", "ستاون", "اٹھاون", "انسٹھ",
  "ساٹھ", "اکسٹھ", "باسٹھ", "تریسٹھ", "چونسٹھ", "پینسٹھ", "چھیاسٹھ", "سڑسٹھ", "اڑسٹھ", "انہتر",
  "ستر", "اکہتر", "بہتر", "تہتر", "چوہتر", "پچھتر", "چھہتر", "ستتر", "اٹھہتر", "اناسی",
  "اسی", "اکیاسی", "بیاسی", "تراسی", "چوراسی", "پچاسی", "چھیاسی", "ستاسی", "اٹھاسی", "نواسی",
  "نوے", "اکانوے", "بانوے", "ترانوے", "چورانوے", "پچانوے", "چھیانوے", "ستانوے", "اٹھانوے", "ننانوے",
];

/** 125000 paise-free rupees -> "ایک لاکھ پچیس ہزار". Uses crore / lakh / thousand / hundred, as Pakistan reads big amounts. */
export function urduNumber(rupees: number): string {
  let n = Math.floor(Math.abs(rupees));
  if (!n) return U0_99[0];
  const out: string[] = [];
  const take = (div: number, word: string) => {
    const q = Math.floor(n / div); n %= div;
    if (q) out.push(`${urduNumber(q)} ${word}`);
  };
  take(1e7, "کروڑ"); take(1e5, "لاکھ"); take(1e3, "ہزار"); take(100, "سو");
  if (n) out.push(U0_99[n]!);
  return out.join(" ");
}

/** Amount in words for a receipt, e.g. "پانچ ہزار روپے صرف". */
export const urduWords = (paise: number) => `${urduNumber(Math.round(paise / 100))} روپے صرف`;

const COVERS: Record<string, string> = {
  "Monthly maintenance": "ماہانہ مینٹیننس",
  "Annual development charge": "سالانہ ڈیولپمنٹ چارج",
  "NOC fee": "این او سی فیس",
  "Extra levy": "اضافی لیوی",
  "Arrears": "بقایا جات",
};
/** What the payment was for. Anything not in the list (a custom purpose) is printed as typed. */
export const urduCovers = (c: string) => COVERS[c] ?? c;

export const UR = {
  receipt: "ادائیگی کی رسید", receiptNo: "رسید نمبر", flat: "فلیٹ", receivedFrom: "وصول کردہ از", purpose: "مد",
  mode: "طریقہ ادائیگی", cash: "نقد", bank: "بینک", ref: "حوالہ نمبر", balance: "بقایا رقم", credit: "ایڈوانس رقم",
  receivedBy: "وصول کنندہ", signatory: "مجاز دستخط کنندہ", scan: "تصدیق کے لیے اسکین کریں", owner: "مالک", tenant: "کرایہ دار",
  verified: "رسید تصدیق شدہ ہے", notVerified: "یہ رسید ہمارے ریکارڈ سے نہیں ملتی",
  receivedThanks: "بصد شکریہ وصول کردہ از", invoiceMonth: "بل کا مہینہ", remaining: "باقی بقایا رقم", nilPaid: "کوئی بقایا نہیں (مکمل ادائیگی)", thanks: "شکریہ",
  invoice: "بل", invoiceNo: "بل نمبر", period: "مہینہ", dueDate: "آخری تاریخ", previous: "سابقہ بقایا", total: "کل قابلِ ادا رقم",
};

/**
 * The receipt picture engine shapes Urdu letters correctly but places the words of a line left to right. This splits a line into
 * runs of Urdu words and runs of everything else (names, numbers, amounts), and writes each Urdu run with its words in reverse,
 * so that a row laid out right to left (flex row-reverse) reads correctly. Pure function, covered by tests.
 */
export type Run = { text: string; ur: boolean };
const AR = /[\u0600-\u06FF]/;
export function rtlRuns(text: string): Run[] {
  const runs: Run[] = [];
  let lone = false; // a lone separator ("·", ":", "-") stands in its own run so it lands between its neighbours, not on the wrong side of one
  for (const w of text.split(/\s+/).filter(Boolean)) {
    const ur = AR.test(w), sep = /^[·:|\-–—]$/.test(w), last = runs[runs.length - 1];
    if (last && last.ur === ur && !sep && !lone) last.text += " " + w; else runs.push({ text: w, ur });
    lone = sep;
  }
  return runs.map((r) => (r.ur ? { ur: true, text: r.text.split(" ").reverse().join(" ") } : r));
}

const numPeriod = (p: string) => (/^\d{4}-\d{2}$/.test(p) ? `${p.slice(5)}/${p.slice(0, 4)}` : p);
/** The Urdu "for" line of a receipt: purpose, then the month as 11/2026. */
export const urduFor = (p: { covers: string; forPeriod?: string; forPeriodTo?: string }) =>
  p.forPeriod ? `${urduCovers(p.covers)} · ${numPeriod(p.forPeriod)}${p.forPeriodTo && p.forPeriodTo !== p.forPeriod ? ` - ${numPeriod(p.forPeriodTo)}` : ""}` : urduCovers(p.covers);

/** Month for the Urdu receipt as 11/2026 (same style as the "for" line). */
export const urduMonth = numPeriod;
