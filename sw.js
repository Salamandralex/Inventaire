const CACHE_NAME = "inventaire-courses-v33";
const ASSETS = [
  "./",
  "./index.html",
  "./app-core.js",
  "./app-ui.js",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png"
];

// Installation : mise en cache des fichiers de base
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS);
    })
  );
  self.skipWaiting();
});

// Activation : nettoyage des anciens caches
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

// Interception des requêtes : réseau d'abord pour les API, cache ensuite pour les fichiers locaux
self.addEventListener("fetch", (event) => {
  const url = event.request.url;

  // Ne pas mettre en cache les appels API externes (Firebase, IA, Open Food Facts)
  if (
    event.request.method !== "GET" ||
    url.includes("firebasedatabase.app") ||
    url.includes("openfoodfacts.org") ||
    url.includes("groq.com") ||
    url.includes("googleapis.com") ||
    url.includes("openrouter.ai")
  ) {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.status === 200) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
