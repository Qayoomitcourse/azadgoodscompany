/**
 * One-time migration for receipts that were "cancelled" under the old rule.
 * Each one is written to the audit log (full details) and removed, so it no longer exists anywhere in the app.
 * The receipt counter is then reset to the highest number still in use, so the numbering is serial again.
 *
 *   npm run purge-cancelled          (dry run: only lists what would happen)
 *   npm run purge-cancelled -- --go  (does it)
 */
import { createClient } from "@sanity/client";

const c = createClient({
  projectId: process.env.SANITY_PROJECT_ID!, dataset: process.env.SANITY_DATASET || "production",
  apiVersion: "2024-10-01", token: process.env.SANITY_WRITE_TOKEN, useCdn: false,
});
type P = { _id: string; receiptNo: number; flat: string; amountPaise: number; mode: string; utr?: string; covers: string; at: string; receivedBy: string; depositId?: string; cancelledAt: string; cancelReason?: string; cancelledBy?: string };
const rno = (n: number) => String(n).padStart(7, "0");

async function main() {
  const go = process.argv.includes("--go");
  const old = await c.fetch<P[]>(`*[_type=="payment" && defined(cancelledAt)] | order(receiptNo asc)`);
  if (!old.length) { console.log("No cancelled receipts. Nothing to do."); return; }
  console.log(`${old.length} cancelled receipt(s):`);
  old.forEach((p) => console.log(`  ${rno(p.receiptNo)}  flat ${p.flat}  ${p.amountPaise / 100}  ${p.cancelReason ?? ""}`));
  if (!go) { console.log("\nDry run. Add --go to archive them to the audit log and remove them."); return; }
  const tx = c.transaction();
  for (const p of old) {
    const snapshot = JSON.stringify({ receiptNo: p.receiptNo, flat: p.flat, amountPaise: p.amountPaise, mode: p.mode, utr: p.utr, covers: p.covers, at: p.at, receivedBy: p.receivedBy });
    tx.create({ _type: "auditLog", by: "system", action: "payment.delete", at: new Date().toISOString(), snapshot,
      detail: `Receipt No. ${rno(p.receiptNo)} (cancelled earlier by ${p.cancelledBy ?? "admin"}) removed from the app. Flat ${p.flat}, ${p.amountPaise / 100}, ${p.mode}, for ${p.covers}. Reason: ${p.cancelReason ?? "not recorded"}.` });
    tx.delete(p._id);
  }
  await tx.commit();
  const [ctr, used] = await Promise.all([
    c.fetch<{ startNo?: number; skips?: { to: number }[] } | null>(`*[_id=="counter.receipt"][0]{startNo,skips}`),
    c.fetch<number[]>(`*[_type=="payment"].receiptNo`),
  ]);
  const reserved = Math.max((ctr?.startNo ?? 1) - 1, ...(ctr?.skips ?? []).map((s) => s.to));
  const top = used.reduce((m, n) => Math.max(m, n), reserved);
  await c.createIfNotExists({ _id: "counter.receipt", _type: "counter", value: 0 });
  await c.patch("counter.receipt").set({ value: top }).commit();
  console.log(`Done. Counter reset: the next receipt will be No. ${rno(top + 1)}.`);
}
main().catch((e) => { console.error(e.message); process.exit(1); });
