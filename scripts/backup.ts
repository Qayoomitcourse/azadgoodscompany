/**
 * Saves every document in the dataset (receipts, flats, charges, audit log, settings ...) to backups/ledger-YYYY-MM-DD.json.
 * Password hashes are left out. Run it every night (cron, GitHub Action) and copy the file somewhere OUTSIDE Sanity.
 *   npm run backup
 */
import { createClient } from "@sanity/client";
import fs from "node:fs";

const c = createClient({
  projectId: process.env.SANITY_PROJECT_ID!, dataset: process.env.SANITY_DATASET || "production",
  apiVersion: "2024-10-01", token: process.env.SANITY_WRITE_TOKEN, useCdn: false,
});

async function main() {
  const docs = await c.fetch<Record<string, unknown>[]>(`*[!(_id in path("_.**")) && !(_id in path("drafts.**"))]`);
  const safe = docs.map((d) => { const { passwordHash, ...rest } = d as { passwordHash?: string }; void passwordHash; return rest; });
  fs.mkdirSync("backups", { recursive: true });
  const file = `backups/ledger-${new Date().toISOString().slice(0, 10)}.json`;
  fs.writeFileSync(file, JSON.stringify({ exportedAt: new Date().toISOString(), count: safe.length, docs: safe }, null, 1));
  const by: Record<string, number> = {};
  safe.forEach((d) => { const t = String((d as { _type?: string })._type); by[t] = (by[t] ?? 0) + 1; });
  console.log(`Saved ${safe.length} documents to ${file}`, by);
}
main().catch((e) => { console.error(e.message); process.exit(1); });
