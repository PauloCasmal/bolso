const VERSAO = '1.0.0';
const CACHE = 'bolso-' + VERSAO;
const ARQUIVOS = ['./', 'index.html', 'app.css', 'app.js', 'telas.js', 'calc.js', 'csv.js', 'drive.js', 'config.js', 'demo.js', 'manifest.webmanifest', 'fonte.woff2', 'logo.svg', 'icon-192.png', 'icon-512.png', 'icon-mask-512.png', 'icon-180.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS.map(a => new Request(a, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('bolso-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'trocar') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
