import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/guard";
import { reader } from "@/lib/sanity";
import { loadBooks, todayStr } from "@/lib/books";
import { cancelExpense } from "@/app/expense-actions";
import { expMonth, type Expense } from "@/lib/types";
import Msg from "@/components/Msg";
import ExpenseForm from "@/components/ExpenseForm";

export default async function EditExpense({ params, searchParams }: { params: { id: string }; searchParams: { e?: string; m?: string } }) {
  await requireUser(["admin"]);
  const id = decodeURIComponent(params.id);
  const [e, B] = await Promise.all([reader.fetch<Expense | null>(`*[_type=="expense" && _id==$id][0]`, { id }), loadBooks()]);
  if (!e) notFound();
  const names = (k: string) => [...new Set(B.live.filter((x) => x.category === k && x.payee).map((x) => x.payee!))].sort();
  const suggest = { water: names("water"), salary: names("salary"), electricity: names("electricity"), misc: names("misc") };
  return (
    <>
      <Link href={`/expenses?month=${expMonth(e)}`}>← Expenses</Link>
      <Msg e={searchParams.e} m={searchParams.m} />
      {e.cancelledAt ? <p className="err">This expense was deleted: {e.cancelReason}</p> : (
        <>
          <ExpenseForm today={todayStr()} initial={e} suggest={suggest} />
          <form action={cancelExpense} className="card">
            <h2>Delete this expense</h2>
            <input type="hidden" name="id" value={e._id} /><input type="hidden" name="month" value={expMonth(e)} />
            <label htmlFor="reason">Reason (required)</label><input id="reason" name="reason" required />
            <button className="s" style={{ marginTop: 10 }}>Delete expense</button>
            <p className="k">It stays in the records as deleted and no longer counts in balances or reports.</p>
          </form>
        </>
      )}
    </>
  );
}
