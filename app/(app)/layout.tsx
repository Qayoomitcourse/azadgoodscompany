import Link from "next/link";
import { requireUser } from "@/lib/guard";
import SignOut from "@/components/SignOut";
import { settingsOf } from "@/lib/ledger";
import { Suspense } from "react";
import UiKit from "@/components/UiKit";
import BottomNav from "@/components/BottomNav";
import Logo from "@/components/Logo";
import { SOCIETY_NAME } from "@/lib/brand";

// Financial and resident data must never be served from a cache.
export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await requireUser();
  const admin = me.role === "admin";
  const name = (await settingsOf()).societyName || SOCIETY_NAME;
  return (
    <>
      <header className="app-header">
        <Link href={admin ? "/dashboard" : "/home"} className="brandbar" aria-label={`${name} home`}>
          <Logo size={34} uid="hd" title={name} />{name}
        </Link>
        <nav className="topnav" aria-label="Main navigation">
          <Link href={admin ? "/dashboard" : "/home"}>Home</Link>
          <Link href="/flats">Flats</Link>
          {admin ? <Link href="/receipts">Payments</Link> : <Link href="/receive">Receive payment</Link>}
          {admin && <Link href="/expenses">Expenses</Link>}
          {admin && <Link href="/reports">Reports</Link>}
          <details className="nav-more">
            <summary>More <span aria-hidden="true">⌄</span></summary>
            <div className="nav-more-menu">
              {admin ? <>
                <Link href="/invoices">Maintenance bills</Link>
                <Link href="/receive">Record payment</Link>
                <Link href="/reminders">WhatsApp reminders</Link>
                <Link href="/accounting/months">Monthly accounting &amp; close</Link>
                <Link href="/cash">Cash &amp; Bank</Link>
                <Link href="/audit">Activity history</Link>
                <Link href="/users">Users &amp; access</Link>
                <Link href="/settings">Rates &amp; settings</Link>
              </> : <>
                <Link href="/receipts">Receipts</Link>
                <Link href="/cash">Cash &amp; deposit</Link>
              </>}
            </div>
          </details>
        </nav>
        <span className="k hdr-user">{me.name} · {me.role} <SignOut /></span>
      </header>
      <main><Suspense><UiKit>{children}</UiKit></Suspense></main>
      <BottomNav admin={admin} name={me.name} role={me.role} />
    </>
  );
}
