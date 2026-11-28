// App shell from the cache, everything else from the network. DSM API calls are never cached.
// VERSION follows package.json (tools/build-spk.sh checks it): a new version replaces the cache.

const VERSION = "0.1.0";
const CACHE = `dsmagnet-${VERSION}`;
const SHELL = [
  "index.html",
  "app.css",
  "app.js",
  "manifest.json",
  "lib/api.js",
  "lib/format.js",
  "lib/i18n.js",
  "lib/poller.js",
  "lib/url.js",
  "images/icon-32.png",
  "images/icon-180.png",
  "images/icon-192.png",
  "images/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("dsmagnet-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/webapi/")) return;
  event.respondWith(caches.match(event.request).then((hit) => hit ?? fetch(event.request)));
});
