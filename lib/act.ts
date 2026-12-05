import "server-only";
import { redirect } from "next/navigation";
import { writer } from "./sanity";

const stamp = (u: string) => { const [p, h] = u.split("#"); return `${p}${p.includes("?") ? "&" : "?"}t=${Date.now()}${h ? "#" + h : ""}`; };

export async function guarded<T>(errPath: string, fn: () => Promise<T>, ok: (r: T) => string): Promise<never> {
  let r!: T;
  try {
    r = await fn();
  } catch (e) {
    const err = e as { digest?: string; message?: string };
    if (typeof err.digest === "string" && err.digest.startsWith("NEXT_REDIRECT")) throw e;
    redirect(stamp(`${errPath}${errPath.includes("?") ? "&" : "?"}e=${encodeURIComponent(err.message ?? "Something went wrong")}`));
  }
  redirect(stamp(ok(r)));
}
export const audit = (by: string, action: string, detail: string) =>
  writer.create({ _type: "auditLog", by, action, detail, at: new Date().toISOString() });
export const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
