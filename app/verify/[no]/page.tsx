import type { Metadata } from "next";
import { reader } from "@/lib/sanity";
import { sigOk } from "@/lib/verify";
import { rs, dateStr, rno } from "@/lib/format";
import { settingsOf } from "@/lib/ledger";
import { SOCIETY_NAME } from "@/lib/brand";
import { UR } from "@/lib/urdu";
import Logo from "@/components/Logo";
import type { Payment } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Verify receipt", robots: { index: false, follow: false } };

/**
 * Public page (no sign-in) opened by scanning the QR code on a receipt. It says only whether the receipt is genuine and
 * shows its number, flat, amount, date and mode. Names and phone numbers are never shown here.
 */
export default async function Verify({ params, searchParams }: { params: { no: string }; searchParams: { k?: string } }) {
  const no = Number(params.no);
  const p = Number.isInteger(no) ? await reader.fetch<Payment | null>(`*[_type=="payment" && receiptNo==$no && !defined(cancelledAt)][0]`, { no }) : null;
  const ok = !!p && !!searchParams.k && sigOk(p, searchParams.k);
  const society = (await settingsOf()).societyName || SOCIETY_NAME;
  return (
    <div className="vf">
      <div className="vf-card">
        <div className="vf-logo"><Logo size={64} uid="vf" title={society} /></div>
        <p className="vf-soc">{society}</p>
        {ok && p ? (
          <>
            <div className="vf-badge ok" role="status">✓ Receipt verified</div>
            <p className="vf-ur" lang="ur" dir="rtl">{UR.verified}</p>
            <div className="vf-rows">
              <div><span>Receipt No.</span><b>{rno(p.receiptNo)}</b></div>
              <div><span>Flat</span><b>{p.flat}</b></div>
              <div><span>Amount</span><b>{rs(p.amountPaise)}</b></div>
              <div><span>Date</span><b>{dateStr(p.at)}</b></div>
              <div><span>Paid by</span><b>{p.mode === "cash" ? "Cash" : "Bank / online"}</b></div>
            </div>
            <p className="vf-note">This receipt was issued by the society office and matches its records.</p>
          </>
        ) : (
          <>
            <div className="vf-badge bad" role="alert">✕ Could not verify</div>
            <p className="vf-ur" lang="ur" dir="rtl">{UR.notVerified}</p>
            <p className="vf-note">This code does not match a receipt in our records. The receipt may have been changed after it was issued, or it is not genuine. Please contact the society office with the receipt in hand.</p>
          </>
        )}
      </div>
    </div>
  );
}
