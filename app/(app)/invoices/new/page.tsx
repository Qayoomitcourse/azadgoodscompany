import Link from "next/link";
import { requireUser } from "@/lib/guard";
import { loadLedger, rateOf, annualOf, nocOf, settingsOf } from "@/lib/ledger";
import { monthStr } from "@/lib/books";
import { todayOf } from "@/lib/invoiceRules";
import { monthBalanceOf } from "@/lib/ledger-pure";
import InvoiceForm from "@/components/InvoiceForm";
import Msg from "@/components/Msg";

export default async function NewInvoice({ searchParams }: { searchParams: { e?: string; m?: string; flat?: string } }) {
  await requireUser(["admin"]);
  const [L, s] = await Promise.all([loadLedger(), settingsOf()]);
  const month = monthStr();
  const flats = L.flats.map((f) => ({ number: f.number, owner: f.ownerName, tenant: f.tenant?.name, occ: f.occupancy, type: f.flatType, monthly: rateOf(f, s) / 100, annual: annualOf(f, s) / 100, noc: nocOf(f, s) / 100, due: monthBalanceOf(f,L.charges,L.pays,month,f.currentOccupantId).currentBalance / 100 }));
  return (
    <>
      <Link href="/invoices">← Maintenance bills</Link>
      <Msg e={searchParams.e} m={searchParams.m} />
      <InvoiceForm flats={flats} initialFlat={searchParams.flat ?? ""} month={month} year={month.slice(0, 4)} today={todayOf()} dueDay={Number(process.env.INVOICE_DUE_DAY) || 10} />
    </>
  );
}
