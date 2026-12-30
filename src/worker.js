// خادم «مخزوني»: يقدّم الصفحة من public/ ويحفظ البيانات في مخزن واحد خلف كلمة مرور واحدة.
import { DurableObject } from 'cloudflare:workers';

const PATH = /^(items|transfers|notes|settings)\/[\w-]{1,80}$/;
const COOKIE = '__Host-makhzoni', YEAR = 365 * 864e5;
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const random = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const hash = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const json = (body, status = 200, headers = {}) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);

export default {
  fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return new Response('Not found', { status: 404 });
    // الطلبات التي تغيّر شيئًا أو تفتح اتصالًا حيًا تُقبل من الصفحة نفسها فقط
    if (req.method !== 'GET' || req.headers.get('Upgrade')) {
      let from = ''; try { from = new URL(req.headers.get('Origin')).host; } catch {}
      if (from !== url.host) return json({ error: 'origin' }, 403);
    }
    return env.STORE.get(env.STORE.idFromName('main')).fetch(req);
  },
};

export class Store extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v);
      CREATE TABLE IF NOT EXISTS docs(path TEXT PRIMARY KEY, body TEXT NOT NULL, rev INTEGER NOT NULL, gone INTEGER NOT NULL DEFAULT 0);
      CREATE INDEX IF NOT EXISTS docs_rev ON docs(rev);
      CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY, seen INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS tries(ip TEXT, at INTEGER NOT NULL);`);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }
  meta(k) { return this.sql.exec('SELECT v FROM meta WHERE k=?', k).toArray()[0]?.v; }
  put(k, v) { this.sql.exec('INSERT INTO meta VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', k, v); }

  async fetch(req) {
    const route = req.method + ' ' + new URL(req.url).pathname.slice(5);
    const cookie = (req.headers.get('Cookie') || '').split(/;\s*/).find(c => c.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);
    const sid = cookie && await hash(cookie);
    const seen = sid && this.sql.exec('SELECT seen FROM sessions WHERE id=?', sid).toArray()[0]?.seen;
    const auth = !!seen && Date.now() - seen < YEAR;

    if (route === 'GET state') return json({ auth, setup: !this.meta('pass') || await this.resetOpen(), code: await this.resetOpen(), salt: this.meta('salt') || '' });

    let body = {};
    if (req.method === 'POST') {
      const text = await req.text();
      if (text.length > 4e6) return json({ error: 'large' }, 413);
      try { body = JSON.parse(text || '{}'); } catch {}
      if (!isObject(body)) return json({ error: 'body' }, 400);
    }
    if (route === 'POST setup') return this.setup(req, body);
    if (route === 'POST login') return this.login(req, body);
    if (!auth) return json({ error: 'auth' }, 401);

    if (route === 'GET live') {
      if (req.headers.get('Upgrade') !== 'websocket') return json({ error: 'upgrade' }, 426);
      const [client, server] = Object.values(new WebSocketPair());
      this.ctx.acceptWebSocket(server, [sid]);
      return new Response(null, { status: 101, webSocket: client });
    }
    if (route === 'POST sync') return this.sync(body, sid);
    if (route === 'POST logout') { this.end('id=?', sid); return json({ ok: true }, 200, { 'Set-Cookie': `${COOKIE}=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0` }); }
    if (route === 'POST password') {
      if (this.blocked(req)) return json({ error: 'wait' }, 429);
      if (!await this.matches(body.old)) { this.failed(req); return json({ error: 'wrong' }, 403); }
      if (!await this.setPass(body)) return json({ error: 'key' }, 400);
      this.end('id<>?', sid); return json({ ok: true });
    }
    return json({ error: 'route' }, 404);
  }

  /* ---- الدخول: المتصفح يشتق المفتاح من كلمة المرور (PBKDF2) ولا يرسل الكلمة نفسها ---- */
  async resetOpen() { return !!this.env.RESET_CODE && this.meta('reset') !== await hash(this.env.RESET_CODE); }
  async matches(key) { return typeof key === 'string' && !!this.meta('pass') && await hash(this.meta('pepper') + key) === this.meta('pass'); }
  async setPass({ key, salt }) {
    if (!/^[0-9a-f]{64}$/.test(key) || !/^[0-9a-f]{32}$/.test(salt)) return false;
    const pepper = random(16), pass = await hash(pepper + key);
    this.ctx.storage.transactionSync(() => { this.put('pepper', pepper); this.put('salt', salt); this.put('pass', pass); });
    return true;
  }
  async setup(req, body) {
    const reset = await this.resetOpen();
    if (this.blocked(req)) return json({ error: 'wait' }, 429);
    if (reset ? body.code !== this.env.RESET_CODE : !!this.meta('pass')) { this.failed(req); return json({ error: reset ? 'code' : 'done' }, 403); }
    if (!await this.setPass(body)) return json({ error: 'key' }, 400);
    if (reset) { this.put('reset', await hash(this.env.RESET_CODE)); this.end('1=1'); }
    return this.open();
  }
  async login(req, body) {
    if (this.blocked(req)) return json({ error: 'wait' }, 429);
    if (!await this.matches(body.key)) { this.failed(req); return json({ error: 'wrong' }, 403); }
    return this.open();
  }
  async open() {
    const token = random(32), id = await hash(token), now = Date.now();
    this.sql.exec('DELETE FROM sessions WHERE seen<?', now - YEAR);
    this.sql.exec('INSERT INTO sessions VALUES(?,?)', id, now);
    return json({ ok: true }, 200, { 'Set-Cookie': `${COOKIE}=${token}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=34560000` });
  }
  end(where, ...args) {
    for (const { id } of this.sql.exec('SELECT id FROM sessions WHERE ' + where, ...args).toArray()) {
      for (const ws of this.ctx.getWebSockets(id)) try { ws.close(4001, 'auth'); } catch {}
      this.sql.exec('DELETE FROM sessions WHERE id=?', id);
    }
  }
  ip(req) { return req.headers.get('CF-Connecting-IP') || ''; }
  blocked(req) {
    this.sql.exec('DELETE FROM tries WHERE at<?', Date.now() - 9e5);
    const n = this.sql.exec('SELECT count(*) a, sum(ip=?) b FROM tries', this.ip(req)).one();
    return n.a >= 100 || n.b >= 8;
  }
  failed(req) { this.sql.exec('INSERT INTO tries VALUES(?,?)', this.ip(req), Date.now()); }

  /* ---- المزامنة: ترسل الصفحة ما لديها وتستلم كل ما تغيّر بعد آخر رقم وصلها ---- */
  sync({ since, ops }, sid) {
    ops = Array.isArray(ops) ? ops : []; since = Number.isInteger(since) ? since : 0;
    const bad = []; let rev = this.meta('rev') || 0; const before = rev;
    this.ctx.storage.transactionSync(() => {
      ops.forEach((o, i) => {
        const data = isObject(o?.data) ? JSON.stringify(o.data) : null;
        if (!PATH.test(o?.path) || !['set', 'merge', 'delete'].includes(o.op) || (o.op !== 'delete' && (!data || data.length > 1e5))) return bad.push(i);
        rev++;
        if (o.op === 'set') this.sql.exec('INSERT INTO docs VALUES(?,?,?,0) ON CONFLICT(path) DO UPDATE SET body=excluded.body, rev=excluded.rev, gone=0', o.path, data, rev);
        if (o.op === 'merge') this.sql.exec('UPDATE docs SET body=json_patch(body,?), rev=? WHERE path=? AND gone=0', data, rev, o.path);
        if (o.op === 'delete') this.sql.exec("UPDATE docs SET body='{}', rev=?, gone=1 WHERE path=? AND gone=0", rev, o.path);
      });
      if (rev !== before) this.put('rev', rev);
      this.sql.exec('UPDATE sessions SET seen=? WHERE id=? AND seen<?', Date.now(), sid, Date.now() - 864e5);
    });
    if (rev !== before) for (const ws of this.ctx.getWebSockets()) try { ws.send(String(rev)); } catch {}
    const full = !since || since > before;
    const docs = this.sql.exec(full ? 'SELECT path, body, gone FROM docs WHERE gone=0 AND rev>?' : 'SELECT path, body, gone FROM docs WHERE rev>?', full ? 0 : since).toArray().map(d => [d.path, d.gone ? null : JSON.parse(d.body)]);
    return json({ rev, full, docs, bad });
  }
  webSocketMessage() {}
  webSocketClose(ws, code) { try { ws.close(code === 1005 || code === 1006 ? 1000 : code); } catch {} }
  webSocketError() {}
}
