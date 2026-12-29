// يحفظ التطبيق كاملًا على الجهاز، فيفتح فورًا ودون إنترنت. البيانات نفسها يديرها own.js
// VERSION تكتبها scripts/stamp.mjs عند كل نشر، فتصل كل ملفات الإصدار معًا أو لا تصل
const VERSION = 'ef38346ba4', CACHE = 'makhzoni-' + VERSION;
const FILES = ['/', '/app.css', '/app.js', '/paper.js', '/own.js', '/manifest.webmanifest', '/icon-192.png', '/icon-180.png', ...['arabic', 'latin'].flatMap(s => [...[400, 500, 700].map(w => `/fonts/plex-${s}-${w}.woff2`), ...[500, 700].map(w => `/fonts/alexandria-${s}-${w}.woff2`)])];
addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => clients.claim())));
addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  const key = e.request.mode === 'navigate' ? '/' : u.pathname; if (!FILES.includes(key)) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(key)).then(r => r || fetch(e.request)));
});
