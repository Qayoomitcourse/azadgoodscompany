import { requireUser } from "@/lib/guard";
import { loadLedger } from "@/lib/ledger";
import { numberingState } from "@/lib/receipts";
import { todayStr } from "@/lib/books";
import PaymentForm from "@/components/PaymentForm";
import Msg from "@/components/Msg";
import { reader } from "@/lib/sanity";

type SP = { e?: string; m?: string; flat?: string; no?: string; amount?: string; mode?: string; utr?: string; covers?: string; date?: string };

export default async function Receive({ searchParams }: { searchParams: SP }) {
  const me = await requireUser();
  const admin = me.role === "admin";
  const [L, num] = await Promise.all([loadLedger(), numberingState()]);
  const occupants = await reader.fetch<{_id:string;flat:string;personName:string;role:string;isCurrent:boolean}[]>(`*[_type=="occupant"]|order(startDate desc)`);
  const flats = L.rows.map(({ flat: f, due }) => ({ number: f.number, owner: f.ownerName, tenant: f.tenant?.name, occ: f.occupancy, type: f.flatType, due: due / 100, occupants: occupants.filter(o=>o.flat===f.number).map(o=>({id:o._id,name:o.personName,role:o.role,current:o.isCurrent,due:(L.charges.filter(c=>c.occupantId===o._id).reduce((a,c)=>a+c.amountPaise,0)-L.pays.filter(p=>p.occupantId===o._id).reduce((a,p)=>a+p.amountPaise,0))/100})) }));
  // Admin can arrive from the "missing numbers" list or from the audit log with the details already filled in.
  const initial = admin ? {
    no: Number(searchParams.no) || undefined, amount: searchParams.amount, utr: searchParams.utr, covers: searchParams.covers, date: searchParams.date,
    mode: searchParams.mode === "bank" ? ("bank" as const) : searchParams.mode === "cash" ? ("cash" as const) : undefined,
  } : {};
  return (
    <>
      <Msg e={searchParams.e} m={searchParams.m} />
      <PaymentForm flats={flats} initialFlat={searchParams.flat ?? ""} admin={admin} nextNo={num.next} missing={admin ? num.missing : []} today={todayStr()} initial={initial} />
    </>
  );
}
