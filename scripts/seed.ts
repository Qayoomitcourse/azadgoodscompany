import { createClient } from "@sanity/client";
import bcrypt from "bcryptjs";
import fs from "node:fs";

const c = createClient({
  projectId: process.env.SANITY_PROJECT_ID!, dataset: process.env.SANITY_DATASET || "production",
  apiVersion: "2024-10-01", token: process.env.SANITY_WRITE_TOKEN, useCdn: false,
});
const p = (v?: string) => (v && v.trim() !== "" ? Math.round(Number(v) * 100) : undefined);

async function main() {
  const pw = process.env.ADMIN_PASSWORD;
  if (!pw || pw.length < 8) throw new Error("Set ADMIN_PASSWORD (8+ characters) in .env.local");
  const admins = await c.fetch<number>(`count(*[_type=="appUser" && role=="admin"])`);
  if (!admins) {
    await c.create({ _type: "appUser", name: "Society Admin", username: (process.env.ADMIN_USERNAME || "admin").toLowerCase(), role: "admin", status: "active", passwordHash: await bcrypt.hash(pw, 10) });
    console.log("Created first admin");
  }
  await c.createIfNotExists({ _id: "settings", _type: "settings", societyName: "Karachi Beach Residency", monthly2Bhk: 250000, monthly3Bhk: 350000, vacantPercent: 50, annual2Bhk: 600000, annual3Bhk: 900000, noc: 500000 });
  await c.createIfNotExists({ _id: "counter.receipt", _type: "counter", value: 0 });
  if (fs.existsSync("flats.csv")) {
    const rows = fs.readFileSync("flats.csv", "utf8").trim().split(/\r?\n/).slice(1);
    const tx = c.transaction();
    for (const line of rows) {
      const [number, type, occ, owner, mobile, tenant, tMobile, monthly, annual, noc, arrears] = line.split(",").map((s) => s.trim());
      if (!number) continue;
      const doc: Record<string, unknown> = { _id: `flat.${number.toUpperCase()}`, _type: "flat", number: number.toUpperCase(), flatType: type === "3BHK" ? "3BHK" : "2BHK", occupancy: occ, ownerName: owner, ownerMobile: mobile, openingArrears: p(arrears) ?? 0, nocPending: false };
      if (occ === "Tenant" && tenant) doc.tenant = { name: tenant, mobile: tMobile };
      for (const [k, v] of Object.entries({ monthlyOverride: p(monthly), annualOverride: p(annual), nocOverride: p(noc) })) if (v != null) doc[k] = v;
      tx.createIfNotExists(doc as { _id: string; _type: string });
    }
    await tx.commit();
    console.log(`Imported ${rows.length} flats from flats.csv`);
  }
  console.log("Seed done");
}
main().catch((e) => { console.error(e.message); process.exit(1); });
