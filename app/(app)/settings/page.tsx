import { reader } from "@/lib/sanity";
import { requireUser } from "@/lib/guard";
import { rupees } from "@/lib/money";
import { saveSettings, saveReceiptStart } from "@/app/actions";
import { rno } from "@/lib/format";
import { numberingState } from "@/lib/receipts";
import type { Settings } from "@/lib/types";
import Msg from "@/components/Msg";
import AmountInput from "@/components/AmountInput";

export default async function SettingsPage({ searchParams }: { searchParams: { e?: string; m?: string } }) {
  await requireUser(["admin"]);
  const s = (await reader.fetch<Settings | null>(`*[_id=="settings"][0]`)) ?? {};
  const { next, last, missing } = await numberingState();
  const used = last;
  const A = (id: string, label: string, p?: number, required = true) => <AmountInput id={id} name={id} label={label} defaultValue={rupees(p)} required={required} step={500} />;
  return (
    <>
      <Msg e={searchParams.e} m={searchParams.m} />
      <form action={saveSettings} className="card">
        <h2>Standard rates</h2>
        <p className="k">Used for every flat that has no charge of its own. Per-flat amounts always win.</p>
        <label htmlFor="societyName">Society name</label><input id="societyName" name="societyName" defaultValue={s.societyName ?? ""} />
        <div className="two">
          {A("monthly2Bhk", "2BHK maintenance", s.monthly2Bhk)}{A("monthly3Bhk", "3BHK maintenance", s.monthly3Bhk)}
          {A("monthlyVacant", "Vacant flat maintenance", s.monthlyVacant, false)}
          {A("annual2Bhk", "2BHK development", s.annual2Bhk)}{A("annual3Bhk", "3BHK development", s.annual3Bhk)}
          {A("annualVacant", "Vacant flat development", s.annualVacant, false)}
          {A("noc", "NOC fee", s.noc)}
          <div><label htmlFor="vacantPercent">Vacant flat pays (% of normal)</label><input id="vacantPercent" name="vacantPercent" type="number" min={0} max={100} step={1} defaultValue={String(s.vacantPercent ?? 50)} required /></div>
        </div>
        <h2 style={{ marginTop: 16 }}>Opening balances</h2>
        <p className="k">What the society held in cash and in the bank on the day you started using this app. Cash and bank balances are calculated from these.</p>
        <div className="two">
          <AmountInput id="openingCash" name="openingCash" label="Opening cash in hand" defaultValue={rupees(s.openingCash)} step={500} />
          <AmountInput id="openingBank" name="openingBank" label="Opening bank balance" defaultValue={rupees(s.openingBank)} step={500} />
        </div>
        <button>Save rates</button>
      </form>
      <form action={saveReceiptStart} className="card">
        <h2>Receipt numbering</h2>
        <p className="k">The next receipt will be <b>No. {rno(next)}</b>. {used ? `Last receipt issued: ${rno(used)}. You can only move forward from there. Numbers are serial: if the last receipt is deleted its number is used again, and a number deleted in the middle can be filled by hand from Receive.${missing.length ? ` Missing now: ${missing.map(rno).join(", ")}.` : ""}` : "No receipt has been issued yet, so you can choose any starting number. Use 1 to begin at 0000001."}</p>
        <label htmlFor="next">Next receipt number</label>
        <input id="next" name="next" type="number" min={used ? used + 1 : 1} max={9999999} step={1} defaultValue={next} required />
        <button>Save receipt number</button>
      </form>
    </>
  );
}
