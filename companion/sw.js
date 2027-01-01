// Keeps the whole app for offline use. Online, each file is fetched fresh and the copy replaced,
// so an update shows on the next load without changing this file.
const CACHE = 'last-gate';
const DATA = ['areas', 'challenges', 'community', 'contracts', 'corruptors', 'dialogue', 'enchants', 'enemy_groups', 'exploration',
  'formulas', 'item_effects', 'quests', 'ranks', 'skill_trees', 'skills', 'sprites', 'stats', 'tarot', 'waypoints',
  'wiki_index'];
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'model.js', 'atlas.js', 'progress.js', 'manifest.webmanifest',
  'icons/app-192.png', 'icons/app-512.png', 'icons/sprites.png', 'fonts/pixelify-sans-latin-500-normal.woff2',
  'fonts/alegreya-sans-latin-400-normal.woff2', 'fonts/alegreya-sans-latin-700-normal.woff2',
  ...DATA.map(name => `data/${name}.json`)];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin) return;
  event.respondWith(fetch(event.request).then(response => {
    if (response.ok) {
      const copy = response.clone();
      event.waitUntil(caches.open(CACHE).then(cache => cache.put(event.request, copy)));
    }
    return response;
  }).catch(async () => await caches.match(event.request, { ignoreSearch: true }) || Response.error()));
});
