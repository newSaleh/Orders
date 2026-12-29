// يحفظ التطبيق كاملًا على الجهاز، فيفتح فورًا ودون إنترنت. البيانات نفسها يديرها own.js
// FILES تكتبها scripts/stamp.mjs: كل ملف وبصمته. إن وصل ملف واحد من إصدار آخر أثناء النشر رُفض الإصدار كله، وتُعاد المحاولة لاحقًا
const FILES = {"/app.css":"c2665e94a7cec418","/app.js":"819d57a7720b832a","/fonts/alexandria-arabic-500.woff2":"e13faa787bdbbf46","/fonts/alexandria-arabic-700.woff2":"68763e94048e6098","/fonts/alexandria-latin-500.woff2":"81ee3f3dee6f2824","/fonts/alexandria-latin-700.woff2":"58a795f35ea65d2d","/fonts/plex-arabic-400.woff2":"1b4244b65b40e531","/fonts/plex-arabic-500.woff2":"66dfef7fda7e5d9c","/fonts/plex-arabic-700.woff2":"2a44540776d2bd5c","/fonts/plex-latin-400.woff2":"637eacdd0dcd5583","/fonts/plex-latin-500.woff2":"9cd282e7e02316d0","/fonts/plex-latin-700.woff2":"5d0e7d15ab9cf994","/icon-180.png":"d22da215408d6e94","/icon-192.png":"a362ce72c04ecfe7","/icon-512.png":"dfb0569610bfd64c","/icon-mask.png":"8de1df0522f5c05c","/":"1a0a00204d51fcb6","/manifest.webmanifest":"d1443af9cc8b8d7e","/own.js":"41fb73e186f1a53d","/paper.js":"04282ecb9ccab71a"};
const VERSION = '3423008b9f', CACHE = 'makhzoni-' + VERSION;
const hash = async r => [...new Uint8Array(await crypto.subtle.digest('SHA-256', await r.arrayBuffer()))].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('');
addEventListener('install', e => e.waitUntil((async () => {
  const got = await Promise.all(Object.entries(FILES).map(async ([f, h]) => { const r = await fetch(new Request(f, { cache: 'no-cache' })); if (!r.ok || await hash(r.clone()) !== h) throw new Error('ملف من إصدار آخر: ' + f); return [f, r]; }));
  const c = await caches.open(CACHE); await Promise.all(got.map(([f, r]) => c.put(f, r))); await skipWaiting();
})()));
addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => clients.claim())));
addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  const key = e.request.mode === 'navigate' ? '/' : u.pathname; if (!FILES[key]) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(key)).then(r => r || fetch(e.request)));
});
