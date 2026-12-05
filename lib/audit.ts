import "server-only";
import { reader } from "./sanity";
import { TZ } from "./books";

export type Log = { _id: string; at: string; by: string; action: string; detail?: string; snapshot?: string };
export type AuditQuery = { from?: string; to?: string; user?: string; action?: string; q?: string };

const LABELS: Record<string, string> = {
  "payment.create": "Receipt created", "payment.edit": "Receipt edited", "payment.delete": "Receipt deleted", "payment.share": "Receipt shared", "payment.cancel": "Receipt cancelled (old)", "receipt.start": "Receipt numbering changed",
  "cash.deposit": "Cash deposited to bank", "charge.add": "Charge added", "charges.generate": "Bulk charges generated", "dues.adjust": "Dues adjusted",
  "expense.create": "Expense recorded", "expense.edit": "Expense edited", "expense.paid": "Expense paid", "expense.cancel": "Expense deleted",
  "flat.create": "Flat added", "flat.update": "Flat edited", "flat.delete": "Flat deleted", "flat.reset": "Flat re-added (dues cleared)",
  "settings.update": "Rates changed", "user.create": "User created", "user.signout": "User signed out by admin", "login.locked": "Account locked (wrong passwords)", "balance.update": "Cash / bank balance updated", "bank.withdraw": "Cash withdrawn from bank", "bank.withdraw.cancel": "Bank withdrawal deleted",
  "invoice.generate": "Invoices generated", "invoice.create": "Invoice created (charges added)", "invoice.edit": "Invoice edited / amended", "invoice.delete": "Invoice deleted", "invoice.remind": "Payment reminder sent", "expense.part": "Bill part-paid",
};
export const actionLabel = (a: string) => LABELS[a] ?? a;
export const dayOf = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: TZ });
export const stampOf = (iso: string) => new Date(iso).toLocaleString("en-GB", { timeZone: TZ, dateStyle: "medium", timeStyle: "medium" });

/** All audit entries that match the filters, newest first. Nothing in the log is ever edited or removed. */
export async function loadAudit(f: AuditQuery) {
  const all = await reader.fetch<Log[]>(`*[_type=="auditLog"] | order(at desc)[0...20000]{_id,at,by,action,detail,snapshot}`);
  const q = (f.q ?? "").trim().toLowerCase();
  const list = all.filter((l) =>
    (!f.from || dayOf(l.at) >= f.from) && (!f.to || dayOf(l.at) <= f.to) && (!f.user || l.by === f.user) && (!f.action || l.action === f.action) &&
    (!q || `${l.by} ${l.action} ${actionLabel(l.action)} ${l.detail ?? ""}`.toLowerCase().includes(q)));
  return { list, total: all.length, users: [...new Set(all.map((l) => l.by))].sort(), actions: [...new Set(all.map((l) => l.action))].sort() };
}
