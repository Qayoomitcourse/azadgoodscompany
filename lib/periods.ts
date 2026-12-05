/** Pure date helpers for day / week / month grouping. Dates are YYYY-MM-DD strings in the society's day. No database, so they can be unit tested. */
export type Group = "day" | "week" | "month";

const parse = (s: string) => new Date(`${s}T00:00:00Z`);
const ymd = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (date: string, n: number) => { const d = parse(date); d.setUTCDate(d.getUTCDate() + n); return ymd(d); };
/** The Monday of the week that holds `date`. Weeks run Monday to Sunday. */
export const weekStart = (date: string) => { const d = parse(date); return addDays(date, -((d.getUTCDay() + 6) % 7)); };

const fmt = (date: string, o: Intl.DateTimeFormatOptions) => parse(date).toLocaleDateString("en-GB", { ...o, timeZone: "UTC" });
export const dayLabel = (date: string) => fmt(date, { weekday: "short", day: "2-digit", month: "short", year: "numeric" });
const short = (date: string) => fmt(date, { day: "2-digit", month: "short" });

/** The day / week / month a date belongs to: a sortable key and a label for the report. */
export function bucketOf(date: string, g: Group): { key: string; label: string } {
  if (g === "day") return { key: date, label: dayLabel(date) };
  if (g === "month") { const k = date.slice(0, 7); return { key: k, label: fmt(`${k}-15`, { month: "long", year: "numeric" }) }; }
  const s = weekStart(date), e = addDays(s, 6);
  return { key: s, label: s.slice(0, 4) === e.slice(0, 4) ? `Week: ${short(s)} - ${short(e)} ${e.slice(0, 4)}` : `Week: ${short(s)} ${s.slice(0, 4)} - ${short(e)} ${e.slice(0, 4)}` };
}

/** Every week or month between two dates, including empty ones, so a quiet week still shows as zero. */
export function periodsBetween(from: string, to: string, g: "week" | "month"): { key: string; label: string }[] {
  const out: { key: string; label: string }[] = [];
  let cur = g === "week" ? weekStart(from) : `${from.slice(0, 7)}-01`;
  while (out.length < 400 && (g === "week" ? cur <= to : cur.slice(0, 7) <= to.slice(0, 7))) {
    out.push(bucketOf(cur, g));
    if (g === "week") cur = addDays(cur, 7);
    else { let [y, m] = cur.slice(0, 7).split("-").map(Number) as [number, number]; if (++m > 12) { m = 1; y++; } cur = `${y}-${String(m).padStart(2, "0")}-01`; }
  }
  return out;
}

/** Quick ranges for the report screens. */
export function quickRanges(today: string) {
  const mStart = `${today.slice(0, 7)}-01`;
  const [y, m] = today.slice(0, 7).split("-").map(Number) as [number, number];
  const lastStart = m === 1 ? `${y - 1}-12-01` : `${y}-${String(m - 1).padStart(2, "0")}-01`;
  return [
    { label: "Today", from: today, to: today },
    { label: "This week", from: weekStart(today), to: today },
    { label: "This month", from: mStart, to: today },
    { label: "Last month", from: lastStart, to: addDays(mStart, -1) },
    { label: "This year", from: `${today.slice(0, 4)}-01-01`, to: today },
  ];
}
