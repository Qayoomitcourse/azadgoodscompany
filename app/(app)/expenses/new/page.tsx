import Link from "next/link";
import { requireUser } from "@/lib/guard";
import { loadBooks, monthStr, todayStr } from "@/lib/books";
import type { Expense } from "@/lib/types";
import MonthExpenseForm from "@/components/MonthExpenseForm";
import Msg from "@/components/Msg";

export default async function NewExpense({ searchParams }: { searchParams: { e?: string; m?: string } }) {
  await requireUser(["admin"]);
  const books = await loadBooks();
  const month = monthStr();
  const suggest: Record<string, string[]> = {};
  for (const x of books.live as Expense[]) if (x.payee) (suggest[x.category] ??= []).push(x.payee);
  for (const key of Object.keys(suggest)) suggest[key] = [...new Set(suggest[key])].sort();
  return (
    <>
      <div className="page-intro">
        <Link href="/expenses">← Expense register</Link>
        <h1 style={{ marginTop: 10 }}>Add an expense</h1>
        <p className="k">Record an expense paid now or save an outstanding bill to pay later.</p>
      </div>
      <Msg e={searchParams.e} m={searchParams.m} />
      <MonthExpenseForm month={month} today={todayStr()} suggest={suggest} />
    </>
  );
}
