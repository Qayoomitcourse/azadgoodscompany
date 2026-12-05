export { default } from "next-auth/middleware";
// Login, auth and the PWA files (manifest, service worker, icons, offline page) must load without a session.
export const config = { matcher: ["/((?!login|api/auth|api/cron|verify|_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|icons|offline.html).*)"] };
