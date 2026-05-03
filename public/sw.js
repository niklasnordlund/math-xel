const CACHE_NAME = "math-xel-offline-v1";
const CORE_ASSETS = [
  "./",
  "./manifest.webmanifest",
  "./icons/apple-touch-icon.png",
  "./icons/math-xel-icon.svg",
  "./icons/math-xel-maskable.svg",
  "./icons/math-xel-192.png",
  "./icons/math-xel-512.png",
];

async function cacheAppShell() {
  const cache = await caches.open(CACHE_NAME);
  const appUrl = new URL("./", self.registration.scope);
  const indexResponse = await fetch(appUrl, { cache: "reload" });
  const indexHtml = await indexResponse.clone().text();
  const discoveredAssets = Array.from(
    indexHtml.matchAll(/(?:src|href)="([^"]*\/assets\/[^"]+)"/g),
    (match) => new URL(match[1], appUrl).toString(),
  );

  await cache.put(appUrl, indexResponse);
  await cache.addAll(
    [...CORE_ASSETS.map((path) => new URL(path, self.registration.scope).toString()), ...discoveredAssets],
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(cacheAppShell().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;

  if (request.method !== "GET") {
    return;
  }

  const requestUrl = new URL(request.url);

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const responseClone = response.clone();
          caches
            .open(CACHE_NAME)
            .then((cache) =>
              cache.put(new URL("./", self.registration.scope), responseClone),
            );
          return response;
        })
        .catch(() => caches.match(new URL("./", self.registration.scope))),
    );
    return;
  }

  if (requestUrl.origin !== self.location.origin) {
    return;
  }

  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse;
      }

      return fetch(request).then((response) => {
        if (!response || response.status !== 200) {
          return response;
        }

        const responseClone = response.clone();
        caches
          .open(CACHE_NAME)
          .then((cache) => cache.put(request, responseClone));

        return response;
      });
    }),
  );
});
