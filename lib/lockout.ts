import "server-only";
import { reader, writer } from "./sanity";
import { audit } from "./act";

/**
 * Brute-force protection. After MAX wrong passwords for a real account, that account is locked for LOCK_MIN minutes.
 * Only existing accounts are tracked, so strangers typing random usernames cannot fill the database.
 */
export const MAX_FAILS = 5, LOCK_MIN = 15;
const idOf = (u: string) => `loginlock.${u.replace(/[^a-z0-9._-]/g, "_")}`;
type Lock = { fails?: number; lastAt?: string; lockedUntil?: string };

export async function isLocked(username: string): Promise<boolean> {
  const d = await reader.fetch<Lock | null>(`*[_id==$id][0]{lockedUntil}`, { id: idOf(username) });
  return !!d?.lockedUntil && Date.parse(d.lockedUntil) > Date.now();
}

export async function recordFailure(username: string): Promise<void> {
  const id = idOf(username), now = Date.now();
  const d = await reader.fetch<Lock | null>(`*[_id==$id][0]{fails,lastAt}`, { id });
  const recent = d?.lastAt && now - Date.parse(d.lastAt) < LOCK_MIN * 60_000;
  const fails = (recent ? d?.fails ?? 0 : 0) + 1;
  const locked = fails >= MAX_FAILS;
  await writer.createOrReplace({
    _id: id, _type: "loginLock", username, fails: locked ? 0 : fails, lastAt: new Date(now).toISOString(),
    ...(locked ? { lockedUntil: new Date(now + LOCK_MIN * 60_000).toISOString() } : {}),
  });
  if (locked) await audit("system", "login.locked", `${username}: ${MAX_FAILS} wrong passwords in a row. Locked for ${LOCK_MIN} minutes.`);
}

export async function clearFailures(username: string): Promise<void> {
  await writer.createOrReplace({ _id: idOf(username), _type: "loginLock", username, fails: 0 });
}
