/* BrawlTank – Offline-Speicher.
   Seite, Skripte, Stil und version.txt: zuerst aus dem Netz (damit neue Stände sofort ankommen), ohne Netz aus dem Speicher.
   Bilder und Ton: sofort aus dem Speicher, im Hintergrund aufgefrischt. */
const CACHE = 'brawltank-v1';
const CORE = ['./', 'index.html', 'version.txt', 'manifest.webmanifest', 'css/style.css', 'js/data.js', 'js/sprites.js', 'js/audio.js', 'js/game.js', 'js/gfx.js', 'js/extras.js', 'js/ui.js', 'assets/brawltank.svg', 'assets/font/barlow-condensed-latin-500-normal.woff2', 'assets/font/barlow-condensed-latin-700-normal.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).catch(() => { }).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  const asset = url.pathname.includes('/assets/');
  const key = asset || /\.(js|css)$/.test(url.pathname) ? req : url.pathname.endsWith('version.txt') ? url.origin + url.pathname : url.origin + url.pathname;
  const put = res => { if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(key, copy)); } return res; };
  if (asset) {
    e.respondWith(caches.open(CACHE).then(c => c.match(key)).then(hit => { const net = fetch(req).then(put).catch(() => hit); return hit || net; }));
  } else {
    e.respondWith(fetch(req, { cache: 'no-store' }).then(put).catch(() => caches.open(CACHE).then(c => c.match(key).then(exact => exact || c.match(key, { ignoreSearch: true })).then(hit => hit || (req.mode === 'navigate' ? c.match('index.html') : undefined))).then(hit => hit || Response.error())));
  }
});
