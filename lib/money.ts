/** Form value in rupees -> integer paise. Blank -> null. */
export function toPaise(v: FormDataEntryValue | null): number | null {
  const s = String(v ?? "").trim();
  if (s === "") return null;
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0) throw new Error("Amounts must be zero or more");
  return Math.round(n * 100);
}
export const rupees = (p?: number | null) => (p == null ? "" : String(p / 100));
export const inr = (p?: number | null) => (process.env.NEXT_PUBLIC_CURRENCY || "PKR") + " " + ((p ?? 0) / 100).toLocaleString("en-IN");
