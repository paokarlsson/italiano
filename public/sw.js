/* Service worker: nätverk först, cache som reserv. Appen hämtas alltid färsk
   när nätet finns, och startar från cachen när det inte gör det. Bara egna
   GET-förfrågningar cachas; anrop till Claude, ElevenLabs, Gemini
   och Google Drive går till andra origins och rörs inte, och strömmar och delade
   förfrågningar (range) går förbi. Appens data förcachas, så att den kan starta utan nät.
   Höj versionen för att kasta gamla cachar. Vid publiceringen byts namnet mot ett per
   bygge, och byggets egna filer skrivs in i förcachen — se scripts/sw-precache.mjs. Då
   går också de delar av appen som inte har öppnats att öppna utan nät. */
const CACHE = 'italiano-v2';
const PRECACHE = [
  './',
  'manifest.webmanifest',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
  'data/app-data.json',
  'data/letture.json',
  'fonts/fonts.css',
  'fonts/fraunces-latin-opsz-normal.woff2',
  'fonts/inter-latin-wght-normal.woff2',
  'fonts/space-mono-latin-400-normal.woff2',
  'fonts/space-mono-latin-700-normal.woff2',
  /* BYGGET */
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.headers.get('accept')?.includes('text/event-stream')) return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok && response.type === 'basic') {
          const copy = response.clone();
          event.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, copy)));
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        // En okänd sida offline: visa appens startsida, routern tar resten.
        if (request.mode === 'navigate') {
          const start = await caches.match('./');
          if (start) return start;
        }
        return Response.error();
      }),
  );
});
