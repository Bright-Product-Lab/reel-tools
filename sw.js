/* Offline shell cache. Bump VERSION on every release so phones pick up the new build. */
const VERSION = 'tm-v2.5.0';
const SHELL = ['./', './index.html', './css/studio.css', './css/clean.css', './js/ui.js', './js/projectlib.js', './js/project.js', './js/clips.js', './js/store.js', './js/shell.js', './js/marker.js', './js/vertical.js', './js/fcpxml.js', './js/handoff.js',
  './js/tm/pricing.js', './js/tm/tokens.js', './js/tm/domain.js', './js/tm/fx.js', './js/tm/smart-edit.js', './js/tm/catalog.js', './js/tm/app.js',
  './manifest.webmanifest', './icons/tape-mark.png', './icons/tape-nameplate.png', './icons/icon-192.png', './icons/icon-512.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if(req.method !== 'GET') return;
  const url = new URL(req.url);
  if(url.protocol === 'blob:' || url.protocol === 'data:') return;
  // Network first for the app itself (so a new deploy shows up), cache fallback offline.
  if(url.origin === location.origin){
    e.respondWith(fetch(req).then(res => { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); return res; })
      .catch(() => caches.match(req).then(r => r || caches.match('./index.html'))));
    return;
  }
  // Fonts: cache first.
  if(/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)){
    e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); return res; })));
  }
});
