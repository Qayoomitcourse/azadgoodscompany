import { requireUser } from "@/lib/guard";
import { todayStr } from "@/lib/books";
import { buildReport, parseQuery, toCsv } from "@/lib/reports";

export async function GET(req: Request) {
  await requireUser(["admin"]);
  const sp = Object.fromEntries(new URL(req.url).searchParams.entries());
  const q = parseQuery(sp, todayStr());
  const csv = toCsv(await buildReport(q));
  return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${q.type}-${q.from}-to-${q.to}.csv"`, "Cache-Control": "private, no-store" } });
}
