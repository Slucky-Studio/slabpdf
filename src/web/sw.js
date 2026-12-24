// Service worker: offline, intestazioni per il multi-thread, espansione dei motori compressi.
const GUSCIO = "slab-guscio-__VERSIONE__", MOTORI = "slab-motori-1";
const BASE = ["./", "app.js", "stile.css", "manifest.webmanifest", "icone/icona-180.png"];
self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(caches.open(GUSCIO).then((c) => c.addAll(BASE.map((u) => new Request(u, { cache: "reload" }))))); });
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith("slab-guscio-") && k !== GUSCIO) await caches.delete(k);
  await self.clients.claim();
})()));
const isola = (r, corpo = r.body, tipo) => {
  if (r.status === 0) return r;
  const h = new Headers(r.headers);
  h.set("Cross-Origin-Opener-Policy", "same-origin"); h.set("Cross-Origin-Embedder-Policy", "require-corp"); h.set("Cross-Origin-Resource-Policy", "same-origin");
  // nessuna richiesta può uscire verso altri siti: la privacy è imposta dal browser, non solo promessa
  h.set("Content-Security-Policy", "default-src 'self' blob: data:; script-src 'self' blob: 'unsafe-eval' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; connect-src 'self' blob: data:; form-action 'none'; base-uri 'self'");
  if (tipo) { h.set("Content-Type", tipo); h.delete("Content-Length"); h.delete("Content-Encoding"); }
  return new Response(corpo, { status: r.status, statusText: r.statusText, headers: h });
};
async function motore(url) {
  const c = await caches.open(MOTORI), g = await c.match(url); if (g) return g;
  const r = await fetch(url); if (!r.ok) return r;
  // prima in archivio, poi letto da lì: così i file grandi non restano due volte in memoria
  try { await c.put(url, r); return (await c.match(url)) || fetch(url); } catch { return fetch(url); }
}
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url); if (e.request.method !== "GET" || u.origin !== self.location.origin) return;
  u.hash = ""; u.search = "";
  if (/\/office\/soffice\.(wasm|data)$/.test(u.pathname)) return e.respondWith(motore(u.href + ".gz").then((r) => r.ok ? isola(r, r.body.pipeThrough(new DecompressionStream("gzip")), u.pathname.endsWith("wasm") ? "application/wasm" : "application/octet-stream") : r));
  if (u.pathname.includes("/vendor/")) return e.respondWith(motore(u.href).then((r) => isola(r)));
  e.respondWith((async () => {
    const c = await caches.open(GUSCIO);
    try { const r = await fetch(e.request); if (r.ok) c.put(u.href, r.clone()); return isola(r); }
    catch (er) { const g = await c.match(u.href); if (g) return isola(g); throw er; }
  })());
});
