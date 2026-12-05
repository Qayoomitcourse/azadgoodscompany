import { redirect } from "next/navigation";
import { requireUser } from "@/lib/guard";

/** Admin lands on the dashboard, staff on their simple home screen. */
export default async function Root() {
  const me = await requireUser();
  redirect(me.role === "admin" ? "/dashboard" : "/home");
}
