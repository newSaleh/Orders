// التشغيل خارج Claude: دخول بكلمة مرور، ومزامنة مع الخادم، وعمل كامل دون إنترنت.
// يوفّر الواجهة نفسها التي تستعملها الصفحة: doc().set/update/delete/onSnapshot و collection().onSnapshot
const DOCS = 'mk-docs', OUT = 'mk-o-', IN = 'mk-in';
const copy = v => v === undefined ? v : JSON.parse(JSON.stringify(v));
const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const patch = (a, b) => { a = isObject(a) ? a : {}; for (const k in b) { if (b[k] === null) delete a[k]; else a[k] = isObject(b[k]) ? patch(a[k], b[k]) : b[k]; } return a; };
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');

async function call(route, body) {
  const r = await fetch('/api/' + route, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), signal: AbortSignal.timeout(20000) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw { code: d.error || 'server', status: r.status };
  return d;
}
async function derive(password, salt) {
  const raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', iterations: 600000, salt: Uint8Array.from(salt.match(/../g), x => parseInt(x, 16)) }, raw, 256));
}
const newSalt = () => hex(crypto.getRandomValues(new Uint8Array(16)));

export const account = {
  state: () => call('state'),
  async setup(password, code) { const salt = newSalt(); await call('setup', { salt, key: await derive(password, salt), code }); },
  async login(password) { const { salt } = await call('state'); await call('login', { key: await derive(password, salt || newSalt()) }); },
  async change(old, password) { const { salt } = await call('state'), next = newSalt(); await call('password', { old: await derive(old, salt), salt: next, key: await derive(password, next) }); },
  async logout() { await call('logout', {}); forget(); location.reload(); },
};
const waiting = () => Object.keys(localStorage).filter(k => k.startsWith(OUT)).sort();
export const pending = () => waiting().length;
function forget() { for (const k of [...waiting(), DOCS, IN, 'makhzoni']) localStorage.removeItem(k); }

/* gate(): يُظهر شاشة الدخول وينتهي عند النجاح. status(state, n): حالة المزامنة. lost(): رفض الخادم تعديلًا */
export async function connect({ gate, status, lost }) {
  let docs = {}, rev = 0, fresh = false, view = {}, seq = 0;
  const listeners = new Set();
  try { const c = JSON.parse(localStorage.getItem(DOCS)); if (c?.rev) ({ docs, rev } = c); } catch {}

  const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const apply = (all, o) => { if (o.op === 'set') all[o.path] = copy(o.data); else if (o.op === 'delete') delete all[o.path]; else if (all[o.path]) all[o.path] = patch(copy(all[o.path]), o.data); };
  function refresh() {
    view = { ...docs }; for (const k of waiting()) { const o = read(k); if (o) apply(view, o); }
    listeners.forEach(f => f());
  }
  function queue(o) {
    localStorage.setItem(OUT + String(Date.now()).padStart(15, '0') + '-' + String(seq++).padStart(6, '0') + '-' + Math.random().toString(36).slice(2, 7), JSON.stringify(o));
    refresh(); sync();
  }

  let running = false, again = false, retry, wait = 2000;
  const lock = f => navigator.locks ? navigator.locks.request('mk-sync', f) : f();
  async function round() {
    const keys = waiting().slice(0, 100), ops = keys.map(read);
    const r = await call('sync', { since: rev, ops });
    if (r.full) docs = {};
    for (const [p, b] of r.docs) if (b) docs[p] = b; else delete docs[p];
    rev = r.rev; keys.forEach(k => localStorage.removeItem(k)); fresh = true;
    try { localStorage.setItem(DOCS, JSON.stringify({ rev, docs })); } catch { localStorage.removeItem(DOCS); }
    if (r.bad.length) lost(r.bad.length);
    if (r.docs.length || r.full || keys.length) refresh();
  }
  async function sync() {
    if (running) { again = true; return; }
    running = true; clearTimeout(retry); if (pending()) status('busy', pending());
    try { do { again = false; await lock(round); } while (again || pending()); wait = 2000; status('ok', 0); live(); }
    catch (e) {
      if (e?.status === 401) { localStorage.removeItem(IN); socket?.close(); await gate(); localStorage.setItem(IN, '1'); running = false; return await sync(); }
      status('off', pending()); retry = setTimeout(sync, wait); wait = Math.min(wait * 2, 60000);
    } finally { running = false; }
  }
  let socket, reopen = 3000;
  function live() {
    if (document.hidden || (socket && socket.readyState < 2)) return;
    const s = socket = new WebSocket(location.origin.replace(/^http/, 'ws') + '/api/live');
    s.onopen = () => reopen = 3000;
    s.onmessage = e => { if (e.data !== 'pong' && Number(e.data) !== rev) sync(); };
    s.onclose = () => { if (socket !== s) return; socket = null; setTimeout(() => { if (!document.hidden) sync(); }, reopen); reopen = Math.min(reopen * 2, 60000); };
  }
  addEventListener('online', () => sync());
  addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
  addEventListener('storage', e => { if (e.key?.startsWith(OUT)) { refresh(); if (e.newValue) sync(); } });
  setInterval(() => { if (!document.hidden) { try { socket?.readyState === 1 && socket.send('ping'); } catch {} sync(); } }, 60000);

  if (localStorage.getItem(IN) !== '1') { await gate(); localStorage.setItem(IN, '1'); }
  refresh(); sync(); navigator.storage?.persist?.();

  const snap = p => ({ id: p.split('/')[1], exists: p in view, data: () => copy(view[p]), metadata: { fromCache: !(fresh || rev) } });
  const listen = f => { listeners.add(f); queueMicrotask(f); return () => listeners.delete(f); };
  return {
    doc: path => ({
      set: async data => queue({ op: 'set', path, data }), update: async data => queue({ op: 'merge', path, data }), delete: async () => queue({ op: 'delete', path }),
      onSnapshot: f => listen(() => f(snap(path))),
    }),
    collection: name => ({ onSnapshot: f => listen(() => { const d = Object.keys(view).filter(p => p.startsWith(name + '/')).map(snap); f({ docs: d, size: d.length, metadata: { fromCache: !(fresh || rev) } }); }) }),
  };
}
