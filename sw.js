const SHELL = "shell-v2";   // page files; the "audio" cache is filled by the Save button and never auto-deleted
const FILES = ["./", "index.html", "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== SHELL && k !== "audio").map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith(u.pathname.endsWith(".mp3") ? audio(r) : page(r));
});

// Pages: try the network first so updates arrive, fall back to the saved copy offline.
async function page(r) {
  try {
    const res = await fetch(r);
    if (res.ok) (await caches.open(SHELL)).put(r, res.clone());
    return res;
  } catch (err) {
    return (await caches.match(r, { ignoreSearch: true })) || Response.error();
  }
}

// Audio: serve the saved file (with Range support so seeking works); otherwise stream from the network.
async function audio(r) {
  const hit = await caches.match(r.url, { cacheName: "audio" });
  if (!hit) return fetch(r);
  const m = /bytes=(\d*)-(\d*)/.exec(r.headers.get("range") || "");
  if (!m) return hit;
  const blob = await hit.blob(), size = blob.size;
  const start = m[1] ? +m[1] : size - +m[2];
  const end = m[1] && m[2] ? Math.min(+m[2], size - 1) : size - 1;
  return new Response(blob.slice(start, end + 1), {
    status: 206,
    headers: { "Content-Type": "audio/mpeg", "Content-Range": `bytes ${start}-${end}/${size}`, "Accept-Ranges": "bytes" },
  });
}
