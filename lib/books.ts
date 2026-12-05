import "server-only";
import { reader } from "./sanity";
import { settingsOf } from "./ledger";
import { isPaid, type BalanceAdj, type Expense, type Withdrawal } from "./types";

/** Today's date (YYYY-MM-DD) and month (YYYY-MM) in the society's timezone, not the server's. */
export const TZ = process.env.SOCIETY_TZ || "Asia/Karachi";
export const todayStr = () => new Date().toLocaleDateString("en-CA", { timeZone: TZ });
export const monthStr = () => todayStr().slice(0, 7);

/**
 * cash = opening cash + cash receipts - cash expenses - cash deposited to bank + cash withdrawn from bank + admin balance corrections
 * bank = opening bank + bank receipts + cash deposited - bank withdrawals - bank expenses + admin balance corrections
 * Only PAID expenses count; outstanding bills are payables and do not touch cash or bank. Cancelled receipts and expenses are ignored.
 */
export async function loadBooks() {
  const [s, pays, deps, expenses, adjs, wds] = await Promise.all([
    settingsOf(),
    reader.fetch<{ mode: string; amountPaise: number }[]>(`*[_type=="payment" && !defined(cancelledAt)]{mode,amountPaise}`),
    reader.fetch<{ amountPaise: number }[]>(`*[_type=="cashDeposit"]{amountPaise}`),
    reader.fetch<Expense[]>(`*[_type=="expense"] | order(date desc, at desc)`),
    reader.fetch<BalanceAdj[]>(`*[_type=="balanceAdjustment"] | order(at desc)`),
    reader.fetch<Withdrawal[]>(`*[_type=="bankWithdrawal"] | order(date desc, at desc)`),
  ]);
  const sum = (a: { amountPaise: number }[]) => a.reduce((t, x) => t + x.amountPaise, 0);
  const live = expenses.filter((e) => !e.cancelledAt);
  const paid = live.filter(isPaid), outstanding = live.filter((e) => !isPaid(e));
  const cashIn = sum(pays.filter((p) => p.mode === "cash")), bankIn = sum(pays.filter((p) => p.mode === "bank"));
  const cashOut = sum(paid.filter((e) => e.mode === "cash")), bankOut = sum(paid.filter((e) => e.mode === "bank"));
  const deposited = sum(deps);
  const liveWd = wds.filter((w) => !w.cancelledAt), withdrawn = sum(liveWd); // bank -> cash transfers
  const adjCash = sum(adjs.filter((a) => a.account === "cash").map((a) => ({ amountPaise: a.deltaPaise })));
  const adjBank = sum(adjs.filter((a) => a.account === "bank").map((a) => ({ amountPaise: a.deltaPaise })));
  const cash = (s.openingCash ?? 0) + cashIn - cashOut - deposited + withdrawn + adjCash;
  const bank = (s.openingBank ?? 0) + bankIn + deposited - withdrawn - bankOut + adjBank;
  return { cash, bank, total: cash + bank, adjCash, adjBank, adjs, cashIn, bankIn, cashOut, bankOut, deposited, withdrawn, wds, liveWd, expenses, live, paid, outstanding, payable: sum(outstanding) };
}
