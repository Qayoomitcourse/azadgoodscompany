/** The public address of this app, used inside QR codes and links. Set APP_URL in production; otherwise it is read from the request. */
export function originOf(req: Request): string {
  const env = process.env.APP_URL?.trim().replace(/\/+$/, "");
  if (env) return env;
  const h = req.headers, host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  return host ? `${proto}://${host}` : new URL(req.url).origin;
}
