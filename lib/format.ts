const cur = () => process.env.NEXT_PUBLIC_CURRENCY || "PKR";
export const rs = (p: number) => {
  const v = p / 100;
  return `${cur()} ${v.toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 })}`;
};
const TZ = process.env.SOCIETY_TZ || "Asia/Karachi"; // dates are the society's day, not the server's
export const dateStr = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: TZ });
export const dateNum = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: TZ });
const W = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const T = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
const two = (n: number) => (n < 20 ? W[n] : T[Math.floor(n / 10)] + (n % 10 ? " " + W[n % 10] : ""));
export function words(paise: number): string {
  let n = Math.round(paise / 100);
  if (!n) return "Zero";
  let s = "";
  const cr = Math.floor(n / 1e7); n %= 1e7;
  const l = Math.floor(n / 1e5); n %= 1e5;
  const th = Math.floor(n / 1000); n %= 1000;
  const h = Math.floor(n / 100); n %= 100;
  if (cr) s += two(cr) + " Crore ";
  if (l) s += two(l) + " Lakh ";
  if (th) s += two(th) + " Thousand ";
  if (h) s += W[h] + " Hundred ";
  if (n) s += two(n);
  return s.trim();
}

/** Receipt numbers are shown as 7 digits: 0000001 */
export const rno = (n: number) => String(n).padStart(7, "0");

/** "2026-11" -> "November 2026"; a year or free text is left as it is. */
export const periodWord = (p: string) => (/^\d{4}-\d{2}$/.test(p) ? new Date(`${p}-15T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }) : p);
/** What a receipt is for: "Monthly maintenance · November 2026", or "... · September 2026 to November 2026". */
export const forLabel = (p: { covers: string; forPeriod?: string; forPeriodTo?: string }) =>
  p.forPeriod ? `${p.covers} · ${periodWord(p.forPeriod)}${p.forPeriodTo && p.forPeriodTo !== p.forPeriod ? ` to ${periodWord(p.forPeriodTo)}` : ""}` : p.covers;
