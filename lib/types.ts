export type Role = "admin" | "staff";
export type Me = { _id: string; name: string; username: string; role: Role };
export type Flat = {
  _id: string; number: string; flatType: "2BHK" | "3BHK"; occupancy: "Owner" | "Tenant" | "Vacant";
  ownerName: string; ownerMobile?: string; currentOccupantId?: string; tenant?: { name?: string; mobile?: string; moveIn?: string };
  monthlyOverride?: number; annualOverride?: number; nocOverride?: number; openingArrears?: number; nocPending?: boolean; deletedAt?: string; startedAt?: string;
};
export type Settings = {
  societyName?: string; monthly2Bhk?: number; monthly3Bhk?: number; monthlyVacant?: number; vacantPercent?: number;
  annual2Bhk?: number; annual3Bhk?: number; annualVacant?: number; noc?: number;
  openingCash?: number; openingBank?: number; // balances when you started using the app, in paise
};
export type Payment = {
  _id: string; receiptNo: number; flat: string; occupantId?: string; amountPaise: number; mode: "cash" | "bank"; utr?: string; covers: string;
  at: string; receivedBy: string; balanceAfterPaise: number; depositId?: string; sharedAt?: string;
  cancelledAt?: string; cancelReason?: string;
  forPeriod?: string; forPeriodTo?: string; // what the payment is for: a month (YYYY-MM), a year (YYYY), and for several months the last month
};
export type Charge = { _id: string; flat: string; occupantId?: string; kind: string; amountPaise: number; period?: string; note?: string; by?: string; at: string; invoice?: string }; // invoice = month (YYYY-MM) of the invoice that raised it

export type BalanceAdj = {
  _id: string; account: "cash" | "bank"; deltaPaise: number; previousPaise: number; newPaise: number; note: string; by: string; at: string;
};

export type Withdrawal = { _id: string; amountPaise: number; date: string; ref: string; note?: string; by: string; at: string; cancelledAt?: string };

export const EXPENSE_CATS = [
  { key: "water", label: "Water charges" },
  { key: "electricity", label: "Electricity bill" },
  { key: "salary", label: "Salary" },
  { key: "misc", label: "Other / misc" },
] as const;
export type ExpenseCat = (typeof EXPENSE_CATS)[number]["key"];
export const catLabel = (k: string) => EXPENSE_CATS.find((c) => c.key === k)?.label ?? k;
export type Expense = {
  _id: string; category: ExpenseCat; amountPaise: number; mode: "cash" | "bank"; date: string; // date = YYYY-MM-DD
  payee?: string; // vendor (water), paid to (electricity, misc) or person (salary)
  period?: string; // bill / salary month, YYYY-MM
  status?: "paid" | "outstanding"; paidDate?: string; // old records without a status count as paid
  ref?: string; note?: string; by: string; at: string; cancelledAt?: string; cancelReason?: string;
  billGroup?: string; billTotalPaise?: number; // set when a bill was paid in parts: the paid part and the balance share one billGroup
};
export const isPaid = (e: Expense) => e.status !== "outstanding";
export const expMonth = (e: Expense) => e.period || e.date.slice(0, 7); // month the bill belongs to
export const paidMonth = (e: Expense) => (e.paidDate || e.date).slice(0, 7); // month the money left

