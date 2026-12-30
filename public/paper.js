// رسم ورقة A4 والتقارير. المعاينة والطباعة وملف PDF من الرسم نفسه، فالمطبوع يطابق ما تراه.
// الوحدة: نقطة (A4 = 595 × 842). كل صفحة = أوامر رسم + موضع وحجم الكتلة {x, y, k}.
const FF = '"IBM Plex Sans Arabic","Segoe UI",Tahoma,sans-serif';
const font = (size, bold) => `${bold ? 700 : 400} ${size}px ${FF}`;
const mc = document.createElement('canvas').getContext('2d');
const width = (s, size, bold) => { mc.font = font(size, bold); mc.direction = 'rtl'; return mc.measureText(s).width; };
const isAr = s => /[\u0600-\u06ff]/.test(s);
const iso = s => (isAr(s) ? '\u2067' : '\u2066') + s + '\u2069';
const clean = s => String(s ?? '').replace(/\s+/g, ' ').trim();
const nice = s => /^\d{4}-\d\d-\d\d$/.test(s || '') ? s.split('-').reverse().join('/') : '';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const txt = (s, x, y, size, bold, align = 'right', color = '#000') => c => { c.font = font(size, bold); c.textAlign = align; c.fillStyle = color; c.fillText(s, x, y); };
const box = (x, y, w, h, color) => c => { c.fillStyle = color; c.fillRect(x, y, w, h); };
const pic = (img, x, y, w, h) => c => c.drawImage(img, x, y, w, h);
/* رمز الهرم الأصلي مع حروفه. مرسوم متجهًا فيبقى حادًا في كل حجم */
export const MARK = { w: 479, h: 253.6, green: 'M271 0L479 252.5L118 252.5L128 241L455.5 241L271.3 19.5L105.5 204.5L155.5 204.5L146.5 215.5L81 215.5zM270 33L436.5 234.5L164 234.5L173.5 223.5L412 223.5L270 51.5L154.5 181.5L176 181.5L166.5 192.5L131 192.5zM271 82.5L377 215.5L253 215.5L260 204.5L353.7 204.5L271 100zM271.5 115.5L331 192L268.5 192L275 180.5L307 180.5L271.5 133zM37.5 223.2H53.3V224.7L49.2 227.9V247.9L53.3 251.5V252.9H37.5V251.5L41.8 247.9V227.9L37.5 224.7zM56.8 223.2H84.7V231.2H82.7L77.4 226.1H67.9V236.1C71 236.1 73 234 74.2 231.2H76.6V243H74.2C73 240.1 71 238.7 67.9 238.7V250.1H76.6C79.1 249.1 81.1 246.2 82.3 242.2H85.1V249.9L83.1 252.9H58.4V251.5L61.2 247.9V227.9L56.8 224.7zM117.2 223.4V233.8H113.1C112.3 228.7 108.3 225.9 104.2 225.9C99.3 225.9 97.3 231.2 97.3 237.9C97.3 244.6 100.2 248.9 105.4 248.9C109.1 248.9 111.9 246.7 113.5 243H117.6C116.4 249.5 111.1 253.6 103.8 253.6C94.5 253.6 89.2 247.1 89.2 237.9C89.2 228.3 94.9 222.2 103.8 222.2C106.6 222.2 109.1 223 111.1 224.7L113.9 223.4z', red: 'M267 81L129 241L143.5 241L267 98.5zM267 115L199 192L243 192L226 223.5L238.5 223.5L266 179.5L225.5 179.5L267 131zM173.5 223.5L191.5 200.5L232 200.5L218.5 223.5L204 223.5L209 213L197 213L189 223.5zM0.2 223.2H14.6V224.7L11.1 227.9V236.1H22.1V227.9L19.2 224.7V223.2H33.7V224.7L30 227.9V247.9L33.7 251.5V252.9H19.2V251.5L22.1 247.9V238.7H11.1V247.9L14.6 251.5V252.9H0.2V251.5L3.8 247.9V227.9L0.2 224.7z' };
const mark = (cx, y, h) => c => { const k = h / MARK.h; c.save(); c.translate(cx - MARK.w * k / 2, y); c.scale(k, k); c.fillStyle = '#149a39'; c.fill(new Path2D(MARK.green)); c.fillStyle = '#ac1f20'; c.fill(new Path2D(MARK.red)); c.restore(); };

function wrap(s, size, bold, max) {
  const out = []; let cur = '';
  for (let w of clean(s).split(' ')) {
    if (cur && width(cur + ' ' + w, size, bold) <= max) { cur += ' ' + w; continue; }
    if (cur) out.push(cur);
    while (w.length > 1 && width(w, size, bold) > max) { let n = w.length - 1; while (n > 1 && width(w.slice(0, n), size, bold) > max) n--; out.push(w.slice(0, n)); w = w.slice(n); }
    cur = w;
  }
  return out.concat(cur);
}

/* جدول من اليمين إلى اليسار. العمود: {t عنوان, f قيمة, b عريض, flex يلتف ويأخذ الفراغ} */
export function grid(cols, rows, size, w) {
  const p = size * .55, lh = size * 1.45, cells = rows.map((r, i) => cols.map(c => clean(c.f(r, i))));
  const all = i => [[cols[i].t, true], ...cells.slice(0, 400).map(r => [r[i], cols[i].b])];
  const natural = cols.map((c, i) => Math.max(...all(i).map(([s, b]) => width(s, size, b))) + 2 * p + 2);
  const least = cols.map((c, i) => !c.flex ? natural[i] : Math.min(natural[i], Math.max(size * 3.2, Math.max(...all(i).flatMap(([s, b]) => s.split(' ').map(x => Math.min(width(x, size, b), size * 9)))) + 2 * p + 2)));
  const sum = a => a.reduce((x, y) => x + y, 0), minW = sum(least); w = Math.max(w, minW);
  let W = natural;
  if (sum(natural) > w) { const give = sum(natural) - minW, need = sum(natural) - w; W = natural.map((n, i) => n - (give ? (n - least[i]) / give * need : 0)); }
  else { const extra = w - sum(natural), share = cols.map((c, i) => c.flex ? natural[i] + size * 3 : natural[i] * .35), t = sum(share); W = natural.map((n, i) => n + extra * share[i] / t); }
  const make = (vals, head) => {
    const parts = vals.map((v, i) => wrap(v, size, head || cols[i].b, W[i] - 2 * p)), h = Math.max(...parts.map(c => c.length)) * lh + size * .75;
    return { h, ops: (x, y) => {
      const o = head ? [box(x, y, w, h, '#ececec'), box(x, y - .4, w, .8, '#000')] : []; let r = x + w;
      parts.forEach((c, i) => { const y0 = y + (h - c.length * lh) / 2 + lh * .7; c.forEach((s, j) => s && o.push(txt(iso(s), r - p, y0 + j * lh, size, head || cols[i].b))); o.push(box(r - .4, y, .8, h, '#000')); r -= W[i]; });
      o.push(box(x - .4, y, .8, h, '#000'), box(x - .4, y + h - .4, w + .8, .8, '#000')); return o;
    } };
  };
  return { w, minW, head: make(cols.map(c => c.t), true), rows: cells.map(r => make(r)) };
}

/* الكلمة الأولى أو ما قبل «/» عادي، وما بعده عريض، كما في ورقتك الأصلية */
const halves = line => {
  line = line.trim(); const i = line.indexOf('/'), j = line.indexOf(' ');
  if (i >= 0) return [line.slice(0, i + 1).trim(), line.slice(i + 1).trim()];
  if (line.split(/\s+/).length > 3) return [line, ''];
  return j < 0 ? ['', line] : [line.slice(0, j), line.slice(j + 1)];
};
const joinRun = (r, b) => r.filter(x => x[1] === b).map(x => x[0]).join(' ');
const SAFE = 14; // أقل هامش تطبعه أغلب الطابعات

/* d: إعدادات الورقة. text: النص النهائي. rows: الأصناف. logo: صورة أو null. name: اسم المنشأة */
export function layPaper(d, { text, rows, date, logo, name, note }) {
  note = d.notes === false ? '' : String(note || '').trim();
  const [W, H] = d.orient === 'l' ? [842, 595] : [595, 842], M = 42, IW = W - 2 * M, AH = H - 2 * M;
  const lines0 = text.replace(/\s+$/, '').split('\n').map(halves), full = lines0.map(([a, b]) => width(a + ' ', 100) + width(b, 100, 1));
  const fit = IW / Math.max(1, ...full) * 100;
  let S = Math.min(56, fit * .76) * d.scale / 100; S = fit >= 24 ? Math.min(S, fit * .99) : 24 * Math.min(1, d.scale / 100);
  const cut = s => lines0.flatMap(([a, b]) => {
    const words = [...a.split(' ').filter(Boolean).map(t => [t, 0]), ...b.split(' ').filter(Boolean).map(t => [t, 1])], out = []; let cur = [];
    for (const t of words) { const next = [...cur, t]; if (cur.length && width(joinRun(next, 0) + ' ', s) + width(joinRun(next, 1), s, 1) > IW) { out.push(cur); cur = []; } cur.push(t); }
    out.push(cur); return out.map(r => [joinRun(r, 0), joinRun(r, 1)]);
  });
  const hide = d.hide || [];
  const cols = [{ k: 'n', t: 'م', f: (r, i) => i + 1 }, { k: 'cat', t: 'الصنف', f: r => r.cat, flex: 1 }, { k: 'type', t: 'النوع', f: r => r.type, b: 1, flex: 1 }, { k: 'qty', t: 'العدد', f: r => r.qty, b: 1 }].filter(c => !hide.includes(c.k));
  if (d.notes !== false && rows.some(r => clean(r.note))) cols.push({ k: 'note', t: 'ملاحظات', f: r => r.note, flex: 1 });
  const want = d.tw ? IW * d.tw / 100 : Math.min(IW, 640), shown = d.items && cols.length ? rows : [];
  let T = 17 * d.tscale / 100, g, lines, dh, total, N, nw, ns;
  const lh = d.logo ? 64 * (d.lscale || 100) / 100 : 0, nh = d.logo && name ? 22 : 0, top = d.logo ? lh + nh + 14 : 0;
  const measure = () => { lines = cut(S); g = shown.length ? grid(cols, shown, T, want) : null; dh = d.showDate ? Math.max(T, 13) * 2.2 : 0;
    ns = Math.max(T, 12); nw = g ? g.w : Math.min(IW, 460); N = note ? ('ملاحظات: ' + note).split('\n').flatMap(s => wrap(s, ns, 0, nw)) : [];
    total = (N.length ? 12 + N.length * ns * 1.6 : 0) + top + lines.length * S * 1.75 + dh + (g ? 12 + g.head.h + g.rows.reduce((s, r) => s + r.h, 0) : 0); };
  measure();
  while (total > AH && T > 11 && g) { T = Math.max(11, T - .5); measure(); }
  while (total > AH && S > 20) { S--; measure(); }

  // نرسم الكتلة حول محور أفقي = صفر، ثم نضعها ونكبّرها كوحدة واحدة
  const room = AH / Math.min(1, d.k / 100), pages = [[]]; let o = pages[0], y = 0, bw = 0, table = null;
  const need = h => { if (y + h > room + 1 && y > 0) { pages.push(o = []); y = 0; return true; } };
  if (d.logo) {
    let lw = lh * MARK.w / MARK.h;
    if (logo) { const r = logo.naturalWidth / logo.naturalHeight || 1; let h = lh; lw = h * r; if (lw > IW) { lw = IW; h = lw / r; } o.push(pic(logo, -lw / 2, (lh - h) / 2, lw, h)); } else o.push(mark(0, 0, lh));
    if (nh) { o.push(txt(iso(name), 0, lh + 17, 14, 1, 'center')); lw = Math.max(lw, width(name, 14, 1)); }
    bw = Math.max(bw, lw); y = top;
  }
  for (const [a, b] of lines) {
    need(S * 1.75);
    const wa = a ? width(a + (b ? ' ' : ''), S) : 0, w = wa + width(b, S, 1), base = y + S * 1.15; bw = Math.max(bw, w);
    if (a) o.push(txt(a, w / 2, base, S)); if (b) o.push(txt(b, w / 2 - wa, base, S, 1)); y += S * 1.75;
  }
  if (d.showDate) { const s = Math.max(T, 13), t = 'التاريخ: ' + nice(date); need(dh); o.push(txt(t, 0, y + s * 1.3, s, 0, 'center')); bw = Math.max(bw, width(t, s)); y += dh; }
  if (g) {
    y += 12; if (y + g.head.h + g.rows[0].h > room + 1) { pages.push(o = []); y = 0; }
    const x = -g.w / 2, head = () => { o.push(...g.head.ops(x, y)); y += g.head.h; }; bw = Math.max(bw, g.w); table = { y, h: 0 }; const first = o; head();
    for (const r of g.rows) { if (need(r.h)) head(); o.push(...r.ops(x, y)); y += r.h; if (o === first) table.h = y - table.y; }
    if (pages[0] !== first) table = null;
  }
  if (N.length) {
    y += 12; const w = Math.max(...N.map(s => width(s, ns))), edge = g ? g.w / 2 : w / 2; bw = Math.max(bw, w);
    for (const s of N) { need(ns * 1.6); o.push(txt(iso(s), edge, y + ns * 1.1, ns)); y += ns * 1.6; }
  }
  const multi = pages.length > 1, bh = multi ? room : y;
  const most = Math.min((W - 2 * SAFE) / bw, multi ? 1 : (H - 2 * SAFE) / bh), k = Math.min(d.k / 100, most), hw = bw * k / 2, hh = bh * k / 2;
  const cx = clamp((d.x ?? .5) * W, SAFE + hw, W - SAFE - hw), cy = multi ? M + hh : clamp(d.y == null ? M + Math.max(0, (AH - 2 * hh) * .42) + hh : d.y * H, SAFE + hh, H - SAFE - hh);
  const at = { x: cx, y: cy - hh, k };
  return {
    W, H, pages: pages.map(ops => ({ ops, at })), multi, k, most, // block و table: مستطيلات نسبية (0 إلى 1) لمقابض التحريك
    block: { x: (cx - hw) / W, y: (cy - hh) / H, w: 2 * hw / W, h: 2 * hh / H }, center: { x: cx / W, y: cy / H },
    table: table && { x: (cx - g.w * k / 2) / W, y: (at.y + table.y * k) / H, w: g.w * k / W, h: table.h * k / H }, tw: g && g.w / IW * 100, twMin: g && g.minW / IW * 100,
  };
}

export function layReport({ title, sub, cols, rows, sum, date, logo, name }) {
  const W = 595, H = 842, M = 36, g = grid(cols, rows, 10.5, W - 2 * M), pages = []; let o, y;
  const open = first => {
    pages.push({ ops: o = [] }); y = M;
    if (first) {
      let x = W - M;
      if (logo) { const r = logo.naturalWidth / logo.naturalHeight || 1, h = Math.min(40, 120 / r); o.push(pic(logo, x - h * r, y - 4, h * r, h)); x -= h * r + 12; }
      o.push(txt(title, x, y + 20, 21, 1), txt('تاريخ التقرير: ' + nice(date), M, y + 18, 10.5, 0, 'left')); if (name) o.push(txt(iso(name), x, y + 37, 11, 0, 'right', '#444')); y += name || logo ? 50 : 34;
      if (sub) for (const s of wrap(sub, 11, 0, W - 2 * M)) { o.push(txt(s, W - M, y + 10, 11)); y += 17; } y += 8;
    }
    o.push(...g.head.ops(M, y)); y += g.head.h;
  };
  open(true); for (const r of g.rows) { if (y + r.h > H - M - 20) open(); o.push(...r.ops(M, y)); y += r.h; }
  if (y + 30 > H - M - 20) { pages.push({ ops: o = [] }); y = M; } o.push(txt(sum, W - M, y + 22, 12, 1));
  pages.forEach((p, i) => p.ops.push(txt(`صفحة ${i + 1} من ${pages.length}`, W / 2, H - M + 8, 9.5, 0, 'center')));
  return { W, H, pages };
}

export function sheet(doc, page, k, c = document.createElement('canvas')) {
  const w = Math.round(doc.W * k), h = Math.round(doc.H * k); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.scale(k, k);
  if (page.at) { x.translate(page.at.x, page.at.y); x.scale(page.at.k, page.at.k); }
  x.direction = 'rtl'; x.textBaseline = 'alphabetic'; x.imageSmoothingQuality = 'high'; page.ops.forEach(f => f(x)); return c;
}

export function pdf(doc, k) {
  const parts = [], at = []; let size = 0; const enc = new TextEncoder();
  const put = s => { const b = typeof s === 'string' ? enc.encode(s) : s; parts.push(b); size += b.length; };
  const obj = (n, s) => { at[n] = size; put(n + ' 0 obj\n' + s + '\nendobj\n'); };
  const N = doc.pages.length; put('%PDF-1.4\n');
  obj(1, '<</Type/Catalog/Pages 2 0 R/Lang(ar)/ViewerPreferences<</PrintScaling/None>>>>');
  obj(2, `<</Type/Pages/Count ${N}/Kids[${doc.pages.map((_, i) => 3 + i * 3 + ' 0 R').join(' ')}]>>`);
  const [PW, PH] = doc.W < doc.H ? [595.28, 841.89] : [841.89, 595.28];
  doc.pages.forEach((p, i) => {
    const c = sheet(doc, p, k), bin = atob(c.toDataURL('image/jpeg', .92).split(',')[1]), jpg = Uint8Array.from(bin, x => x.charCodeAt(0)), n = 3 + i * 3, draw = `q ${PW} 0 0 ${PH} 0 0 cm /I Do Q`;
    obj(n, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${PW} ${PH}]/Resources<</XObject<</I ${n + 1} 0 R>>>>/Contents ${n + 2} 0 R>>`);
    at[n + 1] = size; put(`${n + 1} 0 obj\n<</Type/XObject/Subtype/Image/Width ${c.width}/Height ${c.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>\nstream\n`); put(jpg); put('\nendstream\nendobj\n');
    obj(n + 2, `<</Length ${draw.length}>>\nstream\n${draw}\nendstream`); c.width = c.height = 0;
  });
  const x = size, n = 3 + N * 3;
  put(`xref\n0 ${n}\n0000000000 65535 f \n` + Array.from({ length: n - 1 }, (_, i) => String(at[i + 1]).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<</Size ${n}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}
export const fontsReady = () => Promise.all([400, 700].map(w => document.fonts.load(`${w} 40px "IBM Plex Sans Arabic"`, 'مخزون 05A')));
