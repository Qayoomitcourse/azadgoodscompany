// Money data is never cached: pages and server actions always go to the network.
// Only static files are cached, plus a small offline page shown when there is no connection.
const V = "kb-v2", STATIC = ["/offline.html", "/icons/icon-192.png", "/icons/icon-512.png"]; // bump V whenever icons change, or phones keep the old ones
self.addEventListener("install", (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(STATIC))); self.skipWaiting(); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener("fetch", (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin) return;
  if (r.mode === "navigate") { e.respondWith(fetch(r).catch(() => caches.match("/offline.html"))); return; }
  if (u.pathname.startsWith("/_next/static/") || u.pathname.startsWith("/icons/")) {
    e.respondWith(caches.match(r).then((hit) => hit || fetch(r).then((res) => { const cp = res.clone(); caches.open(V).then((c) => c.put(r, cp)); return res; })));
  }
});
