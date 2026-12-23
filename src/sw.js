// Service worker. The build fills in the version and the file list (see vite.config.ts).
const CACHE = 'belfry-__VERSION__';
const FILES = __FILES__;
const PATIENCE = 2500;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(FILES))
      .then(() => self.skipWaiting()),
  );
});

// Keeps the previous version too: a page that was open during an update may still ask for its old files.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => keys.filter((key) => key.startsWith('belfry-') && key !== CACHE))
      .then((old) => Promise.all(old.slice(0, -1).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

const store = (key, response) => {
  if (response.ok) {
    const copy = response.clone();
    void caches.open(CACHE).then((cache) => cache.put(key, copy));
  }
  return response;
};

// Fresh page when the network answers in good time, the saved one when it does not.
async function page(request) {
  const network = fetch(request).then((response) => store('./', response));
  const saved = await caches.match('./');
  if (!saved) return network;
  const timeout = new Promise((resolve) => setTimeout(() => resolve(saved), PATIENCE));
  return Promise.race([network.catch(() => saved), timeout]);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  if (request.mode === 'navigate') event.respondWith(page(request));
  // Built files carry a hash in their name, so a saved copy is never out of date.
  else event.respondWith(caches.match(request).then((hit) => hit ?? fetch(request).then((response) => store(request, response))));
});
