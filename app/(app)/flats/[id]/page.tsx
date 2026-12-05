import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { reader } from "@/lib/sanity";
import { requireUser } from "@/lib/guard";
import { rateOf, settingsOf, totalsOf, loadLedger } from "@/lib/ledger";
import { monthStr } from "@/lib/books";
import { monthBalanceOf } from "@/lib/ledger-pure";
import { rs, dateStr, rno, periodWord } from "@/lib/format";
import { waLink } from "@/lib/wa";
import { issueDateOf } from "@/lib/invoiceRules";
import type { Invoice } from "@/lib/invoices";
import type { Charge, Flat, Payment } from "@/lib/types";
import Msg from "@/components/Msg";
import Stat from "@/components/Stat";
import { AdminForms, FlatForm, FlatRatesForm } from "@/components/FlatParts";
import { changeOccupant, correctOccupancyDates } from "@/app/actions";
import { deleteCharge, clearDues } from "@/app/ledger-actions";

const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";

function Person({ role, name, mobile, extra, editHref }: { role: string; name?: string; mobile?: string; extra?: string; editHref?: string }) {
  return (
    <div className="card">
      <div className="avatar">{name ? initials(name) : "–"}</div>
      <div>
        <div className="k">{role}</div>
        <b>{name ?? "None"}</b>
        {extra && <div className="k">{extra}</div>}
        {mobile && <div><a href={`tel:${mobile}`}>{mobile}</a> · <a href={waLink(mobile, "")} target="_blank" rel="noopener">WhatsApp</a></div>}
        {editHref && <div style={{ marginTop: 6 }}><Link className="editbtn" href={editHref}>Edit</Link></div>}
      </div>
    </div>
  );
}

export default async function FlatPage({ params, searchParams }: { params: { id: string }; searchParams: { e?: string; m?: string; tab?: string } }) {
  const me = await requireUser();
  const admin = me.role === "admin";
  if (params.id === "new") {
    if (!admin) redirect("/flats?e=" + encodeURIComponent("Only admin can add flats"));
    return <><Link href="/flats">← All flats</Link><Msg e={searchParams.e} m={searchParams.m} /><FlatForm f={null} isNew admin /></>;
  }
  const n = decodeURIComponent(params.id);
  await loadLedger(); // ensure legacy flat-level entries are attributed to the recorded current occupant before rendering account history
  const [f, charges0, pays0, s, invs, occupants, transfers] = await Promise.all([
    reader.fetch<Flat | null>(`*[_type=="flat" && number==$n && !defined(deletedAt)][0]`, { n }),
    reader.fetch<Charge[]>(`*[_type=="charge" && flat==$n] | order(at desc)`, { n }),
    reader.fetch<Payment[]>(`*[_type=="payment" && flat==$n && !defined(cancelledAt)] | order(receiptNo desc)`, { n }),
    settingsOf(),
    reader.fetch<Invoice[]>(`*[_type=="invoice" && flat==$n] | order(period desc)[0...24]`, { n }),
    reader.fetch<{_id:string;personName:string;role:string;mobile?:string;startDate:string;endDate?:string;isCurrent?:boolean}[]>(`*[_type=="occupant" && flat==$n] | order(startDate desc)`,{n}),
    reader.fetch<{_id:string;amountPaise:number;effectiveDate:string;note?:string;fromOccupantId:string;toOccupantId:string}[]>(`*[_type=="balanceTransfer" && flat==$n] | order(at desc)`,{n}),
  ]);
  if (!f) notFound();
  const fresh = (x: { at: string }) => !f.startedAt || x.at >= f.startedAt;
  const charges = charges0.filter(fresh), pays = pays0.filter(fresh);
  const t = totalsOf(f, charges, pays);
  const month = monthStr();
  const currentOccupant = occupants.find(o=>o.isCurrent);
  const currentOccupantId = currentOccupant?._id || f.currentOccupantId;
  const mb = monthBalanceOf(f, charges, pays, month, currentOccupantId);
  const tab = ["overview", "ledger", "edit", "occupants"].includes(searchParams.tab ?? "") ? searchParams.tab! : "overview";
  const base = `/flats/${encodeURIComponent(f.number)}`;
  const primary = f.occupancy === "Tenant" && f.tenant?.name ? f.tenant.name : f.ownerName;
  const rcpt = (p: Payment) => <div className="row" key={p._id}><div><Link href={`/receipt/${p.receiptNo}`}>Receipt No. {rno(p.receiptNo)}</Link>{p.occupantId ? ` · ${occupants.find(o=>o._id===p.occupantId)?.personName || "Occupant account"}` : " · Legacy flat account"}{admin && <> · <Link href={`/receipt/${p.receiptNo}#edit`}>Edit / delete</Link></>}<small>{dateStr(p.at)} · {p.covers} · {p.mode}</small></div><b>{rs(p.amountPaise)}</b></div>;
  const chg = (c: Charge & { transferId?: string }) => <div className="row" key={c._id}><div>{c.kind}{c.period ? ` ${c.period}` : ""}<small>{dateStr(c.at)}{c.note ? ` · ${c.note}` : ""}{c.by ? ` · ${c.by}` : ""}</small>
    {admin && !c.transferId && (
      <details className="cx"><summary className="editbtn" style={{ color: "var(--bad)" }}>Remove</summary>
        <form action={deleteCharge} className="stack">
          <input type="hidden" name="flat" value={f.number} /><input type="hidden" name="id" value={c._id} />
          <p className="k">Removes this entry from the flat&apos;s history and balance. It is kept only in the audit log.</p>
          <input name="reason" placeholder="Reason (required), e.g. entered twice" aria-label="Reason" required />
          <label className="chk"><input type="checkbox" name="confirm" required /> Yes, remove this entry</label>
          <button className="s" style={{ color: "var(--bad)" }}>Remove entry</button>
        </form>
      </details>)}</div><b className={c.amountPaise < 0 ? "ok" : ""}>{c.amountPaise < 0 ? "−" : "+"}{rs(Math.abs(c.amountPaise))}</b></div>;
  const dueOf = (id?: string) => charges.filter((c) => c.occupantId === id).reduce((a, c) => a + c.amountPaise, 0) - pays.filter((p) => p.occupantId === id).reduce((a, p) => a + p.amountPaise, 0);
  const clearForm = (occId: string | undefined, due: number, label: string) => admin && due > 0 ? (
    <details className="cx"><summary className="editbtn" style={{ color: "var(--bad)" }}>Clear outstanding {rs(due)}</summary>
      <form action={clearDues} className="stack">
        <input type="hidden" name="flat" value={f.number} />{occId && <input type="hidden" name="occupantId" value={occId} />}
        <p className="k">Writes off everything {label} still owes, so the balance becomes 0. Past invoices and receipts stay as they are, and a written-off entry with your reason is added.</p>
        <input name="reason" placeholder="Reason (required), e.g. waived by committee" aria-label="Reason" required />
        <label className="chk"><input type="checkbox" name="confirm" required /> Yes, clear {rs(due)}</label>
        <button className="s" style={{ color: "var(--bad)" }}>Clear to 0</button>
      </form>
    </details>) : null;
  const lim = tab === "ledger" ? 200 : 5;
  return (
    <>
      <Link href="/flats">← All flats</Link>
      <Msg e={searchParams.e} m={searchParams.m} />
      <div className="card hero" style={{ marginTop: 10 }}>
        <div className="who">
          <div className="avatar big">{initials(primary)}</div>
          <div><h1>Flat {f.number}</h1><div className="k">{primary} · {f.flatType} · {f.occupancy === "Owner" ? "Owner-occupied" : f.occupancy === "Tenant" ? "Tenanted" : "Vacant"}</div></div>
        </div>
        <div className="acts">
          <Link className="btn" style={{ margin: 0 }} href={`/receive?flat=${encodeURIComponent(f.number)}`}>Receive payment</Link>
          {admin && <Link className="btn" style={{ margin: 0 }} href={`/invoices/new?flat=${encodeURIComponent(f.number)}`}>Invoice</Link>}
          {admin && <Link className="btn" style={{ margin: 0 }} href={`${base}?tab=edit`}>Edit flat</Link>}
        </div>
      </div>
      {f.nocPending && <div className="warn">NOC fee is pending for the current tenant.{admin ? " Add it from an invoice (Other charges)." : ""}</div>}
      <div className="stats">
        <Stat icon="↗" label="Current month charge" value={rs(mb.currentCharge)} sub={month} />
        <Stat icon="↙" label="Previous balance carried forward" value={rs(mb.carryForward)} sub="Only unpaid previous dues" tone="soft" />
        <Stat icon="⚖" label={mb.currentBalance < 0 ? "Credit" : "Current payable balance"} value={rs(Math.abs(mb.currentBalance))} tone={mb.currentBalance > 0 ? "bad" : "soft"} />
        <Stat icon="◷" label="Monthly rate" value={rs(rateOf(f, s))} sub={f.monthlyOverride != null ? "Custom for this flat" : "Standard rate"} />
      </div>
      <div className="tabs">
        <Link href={base} className={tab === "overview" ? "on" : ""}>Overview</Link>
        <Link href={`${base}?tab=ledger`} className={tab === "ledger" ? "on" : ""}>Receipts and charges</Link>
        <Link href={`${base}?tab=edit`} className={tab === "edit" ? "on" : ""}>{admin ? "Edit" : "Details"}</Link>
        {admin && <Link href={`${base}?tab=occupants`} className={tab === "occupants" ? "on" : ""}>Owner / tenant change</Link>}
      </div>
      {tab !== "edit" && (
        <>
          {tab === "overview" && (
            <div className="people">
              <Person role="Owner" name={f.ownerName} mobile={admin ? f.ownerMobile : undefined} extra={admin ? undefined : "Mobile number visible to admin only"} editHref={admin ? `${base}?tab=edit#ownerName` : undefined} />
              <Person role="Tenant" name={f.tenant?.name} mobile={f.tenant?.mobile} extra={f.tenant?.moveIn ? `Moved in ${dateStr(f.tenant.moveIn)}` : undefined} editHref={admin && f.occupancy === "Tenant" ? `${base}?tab=edit#tenantName` : undefined} />
            </div>
          )}
          {tab === "ledger" && (() => {
            let bal = f.openingArrears ?? 0;
            const ev = [...charges.map((c) => ({ at: c.at, label: `${c.kind}${c.period ? " " + c.period : ""}${c.note ? " · " + c.note : ""}`, d: c.amountPaise })),
              ...pays.filter((p) => !p.cancelledAt).map((p) => ({ at: p.at, label: `Receipt No. ${rno(p.receiptNo)} · ${p.mode}`, d: -p.amountPaise }))].sort((a, b) => a.at.localeCompare(b.at));
            return <div className="card"><h2>Statement</h2>
              {!!f.openingArrears && <div className="row"><div>Opening balance</div><b>{rs(f.openingArrears)}</b></div>}
              {ev.map((e, i) => { bal += e.d; return <div className="row" key={i}><div>{e.label}<small>{dateStr(e.at)} · balance {rs(bal)}</small></div><b className={e.d < 0 ? "ok" : ""}>{e.d < 0 ? "−" : "+"}{rs(Math.abs(e.d))}</b></div>; })}
              {!ev.length && <p className="k">Nothing recorded yet.</p>}</div>;
          })()}
          <div className="card"><h2>Invoices</h2>
              {invs.slice(0, tab === "ledger" ? 24 : 4).map((i) => (
                <div className="row" key={i._id}>
                  <div>{admin ? <Link href={`/invoice/${i.invoiceNo}`}>{i.invoiceNo}</Link> : i.invoiceNo} · {periodWord(i.period)}{i.occupantId ? ` · ${occupants.find(o=>o._id===i.occupantId)?.personName || "Occupant account"}` : " · Legacy flat account"}<small>Issued {dateStr(issueDateOf(i))} · due {dateStr(i.dueDate)}</small>
                    {admin && <div className="acts" style={{ marginTop: 4 }}><Link className="btn2" href={`/invoice/${i.invoiceNo}`}>Open</Link><a className="btn2" href={`/invoice/${i.invoiceNo}/pdf?download=1`}>Download PDF</a></div>}</div>
                  <b>{rs(i.totalPaise)}</b>
                </div>
              ))}
              {!invs.length && <p className="k">No invoice yet. Press Invoice above to make one for this flat.</p>}
              {tab === "overview" && invs.length > 4 && <Link href={`${base}?tab=ledger`}>See all invoices</Link>}
          </div>
          <div className="card"><h2>Receipts</h2>{pays.slice(0, lim).map(rcpt)}{!pays.length && <p className="k">No receipts yet.</p>}{tab === "overview" && pays.length > lim && <Link href={`${base}?tab=ledger`}>See all {pays.length} receipts</Link>}</div>
          <div className="card"><h2>Charges and adjustments</h2>{clearForm(currentOccupantId, dueOf(currentOccupantId), "the current person")}
            {f.openingArrears ? <div className="row"><div>Opening arrears<small>Brought forward</small></div><b>+{rs(f.openingArrears)}</b></div> : null}
            {charges.slice(0, lim).map(chg)}{!charges.length && !f.openingArrears && <p className="k">No charges yet. Create an invoice to add them.</p>}
            {tab === "overview" && charges.length > lim && <Link href={`${base}?tab=ledger`}>See all {charges.length} charges</Link>}
          </div>
        </>
      )}
      {tab === "occupants" && admin && <>
        <div className="card"><h2>Owner or tenant changed?</h2><p className="k">Pick what happened and type the new name. Everything recorded so far stays with the person who left. Only new invoices and receipts go to the new name.</p>
          <form action={changeOccupant} className="form">
            <input type="hidden" name="flat" value={f.number}/>
            <label>What happened?</label>
            <select name="role" defaultValue={f.occupancy === "Tenant" ? "Tenant" : "Owner"}>
              <option value="Tenant">Tenant left, new tenant moved in</option>
              <option value="Owner">Flat sold, new owner</option>
              <option value="OwnerOnly">Owner sold, tenant stays</option>
              <option value="Vacant">Tenant left, flat is empty (owner pays)</option>
            </select>
            <div className="grid2"><div><label>New name (not needed if flat is empty)</label><input name="personName"/></div><div><label>Mobile (optional)</label><input name="mobile" inputMode="numeric" maxLength={11} placeholder="01341234567"/></div><div><label>From date</label><input type="date" name="effectiveDate" required defaultValue={new Date().toISOString().slice(0,10)}/></div></div>
            <details className="cx"><summary className="editbtn">Previous person still owes money?</summary>
              <p className="k">By default the unpaid amount stays with the person who left, and you can still receive it from their account. Choose below only to move some of it to the new person.</p>
              <select name="balanceDecision" defaultValue="retain"><option value="retain">Keep with the previous person (default)</option><option value="transfer">Move an amount to the new person</option></select>
              <label>Amount to move (only if moving)</label><input name="transferAmount" inputMode="decimal" placeholder="0.00"/>
              <label>Remarks (optional)</label><textarea name="remarks" rows={2}/>
            </details>
            <button className="btn primary">Save change</button>
          </form>
        </div>
        <div className="card"><h2>Occupancy history</h2>{occupants.map(o=>{const oc=charges.filter(c=>c.occupantId===o._id);const op=pays.filter(p=>p.occupantId===o._id);const balance=oc.reduce((a,c)=>a+c.amountPaise,0)-op.reduce((a,p)=>a+p.amountPaise,0);return <div className="row" key={o._id}><div><b>{o.personName}</b> · {o.role}{o.isCurrent && <span className="pill ok">Current</span>}<small>{o.startDate} – {o.endDate || (o.isCurrent ? "Present" : "Not recorded")}{o.mobile ? ` · ${o.mobile}` : ""} · {oc.length} charges · {op.length} receipts</small><div className="acts" style={{marginTop:6}}><Link className="editbtn" href={`/reports?type=statement&flat=${encodeURIComponent(f.number)}&occupant=${encodeURIComponent(o._id)}`}>Account statement</Link></div>{clearForm(o._id, balance, o.personName)}<details className="cx"><summary className="editbtn">Correct occupancy dates</summary><form action={correctOccupancyDates}><input type="hidden" name="id" value={o._id}/><input type="hidden" name="flat" value={f.number}/><label>Start date</label><input type="date" name="startDate" defaultValue={o.startDate} required/><label>End date {o.isCurrent?"(current occupant)":""}</label><input type="date" name="endDate" defaultValue={o.endDate||""} disabled={o.isCurrent}/><button className="s">Save date correction</button></form></details></div><b>{rs(balance)}</b></div>})}{!occupants.length && <p className="k">Historical records will appear here as occupant changes are recorded.</p>}</div>
        <div className="card"><h2>Responsibility transfers</h2>{transfers.map(t=><div className="row" key={t._id}><div>{t.note || "Outstanding balance transfer"}<small>Effective {t.effectiveDate}</small></div><b>{rs(t.amountPaise)}</b></div>)}{!transfers.length && <p className="k">No responsibility transfers recorded.</p>}</div>
      </>}
      {tab === "edit" && <><FlatForm f={admin ? f : { ...f, ownerMobile: undefined }} isNew={false} admin={admin} />{admin && <><FlatRatesForm flat={f} /><AdminForms flat={f} /></>}</>}
    </>
  );
}
