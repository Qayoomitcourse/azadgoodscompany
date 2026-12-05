import { rupees } from "@/lib/money";
import { saveFlat, saveFlatRates } from "@/app/actions";
import { addCharge, deleteFlat } from "@/app/ledger-actions";
import type { Flat } from "@/lib/types";
import AmountInput from "./AmountInput";

const PHONE: React.InputHTMLAttributes<HTMLInputElement> = { inputMode: "numeric", maxLength: 11, pattern: "0[0-9]{10}", placeholder: "01341234567", title: "11 digits starting with 0, e.g. 01341234567" };

/** Editing an existing flat: only what can be corrected here, in one short form. Owner / tenant changes and rates live elsewhere. */
function EditFlatForm({ f, admin }: { f: Flat; admin: boolean }) {
  const tenanted = f.occupancy === "Tenant";
  const base = `/flats/${encodeURIComponent(f.number)}`;
  return (
    <form action={saveFlat} className="card editflat">
      <h2>Edit flat {f.number}</h2>
      {!admin && <p className="k">View only. Only admin can edit flat details.</p>}
      {admin && <p className="fix">Fixing a spelling or a phone number? Just change it and press Save. Past invoices and receipts stay with the same person.<br />A different owner or tenant? Use <a href={`${base}?tab=occupants`}>Owner / tenant change</a> instead.</p>}
      <input type="hidden" name="mode" value="edit" />
      <input type="hidden" name="number" value={f.number} />
      <input type="hidden" name="occupancy" value={f.occupancy} />
      <input type="hidden" name="tenantMoveIn" value={f.tenant?.moveIn ?? ""} />
      <fieldset disabled={!admin}>
        <label htmlFor="flatType">Flat type</label>
        <select id="flatType" name="flatType" defaultValue={f.flatType}><option>2BHK</option><option>3BHK</option></select>
        <h2 style={{ marginTop: 16 }}>Owner</h2>
        <div className="two">
          <div><label htmlFor="ownerName">Name</label><input id="ownerName" name="ownerName" defaultValue={f.ownerName} required autoComplete="off" /></div>
          {admin ? <div><label htmlFor="ownerMobile">Mobile (optional)</label><input id="ownerMobile" name="ownerMobile" defaultValue={f.ownerMobile} {...PHONE} /></div> : <div><label>Mobile</label><input value="Hidden (admin only)" readOnly disabled /></div>}
        </div>
        {tenanted ? <>
          <h2 style={{ marginTop: 16 }}>Tenant</h2>
          <div className="two">
            <div><label htmlFor="tenantName">Name</label><input id="tenantName" name="tenantName" defaultValue={f.tenant?.name} required autoComplete="off" /></div>
            <div><label htmlFor="tenantMobile">Mobile (optional)</label><input id="tenantMobile" name="tenantMobile" defaultValue={f.tenant?.mobile} {...PHONE} /></div>
          </div>
        </> : <p className="k" style={{ marginTop: 14 }}>{f.occupancy === "Vacant" ? "This flat is vacant." : "Owner-occupied."} To add a tenant, use <a href={`${base}?tab=occupants`}>Owner / tenant change</a>.</p>}
      </fieldset>
      {admin && <button className="bigsave">Save</button>}
    </form>
  );
}

export function FlatForm({ f, isNew, admin }: { f: Flat | null; isNew: boolean; admin: boolean }) {
  if (f && !isNew) return <EditFlatForm f={f} admin={admin} />;
  const I = (id: string, label: string, def?: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) =>
    <div><label htmlFor={id}>{label}</label><input id={id} name={id} defaultValue={def} {...extra} /></div>;
  return (
    <form action={saveFlat} className="card">
      <h2>{isNew ? "Add flat" : "Edit details"}</h2>
      {!admin && <p className="k">View only. Only admin can edit flat details and charges.</p>}
      <input type="hidden" name="mode" value={isNew ? "new" : "edit"} />
      <fieldset disabled={!admin}>
        <div className="two">
          {I("number", "Flat no.", f?.number, { readOnly: !isNew, required: true })}
          <div><label htmlFor="flatType">Type</label><select id="flatType" name="flatType" defaultValue={f?.flatType ?? "2BHK"}><option>2BHK</option><option>3BHK</option></select></div>
        </div>
        <label htmlFor="occupancy">Occupancy</label>
        <select id="occupancy" name="occupancy" defaultValue={f?.occupancy ?? "Owner"} disabled={!isNew}><option>Owner</option><option>Tenant</option><option>Vacant</option></select>{!isNew && <input type="hidden" name="occupancy" value={f?.occupancy ?? "Owner"} />}
        <h2 style={{ marginTop: 16 }}>Owner</h2>
        <div className="two">{I("ownerName", "Name", f?.ownerName, { required: true })}{admin ? I("ownerMobile", "Mobile (optional; can be added later)", f?.ownerMobile, PHONE) : <div><label>Mobile</label><input value="Hidden (admin only)" readOnly disabled /></div>}</div>
        <h2 style={{ marginTop: 16 }}>Tenant</h2>
        <div className="two">{I("tenantName", "Name", f?.tenant?.name)}{I("tenantMobile", "Mobile (optional; can be added later)", f?.tenant?.mobile, PHONE)}</div>
        {I("tenantMoveIn", "Move-in date", f?.tenant?.moveIn, { type: "date", readOnly: !isNew })}
        {isNew && <div style={{ marginTop: 12 }}><AmountInput id="openingArrears" name="arrears" label="Opening arrears (if any)" placeholder="0.00" showWords /></div>}
      </fieldset>
      {admin && <button>Save</button>}
    </form>
  );
}

function More({ title, hint, children, id }: { title: string; hint: string; children: React.ReactNode; id?: string }) {
  return <details className="more" id={id}><summary>{title}<small>{hint}</small></summary>{children}</details>;
}

export function AdminForms({ flat }: { flat: Flat }) {
  return (
    <>
      <More title="Add a charge" hint="NOC fee, extra levy or a penalty">
      <form action={addCharge} className="card">
        <h2>Add a charge to this flat</h2>
        <input type="hidden" name="flat" value={flat.number} />
        <div className="two">
          <div><label htmlFor="kind">Type</label><select id="kind" name="kind"><option value="noc">NOC fee</option><option value="levy">Extra levy</option><option value="other">Other / penalty</option></select></div>
          <AmountInput id="amount" name="amount" label="Amount (blank = NOC fee)" showWords />
        </div>
        <label htmlFor="note">Note</label><input id="note" name="note" />
        <button>Add charge</button>
        <p className="k">For monthly maintenance or the annual charge, use <a href={`/invoices/new?flat=${encodeURIComponent(flat.number)}`}>Invoice</a>: it asks for the month or year and stops duplicates.</p>
      </form>
      </More>
      <More title="Increase or reduce dues" hint="Correct what this flat owes, with a reason">
      <form action={addCharge} className="card">
        <h2>Adjust dues (increase or reduce)</h2>
        <input type="hidden" name="flat" value={flat.number} /><input type="hidden" name="kind" value="adjustment" />
        <div className="two">
          <div><label htmlFor="direction">Action</label><select id="direction" name="direction"><option value="increase">Increase dues</option><option value="reduce">Reduce dues</option></select></div>
          <AmountInput id="amount2" name="amount" label="Amount" required showWords />
        </div>
        <label htmlFor="note2">Reason (required)</label><input id="note2" name="note" required />
        <button>Apply adjustment</button>
        <p className="k">Every adjustment is kept with the reason and who made it. Original charges are never edited.</p>
      </form>
      </More>
      <More title="Delete this flat" hint="Rarely needed. Asks you to confirm" id="delete">
      <form action={deleteFlat} className="card" style={{ borderColor: "var(--bad)" }}>
        <h2 className="err">Delete this flat (admin)</h2>
        <input type="hidden" name="number" value={flat.number} />
        <p className="k">The flat disappears from every list, bill run and the receive screen. Its past receipts stay on record, so cash and bank balances do not change. Outstanding dues are dropped with the flat.</p>
        <label style={{ display: "flex", gap: 8, alignItems: "center", color: "inherit" }}><input type="checkbox" name="recreate" style={{ width: "auto" }} />Delete and re-add this flat now with the same owner and tenant (old dues are wiped)</label>
        <AmountInput id="arrears" name="arrears" label="New opening balance (blank = 0)" step={500} />
        <label htmlFor="dreason">Reason (required)</label><input id="dreason" name="reason" required />
        <label htmlFor="confirm">Type the flat number {flat.number} to confirm</label><input id="confirm" name="confirm" required autoComplete="off" />
        <button className="s" style={{ marginTop: 10, color: "var(--bad)" }}>Delete flat {flat.number}</button>
      </form>
      </More>
    </>
  );
}

export function FlatRatesForm({ flat }: { flat: Flat }) {
  return <More title="Special rates for this flat" hint={flat.monthlyOverride != null || flat.annualOverride != null || flat.nocOverride != null ? "Custom rates are set" : "Using the standard rates"}><form action={saveFlatRates} className="card">
    <h2>Individual flat rate overrides</h2>
    <input type="hidden" name="number" value={flat.number} />
    <p className="k">Leave a field blank to use the configured category rate. These overrides apply to future invoices only.</p>
    <div className="two">
      <AmountInput id="monthlyRate" name="monthly" label="Monthly maintenance" defaultValue={rupees(flat.monthlyOverride)} placeholder="Category rate" />
      <AmountInput id="annualRate" name="annual" label="Development charge" defaultValue={rupees(flat.annualOverride)} placeholder="Category rate" />
      <AmountInput id="nocRate" name="noc" label="NOC charge" defaultValue={rupees(flat.nocOverride)} placeholder="Standard NOC rate" />
    </div>
    <button>Save individual rates</button>
  </form></More>;
}
