import { heldCashTotal } from "@/lib/cash-pure";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/guard";
import { reader } from "@/lib/sanity";
import { TZ, todayStr, loadBooks } from "@/lib/books";
import { rs, rno, dateStr } from "@/lib/format";
import Icon from "@/components/Icons";
import Msg from "@/components/Msg";
import type { Payment } from "@/lib/types";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: TZ });

/** Staff home: three big buttons and today's numbers. Nothing else, so it is hard to get lost. */
export default async function Home({ searchParams }: { searchParams: { e?: string; m?: string } }) {
  const me = await requireUser();
  if (me.role === "admin") redirect("/dashboard");
  const today = todayStr();
  const [recent, undeposited, books] = await Promise.all([
    reader.fetch<Payment[]>(`*[_type=="payment" && !defined(cancelledAt) && receivedBy==$n] | order(at desc)[0...40]{_id,receiptNo,flat,amountPaise,mode,at}`, { n: me.name }),
    reader.fetch<{ amountPaise: number }[]>(`*[_type=="payment" && mode=="cash" && !defined(depositId) && !defined(cancelledAt)]{amountPaise}`),
    loadBooks(),
  ]);
  const mine = recent.filter((p) => day(p.at) === today);
  const sum = (a: { amountPaise: number }[]) => a.reduce((s, p) => s + p.amountPaise, 0);
  return (
    <>
      <Msg e={searchParams.e} m={searchParams.m} />
      <h1 className="sh-hi">Hello, {me.name.split(" ")[0]}</h1>
      <Link href="/receive" className="sh-big"><Icon name="receive" size={34} /><span>Receive a payment</span></Link>
      <form action="/flats" method="get" className="sh-search">
        <input name="q" placeholder="Find a flat or person" aria-label="Find a flat or person" autoComplete="off" />
        <button>Search</button>
      </form>
      <div className="sh-two">
        <Link href="/receipts" className="sh-tile"><Icon name="receipts" size={26} /><span>Receipts</span></Link>
        <Link href="/cash" className="sh-tile"><Icon name="cash" size={26} /><span>Cash &amp; deposit</span></Link>
      </div>
      <div className="card sh-today">
        <h2>Today</h2>
        <div className="row"><div>You collected<small>{mine.length} receipt{mine.length === 1 ? "" : "s"}</small></div><b>{rs(sum(mine))}</b></div>
        <div className="row"><div>Cash not yet deposited<small>All staff, all days</small></div><b>{rs(heldCashTotal(undeposited, books.cash))}</b></div>
      </div>
      {!!mine.length && (
        <div className="card">
          <h2>Your receipts today</h2>
          {mine.slice(0, 5).map((p) => <div className="row" key={p._id}><div><Link href={`/receipt/${p.receiptNo}`}>{rno(p.receiptNo)}</Link> · {p.flat}<small>{dateStr(p.at)} · {p.mode}</small></div><b>{rs(p.amountPaise)}</b></div>)}
        </div>
      )}
    </>
  );
}
