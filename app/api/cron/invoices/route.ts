import { generateInvoices } from "@/lib/invoices";
import { monthStr } from "@/lib/books";

/**
 * Monthly job: makes this month's invoice for every flat that owes money. Protected by CRON_SECRET (Vercel Cron sends it as
 * "Authorization: Bearer <secret>"). Run it after the month's Bulk charges, so the invoices include them (see vercel.json).
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Unauthorized", { status: 401 });
  const r = await generateInvoices(monthStr(), "system");
  return Response.json({ ok: true, month: monthStr(), ...r });
}
