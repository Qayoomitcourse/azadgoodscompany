import { requireUser } from "@/lib/guard";
import { loadLedger } from "@/lib/ledger";
import Msg from "@/components/Msg";
import FlatList, { type Row } from "@/components/FlatList";
import { monthStr } from "@/lib/books";
import { monthBalanceOf } from "@/lib/ledger-pure";

export default async function Flats({ searchParams }: { searchParams: { e?: string; m?: string; q?: string } }) {
  const me = await requireUser();
  const L = await loadLedger();
  const month = monthStr();
  const rows: Row[] = L.rows.map(({ flat: f, billed, paid, due }) => {
    const current = monthBalanceOf(f, L.charges, L.pays, month, f.currentOccupantId);
    return ({
    recent: L.pays.filter((p) => p.flat === f.number && (!f.currentOccupantId || p.occupantId === f.currentOccupantId) && !p.cancelledAt && (!f.startedAt || p.at >= f.startedAt)).slice(0, 3)
      .map((p) => ({ no: p.receiptNo, at: p.at, amt: p.amountPaise, mode: p.mode })),
    number: f.number, type: f.flatType, occ: f.occupancy, owner: f.ownerName, ownerMobile: me.role === "admin" ? f.ownerMobile : undefined, tenant: f.tenant?.name,
    tenantMobile: f.tenant?.mobile, nocPending: f.nocPending, billed: current.currentCharge + current.carryForward, paid: current.currentPayments, due: current.currentBalance,
  });
  });
  return (<><Msg e={searchParams.e} m={searchParams.m} /><FlatList rows={rows} admin={me.role === "admin"} initialQ={searchParams.q ?? ""} /></>);
}
