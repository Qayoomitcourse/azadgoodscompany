import { requireUser } from "@/lib/guard";
import { loadLedger, settingsOf } from "@/lib/ledger";
import { todayStr } from "@/lib/books";
import { rs, dateStr } from "@/lib/format";
import { reminderName, reminderTarget, reminderUrl } from "@/lib/reminder";
import { SOCIETY_NAME } from "@/lib/brand";
import { TZ } from "@/lib/books";
import Stat from "@/components/Stat";
import RemindLink from "@/components/RemindLink";
import Link from "next/link";

/** Flats that owe money, highest first, each with a ready-to-send WhatsApp reminder. Staff see no owner mobile numbers. */
export default async function Reminders({ searchParams }: { searchParams: { q?: string } }) {
  const me = await requireUser();
  const admin = me.role === "admin";
  const [L, s] = await Promise.all([loadLedger(), settingsOf()]);
  const society = s.societyName || SOCIETY_NAME, asOf = dateStr(new Date().toISOString());
  const q = (searchParams.q ?? "").trim().toLowerCase();
  const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("en-CA", { timeZone: TZ }) : "");
  const today = todayStr();

  const all = L.rows.filter((r) => r.due > 0).sort((a, b) => b.due - a.due);
  const rows = all.filter((r) => !q || `${r.flat.number} ${r.flat.ownerName} ${r.flat.tenant?.name ?? ""}`.toLowerCase().includes(q));
  const total = all.reduce((a, r) => a + r.due, 0);

  return (
    <>
      <div className="hero" style={{ marginBottom: 10 }}><h1>WhatsApp reminders</h1></div>
      <div className="stats">
        <Stat icon="⚑" label="Flats with dues" value={String(all.length)} tone="soft" />
        <Stat icon="₨" label="Total outstanding" value={rs(total)} tone="soft" />
      </div>
      <form method="get" className="toolbar">
        <input name="q" defaultValue={searchParams.q ?? ""} placeholder="Search flat, owner or tenant" aria-label="Search" />
        <button>Search</button>
        {q && <Link className="btn ghost" href="/reminders" style={{ margin: 0 }}>Clear</Link>}
      </form>
      <p className="k">Tap a button: WhatsApp opens with the message already written. You still tap Send yourself.{!admin && " Owner numbers are private, so for owner-occupied flats WhatsApp asks you to choose the contact."}</p>
      <div className="card">
        {rows.map(({ flat: f, due }) => {
          const reminded = (f as { remindedAt?: string }).remindedAt;
          const noContact = !reminderTarget(f, admin);
          return (
            <div key={f._id} className="row" style={{ gap: 10, alignItems: "center" }}>
              <div style={{ minWidth: 0 }}>
                <Link href={`/flats/${encodeURIComponent(f.number)}`}><b>{f.number}</b></Link> · {reminderName(f)}
                <small>{f.occupancy === "Tenant" ? "Tenant" : f.occupancy === "Vacant" ? "Vacant" : "Owner"} · Due {rs(due)}{reminded ? ` · last reminder ${day(reminded) === today ? "today" : dateStr(reminded)}` : " · never reminded"}</small>
              </div>
              <RemindLink flat={f.number} url={reminderUrl(society, f, due, asOf, admin)} label={noContact && !admin ? "Remind (choose contact)" : "WhatsApp reminder"} />
            </div>
          );
        })}
        {!rows.length && <p className="k">{q ? "No flats match." : "No flat has dues. Nothing to remind."}</p>}
      </div>
    </>
  );
}
