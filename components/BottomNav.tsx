"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { signOut } from "next-auth/react";
import Icon from "@/components/Icons";

type Item = { href: string; label: string; icon: string };
type QuickItem = Item & { description: string; manageHref: string; manageLabel: string };

/** Mobile navigation: frequent actions stay in Quick Add; every destination is in More. */
export default function BottomNav({ admin, name, role }: { admin: boolean; name: string; role: string }) {
  const path = usePathname() || "";
  const [open, setOpen] = useState(false);
  const [sheetMode, setSheetMode] = useState<"more" | "quick">("more");
  useEffect(() => setOpen(false), [path]);

  const main: Item[] = admin
    ? [{ href: "/dashboard", label: "Home", icon: "home" }]
    : [{ href: "/home", label: "Home", icon: "home" }, { href: "/flats", label: "Flats", icon: "flats" }, { href: "/receipts", label: "Receipts", icon: "receipts" }];

  const more: Item[] = admin
    ? [
        { href: "/flats", label: "Flats & occupants", icon: "flats" },
        { href: "/invoices", label: "Maintenance invoices", icon: "bulk" },
        { href: "/receipts", label: "Payment receipts", icon: "receipts" },
        { href: "/receive", label: "Receive payment", icon: "receive" },
        { href: "/expenses", label: "Expenses & bills", icon: "expenses" },
        { href: "/cash", label: "Cash & Bank", icon: "cash" },
        { href: "/reports", label: "Financial reports", icon: "reports" },
        { href: "/reminders", label: "WhatsApp reminders", icon: "receive" },
        { href: "/accounting/months", label: "Monthly accounting & close", icon: "calendar" },
        { href: "/audit", label: "Activity history", icon: "audit" },
        { href: "/users", label: "Users & access", icon: "users" },
        { href: "/settings", label: "Rates & settings", icon: "rates" },
      ]
    : [
        { href: "/receive", label: "Receive payment", icon: "receive" },
        { href: "/receipts", label: "Payment receipts", icon: "receipts" },
        { href: "/flats", label: "Flats", icon: "flats" },
        { href: "/cash", label: "Cash & deposit", icon: "cash" },
      ];

  const quick: QuickItem[] = [
    { href: "/flats/new", label: "Add a flat", icon: "flats", description: "Register a new flat", manageHref: "/flats", manageLabel: "Manage flats" },
    { href: "/invoices/new", label: "Create invoice", icon: "bulk", description: "Issue maintenance or other charges", manageHref: "/invoices", manageLabel: "View invoices" },
    { href: "/receive", label: "Record receipt", icon: "receive", description: "Record a cash or bank payment", manageHref: "/receipts", manageLabel: "Payment receipts" },
    { href: "/expenses/new", label: "Add expense", icon: "expenses", description: "Record a paid or outstanding bill", manageHref: "/expenses", manageLabel: "View expenses" },
  ];

  const on = (h: string) => path === h || path.startsWith(h + "/");
  const moreActive = more.some((m) => on(m.href));

  return (
    <>
      {open && (
        <div className="sheet-bg" onClick={() => setOpen(false)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label={sheetMode === "quick" ? "Quick add" : "More navigation"} onClick={(e) => e.stopPropagation()}>
            <div className="sheet-h">
              <div>
                <b>{sheetMode === "quick" ? "Quick Add" : name}</b>
                <div className="k">{sheetMode === "quick" ? "Create a new record or open the full register" : `${role} · All sections`}</div>
              </div>
              <button className="s" onClick={() => setOpen(false)} aria-label="Close"><Icon name="close" size={18} /></button>
            </div>
            {sheetMode === "quick" ? (
              <div className="quick-sheet-list">
                {quick.map((item) => (
                  <div className="quick-sheet-item" key={item.href}>
                    <Link className="quick-sheet-create" href={item.href}>
                      <span className="quick-sheet-icon"><Icon name={item.icon} size={21} /></span>
                      <span className="quick-sheet-copy"><b>{item.label}</b><small>{item.description}</small></span>
                      <span className="quick-sheet-plus" aria-hidden="true">+</span>
                    </Link>
                    <Link className="quick-sheet-manage" href={item.manageHref}>{item.manageLabel} <span aria-hidden="true">→</span></Link>
                  </div>
                ))}
              </div>
            ) : (
              <div className="sheet-g nav-sheet-grid">
                {more.map((m) => (
                  <Link key={m.href} href={m.href} className={on(m.href) ? "on" : ""} aria-current={on(m.href) ? "page" : undefined}>
                    <Icon name={m.icon} size={22} /><span>{m.label}</span>
                  </Link>
                ))}
                <button className="out" onClick={() => signOut({ callbackUrl: "/login" })}><Icon name="logout" /><span>Sign out</span></button>
              </div>
            )}
          </div>
        </div>
      )}
      <nav className={`bnav ${admin ? "admin-nav" : "staff-nav"}`} aria-label="Main navigation">
        {main.map((m) => (
          <Link key={m.href} href={m.href} className={on(m.href) ? "on" : ""} aria-current={on(m.href) ? "page" : undefined}>
            <Icon name={m.icon} /><span>{m.label}</span>
          </Link>
        ))}
        {admin && <button type="button" className="quick-plus" onClick={() => { setSheetMode("quick"); setOpen(true); }} aria-label="Quick add" aria-expanded={open}>
          <Icon name="plus" size={25} /><span>Quick Add</span>
        </button>}
        <button type="button" className={moreActive ? "on" : ""} onClick={() => { setSheetMode("more"); setOpen(true); }} aria-expanded={open}>
          <Icon name="more" /><span>More</span>
        </button>
      </nav>
    </>
  );
}
