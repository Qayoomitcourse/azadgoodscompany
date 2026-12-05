import "server-only";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "./auth";
import { reader } from "./sanity";
import type { Me, Role } from "./types";

/**
 * Checks the session AND re-reads the user from Sanity on every call,
 * so a blocked, deleted or signed-out user loses access immediately.
 */
export async function requireUser(roles?: Role[]): Promise<Me> {
  const s = await getServerSession(authOptions);
  const su = s?.user as { id?: string; sv?: number } | undefined;
  const id = su?.id;
  if (!id) redirect("/login");
  const u = await reader.fetch<(Me & { status: string; deletedAt?: string; sessionVersion?: number }) | null>(
    `*[_type=="appUser" && _id==$id][0]{_id,name,username,role,status,deletedAt,sessionVersion}`, { id }
  );
  if (!u || u.status !== "active" || u.deletedAt) redirect("/login");
  if ((u.sessionVersion ?? 0) !== (su?.sv ?? 0)) redirect("/login"); // an admin signed this user out
  if (roles && !roles.includes(u.role)) redirect("/flats?e=" + encodeURIComponent("Only admin can do that"));
  return { _id: u._id, name: u.name, username: u.username, role: u.role };
}
