import { requireUser } from "@/lib/guard";
import { todayStr } from "@/lib/books";
import { settingsOf } from "@/lib/ledger";
import { buildReport, parseQuery } from "@/lib/reports";
import { reportPdf } from "@/lib/reportPdf";

/** Any report as a PDF. ?fit=1 squeezes it onto one page where it can; ?download=1 saves it instead of opening it. */
export async function GET(req: Request) {
  await requireUser(["admin"]);
  const url = new URL(req.url), sp = Object.fromEntries(url.searchParams.entries());
  const today = todayStr(), q = parseQuery(sp, today);
  const [rep, s] = await Promise.all([buildReport(q), settingsOf()]);
  const bytes = await reportPdf(rep, { society: s.societyName || process.env.NEXT_PUBLIC_SOCIETY_NAME || "Karachi Beach Residency", generated: today, fit: sp.fit === "1" });
  const dl = sp.download ? "attachment" : "inline";
  return new Response(new Uint8Array(bytes), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `${dl}; filename="${q.type}${q.group ? `-${q.group}` : ""}-${q.from}-to-${q.to}.pdf"`, "Cache-Control": "private, no-store" } });
}
