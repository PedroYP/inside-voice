// After the first visit everything works without a connection. The network's own file is kept by the engine, not here.
// It also adds the two isolation headers, so the page can live on a host that does not let us set them.
const VERSION = "__VERSION__", NAME = "iv-app-" + VERSION;
const isolate = (r) => {
  if (!r || r.type === "opaque" || r.status === 0) return r;
  const h = new Headers(r.headers);
  h.set("Cross-Origin-Opener-Policy", "same-origin");
  h.set("Cross-Origin-Embedder-Policy", "require-corp");
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
};
self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil((async () => { const files = await (await fetch("files.json", { cache: "no-store" })).json(); await (await caches.open(NAME)).addAll(files); })());
});
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith("iv-app-") && k !== NAME) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.endsWith(".bin")) return;
  e.respondWith((async () => {
    const store = await caches.open(NAME), page = e.request.mode === "navigate";
    if (page) { try { return isolate(await fetch(e.request)); } catch { return isolate(await store.match("./", { ignoreVary: true })); } }
    const hit = await store.match(e.request, { ignoreSearch: true, ignoreVary: true });
    const range = e.request.headers.get("range");
    if (hit && range) { // sound players ask for pieces
      const all = await hit.arrayBuffer(), [, a, b] = /bytes=(\d+)-(\d*)/.exec(range) ?? [0, 0, ""], end = b ? +b : all.byteLength - 1;
      return new Response(all.slice(+a, end + 1), { status: 206, headers: { "Content-Type": hit.headers.get("Content-Type") ?? "", "Content-Range": `bytes ${a}-${end}/${all.byteLength}`, "Accept-Ranges": "bytes", "Cross-Origin-Resource-Policy": "same-origin" } });
    }
    if (hit) return isolate(hit);
    const r = await fetch(e.request);
    if (r.ok && r.status === 200) await store.put(e.request, r.clone());
    return isolate(r);
  })());
});
