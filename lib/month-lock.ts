import "server-only";
import { reader } from "./sanity";

/** Closed periods are immutable until an administrator explicitly reopens them. */
export async function assertMonthOpen(period: string) {
  const closed = await reader.fetch<{period:string} | null>(
    `*[_type=="accountingMonth" && period==$period && status=="closed"][0]{period}`,
    { period },
  );
  if (closed) throw new Error(`${period} is closed. An administrator must reopen it before changing records for that month.`);
}
