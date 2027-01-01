const CACHE_PREFIX = "universal-retail-cache-";
const CACHE_NAME = CACHE_PREFIX + "v32-local-barcode-bundle";
const APP_FILES = ["./", "./index.html", "./native-auth.js", "./barcode-print.js", "./manifest.json", "./firebase-config.js", "./advanced-pos.js", "./support.js", "./subscription.js", "./admin-dashboard.js", "./account-center.js", "./language.js", "./icon-192.png", "./icon-512.png"];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_FILES)));
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(names => Promise.all(
    names.filter(name => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME).map(name => caches.delete(name))
  )));
  self.clients.claim();
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Firebase requests and all non-app data remain network-only; never cache private shop data.
  // Always fetch the language dictionary fresh so login/auth messages cannot remain in an old cached language.
  if (url.pathname.endsWith("/language.js")) {
    event.respondWith(fetch(request, {cache:"no-store"}).then(response => {
      if (response.ok) caches.open(CACHE_NAME).then(cache => cache.put(request, response.clone()));
      return response;
    }).catch(() => caches.match(request)));
    return;
  }
  if (url.pathname.endsWith("/version.json")) {
    event.respondWith(fetch(request, {cache:"no-store"}).catch(() => new Response(JSON.stringify({offline:true}), {headers:{"Content-Type":"application/json"}})));
    return;
  }
  if (request.mode === "navigate") {
    event.respondWith(fetch(request, {cache:"no-store"}).then(response => {
      if (response.ok) caches.open(CACHE_NAME).then(cache => cache.put("./index.html", response.clone()));
      return response;
    }).catch(async () => (await caches.match("./index.html")) || Response.error()));
    return;
  }
  event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(response => {
    if (response.ok && /\.(?:js|css|png|svg|webp|ico)$/.test(url.pathname)) caches.open(CACHE_NAME).then(cache => cache.put(request, response.clone()));
    return response;
  })));
});
