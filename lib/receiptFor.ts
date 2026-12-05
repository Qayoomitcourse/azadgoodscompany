/** Reads "what is this payment for" from a form: the purpose, and the month (or year) it pays. Shared by new receipts and edits. */
export const COVERS = ["Monthly maintenance", "Annual development charge", "NOC fee", "Extra levy", "Arrears"] as const;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export function readFor(get: (k: string) => string): { covers: string; forPeriod?: string; forPeriodTo?: string } {
  let covers = get("covers") || COVERS[0];
  if (covers === "Other") { covers = get("coversOther"); if (!covers) throw new Error("Describe what this payment is for"); }
  const period = get("forPeriod"), to = get("forPeriodTo");
  if (covers === "Monthly maintenance") {
    if (!period) return { covers };
    if (!MONTH.test(period)) throw new Error("Choose a valid month");
    if (to && (!MONTH.test(to) || to < period)) throw new Error("The last month must not be before the first month");
    return { covers, forPeriod: period, ...(to && to !== period ? { forPeriodTo: to } : {}) };
  }
  if (covers === "Annual development charge") {
    if (!period) return { covers };
    if (!/^\d{4}$/.test(period)) throw new Error("Choose a valid year");
    return { covers, forPeriod: period };
  }
  return { covers };
}
