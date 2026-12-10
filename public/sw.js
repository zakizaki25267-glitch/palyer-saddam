const CACHE = "palyer-saddam-shell-v1";
const SHELL = ["/", "/index.html", "/manifest.webmanifest", "/logo.svg", "/icons/palyer-saddam-icon.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  // Never proxy or cache credentials, IPTV API responses, video, HLS playlists or segments.
  if (url.origin !== self.location.origin) return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).then((response) => {
      const copy = response.clone(); caches.open(CACHE).then((cache) => cache.put("/index.html", copy)); return response;
    }).catch(() => caches.match("/index.html")));
    return;
  }
  event.respondWith(caches.match(request).then((cached) => cached || fetch(request).then((response) => {
    if (response.ok && ["style", "script", "image", "font", "manifest"].includes(request.destination)) {
      const copy = response.clone(); caches.open(CACHE).then((cache) => cache.put(request, copy));
    }
    return response;
  })));
});
