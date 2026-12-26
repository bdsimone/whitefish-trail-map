// Keeps a copy of the map on the device. VERSION is filled in when the site is deployed.
const VERSION = 'dev';
const CACHE = 'whitefish-' + VERSION, LIVE = 'whitefish-status';
const FILES = ['./', 'data.js', 'route.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png',
  'vendor/three.min.js', 'vendor/OrbitControls.js', 'vendor/LineSegmentsGeometry.js', 'vendor/LineMaterial.js', 'vendor/LineSegments2.js',
  'vendor/overpass-latin-500-normal.woff2', 'vendor/overpass-latin-700-normal.woff2', 'vendor/overpass-latin-900-normal.woff2'];

self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await cache.addAll(FILES.map(f => new Request(f, {cache: 'reload'})));
  await (await caches.open(LIVE)).add(new Request('status.json', {cache: 'reload'})).catch(() => {});
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('whitefish-') && k !== CACHE && k !== LIVE) await caches.delete(k);
  await self.clients.claim();
})()));

// Trail status: newest from the network, or the last copy when there is no signal.
async function status(request) {
  const cache = await caches.open(LIVE);
  try {
    const res = await fetch(request, {signal: AbortSignal.timeout(6000)});
    if (res.ok) await cache.put('status.json', res.clone());
    return res;
  } catch (err) {
    const old = await cache.match('status.json');
    if (old) return old;
    throw err;
  }
}

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.endsWith('/status.json')) return e.respondWith(status(e.request));
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = e.request.mode === 'navigate' ? await cache.match('./') : await cache.match(e.request, {ignoreSearch: true});
    return hit || fetch(e.request);
  })());
});
