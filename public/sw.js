// يحفظ الصفحة على الجهاز لتفتح دون إنترنت. البيانات نفسها يديرها own.js
const CACHE = 'makhzoni-1';
const FILES = ['/', '/own.js', '/manifest.webmanifest', '/icon-192.png', '/icon-180.png', ...['arabic', 'latin'].flatMap(s => [...[400, 500, 700].map(w => `/fonts/plex-${s}-${w}.woff2`), ...[500, 700].map(w => `/fonts/alexandria-${s}-${w}.woff2`)])];
addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => clients.claim())));
addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  const page = e.request.mode === 'navigate', key = page ? '/' : u.pathname;
  const net = fetch(page ? '/' : e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(key, copy))); } return r; });
  if (u.pathname.startsWith('/fonts/')) return e.respondWith(caches.match(key).then(c => c || net));
  // الأحدث أولًا، والنسخة المحفوظة إذا تأخرت الشبكة أو انقطعت
  const late = new Promise(r => setTimeout(r, 2500)).then(() => caches.match(key)).then(c => c || net);
  e.respondWith(Promise.race([net, late]).catch(() => caches.match(key).then(c => c || Response.error())));
});
