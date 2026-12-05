import { requireUser } from "@/lib/guard";
import { actionLabel, loadAudit, stampOf } from "@/lib/audit";
import { toCsv } from "@/lib/reports";

export async function GET(req: Request) {
  await requireUser(["admin"]);
  const sp = Object.fromEntries(new URL(req.url).searchParams.entries());
  const { list } = await loadAudit({ from: sp.from, to: sp.to, user: sp.user, action: sp.action, q: sp.q });
  const csv = toCsv({ title: "Audit log", subtitle: `${list.length} entries`, cols: ["Date and time", "User", "Action", "Code", "Details"], money: [], rows: list.map((l) => [stampOf(l.at), l.by, actionLabel(l.action), l.action, l.detail ?? ""]), summary: [] });
  return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="audit-log.csv"', "Cache-Control": "private, no-store" } });
}
