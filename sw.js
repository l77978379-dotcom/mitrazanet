// Service worker: selalu ambil versi terbaru dari internet; pakai salinan hanya saat offline.
const CACHE = 'mitra-zanet-v4';
const FILES = ['./', 'index.html', 'style.css', 'manifest.json', 'logo.svg', 'icon-192.png', 'icon-512.png',
  'app.js', 'db.js', 'data.js', 'ui.js', 'nota.js', 'admin.js', 'transaksi.js', 'teknisi-mitra.js', 'hitung.js', 'firebase-config.js', 'pasang.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => Promise.allSettled(FILES.map(f => c.add(f)))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  // Data Firebase tidak pernah disimpan di sini.
  if (e.request.method !== 'GET' || (u.origin !== location.origin && !['cdnjs.cloudflare.com', 'www.gstatic.com'].includes(u.hostname))) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const salin = r.clone(); caches.open(CACHE).then(c => c.put(e.request, salin)); }
    return r;
  }).catch(() => caches.match(e.request)));
});
