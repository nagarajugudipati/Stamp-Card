const cacheName = "stampup-static-v1";
self.addEventListener("install", (event) =>
  event.waitUntil(
    caches
      .open(cacheName)
      .then((c) => c.addAll(["./offline.html", "./icon-192.png"])),
  ),
);
self.addEventListener("fetch", (event) => {
  const r = event.request;
  if (r.method !== "GET" || new URL(r.url).origin !== self.location.origin)
    return;
  if (r.mode === "navigate")
    event.respondWith(fetch(r).catch(() => caches.match("./offline.html")));
  else if (new URL(r.url).pathname.startsWith(new URL("./assets/", self.location.href).pathname))
    event.respondWith(
      caches.open(cacheName).then(async (cache) => {
        const hit = await cache.match(r);
        if (hit) return hit;
        const response = await fetch(r);
        if (response.ok) await cache.put(r, response.clone());
        return response;
      }),
    );
});
