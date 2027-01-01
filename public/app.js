import { MARK, layPaper, layReport, sheet as drawSheet, pdf, fontsReady } from './paper.js';

/* ---------- أدوات ---------- */
const $ = id => document.getElementById(id), all = q => [...document.querySelectorAll(q)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = () => iso(new Date());
const isDate = s => /^\d{4}-\d\d-\d\d$/.test(s || '');
const nice = s => isDate(s) ? s.split('-').reverse().join('/') : '';
const localDay = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const named = (s, o) => isDate(s) ? new Intl.DateTimeFormat('ar-EG-u-nu-latn-ca-gregory', o).format(localDay(s)) : '';
const day = s => named(s, { day: 'numeric', month: 'long' }), month = s => named(s, { month: 'long', year: 'numeric' });
const int = v => { v = Math.floor(Number(String(v).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)))); return v > 0 ? Math.min(v, 99999) : 0; };
const clean = s => String(s || '').replace(/\s+/g, ' ').trim();
const norm = s => clean(s).toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
const long = (s, n = 1000) => String(s ?? '').replace(/\r/g, '').trim().slice(0, n);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const copy = v => v == null ? v : JSON.parse(JSON.stringify(v));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const count = (n, one, two, few, many) => n === 1 ? one : n === 2 ? two : n % 100 >= 3 && n % 100 <= 10 ? n + ' ' + few : n + ' ' + many;
const pieces = n => n ? count(n, 'قطعة واحدة', 'قطعتان', 'قطع', 'قطعة') : 'لا شيء';
const pieceWord = n => n % 100 >= 3 && n % 100 <= 10 ? 'قطع' : 'قطعة';
const kinds = n => count(n, 'صنف واحد', 'صنفان', 'أصناف', 'صنفًا');
const times = n => count(n, 'عملية نقل واحدة', 'عمليتا نقل', 'عمليات نقل', 'عملية نقل');
const bdi = s => `<bdi dir="${/[\u0600-\u06ff]/.test(s) ? 'rtl' : 'ltr'}">${esc(s)}</bdi>`;
const byText = (a, b) => String(a).localeCompare(String(b), 'ar', { numeric: true });
const icon = n => `<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const buzz = () => { try { navigator.vibrate?.(8); } catch {} };
/* رمز الصنف من اسمه */
const LOOK = [['ink', /حبر|احبار|تونر|ink|toner/i], ['printer', /طابع|printer|ماسح|ناسخ/i], ['screen', /شاش|لابتوب|كمبيوتر|حاسب|لوح|ماوس|كيبورد|جهاز|هاتف|جوال/i], ['plug', /كيبل|كابل|سلك|شاحن|وصل|بطاري/i], ['pen', /قلم|اقلام|قرطاسي/i], ['page', /ورق|دفتر|ملف|ظرف|كرتون/i]];
const look = cat => (LOOK.find(([, r]) => r.test(norm(cat))) || ['box'])[0];
const avatar = (cat, ok) => { const l = look(cat); return `<span class="av ${l}">${icon(l)}${ok ? `<span class="ok">${icon('check')}</span>` : ''}</span>`; };
/* الشعار مرسوم على الصفحة مباشرة، وألوانه من app.css فتتبع المظهر الفاتح والداكن */
const logo = `<svg class="logo" viewBox="0 0 ${MARK.w} ${MARK.h}" aria-hidden="true"><path class="lg" d="${MARK.green}"/><path class="lr" d="${MARK.red}"/></svg>`;

/* داخل Claude تُستعمل قاعدة بياناته، وخارجه خادم الصفحة نفسه (own.js) */
const own = !window.claude?.use && location.protocol.startsWith('http');
const touch = matchMedia('(pointer:coarse)').matches;

/* ---------- الحالة ---------- */
const TPL = 'من الإدارة / الرياض\nإلى {الجهة}\nتسلم للأستاذ / {المستلم}';
/* scale النص، tscale خط الجدول، tw عرض الجدول، k حجم المحتوى كله، x و y مركزه، lscale الشعار */
const paperDefaults = { tpl: TPL, orient: 'p', scale: 100, tscale: 100, items: true, showDate: true, k: 100, x: null, y: null, tw: null, hide: [], logo: false, lscale: 100, notes: true };
const PAPER = Object.keys(paperDefaults), paperOnly = d => Object.fromEntries(PAPER.map(k => [k, d[k] ?? paperDefaults[k]]));
let items = new Map(), moves = new Map(), notes = new Map(), prefs = { ...paperDefaults }, brand = {}, logoImg = null;
let db = null, dl = null, live = { items: false, transfers: false }, account = null;
let view = 'stock', sel = new Set(), draft = null, repKind = 'moves', shown = 150, stockCat = '', stockTab = 'in';
const KEEP = ['aCat', 'aType', 'aQty', 'aNote', 'nNew', 'aBulk', 'find', 'fText', 'fCat', 'fTo', 'fWhen', 'fFrom', 'fUntil'];
const state = () => ({ view, sel: [...sel], draft, repKind, stockCat, f: Object.fromEntries(KEEP.map(i => [i, $(i).value])) });
const remember = () => { try { localStorage.setItem('makhzoni', JSON.stringify(state())); } catch {} };

/* ---------- حسابات ---------- */
const adds = it => Object.entries(it.adds || {}).filter(([, a]) => a && a.q > 0).sort((a, b) => byText(a[1].d, b[1].d));
let gone = new Map();
const tally = () => { gone = new Map(); for (const m of moves.values()) for (const l of m.lines || []) gone.set(l.item, (gone.get(l.item) || 0) + l.qty); };
const totalIn = it => adds(it).reduce((s, [, a]) => s + a.q, 0);
const left = id => items.has(id) ? totalIn(items.get(id)) - (gone.get(id) || 0) : 0;
const isLow = (it, r) => it.min > 0 && r <= it.min;
const place = m => clean((m.kind || '') + ' ' + (m.to || ''));
const known = l => items.get(l.item) || l;
const moveList = () => [...moves].sort((a, b) => byText(b[1].date, a[1].date) || (b[1].at || 0) - (a[1].at || 0));
const outsOf = id => moveList().flatMap(([k, m]) => m.lines.filter(l => l.item === id).map(l => ({ k, q: l.qty, d: m.date, to: place(m) })));
/* كم يكفي المتبقي بمعدل آخر أربعة أشهر. يحتاج 3 عمليات نقل على الأقل */
function lasts(id) {
  const since = iso(new Date(Date.now() - 120 * 864e5)), o = outsOf(id).filter(x => x.d >= since && x.d <= today()), r = left(id); if (o.length < 3 || r <= 0) return '';
  const days = Math.max(14, (Date.now() - localDay(o[o.length - 1].d)) / 864e5), n = r / (o.reduce((s, x) => s + x.q, 0) / days);
  return 'يكفي نحو ' + (n < 14 ? count(Math.max(1, Math.round(n)), 'يوم واحد', 'يومين', 'أيام', 'يومًا') : n < 60 ? count(Math.round(n / 7), 'أسبوع', 'أسبوعين', 'أسابيع', 'أسبوعًا') : n < 365 ? count(Math.round(n / 30), 'شهر', 'شهرين', 'أشهر', 'شهرًا') : 'سنة أو أكثر') + ' بمعدل استهلاكك';
}

/* ---------- الطبقات: كل نافذة أو شاشة فرعية تُغلق بالرجوع أو بالضغط خارجها ---------- */
const layers = []; let skip = 0;
function layer(close, replace) { if (replace && layers.length) { layers.pop()(); layers.push(close); return; } layers.push(close); if (own) history.pushState({ n: layers.length }, ''); }
const pop = () => layers.pop()?.();
function back() { if (!layers.length) return; own ? history.back() : pop(); }
function closeAll() { const n = layers.length; while (layers.length) pop(); if (own && n) { skip++; history.go(-n); } }
addEventListener('popstate', () => { if (skip) return void skip--; pop(); });

const top = () => all('dialog[open]:not(.closing)').pop();
function hideSheet(d) {
  if (!d.open) return; $('toast').parentNode === d && document.body.append($('toast')); d.classList.add('closing'); d.style.transform = '';
  setTimeout(() => { d.classList.remove('closing'); d.close(); d.onleave?.(); d.onleave = null; }, 170);
}
function showSheet(id, replace) {
  const d = $(id); if (d.open && !d.classList.contains('closing')) return; if (d.open) { d.classList.remove('closing'); d.close(); }
  layer(() => hideSheet(d), replace); d.showModal(); d.querySelector('.sbody').scrollTop = 0;
}
for (const d of all('dialog')) {
  let outside = false;
  d.addEventListener('pointerdown', e => outside = e.target === d && !inside(d, e));
  d.addEventListener('click', e => { if ((outside && e.target === d && !inside(d, e)) || e.target.closest('[data-close]')) back(); });
  d.addEventListener('cancel', e => { if (e.target === d) { e.preventDefault(); back(); } });
  // السحب إلى الأسفل من رأس النافذة
  const h = d.querySelector('.shead'); if (!h) continue; let y0 = null, t0, dy;
  h.addEventListener('pointerdown', e => { if (innerWidth > 699 || e.target.closest('button')) return; y0 = e.clientY; t0 = Date.now(); dy = 0; h.setPointerCapture(e.pointerId); });
  h.addEventListener('pointermove', e => { if (y0 === null) return; dy = Math.max(0, e.clientY - y0); d.style.transform = `translateY(${dy}px)`; });
  const end = () => { if (y0 === null) return; y0 = null; if (dy > 110 || (dy > 30 && dy / (Date.now() - t0) > .5)) back(); else { d.style.transition = 'transform .2s'; d.style.transform = ''; setTimeout(() => d.style.transition = '', 200); } };
  h.addEventListener('pointerup', end); h.addEventListener('pointercancel', end);
}
function inside(d, e) { const r = d.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; }
/* رسالة تأكيد. الخروج منها بأي طريقة يعني «لا» */
function ask(title, text, yes, danger = true) {
  return new Promise(done => {
    let ok = false; $('askT').textContent = title; $('askP').textContent = text; $('askYes').textContent = yes; $('askYes').className = 'btn main big' + (danger ? ' danger' : '');
    showSheet('ask'); $('ask').onleave = () => done(ok); $('askYes').onclick = () => { ok = true; back(); };
  });
}

/* ---------- الرسائل والحفظ ---------- */
let toastT;
function toast(text, undo, label = 'تراجع') {
  const t = $('toast'), b = t.lastElementChild; (top() || document.body).append(t);
  t.firstElementChild.textContent = text; b.hidden = !undo; b.textContent = label; t.hidden = true; t.offsetWidth; t.hidden = false;
  b.onclick = () => { t.hidden = true; undo(); };
  clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, undo ? 8000 : 3500);
}
const why = e => e?.code === 'quota_exceeded' ? 'امتلأت مساحة الحفظ. احذف سجلات قديمة ثم أعد المحاولة.'
  : e?.code === 'resource_exhausted' ? 'عمليات كثيرة في وقت قصير. انتظر قليلًا ثم أعد المحاولة.' : 'لم يُحفظ. تحقق من الاتصال ثم أعد المحاولة.';
async function save(fn) {
  if (!db) { toast('لم يكتمل الاتصال بعد. انتظر لحظة ثم أعد المحاولة.'); return false; }
  try { await fn(); return true; }
  catch (e) { if (e?.code === 'unavailable') { await new Promise(r => setTimeout(r, 700)); try { await fn(); return true; } catch (e2) { e = e2; } } toast(why(e)); return false; }
}
const docOf = (c, id) => db.doc(c + '/' + id);

/* ---------- التنقل ---------- */
const scrolls = {};
function go(v) {
  if (v === 'compose' && !draft) v = 'stock';
  if (view !== v) scrolls[view] = scrollY; const moved = view !== v; view = v; document.body.dataset.view = v;
  $('vStock').hidden = v !== 'stock'; $('vCompose').hidden = v !== 'compose'; $('vReport').hidden = v !== 'report'; $('vNotes').hidden = v !== 'notes';
  all('.tabs button').forEach(b => b.dataset.go === v ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  if (v === 'compose') fillForm(); if (v === 'report') drawReport(); if (v === 'stock') drawStock(); if (v === 'notes') drawNotes();
  drawPick(); remember(); if (moved) scrollTo(0, v === 'compose' ? 0 : scrolls[v] || 0);
}
all('.tabs button').forEach(b => b.onclick = () => { if (b.dataset.go === 'settings') return openSettings(); if (b.dataset.go === 'stock' && stockTab !== 'in') setTab('in'); if (view === b.dataset.go) return scrollTo({ top: 0, behavior: 'smooth' }); closeAll(); go(b.dataset.go); });
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || top() || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || !$('gate').hidden) return;
  if (e.key === '/') { e.preventDefault(); $(view === 'report' ? 'fText' : 'find').focus(); }
  if (e.code === 'KeyN' && view === 'stock') { e.preventDefault(); openAdd(); }
  if (e.key === 'Escape' && layers.length) back();
});
document.addEventListener('click', e => {
  const s = e.target.closest('.step [data-by]'); if (s) { const i = s.parentNode.querySelector('input'); i.value = Math.max(1, int(i.value) + +s.dataset.by); i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); buzz(); }
  if (e.target.closest('[data-add]')) openAdd(); if (e.target.closest('[data-logo]')) $('logoFile').click();
});

/* ---------- المخزون ---------- */
function gauge(n, r) {
  if (n > 30) return `<span class="level"><i style="width:${clamp(r / n * 100, 0, 100)}%"></i></span>`;
  return `<span class="ticks">${Array.from({ length: n }, (_, i) => `<i${i < r ? '' : ' class="o"'}></i>`).join('')}</span>`;
}
const noteLine = s => s ? `<span class="nl">${icon('note')}<span>${esc(s)}</span></span>` : '';
const inRow = ([id, it, r]) => `<li><label><input type="checkbox" id="s-${esc(id)}" data-id="${esc(id)}"${sel.has(id) ? ' checked' : ''}>${avatar(it.cat, 1)}<span class="mid"><span class="name">${bdi(it.type)}</span> ${isLow(it, r) ? '<span class="tag">قارب النفاد</span>' : ''}${noteLine(it.note)}</span><span class="num"><b>${r}</b></span></label><button class="icon" data-item="${esc(id)}" aria-label="تفاصيل ${esc(it.type)}">${icon('dots')}</button></li>`;
/* ما نفد: آخر جهة أخذت منه، وزر لإضافة الكمية الجديدة */
const outRow = ([id, it, r]) => { const o = outsOf(id)[0]; return `<li class="out"><button class="go" data-item="${esc(id)}">${avatar(it.cat)}<span class="mid"><span class="name">${bdi(it.type)}</span><span class="sub">${r < 0 ? `نُقل أكثر من المسجل بـ${-r}` : o ? `آخر نقل ${esc(day(o.d))} إلى ${esc(o.to)}` : 'لا توجد كمية مسجلة'}</span>${noteLine(it.note)}</span></button><button class="btn soft add1" data-item="${esc(id)}" data-more aria-label="أضف كمية إلى ${esc(it.type)}">${icon('plus')}أضف</button></li>`; };
function drawStock() {
  const ready = live.items && live.transfers, q = norm($('find').value), allCats = [...new Set([...items.values()].map(i => i.cat))].sort(byText), gone0 = stockTab === 'out';
  if (ready) for (const id of [...sel]) if (left(id) <= 0) sel.delete(id);
  let sum = 0, low = 0, have = 0; const cats = new Set();
  for (const [id, it] of items) { const r = left(id); if (r > 0) { have++; sum += r; if (isLow(it, r)) low++; } if (r > 0 !== gone0) cats.add(it.cat); }
  const outN = items.size - have; if ((stockCat === '!low' && (!low || gone0)) || (stockCat && stockCat !== '!low' && ready && !cats.has(stockCat))) stockCat = '';
  $('hero').innerHTML = !items.size ? '' : `<div class="hero"><p>المتوفر الآن</p><b>${sum}</b><p class="of">${have ? `${pieceWord(sum)} في ${kinds(have)}` : 'نفد كل شيء'}</p>${low ? `<button data-low>قارب النفاد: ${kinds(low)}</button>` : ''}${logo}</div>`;
  document.body.classList.toggle('none', !items.size); $('stockTools').hidden = !items.size; $('catChips').hidden = cats.size < 2 && (gone0 || !low);
  all('#stockTab button').forEach(b => { const o = b.dataset.v === 'out'; b.textContent = (o ? 'نفد' : 'المتوفر') + ` (${o ? outN : have})`; b.setAttribute('aria-pressed', o === gone0); });
  $('catChips').innerHTML = [['', 'الكل'], ...(low && !gone0 ? [['!low', 'قارب النفاد']] : []), ...[...cats].sort(byText).map(c => [c, c])].map(([v, t]) => `<button class="chip" data-cat="${esc(v)}" aria-pressed="${stockCat === v}">${esc(t)}</button>`).join('');
  const groups = new Map(); let other = 0;
  for (const [id, it] of items) {
    const r = left(id); if (q && !norm([it.cat, it.type, it.note].join(' ')).includes(q)) continue;
    if (r > 0 === gone0) { other++; continue; }
    if (stockCat === '!low' ? !isLow(it, r) : stockCat && it.cat !== stockCat) continue;
    if (!groups.has(it.cat)) groups.set(it.cat, []); groups.get(it.cat).push([id, it, r]);
  }
  const f = document.activeElement?.id;
  $('list').innerHTML = !items.size ? (ready
    ? `<div class="card empty"><span class="emblem">${logo}</span><h2>ابدأ بأول صنف</h2><p>أضف ما لديك من أحبار وغيرها بأعدادها، ثم حدّد منها ما تنقله واطبع ورقة التسليم.</p><button class="btn main big" data-add>${icon('plus')}أضف صنفًا</button></div>` : `<p class="empty note">جارٍ فتح مخزونك…</p>`)
    : !groups.size ? `<div class="empty">${q ? `<h2>لا نتيجة</h2><p>لا يوجد هنا ما يطابق «${esc($('find').value)}».</p>` : gone0 ? '<h2>لم ينفد شيء</h2><p>عندما تنقل آخر قطعة من أي نوع، ينتقل إلى هنا تلقائيًا.</p>' : '<h2>لا يوجد شيء متوفر</h2><p>كل القطع نفدت. أضف كمية جديدة عند وصولها.</p>'}${other && (q || !gone0) ? `<button class="btn soft" data-tab="${gone0 ? 'in' : 'out'}">${gone0 ? 'اعرضه في المتوفر' : 'اعرض ما نفد'} (${other})</button>` : ''}</div>`
    : '<div class="stockcols">' + [...groups].sort((a, b) => byText(a[0], b[0])).map(([c, rows]) => `<section><div class="gh"><h2 style="font-size:inherit"><button class="gn" data-rename-cat="${esc(c)}" aria-label="عدّل اسم الصنف ${esc(c)}">${esc(c)}${icon('edit')}</button></h2><span>${gone0 ? kinds(rows.length) : pieces(rows.reduce((s, r) => s + r[2], 0))}</span></div><ul class="list items">` +
      rows.sort((a, b) => byText(a[1].type, b[1].type)).map(gone0 ? outRow : inRow).join('') + '</ul></section>').join('') + '</div>';
  if (f?.startsWith('s-')) $(f)?.focus({ preventScroll: true });
  const opts = a => [...new Set(a)].filter(Boolean).sort(byText).map(v => `<option value="${esc(v)}">`).join(''), M = [...moves.values()];
  $('people').innerHTML = opts(M.map(m => m.name)); $('places').innerHTML = opts(M.map(m => m.to)); $('cats').innerHTML = opts(allCats.length ? allCats : ['حبر']);
}
function drawPick() { const on = view === 'stock' && sel.size > 0 && items.size > 0; $('pick').hidden = !on; document.body.classList.toggle('picking', on); if (on) $('pickN').textContent = 'حدّدت ' + kinds(sel.size); }
$('list').onchange = e => { const id = e.target.dataset.id; if (!id) return; e.target.checked ? sel.add(id) : sel.delete(id); buzz(); drawPick(); remember(); };
$('list').onclick = e => { const b = e.target.closest('[data-item],[data-rename-cat]'); if (!b) { const t = e.target.closest('[data-tab]'); if (t) setTab(t.dataset.tab); return; } if (!b.dataset.item) return openCat(b.dataset.renameCat); openItem(b.dataset.item); if ('more' in b.dataset) { $('iMore').hidden = false; $('iQty').select(); } };
const setTab = v => { stockTab = v; sel.clear(); drawStock(); drawPick(); remember(); };
$('stockTab').onclick = e => { if (e.target.dataset.v && e.target.dataset.v !== stockTab) setTab(e.target.dataset.v); };
$('hero').onclick = e => { if (e.target.closest('[data-low]')) { stockCat = '!low'; stockTab = 'in'; drawStock(); remember(); } };
$('catChips').onclick = e => { const b = e.target.closest('[data-cat]'); if (b) { stockCat = b.dataset.cat; drawStock(); remember(); } };
$('find').oninput = () => { drawStock(); remember(); };
$('pickNone').onclick = () => { sel.clear(); drawStock(); drawPick(); remember(); };
$('pickGo').onclick = () => startMove([...sel]);
function startMove(ids, replace) {
  const old = draft && !draft.id ? draft : null; // نقل بدأته ولم تسجّله: نكمل من حيث توقفت
  const lines = ids.filter(id => left(id) > 0).map(id => { const i = items.get(id), was = old?.lines.find(l => l.item === id); return { item: id, cat: i.cat, type: i.type, qty: Math.min(was?.qty || 1, left(id)), ...(was?.note ? { note: was.note } : {}) }; });
  if (!lines.length) return toast('لا توجد كمية متبقية لنقلها.');
  draft = { ...paperOnly(prefs), kind: 'مستودع', to: '', name: '', note: '', date: null, ...(old || {}), id: null, lines }; openCompose(replace);
}

/* ---------- الإضافة ---------- */
let bulk = false;
function openAdd() { drawAdd(); $('aDone').innerHTML = ''; $('eAdd').hidden = true; showSheet('sAdd'); const f = bulk ? $('aBulk') : $('aCat').hidden ? $('aType') : $('aCat'); f.focus(); }
function drawAdd() {
  const cats = items.size ? [...new Set([...items.values()].map(i => i.cat))].sort(byText) : ['حبر'], cur = $('aCat').value || (items.size ? '' : 'حبر'); if (!$('aCat').value && !$('aCat').dataset.fresh) $('aCat').value = cats.includes(cur) ? cur : cats[0];
  const has = cats.includes($('aCat').value) && !$('aCat').dataset.fresh; $('aCat').hidden = has;
  $('aCats').innerHTML = cats.map(c => `<button type="button" class="chip" data-c="${esc(c)}" aria-pressed="${has && $('aCat').value === c}">${esc(c)}</button>`).join('') + `<button type="button" class="chip" data-new aria-pressed="${!has}">+ صنف آخر</button>`;
  $('one').hidden = false; $('one').children[1].hidden = $('one').children[3].hidden = bulk; $('many').hidden = !bulk; $('aNoteL').hidden = bulk;
  $('aMode').textContent = bulk ? 'أضف نوعًا واحدًا' : 'أضف عدة أنواع دفعة واحدة'; drawHits();
}
const parseBulk = () => $('aBulk').value.split('\n').map(clean).filter(Boolean).map(l => { const m = l.match(/^(.+?)(?:\s*[×=:،,]\s*|\s+)([\d٠-٩]+)$/); return m && int(m[2]) ? { type: m[1], q: int(m[2]) } : { type: l, q: 1 }; });
const sameItem = (cat, type) => [...items].find(([, i]) => norm(i.cat) === norm(cat) && norm(i.type) === norm(type));
function drawHits() {
  const q = norm($('aType').value), c = norm($('aCat').value), hits = bulk || !q ? [] : [...items.values()].filter(i => norm(i.cat) === c && norm(i.type).includes(q)).slice(0, 4), same = sameItem($('aCat').value, $('aType').value);
  $('aHits').hidden = !hits.length; $('aHits').innerHTML = hits.map(i => `<button type="button" class="chip" data-t="${esc(i.type)}">${bdi(i.type)}</button>`).join('');
  $('aGo').textContent = bulk ? 'أضف الكل' : same ? 'زِد كمية ' + same[1].type : 'أضف';
  const B = parseBulk(); $('aCount').textContent = B.length ? 'سيُضاف: ' + B.map(b => `${b.type} (${b.q})`).join('، ') : 'السطر الذي بلا عدد يُحسب قطعة واحدة.';
}
$('aCats').onclick = e => { const b = e.target.closest('button'); if (!b) return; if ('new' in b.dataset) { $('aCat').value = ''; $('aCat').dataset.fresh = 1; } else { $('aCat').value = b.dataset.c; delete $('aCat').dataset.fresh; } drawAdd(); if (!$('aCat').hidden) $('aCat').focus(); remember(); };
$('aHits').onclick = e => { const b = e.target.closest('button'); if (b) { $('aType').value = b.dataset.t; drawHits(); } };
$('aMode').onclick = () => { bulk = !bulk; drawAdd(); (bulk ? $('aBulk') : $('aType')).focus(); };
$('add').oninput = () => { $('eAdd').hidden = true; drawHits(); remember(); };
$('add').onsubmit = async e => {
  e.preventDefault(); const err = (t, f) => { $('eAdd').textContent = t; $('eAdd').hidden = false; $(f).focus(); };
  const cat = clean($('aCat').value), list = bulk ? parseBulk() : [{ type: clean($('aType').value), q: int($('aQty').value) }];
  if (!cat) return err('اكتب اسم الصنف.', 'aCat'); if (!list.length || !list[0].type) return err('اكتب النوع أولًا.', bulk ? 'aBulk' : 'aType'); if (list.some(l => !l.q)) return err('اكتب عددًا أكبر من صفر.', 'aQty');
  const undo = [], fresh = new Map(), before = [$('aType').value, $('aQty').value, $('aBulk').value], note = bulk ? '' : long($('aNote').value); $('aGo').disabled = true;
  const ok = await save(async () => {
    for (const { type, q } of list) {
      const key = norm(type), same = fresh.get(key) || sameItem(cat, type)?.[0], id = same || uid(), k = uid(), add = { [k]: { q, d: today() } }; fresh.set(key, id);
      const had = items.get(id)?.note || '', full = note && had && !had.includes(note) ? long(had + '\n' + note) : had || note;
      if (same) await docOf('items', id).update({ adds: add, ...(note ? { note: full } : {}) }); else await docOf('items', id).set({ cat, type: type.slice(0, 120), adds: add, at: Date.now(), ...(note ? { note } : {}) });
      undo.unshift(() => same ? docOf('items', id).update({ adds: { [k]: { q: 0, d: today() } }, ...(note ? { note: had } : {}) }) : docOf('items', id).delete());
    }
  });
  $('aGo').disabled = false; if (!ok) { [$('aType').value, $('aQty').value, $('aBulk').value] = before; return; }
  $('aType').value = $('aNote').value = ''; $('aQty').value = 1; $('aBulk').value = ''; delete $('aCat').dataset.fresh; buzz(); drawAdd(); remember();
  $('aDone').innerHTML = list.map(l => `<span>${bdi(l.type)} +${l.q}</span>`).join('') + $('aDone').innerHTML; $(bulk ? 'aBulk' : 'aType').focus();
  toast(list.length > 1 ? `أُضيف ${kinds(list.length)}` : `أُضيف ${list[0].type}`, () => save(async () => { for (const u of undo) await u(); $('aDone').innerHTML = ''; }));
};

/* ---------- تعديل اسم صنف كامل، أو دمجه مع صنف موجود ---------- */
let oldCat = '';
const inCat = c => [...items].filter(([, i]) => i.cat === c);
function openCat(c) { oldCat = c; $('catNew').value = c; $('eCat').hidden = true; $('catNote').textContent = `يتغير اسم «${c}» في كل قطعه (${inCat(c).length}) وفي التقارير السابقة. وإذا كتبت اسم صنف موجود فستُدمج القطع معه.`; showSheet('sCat'); $('catNew').select(); }
$('catForm').onsubmit = async e => {
  e.preventDefault(); const was = oldCat, err = t => { $('eCat').textContent = t; $('eCat').hidden = false; }; let name = clean($('catNew').value); if (!name) return err('اكتب اسم الصنف.'); if (name === was) return back();
  const same = [...items.values()].find(i => i.cat !== was && norm(i.cat) === norm(name)); if (same) name = same.cat; // «احبار» و«أحبار» صنف واحد
  const mine = inCat(was), twin = same && mine.find(([, i]) => sameItem(name, i.type) && sameItem(name, i.type)[1].cat !== was); if (twin) return err(`القطعة «${twin[1].type}» موجودة في الصنفين. غيّر اسم إحداهما أولًا.`);
  document.activeElement.blur();
  if (!await ask(same ? `دمج «${was}» مع «${name}»؟` : `تغيير «${was}» إلى «${name}»؟`, `يشمل التغيير ${mine.length === 1 ? 'قطعة واحدة' : count(mine.length, '', 'نوعين', 'أنواع', 'نوعًا')}. لا تتغير الكميات ولا سجل النقل.`, same ? 'ادمج' : 'غيّر الاسم', false)) return;
  // قطع حُذفت من المخزون وبقي سجل نقلها: اسم صنفها محفوظ في النقل نفسه
  const ids = mine.map(([k]) => k), old = [...moves].filter(([, m]) => m.lines.some(l => l.cat === was && !items.has(l.item))).map(([k, m]) => [k, copy(m.lines)]);
  if (!await save(async () => { for (const k of ids) await docOf('items', k).update({ cat: name }); for (const [k, L] of old) await docOf('transfers', k).update({ lines: L.map(l => l.cat === was && !items.has(l.item) ? { ...l, cat: name } : l) }); })) return;
  if (stockCat === was) stockCat = name; if ($('aCat').value === was) $('aCat').value = name; drawStock(); remember(); back();
  setTimeout(() => toast(same ? 'دُمج الصنفان' : `صار الاسم ${name}`, () => save(async () => { for (const k of ids) if (items.has(k)) await docOf('items', k).update({ cat: was }); for (const [k, L] of old) if (moves.has(k)) await docOf('transfers', k).update({ lines: L }); })), 220);
};

/* ---------- تفاصيل الصنف ---------- */
let itemId = null, addId = null, naming = false;
function openItem(id, replace) { if (!items.has(id)) return; itemId = id; addId = null; naming = false; drawItem(); showSheet('sItem', replace); $('sItem').onleave = () => { if (naming) saveName(); saveNote(); }; }
/* تُحفظ الملاحظة وحدها عند الخروج من الخانة أو إغلاق النافذة */
async function saveNote() { const it = items.get(itemId), e = $('iNote'); if (!it || !e) return; const note = long(e.value); if (note !== (it.note || '')) await setItem({ note }, note ? 'حُفظت الملاحظة' : 'حُذفت الملاحظة'); }
function drawItem() {
  const it = items.get(itemId); if (!it) return; const r = left(itemId), n = totalIn(it), l = lasts(itemId), open = $('itemBody').querySelector('details')?.open;
  $('sItemT').innerHTML = bdi(it.type);
  const H = [...adds(it).map(([k, a]) => ({ k, q: a.q, d: a.d, in: 1 })), ...outsOf(itemId)].sort((a, b) => byText(b.d, a.d) || (a.in || 0) - (b.in || 0));
  $('itemBody').innerHTML = `<div class="facts">${avatar(it.cat)}<div class="mid"><b>${r}</b><p class="note">متبقية من ${n}، ${esc(it.cat)}</p>${gauge(n, r)}</div>${naming ? '' : `<button class="btn" data-a="name">${icon('edit')}عدّل الاسم</button>`}</div>${naming ? `<form id="iName" autocomplete="off"><label><span class="lab">اسم القطعة</span><input id="iType" value="${esc(it.type)}" maxlength="120" enterkeyhint="done"></label><label><span class="lab">الصنف (لهذه القطعة وحدها)</span><input id="iCat" list="cats" value="${esc(it.cat)}" maxlength="60" enterkeyhint="done"></label><p class="err" id="eName" role="alert" hidden></p><div class="half"><button class="btn main">احفظ</button><button type="button" class="btn" data-a="noname">إلغاء</button></div></form>` : ''}${l ? `<p class="note">${l}</p>` : ''}
    <div class="half"><button class="btn main big" data-a="move"${r > 0 ? '' : ' disabled'}>${icon('send')}انقل</button><button class="btn soft big" data-a="more">${icon('plus')}أضف كمية</button></div>
    <form id="iMore" class="row" hidden style="justify-content:space-between"><span class="step"><button type="button" data-by="1" aria-label="زِد">+</button><input id="iQty" inputmode="numeric" value="1" aria-label="الكمية المضافة"><button type="button" data-by="-1" aria-label="أنقص">−</button></span><button class="btn main">أضفها إلى المخزون</button></form>
    <label><span class="lab">ملاحظة على القطعة (اختياري)</span><textarea id="iNote" rows="2" maxlength="1000" placeholder="مثال: واحد منها ينقصه كيبل الكهرباء">${esc(it.note || '')}</textarea></label>
    <section><h3>الحركة</h3><ul class="hist">${H.map(h => h.in ? h.k === addId
      ? `<li><span class="ed"><input id="eq" inputmode="numeric" value="${h.q}" aria-label="العدد"><input id="ed" type="date" value="${esc(h.d)}" aria-label="التاريخ"><button class="icon danger" data-a="cut" aria-label="احذف هذه الكمية">${icon('trash')}</button></span></li>`
      : `<li><button class="go" data-add-id="${esc(h.k)}"><span class="q in" dir="ltr">+${h.q}</span><span class="mid">دخل المخزون</span><span class="date">${nice(h.d)}</span>${icon('edit')}</button></li>`
      : `<li><button class="go" data-move="${esc(h.k)}"><span class="q" dir="ltr">−${h.q}</span><span class="mid">${esc(h.to)}</span><span class="date">${nice(h.d)}</span>${icon('fwd')}</button></li>`).join('')}</ul></section>
    <details${open ? ' open' : ''}><summary>نبّهني عند انخفاض الكمية</summary><div style="display:grid;gap:12px"><label><span class="lab">نبّهني عندما يبقى هذا العدد أو أقل</span><input id="iMin" inputmode="numeric" value="${it.min || ''}" placeholder="بدون تنبيه"></label><p class="note">يُحفظ التعديل تلقائيًا.</p></div></details>
    <button class="btn danger" data-a="del">${icon('trash')}احذف الصنف</button>`;
}
const setItem = async (patch, text) => { const id = itemId, old = copy(items.get(id)); if (await save(() => docOf('items', id).update(patch))) toast(text, () => save(() => docOf('items', id).set(old))); };
/* يتغير الاسم في المخزون وفي كل التقارير السابقة، لأنها تقرؤه من الصنف نفسه */
async function saveName() {
  const it = items.get(itemId), type = clean($('iType').value), cat = clean($('iCat').value), twin = sameItem(cat, type), err = t => { $('eName').textContent = t; $('eName').hidden = false; if (!$('sItem').open) toast('لم يتغير الاسم. ' + t); };
  if (!it) return; if (!type || !cat) return err('اكتب الاسم والصنف.'); if (twin && twin[0] !== itemId) return err(`يوجد «${twin[1].type}» في ${twin[1].cat}. اختر اسمًا آخر.`);
  naming = false; if (type !== it.type || cat !== it.cat) await setItem({ cat, type }, `صار الاسم ${type}`); if ($('sItem').open) drawItem();
}
$('itemBody').onsubmit = async e => { e.preventDefault(); if (e.target.id === 'iName') { document.activeElement.blur(); return saveName(); } await saveNote(); const q = int($('iQty').value); if (!q) return toast('اكتب عددًا أكبر من صفر.'); document.activeElement.blur(); buzz(); await setItem({ adds: { [uid()]: { q, d: today() } } }, `زاد المخزون ${pieces(q)}`); drawItem(); };
$('itemBody').onchange = async e => {
  const it = items.get(itemId), t = e.target; if (!it) return;
  if (t.id === 'iNote') await saveNote();
  if (t.id === 'iMin' && int(t.value) !== (it.min || 0)) await setItem({ min: int(t.value) }, int(t.value) ? 'سيظهر التنبيه عند ' + pieces(int(t.value)) : 'أُلغي التنبيه');
  if (t.id === 'eq' || t.id === 'ed') {
    const q = int($('eq').value), d = $('ed').value || today(), was = it.adds[addId], sum = totalIn(it) - was.q + q, out = gone.get(itemId) || 0;
    if (!q || sum < out) { $('eq').value = was.q; return toast(!q ? 'اكتب عددًا أكبر من صفر.' : `نُقل من هذا الصنف ${pieces(out)}، فلا يقل الوارد عن ذلك.`); }
    if (q !== was.q || d !== was.d) await setItem({ adds: { [addId]: { q, d } } }, 'حُفظ التعديل');
  }
};
$('itemBody').onclick = async e => {
  const b = e.target.closest('[data-a],[data-move],[data-add-id]'); if (!b) return; const it = items.get(itemId), id = itemId;
  if (b.dataset.move) return openMove(b.dataset.move, true);
  if (b.dataset.addId) { addId = b.dataset.addId; return drawItem(); }
  if (b.dataset.a === 'name') { await saveNote(); naming = true; drawItem(); return $('iType').select(); }
  if (b.dataset.a === 'noname') { naming = false; return drawItem(); }
  if (b.dataset.a === 'move') return startMove([id], true);
  if (b.dataset.a === 'more') { $('iMore').hidden = !$('iMore').hidden; if (!$('iMore').hidden) $('iQty').select(); }
  if (b.dataset.a === 'cut') {
    const was = it.adds[addId], k = addId, out = gone.get(id) || 0; if (totalIn(it) - was.q < out) return toast(`نُقل من هذا الصنف ${pieces(out)}، فلا يمكن حذف هذه الكمية.`);
    if (await ask('حذف هذه الكمية؟', `ستُحذف ${pieces(was.q)} دخلت بتاريخ ${nice(was.d)}، ويقل المتبقي بقدرها.`, 'احذف الكمية')) { addId = null; await setItem({ adds: { [k]: { q: 0, d: was.d } } }, 'حُذفت الكمية'); drawItem(); }
  }
  if (b.dataset.a === 'del') {
    const n = outsOf(id).length;
    if (!await ask(`حذف ${it.type}؟`, `سيختفي من المخزون ومعه ${pieces(Math.max(0, left(id)))} متبقية.` + (n ? ` يبقى سجل نقله السابق (${times(n)}) في التقرير.` : ''), 'احذف الصنف')) return;
    const old = copy(items.get(id)); if (await save(() => docOf('items', id).delete())) { back(); setTimeout(() => toast('حُذف ' + old.type, () => save(() => docOf('items', id).set(old))), 220); }
  }
};

/* ---------- تفاصيل النقل ---------- */
let moveId = null;
function openMove(id, replace) { if (!moves.has(id)) return; moveId = id; drawMove(); showSheet('sMove', replace); }
function drawMove() {
  const m = moves.get(moveId); if (!m) return; $('sMoveT').textContent = 'إلى ' + place(m);
  $('moveBody').innerHTML = `<p class="note">${esc(named(m.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}${m.name ? `<br>المستلم: ${esc(m.name)}` : ''}</p><ul class="hist">${m.lines.map(l => `<li>${avatar(known(l).cat)}<span class="mid"><span class="name">${bdi(known(l).type)}</span><br><span class="sub">${esc(known(l).cat)}</span>${noteLine(l.note)}</span><span class="q">${l.qty}</span></li>`).join('')}</ul>${m.note ? `<div class="quote">${icon('note')}<p>${esc(m.note)}</p></div>` : ''}
    <div class="half"><button class="btn main big" data-a="print">${icon(own && !touch ? 'print' : own ? 'share' : 'down')}${own ? touch ? 'شارك أو اطبع' : 'اطبع الورقة' : 'نزّل الورقة'}</button><button class="btn soft big" data-a="edit">${icon('edit')}عدّل</button></div>
    <div class="menu"><button data-a="again">${icon('again')}كرّره كنقل جديد</button><button data-a="del" class="danger">${icon('trash')}احذف هذا النقل</button></div>`;
}
const asDraft = (id, m) => ({ ...(m.paper ? paperOnly(m.paper) : paperOnly(prefs)), id, lines: copy(m.lines), kind: m.kind || '', to: m.to || '', name: m.name || '', note: m.note || '', date: m.date });
$('moveBody').onclick = async e => {
  const a = e.target.closest('[data-a]')?.dataset.a, id = moveId, m = moves.get(id); if (!a || !m) return;
  if (a === 'print') return paperOut(asDraft(id, m));
  if (a === 'edit') { draft = asDraft(id, m); return openCompose(true); }
  if (a === 'again') {
    const lines = m.lines.filter(l => left(l.item) > 0).map(({ note, ...l }) => ({ ...l, qty: Math.min(l.qty, left(l.item)) })); if (!lines.length) return toast('نفدت كل أصناف هذا النقل من المخزون.');
    draft = { ...asDraft(null, m), note: '', date: null, lines }; openCompose(true); return toast('نقل جديد بتاريخ اليوم. عدّل ما تريد ثم سجّله.');
  }
  if (a === 'del') {
    const n = m.lines.reduce((s, l) => s + l.qty, 0); if (!await ask('حذف هذا النقل؟', `سيُحذف النقل إلى ${place(m)} بتاريخ ${nice(m.date)}، وتعود ${pieces(n)} إلى المخزون.`, 'احذف النقل')) return;
    const old = copy(m); if (await save(() => docOf('transfers', id).delete())) { back(); setTimeout(() => toast('حُذف النقل وعادت الكمية', () => save(() => docOf('transfers', id).set(old))), 220); }
  }
};

/* ---------- نص الورقة: القالب يتبع الجهة والمستلم حتى بعد التعديل ---------- */
const DOTS = { to: '…………', name: '………' };
const dest = d => (d.kind ? d.kind + ' / ' : '') + (d.to || DOTS.to);
const textOf = d => d.tpl.split('{الجهة}').join(dest(d)).split('{المستلم}').join(d.name || DOTS.name);
function swap(text, value, token) {
  for (let i = text.indexOf(value); i >= 0; i = text.indexOf(value, i + 1)) { const a = text[i - 1], b = text[i + value.length]; if ((!a || /[\s/:،]/.test(a)) && (!b || /[\s/:،.]/.test(b))) return text.slice(0, i) + token + text.slice(i + value.length); }
  return text;
}
const toTpl = (text, d) => swap(swap(text, dest(d), '{الجهة}'), d.name || DOTS.name, '{المستلم}');
const layout = d => layPaper(d, { text: textOf(d), rows: d.lines.map(l => ({ cat: known(l).cat, type: known(l).type, qty: l.qty, note: l.note })), note: d.note, date: d.date || today(), logo: logoImg, name: brand.name });

/* ---------- شاشة النقل ---------- */
function openCompose(replace) { layer(() => { const v = draft?.id ? 'report' : 'stock'; if (draft?.id) draft = null; go(leaveTo || v); leaveTo = ''; }, replace); go('compose'); }
let leaveTo = '';
$('cBack').onclick = back;
const room = l => { const was = draft.id ? (moves.get(draft.id)?.lines || []).filter(x => x.item === l.item).reduce((s, x) => s + x.qty, 0) : 0; return items.has(l.item) ? Math.max(left(l.item) + was, 0) : l.qty; };
function drawLines() {
  $('lines').innerHTML = draft.lines.map((l, i) => { const k = known(l), m = room(l); return `<li>${avatar(k.cat)}<span><span class="name">${bdi(k.type)}</span><br><span class="sub">المتوفر ${m}</span></span><span class="step"><button type="button" data-by="1" aria-label="زِد">+</button><input id="q${i}" data-q="${i}" inputmode="numeric" value="${l.qty}" aria-label="عدد ${esc(k.type)}"><button type="button" data-by="-1" aria-label="أنقص">−</button></span><button type="button" class="icon" data-x="${i}" aria-label="أزل ${esc(k.type)}">${icon('x')}</button><div class="ln">${l.note != null ? `<input id="n${i}" data-note="${i}" value="${esc(l.note)}" maxlength="300" placeholder="ملاحظة على هذه القطعة" aria-label="ملاحظة على ${esc(k.type)}">` : `<button type="button" data-addnote="${i}">${icon('note')}أضف ملاحظة</button>`}${items.get(l.item)?.note && !l.note ? `<button type="button" data-use="${i}"><span>انسخ ملاحظتها: ${esc(items.get(l.item).note)}</span></button>` : ''}</div></li>`; }).join('');
  notesUI();
}
const notesUI = () => { $('cNotesL').hidden = !draft.note && !draft.lines.some(l => l.note); $('cNotes').checked = draft.notes; };
function drawRecent() {
  const seen = new Map(); for (const [, m] of moveList()) if (m.to && !seen.has(place(m))) seen.set(place(m), m); $('recent').hidden = !seen.size;
  $('recent').innerHTML = [...seen].slice(0, 7).map(([t, m]) => `<button type="button" class="chip" aria-pressed="${place(draft) === t}" data-kind="${esc(m.kind)}" data-to="${esc(m.to)}" data-name="${esc(m.name)}">${esc(t)}</button>`).join('');
}
function fillForm() {
  const d = draft, ed = !!d.id, out = own ? touch ? 'وشارك الورقة' : 'واطبع الورقة' : 'ونزّل الورقة';
  $('composeTitle').textContent = ed ? 'تعديل نقل سابق' : 'نقل من المخزون'; $('bBoth').textContent = (ed ? 'احفظ ' : 'سجّل ') + out; $('bSave').textContent = ed ? 'احفظ فقط' : 'سجّل فقط';
  $('bPaper').innerHTML = own && touch ? icon('share') + 'شارك الورقة أو اطبعها دون تسجيل' : own ? icon('print') + 'اطبع دون تسجيل' : icon('down') + 'نزّل الورقة دون تسجيل'; $('bPdf').hidden = !own || touch;
  $('cKind').value = d.kind; $('cTo').value = d.to; $('cName').value = d.name; $('cDate').value = d.date || today(); $('cNote').value = d.note || ''; $('cText').value = textOf(d); $('eTo').hidden = $('eLines').hidden = true;
  drawLines(); drawRecent(); paperUI();
}
const fields = () => { draft.kind = $('cKind').value; draft.to = clean($('cTo').value); draft.name = clean($('cName').value); $('cText').value = textOf(draft); $('eTo').hidden = true; drawRecent(); paperUI(); };
$('cKind').onchange = $('cName').oninput = $('cTo').oninput = fields;
$('cTo').onchange = () => { const m = moveList().find(([, m]) => norm(m.to) === norm($('cTo').value)); if (m && !$('cName').value && m[1].name) { $('cName').value = m[1].name; fields(); } };
$('recent').onclick = e => { const b = e.target.closest('button'); if (!b) return; $('cKind').value = b.dataset.kind; $('cTo').value = b.dataset.to; $('cName').value = b.dataset.name; buzz(); fields(); };
$('cDate').onchange = e => { draft.date = e.target.value || null; if (!draft.date) e.target.value = today(); paperUI(); };
const setQty = (i, v) => { const l = draft.lines[i]; l.qty = clamp(v || 1, 1, Math.max(1, room(l))); $('eLines').hidden = true; };
$('cNote').oninput = e => { draft.note = e.target.value; notesUI(); paperUI(); };
$('cNotes').onchange = e => { draft.notes = e.target.checked; paperUI(); };
$('lines').addEventListener('click', e => { const b = e.target.closest('[data-addnote],[data-use]'); if (!b) return; const i = b.dataset.addnote ?? b.dataset.use, l = draft.lines[i]; l.note = b.dataset.use ? clean(items.get(l.item)?.note).slice(0, 300) : ''; drawLines(); paperUI(); $('n' + i).focus(); });
$('lines').onclick = e => { const b = e.target.closest('[data-x]'); if (!b) return; const [l] = draft.lines.splice(b.dataset.x, 1); sel.delete(l.item); drawLines(); paperUI(); };
$('lines').oninput = e => { const j = e.target.dataset.note; if (j) { draft.lines[j].note = e.target.value; notesUI(); return paperUI(); } const i = e.target.dataset.q; if (i && int(e.target.value)) { setQty(i, int(e.target.value)); paperUI(); } };
$('lines').onchange = e => { const i = e.target.dataset.q; if (!i) return; const want = int(e.target.value); setQty(i, want); e.target.value = draft.lines[i].qty; if (want > draft.lines[i].qty) { $('eLines').textContent = `المتوفر من ${known(draft.lines[i]).type}: ${draft.lines[i].qty} فقط.`; $('eLines').hidden = false; } paperUI(); };
$('form').onkeydown = e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); e.target.blur(); } };

async function setPrefs(p) {
  const next = { ...prefs, ...p }; if (JSON.stringify(next) === JSON.stringify(prefs)) return true;
  const old = prefs; prefs = next; const ok = await save(() => docOf('settings', 'paper').set(next)); if (!ok) prefs = old; return ok;
}
function check() {
  const bad = (id, t, f) => { $(id).textContent = t; $(id).hidden = false; $(id).scrollIntoView({ block: 'center', behavior: 'smooth' }); $(f)?.focus({ preventScroll: true }); return false; };
  if (!draft.lines.length) return bad('eLines', 'لا توجد أصناف. ارجع إلى المخزون وحدّد ما تريد نقله.');
  const over = draft.lines.find(l => l.qty > room(l)); if (over) return bad('eLines', `المتوفر من ${known(over).type} هو ${room(over)} فقط.`);
  if (!draft.to) return bad('eTo', 'اكتب اسم الجهة لتسجيل النقل.', 'cTo');
  return true;
}
let busy = false;
async function record() {
  if (busy) return; busy = true;
  const d = draft, id = d.id || (d.newId ||= uid()), old = d.id ? copy(moves.get(id)) : null;
  const body = { lines: d.lines.map(l => ({ item: l.item, cat: known(l).cat, type: known(l).type, qty: l.qty, ...(clean(l.note) ? { note: clean(l.note) } : {}) })), kind: d.kind, to: d.to, name: d.name, ...(long(d.note) ? { note: long(d.note) } : {}), date: d.date || today(), at: old?.at || Date.now(), paper: paperOnly(d) };
  const ok = await save(() => docOf('transfers', id).set(body)); busy = false; if (!ok) return;
  if (!d.id) { const { tpl, ...look } = paperOnly(d); setPrefs(look); }
  if (draft === d) { leaveTo = d.id ? 'report' : 'stock'; draft = null; sel.clear(); if (view === 'compose') closeAll(); else remember(); } buzz();
  toast(d.id ? 'حُفظ التعديل' : `سُجّل النقل إلى ${place(body)}`, () => save(() => old ? docOf('transfers', id).set(old) : docOf('transfers', id).delete()));
}
const paperName = d => 'ورقة ' + (place(d) || 'تسليم') + ' ' + (d.date || today()) + '.pdf';
const paperFile = d => give(paperName(d), () => pdf(layout(d), 300 / 72));
const paperOut = d => own ? print(paperName(d), layout(d), 300 / 72) : paperFile(d);
$('form').onsubmit = e => { e.preventDefault(); if (!check() || busy) return; const d = { ...draft }; if (own) { record(); paperOut(d); } else { paperOut(d); record(); } };
$('bSave').onclick = () => check() && record();
$('bPaper').onclick = () => paperOut(draft); $('bPdf').onclick = () => paperFile(draft);

/* ---------- تصميم الورقة: سحب وتكبير وتعديل عرض الجدول ---------- */
let frame = 0, L = null, tab = 'all';
const small = matchMedia('(max-width:899px)');
function paperUI() { if (!draft) return; cancelAnimationFrame(frame); frame = requestAnimationFrame(drawPaper); remember(); }
function drawPaper() {
  if (view !== 'compose' || !draft) return; const d = draft; L = layout(d); const dpr = Math.min(3, devicePixelRatio || 1);
  if ($('thumbCard').offsetParent) drawSheet(L, L.pages[0], 118 / L.H * dpr, $('thumb'));
  const S = $('stage'); if (S.offsetParent || document.body.classList.contains('editing')) {
    const cs = getComputedStyle(S), w = S.clientWidth - parseFloat(cs.paddingLeft) * 2, h = S.clientHeight - parseFloat(cs.paddingTop) * 2, k = Math.min(w / L.W, h / L.H);
    if (k > 0) { $('paper').style.width = L.W * k + 'px'; $('paper').style.height = L.H * k + 'px'; drawSheet(L, L.pages[0], k * dpr, $('page')); }
    const at = (e, x, y) => { e.style.left = x * 100 + '%'; e.style.top = y * 100 + '%'; }, b = L.block, t = L.table;
    at($('blk'), b.x, b.y); $('blk').style.width = b.w * 100 + '%'; $('blk').style.height = b.h * 100 + '%';
    for (const e of all('#paper .h')) { const n = e.dataset.h, side = n.length === 1; e.hidden = side && !t; if (side) t && at(e, n === 'l' ? t.x : t.x + t.w, t.y + t.h / 2); else at(e, n[1] === 'w' ? b.x : b.x + b.w, n[0] === 'n' ? b.y : b.y + b.h); }
  }
  $('pagesN').hidden = !L.multi; $('pagesN').textContent = `صفحة 1 من ${L.pages.length}`;
  const rg = (id, v, min, max) => { const e = $(id); if (min != null) e.min = min; if (max != null) e.max = max; e.value = v; $(id + 'O').textContent = Math.round(v) + '%'; };
  rg('rK', L.k * 100, 30, Math.max(31, Math.floor(L.most * 100))); rg('rS', d.scale); rg('rT', d.tscale); rg('rL', d.lscale); if (L.tw) rg('rW', L.tw, Math.ceil(L.twMin)); $('rW').disabled = !L.tw;
  all('#orient button').forEach(b => b.setAttribute('aria-pressed', b.dataset.o === d.orient)); all('#colChips button').forEach(b => b.setAttribute('aria-pressed', !d.hide.includes(b.dataset.col)));
  $('cItems').checked = d.items; $('cShowDate').checked = d.showDate; $('cLogo').checked = d.logo; $('cNotes').checked = d.notes;
  $('eHint').textContent = L.multi ? 'الأصناف كثيرة وامتدت إلى أكثر من صفحة. صغّر المحتوى ليجتمع في صفحة واحدة.' : touch ? 'اسحب المحتوى بإصبعك لتحريكه، وكبّره بإصبعين أو من الزوايا. المقبضان الأصفران لعرض الجدول.' : 'اسحب المحتوى لتحريكه، والزوايا لتكبيره. المقبضان الأصفران لعرض الجدول.';
  $('logoNote').textContent = logoImg ? 'يُطبع الشعار أعلى الورقة' + (brand.name ? ' وتحته اسم المنشأة.' : '.') : 'يُطبع رمز الهرم. ويمكنك رفع شعار آخر مكانه.';
  all('#eTabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === tab)); all('[data-p]').forEach(p => p.hidden = p.dataset.p !== tab);
}
new ResizeObserver(() => paperUI()).observe($('stage')); small.addEventListener('change', () => { if (document.body.classList.contains('editing')) back(); paperUI(); });
const openEditor = () => { document.body.classList.add('editing'); layer(() => { document.body.classList.remove('editing'); paperUI(); }); paperUI(); };
$('thumbCard').onclick = openEditor; $('eDone').onclick = back;
$('eTabs').onclick = e => { if (e.target.dataset.t) { tab = e.target.dataset.t; paperUI(); } };
$('editor').addEventListener('input', e => { const k = { rK: 'k', rS: 'scale', rT: 'tscale', rW: 'tw', rL: 'lscale' }[e.target.id]; if (k) { draft[k] = +e.target.value; if (k === 'lscale') draft.logo = true; paperUI(); } });
$('cText').oninput = e => { draft.tpl = toTpl(e.target.value, draft); paperUI(); };
$('tplReset').onclick = () => { draft.tpl = prefs.tpl; $('cText').value = textOf(draft); paperUI(); };
$('tplSave').onclick = async () => { const tpl = draft.tpl, old = prefs.tpl; if (await setPrefs({ tpl })) toast('صار هذا نص كل ورقة جديدة', () => setPrefs({ tpl: old })); };
for (const [id, k] of [['cItems', 'items'], ['cShowDate', 'showDate'], ['cLogo', 'logo']]) $(id).onchange = e => { draft[k] = e.target.checked; paperUI(); };
$('orient').onclick = e => { if (e.target.dataset.o) { draft.orient = e.target.dataset.o; paperUI(); } };
$('pad').onclick = e => { const p = e.target.dataset.pos; if (p) { [draft.x, draft.y] = p.split(',').map(Number); buzz(); paperUI(); } };
$('colChips').onclick = e => { const c = e.target.dataset.col; if (!c) return; const h = new Set(draft.hide); h.has(c) ? h.delete(c) : h.add(c); if (h.size === 4) return toast('أبقِ عمودًا واحدًا على الأقل، أو أخفِ الجدول.'); draft.hide = [...h]; paperUI(); };
all('[data-reset]').forEach(b => b.onclick = () => { const old = paperOnly(draft), d = draft; Object.assign(draft, paperDefaults, { tpl: draft.tpl, logo: draft.logo }); paperUI(); toast('عاد التصميم إلى الأصل', () => { Object.assign(d, old); paperUI(); }); });
{
  const P = $('paper'), pts = new Map(); let g = null;
  const begin = mode => { const r = P.getBoundingClientRect(), c = L.center, p = [...pts.values()]; g = { mode, r, c, k: L.k, tw: L.tw, t: L.table, p: p.map(q => ({ ...q })), mid: mid(p), gap: gap(p) }; };
  const mid = p => ({ x: p.reduce((s, q) => s + q.x, 0) / p.length, y: p.reduce((s, q) => s + q.y, 0) / p.length }), gap = p => p.length < 2 ? 0 : Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
  const snap = v => Math.abs(v - .5) < .015 ? .5 : v;
  P.addEventListener('pointerdown', e => { if (!L || !draft) return; e.preventDefault(); P.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); const h = e.target.dataset?.h; begin(pts.size > 1 ? 'pinch' : h ? h.length === 1 ? 'table' : 'scale' : 'drag'); $('blk').focus({ preventScroll: true }); });
  P.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId) || !g) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); const p = [...pts.values()], m = mid(p), { r } = g, cx = r.left + g.c.x * r.width, cy = r.top + g.c.y * r.height;
    if (g.mode === 'table') { const c = r.left + (g.t.x + g.t.w / 2) * r.width, d0 = Math.abs(g.p[0].x - c), d1 = Math.abs(m.x - c); draft.tw = clamp(Math.round(g.tw * (d1 / Math.max(8, d0))), 10, 100); }
    else if (g.mode === 'scale') { draft.k = clamp(Math.round(g.k * 100 * Math.hypot(m.x - cx, m.y - cy) / Math.max(12, Math.hypot(g.p[0].x - cx, g.p[0].y - cy))), 30, 300); draft.x = g.c.x; draft.y = g.c.y; }
    else {
      if (g.mode === 'pinch' && p.length > 1) draft.k = clamp(Math.round(g.k * 100 * gap(p) / Math.max(20, g.gap)), 30, 300);
      if (g.mode === 'drag' && Math.hypot(m.x - g.mid.x, m.y - g.mid.y) < 4 && !g.moved) return; g.moved = true;
      draft.x = snap(clamp(g.c.x + (m.x - g.mid.x) / r.width, 0, 1)); draft.y = snap(clamp(g.c.y + (m.y - g.mid.y) / r.height, 0, 1)); $('gv').hidden = draft.x !== .5; $('gh').hidden = draft.y !== .5;
    }
    paperUI();
  });
  const end = e => { pts.delete(e.pointerId); $('gv').hidden = $('gh').hidden = true; if (!draft || !L) return void (g = null); if (draft.k / 100 > L.most) draft.k = Math.floor(L.most * 100); if (draft.tw && L.twMin) draft.tw = clamp(draft.tw, Math.min(100, Math.ceil(L.twMin)), 100); if (pts.size) { L = layout(draft); begin('drag'); } else { g = null; paperUI(); } };
  P.addEventListener('pointerup', end); P.addEventListener('pointercancel', end);
  $('blk').onkeydown = e => { const m = { ArrowLeft: [-.01, 0], ArrowRight: [.01, 0], ArrowUp: [0, -.01], ArrowDown: [0, .01] }[e.key]; if (m) { e.preventDefault(); draft.x = clamp(L.center.x + m[0], 0, 1); draft.y = clamp(L.center.y + m[1], 0, 1); } else if (e.key === '+' || e.key === '=' || e.key === '-') draft.k = clamp(Math.round(L.k * 100) + (e.key === '-' ? -3 : 3), 30, 300); else return; paperUI(); };
}

/* ---------- التقرير ---------- */
function span() {
  const w = $('fWhen').value, n = new Date(), y = n.getFullYear(), m = n.getMonth();
  return w === 'month' ? [iso(new Date(y, m, 1)), iso(new Date(y, m + 1, 0))] : w === 'last' ? [iso(new Date(y, m - 1, 1)), iso(new Date(y, m, 0))] : w === 'year' ? [y + '-01-01', y + '-12-31'] : w === 'custom' ? [$('fFrom').value, $('fUntil').value] : ['', ''];
}
function report(kind = repKind) {
  const q = norm($('fText').value), c = $('fCat').value, t = $('fTo').value, [a, b] = span(), hit = s => !q || norm(s).includes(q);
  if (kind === 'places') {
    const by = new Map(); for (const m of report('moves')) { const p = by.get(m.to) || { to: m.to, qty: 0, last: '', kinds: new Map() }; p.qty += m.qty; if (m.date > p.last) p.last = m.date; p.kinds.set(m.type, (p.kinds.get(m.type) || 0) + m.qty); by.set(m.to, p); }
    return [...by.values()].sort((x, y) => y.qty - x.qty || byText(x.to, y.to)).map(p => ({ ...p, what: [...p.kinds].sort((x, y) => y[1] - x[1]) }));
  }
  if (kind === 'stock') return [...items].map(([id, i]) => ({ id, cat: i.cat, type: i.type, in: totalIn(i), out: gone.get(id) || 0, left: left(id), note: i.note })).filter(r => (!c || r.cat === c) && hit([r.cat, r.type, r.note].join(' '))).sort((x, y) => byText(x.cat, y.cat) || byText(x.type, y.type));
  return moveList().filter(([, m]) => (!t || place(m) === t) && (!a || m.date >= a) && (!b || m.date <= b)).flatMap(([id, m]) => m.lines.map(l => ({ id, cat: known(l).cat, type: known(l).type, qty: l.qty, to: place(m), name: m.name, date: m.date, note: [l.note, m.note].map(clean).filter(Boolean).join('، '), ln: l.note, mn: m.note }))).filter(r => (!c || r.cat === c) && hit([r.cat, r.type, r.to, r.name, r.note].join(' ')));
}
function options(id, list, any) { const s = $(id), v = s.value || s.dataset.want || ''; s.innerHTML = `<option value="">${any}</option>` + [...new Set(list)].filter(Boolean).sort(byText).map(x => `<option value="${esc(x)}">${esc(x)}</option>`).join(''); s.value = v; if (s.selectedIndex < 0) s.value = ''; else delete s.dataset.want; }
const total = (R, k) => R.reduce((s, r) => s + r[k], 0);
const sumText = R => repKind === 'stock' ? `المجموع: دخل ${total(R, 'in')}، نُقل ${total(R, 'out')}، المتوفر ${total(R, 'left')}` : `المجموع: ${pieces(total(R, 'qty'))}`;
function drawReport() {
  options('fCat', [...[...items.values()].map(i => i.cat), ...[...moves.values()].flatMap(m => m.lines.map(l => known(l).cat))], 'كل الأصناف'); options('fTo', [...moves.values()].map(place), 'كل الجهات');
  const mv = repKind !== 'stock', R = report(), few = R.slice(0, shown); all('select.chip').forEach(s => s.classList.toggle('on', !!s.value));
  all('#repKind button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === repKind)); all('[data-m]').forEach(e => e.hidden = !mv); all('[data-c]').forEach(e => e.hidden = !mv || $('fWhen').value !== 'custom');
  $('fClear').hidden = !['fText', 'fCat', 'fTo', 'fWhen'].some(i => $(i).value); $('repPrint').disabled = $('repPdf').disabled = $('repCsv').disabled = !R.length;
  let h = '';
  if (!R.length) h = `<div class="empty"><h2>${(mv ? moves : items).size ? 'لا نتيجة' : 'لا يوجد شيء بعد'}</h2><p>${mv ? moves.size ? 'لا يوجد نقل يطابق هذه التصفية.' : 'حدّد أصنافًا من المخزون ثم اضغط «انقل»، وسيظهر النقل هنا.' : items.size ? 'لا يوجد صنف يطابق هذه التصفية.' : 'أضف أول صنف من صفحة المخزون.'}</p></div>`;
  else if (repKind === 'moves') {
    const months = new Map(); for (const r of few) { const k = r.date.slice(0, 7), g = months.get(k) || months.set(k, new Map()).get(k); (g.get(r.id) || g.set(r.id, []).get(r.id)).push(r); }
    h = [...months].map(([k, g]) => { const n = R.filter(r => r.date.startsWith(k)); return `<div class="gh"><h2 style="font-size:inherit">${esc(month(k + '-01'))}</h2><span>${pieces(total(n, 'qty'))}</span></div><ul class="list">` + [...g].map(([id, rows]) => `<li><button class="go" data-open="${esc(id)}">${avatar(rows[0].cat)}<span class="mid"><span class="name">${esc(rows[0].to)}</span><br><span class="sub">${rows.map(r => bdi(r.type) + (rows.length > 1 ? ` (${r.qty})` : '')).join('، ')}${rows[0].name ? `، ${esc(rows[0].name)}` : ''}</span>${noteLine([...rows.map(r => r.ln), rows[0].mn].map(clean).filter(Boolean).join('، '))}</span><span class="num"><span class="qty">${total(rows, 'qty')}</span><br><span class="date">${esc(day(rows[0].date))}</span></span></button></li>`).join('') + '</ul>'; }).join('');
  } else if (repKind === 'places') h = `<ul class="list" style="margin-top:18px">${few.map(r => `<li><button class="go" data-place="${esc(r.to)}"><span class="mid"><span class="name">${esc(r.to)}</span><span class="barline" style="display:block;width:${r.qty / R[0].qty * 100}%"></span><span class="sub">${r.what.map(([t, n]) => `${bdi(t)} (${n})`).join('، ')}<br>آخر نقل ${esc(day(r.last))}</span></span><span class="qty">${r.qty}</span></button><button class="icon" data-rename="${esc(r.to)}" aria-label="أعد تسمية ${esc(r.to)}">${icon('edit')}</button></li>`).join('')}</ul>`;
  else h = `<ul class="list" style="margin-top:18px">${few.map(r => `<li><button class="go" data-item="${esc(r.id)}">${avatar(r.cat)}<span class="mid"><span class="name">${bdi(r.type)}</span><br><span class="sub">${esc(r.cat)}، دخل ${r.in}، نُقل ${r.out}</span>${noteLine(r.note)}</span><span class="qty">${r.left}</span></button></li>`).join('')}</ul>`;
  $('table').innerHTML = h + (R.length ? `<p class="sum">${sumText(R)}</p>` : '') + (R.length > few.length ? `<button id="more" class="btn wide">اعرض المزيد (${R.length - few.length})</button>` : '');
}
$('repKind').onclick = e => { if (e.target.dataset.k) { repKind = e.target.dataset.k; shown = 150; drawReport(); remember(); } };
$('table').onclick = e => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset; if (d.open) openMove(d.open); else if (d.item) openItem(d.item); else if (d.rename) openPlace(d.rename); else if (d.place) { $('fTo').value = d.place; repKind = 'moves'; drawReport(); remember(); scrollTo(0, 0); } else if (b.id === 'more') { shown += 300; drawReport(); } };
['fText', 'fCat', 'fTo', 'fWhen', 'fFrom', 'fUntil'].forEach(i => $(i).oninput = () => { shown = 150; drawReport(); remember(); });
$('fClear').onclick = () => { for (const i of ['fText', 'fCat', 'fTo', 'fWhen']) $(i).value = ''; drawReport(); remember(); };
const N = { t: 'م', f: (r, i) => i + 1 };
const repCols = R => [...baseCols(), ...(repKind !== 'places' && R.some(r => clean(r.note)) ? [{ t: 'ملاحظات', f: r => r.note, flex: 1 }] : [])];
const baseCols = () => repKind === 'places' ? [N, { t: 'الجهة', f: r => r.to, b: 1, flex: 1 }, { t: 'العدد', f: r => r.qty, b: 1 }, { t: 'الأصناف', f: r => r.what.map(([t, n]) => t + ' (' + n + ')').join('، '), flex: 1 }, { t: 'آخر نقل', f: r => nice(r.last) }]
  : repKind === 'stock' ? [N, { t: 'الصنف', f: r => r.cat, flex: 1 }, { t: 'النوع', f: r => r.type, b: 1, flex: 1 }, { t: 'دخل', f: r => r.in }, { t: 'نُقل', f: r => r.out }, { t: 'المتوفر', f: r => r.left, b: 1 }]
  : [N, { t: 'الصنف', f: r => r.cat, flex: 1 }, { t: 'النوع', f: r => r.type, b: 1, flex: 1 }, { t: 'العدد', f: r => r.qty, b: 1 }, { t: 'الجهة', f: r => r.to, flex: 1 }, { t: 'المستلم', f: r => r.name, flex: 1 }, { t: 'التاريخ', f: r => nice(r.date) }];
const repTitle = () => repKind === 'places' ? 'تقرير النقل حسب الجهة' : repKind === 'stock' ? 'تقرير المخزون المتوفر' : 'تقرير الأصناف المنقولة', repName = x => repTitle() + ' ' + today() + x;
function repDoc() {
  const mv = repKind !== 'stock', [a, b] = mv ? span() : [], bits = [];
  if (a) bits.push('من ' + nice(a)); if (b) bits.push('إلى ' + nice(b)); if (mv && $('fTo').value) bits.push('الجهة: ' + $('fTo').value); if ($('fCat').value) bits.push('الصنف: ' + $('fCat').value); if (clean($('fText').value)) bits.push('بحث: ' + clean($('fText').value));
  const R = report(); return layReport({ title: repTitle(), sub: bits.join('، '), cols: repCols(R), rows: R, sum: sumText(R), date: today(), logo: logoImg, name: brand.name });
}
$('repPdf').onclick = () => give(repName('.pdf'), () => pdf(repDoc(), 200 / 72)); $('repPrint').onclick = () => print(repName('.pdf'), repDoc(), 200 / 72);
$('repCsv').onclick = () => give(repName('.csv'), () => { const R = report(), C = repCols(R), cell = v => { v = String(v ?? ''); if (/^[=+\-@]/.test(v) && isNaN(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }; return '\ufeff' + [C.map(c => cell(c.t)), ...R.map((r, i) => C.map(c => cell(c.f(r, i))))].map(r => r.join(',')).join('\r\n'); });
$('repPrint').innerHTML = icon(touch ? 'share' : 'print') + (touch ? 'شارك أو اطبع' : 'اطبع'); $('repPrint').hidden = !own; $('repPdf').hidden = own && touch;

/* إعادة تسمية جهة، أو دمجها مع أخرى إذا كان الاسم الجديد موجودًا */
let oldPlace = '';
function openPlace(p) { oldPlace = p; $('placeNew').value = p; $('placeNote').textContent = `تتغير «${p}» في كل عملياتها السابقة. وإذا كتبت اسم جهة موجودة فستُدمج معها.`; showSheet('sPlace'); }
$('placeForm').onsubmit = async e => {
  e.preventDefault(); const name = clean($('placeNew').value), hit = [...moves].filter(([, m]) => place(m) === oldPlace).map(([k, m]) => [k, copy(m)]), was = oldPlace; if (!name || name === was) return back();
  const merge = [...moves.values()].some(m => place(m) === name);
  if (!await ask(merge ? `دمج «${was}» مع «${name}»؟` : `تغيير الاسم إلى «${name}»؟`, `يشمل التغيير ${times(hit.length)}.`, merge ? 'ادمج' : 'غيّر الاسم', false)) return;
  if (await save(async () => { for (const [k] of hit) await docOf('transfers', k).update({ kind: '', to: name }); })) { back(); setTimeout(() => toast(merge ? 'دُمجت الجهتان' : 'تغيّر الاسم', () => save(async () => { for (const [k, m] of hit) await docOf('transfers', k).set(m); })), 220); }
};

/* ---------- الملاحظات العامة ---------- */
const noteCount = n => count(n, 'ملاحظة واحدة', 'ملاحظتان', 'ملاحظات', 'ملاحظة');
let noteId = null;
function drawNotes() {
  const G = [...notes].sort((a, b) => !!b[1].pin - !!a[1].pin || (b[1].at || 0) - (a[1].at || 0)), P = [...items].filter(([, i]) => i.note).sort((a, b) => byText(a[1].type, b[1].type));
  $('nAdd').hidden = !$('nNew').value.trim();
  $('notes').innerHTML = (G.length ? `<div class="notes">${G.map(([id, n]) => `<button class="card" data-nid="${esc(id)}">${n.pin ? `<span class="tag">${icon('pin')}مثبتة</span>` : ''}<p>${esc(n.text)}</p><span class="date">${n.at ? esc(day(iso(new Date(n.at)))) : ''}</span></button>`).join('')}</div>` : P.length ? '' : `<div class="empty"><h2>لا توجد ملاحظات بعد</h2><p>اكتب هنا أي شيء تريد تذكره. وملاحظات القطع تكتبها من تفاصيل القطعة، وتظهر هنا أيضًا.</p></div>`)
    + (P.length ? `<div class="gh"><h2 style="font-size:inherit">ملاحظات القطع</h2><span>${noteCount(P.length)}</span></div><ul class="list">${P.map(([id, i]) => `<li><button class="go" data-item="${esc(id)}">${avatar(i.cat)}<span class="mid"><span class="name">${bdi(i.type)}</span><span class="nt">${esc(i.note)}</span></span></button></li>`).join('')}</ul>` : '');
}
$('nNew').oninput = () => { $('nAdd').hidden = !$('nNew').value.trim(); remember(); };
$('nForm').onsubmit = async e => {
  e.preventDefault(); const text = long($('nNew').value, 4000), id = uid(); if (!text) return;
  if (await save(() => docOf('notes', id).set({ text, pin: false, at: Date.now() }))) { $('nNew').value = ''; buzz(); drawNotes(); remember(); toast('حُفظت الملاحظة', () => save(() => docOf('notes', id).delete())); }
};
$('notes').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.item) openItem(b.dataset.item); else openNote(b.dataset.nid); };
function openNote(id) {
  const n = notes.get(id); if (!n) return; noteId = id; $('nText').value = n.text; $('nPin').lastElementChild.textContent = n.pin ? 'ألغِ التثبيت' : 'ثبّتها في الأعلى'; showSheet('sNote');
  $('sNote').onleave = async () => { // تُحفظ عند الإغلاق بأي طريقة
    const old = copy(notes.get(id)), text = long($('nText').value, 4000); if (!old || text === old.text) return; if (!text) return toast('بقيت الملاحظة كما كانت. لحذفها استعمل زر الحذف.');
    if (await save(() => docOf('notes', id).update({ text }))) toast('حُفظت الملاحظة', () => save(() => docOf('notes', id).set(old)));
  };
}
$('nPin').onclick = async () => { const pin = !notes.get(noteId)?.pin; if (await save(() => docOf('notes', noteId).update({ pin }))) back(); };
$('nDel').onclick = async () => {
  const id = noteId; if (!await ask('حذف هذه الملاحظة؟', 'ستُحذف من كل أجهزتك.', 'احذف الملاحظة')) return;
  const old = copy(notes.get(id)); if (await save(() => docOf('notes', id).delete())) { back(); setTimeout(() => toast('حُذفت الملاحظة', () => save(() => docOf('notes', id).set(old))), 220); }
};

/* ---------- الملفات والطباعة ---------- */
async function give(filename, make) {
  filename = filename.replace(/[\\/:*?"<>|]/g, '-');
  if (own) {
    const type = filename.endsWith('.pdf') ? 'application/pdf' : filename.endsWith('.csv') ? 'text/csv' : 'application/json', file = new File([make()], filename, { type });
    if (touch && navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file] }).catch(e => { if (e.name !== 'AbortError') fall(file); });
    return fall(file);
  }
  if (!dl) return toast('التنزيل غير متاح هنا. افتح الصفحة من claude.ai ثم أعد المحاولة.');
  try { await dl.save({ filename, data: make() }); }
  catch (e) { if (e?.code !== 'declined') toast(e?.code === 'rate_limited' ? 'نافذة تنزيل أخرى مفتوحة. أغلقها ثم أعد المحاولة.' : e?.code === 'host_unavailable' ? 'هذا التطبيق لا يحفظ الملفات. افتح الصفحة من المتصفح.' : 'لم يُنزّل الملف. أعد المحاولة.'); }
}
function fall(file) { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
/* الكمبيوتر: نافذة الطباعة مباشرة. الجوال: قائمة المشاركة وفيها «طباعة»، لأنها تحفظ مقاس A4 واتجاهه */
async function print(name, doc, k) {
  if (touch) return give(name, () => pdf(doc, k));
  const imgs = doc.pages.map(p => { const c = drawSheet(doc, p, k), i = new Image(); i.src = c.toDataURL('image/png'); c.width = c.height = 0; return i; });
  const css = document.createElement('style'); css.textContent = `@page{size:A4 ${doc.W > doc.H ? 'landscape' : 'portrait'};margin:0}`;
  $('print').replaceChildren(css, ...imgs); await Promise.all(imgs.map(i => i.decode())); document.body.classList.add('printing'); const title = document.title; document.title = name.replace('.pdf', '');
  addEventListener('afterprint', () => { document.body.classList.remove('printing'); $('print').replaceChildren(); document.title = title; }, { once: true }); window.print();
}

/* ---------- الإعدادات ---------- */
let installer = null; addEventListener('beforeinstallprompt', e => { e.preventDefault(); installer = e; });
const alone = () => matchMedia('(display-mode:standalone)').matches || navigator.standalone;
function openSettings() {
  $('orgName').value = brand.name || ''; drawBrand(); if (own) { $('install').hidden = alone(); $('installGo').hidden = !installer; $('installText').textContent = installer ? 'يفتح مثل أي تطبيق، ويعمل دون إنترنت.' : 'من زر المشاركة أو قائمة المتصفح اختر «إضافة إلى الشاشة الرئيسية»، فيفتح مثل أي تطبيق ويعمل دون إنترنت.'; }
  const t = document.documentElement.dataset.theme || ''; all('#theme button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === t)); showSheet('sSet');
}
$('installGo').onclick = async () => { installer?.prompt(); await installer?.userChoice; installer = null; $('installGo').hidden = true; };
$('theme').onclick = e => { const v = e.target.dataset.v; if (v === undefined) return; v ? document.documentElement.dataset.theme = v : delete document.documentElement.dataset.theme; try { v ? localStorage.setItem('mk-theme', v) : localStorage.removeItem('mk-theme'); } catch {} all('#theme button').forEach(b => b.setAttribute('aria-pressed', b === e.target)); bar(); };
const bar = () => document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.body).backgroundColor; matchMedia('(prefers-color-scheme:dark)').addEventListener('change', bar);
/* الشعار: صورة صغيرة محفوظة مع البيانات، لا في الكود */
const goodLogo = s => typeof s === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s) && s.length < 95000 ? s : '';
function setBrand(b) {
  brand = { name: clean(b?.name).slice(0, 80), logo: goodLogo(b?.logo) }; if (!brand.logo) logoImg = null; else if (logoImg?.src !== brand.logo) { const i = new Image(); i.src = brand.logo; i.decode().then(() => { logoImg = i; paperUI(); }, () => {}); }
  drawBrand(); paperUI();
}
function drawBrand() {
  const box = $('logoBox'), img = box.querySelector('img'); if (brand.logo) { if (img?.src !== brand.logo) box.replaceChildren(Object.assign(new Image(), { src: brand.logo, alt: '' })); } else if (img) box.innerHTML = logo;
  $('brandName').textContent = brand.name || ''; $('brandName').hidden = !brand.name; $('logoLabel').textContent = brand.logo ? 'غيّر الشعار' : 'ارفع شعارك'; $('logoDel').hidden = !brand.logo;
}
const saveBrand = b => save(() => docOf('settings', 'brand').set(b));
$('orgName').onchange = async e => { const old = brand, name = clean(e.target.value); if (name !== old.name && await saveBrand({ ...brand, name })) toast(name ? 'حُفظ اسم المنشأة' : 'حُذف اسم المنشأة', () => saveBrand(old)); };
$('logoFile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return; const i = new Image(); i.src = URL.createObjectURL(f); try { await i.decode(); } catch { return toast('تعذّر فتح هذه الصورة. جرّب صورة PNG أو JPG.'); }
  let url = ''; for (const max of [640, 480, 360, 260, 180, 120]) { const r = Math.min(1, max / Math.max(i.naturalWidth || 512, i.naturalHeight || 512)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round((i.naturalWidth || 512) * r)); c.height = Math.max(1, Math.round((i.naturalHeight || 512) * r)); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); url = goodLogo(c.toDataURL('image/png')); if (url) break; }
  URL.revokeObjectURL(i.src); if (!url) return toast('الصورة كبيرة جدًا. جرّب صورة أبسط.'); const old = brand; if (await saveBrand({ ...brand, logo: url })) { if (draft) { draft.logo = true; paperUI(); } toast('حُفظ الشعار', () => saveBrand(old)); }
};
$('logoDel').onclick = async () => { const old = brand; if (await ask('حذف الشعار؟', 'سيختفي من التطبيق ومن الأوراق والتقارير الجديدة.', 'احذف الشعار') && await saveBrand({ ...brand, logo: '' })) toast('حُذف الشعار', () => saveBrand(old)); };

$('bkSave').onclick = () => give('نسخة مخزوني ' + today() + '.json', () => JSON.stringify({ app: 'makhzoni', v: 1, date: today(), items: Object.fromEntries(items), transfers: Object.fromEntries(moves), notes: Object.fromEntries(notes), paper: prefs, brand }, null, 1));
$('bkPick').onclick = () => $('bkFile').click();
const S = (v, n = 200) => String(v ?? '').slice(0, n), D = v => isDate(v) ? v : today(), num = (v, a, b, d) => v === null || v === undefined || !isFinite(v) ? d : clamp(Number(v), a, b);
const paperOf = p => ({ tpl: S(p?.tpl || TPL, 4000), orient: p?.orient === 'l' ? 'l' : 'p', scale: num(p?.scale, 40, 200, 100), tscale: num(p?.tscale, 50, 200, 100), items: p?.items !== false, showDate: p?.showDate !== false, k: num(p?.k, 30, 300, 100), x: num(p?.x, 0, 1, null), y: num(p?.y, 0, 1, null), tw: num(p?.tw, 10, 100, null), hide: (Array.isArray(p?.hide) ? p.hide : []).filter(c => ['n', 'cat', 'type', 'qty'].includes(c)).slice(0, 3), logo: p?.logo === true, notes: p?.notes !== false, lscale: num(p?.lscale, 40, 300, 100) });
const itemOf = i => ({ cat: S(i.cat) || 'حبر', type: S(i.type), min: int(i.min), ...(i.note ? { note: long(i.note) } : {}), at: Number(i.at) || 0, adds: Object.fromEntries(Object.entries(i.adds || {}).filter(([k]) => /^[\w-]{1,40}$/.test(k)).map(([k, a]) => [k, { q: int(a?.q), d: D(a?.d) }])) });
const moveOf = m => ({ kind: S(m.kind), to: S(m.to), name: S(m.name), ...(m.note ? { note: long(m.note) } : {}), date: D(m.date), at: Number(m.at) || 0, ...(m.paper ? { paper: paperOf(m.paper) } : {}), lines: (Array.isArray(m.lines) ? m.lines : []).map(l => ({ item: S(l.item, 80), cat: S(l.cat), type: S(l.type), qty: int(l.qty) || 1, ...(l.note ? { note: S(l.note, 300) } : {}) })) });
const noteOf = n => ({ text: long(n.text, 4000), pin: n.pin === true, at: Number(n.at) || 0 });
$('bkFile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return; let b; try { b = JSON.parse(await f.text()); if (b.app !== 'makhzoni') throw 0; } catch { return toast('هذا ليس ملف نسخة احتياطية من مخزوني.'); }
  const good = o => Object.entries(o || {}).filter(([k, v]) => /^[\w-]{1,80}$/.test(k) && v && typeof v === 'object'), I = good(b.items).map(([k, v]) => [k, itemOf(v)]), M = good(b.transfers).map(([k, v]) => [k, moveOf(v)]), T = good(b.notes).map(([k, v]) => [k, noteOf(v)]);
  const over = I.filter(([k]) => items.has(k)).length + M.filter(([k]) => moves.has(k)).length + T.filter(([k]) => notes.has(k)).length;
  if (!await ask('استرجاع هذه النسخة؟', `نسخة ${isDate(b.date) ? nice(b.date) : 'بلا تاريخ'}: ${I.length ? kinds(I.length) : 'لا أصناف'} و${M.length ? times(M.length) : 'لا عمليات نقل'}${T.length ? ' و' + noteCount(T.length) : ''}. ` + (over ? 'ما كان موجودًا عندك منها يعود إلى حاله في النسخة، ويبقى غيره كما هو.' : 'تُضاف إلى ما عندك ولا تحذف شيئًا.'), 'استرجع', !!over)) return;
  const old = [...I.map(([k]) => ['items', k, copy(items.get(k))]), ...M.map(([k]) => ['transfers', k, copy(moves.get(k))]), ...T.map(([k]) => ['notes', k, copy(notes.get(k))])], oldP = { ...prefs }, oldB = { ...brand };
  const ok = await save(async () => { for (const [k, v] of I) await docOf('items', k).set(v); for (const [k, v] of M) await docOf('transfers', k).set(v); for (const [k, v] of T) await docOf('notes', k).set(v); if (b.paper) await docOf('settings', 'paper').set(paperOf(b.paper)); if (b.brand) await docOf('settings', 'brand').set({ name: S(b.brand.name, 80), logo: goodLogo(b.brand.logo) }); });
  if (ok) toast('تم الاسترجاع', () => save(async () => { for (const [c, k, v] of old) await (v ? docOf(c, k).set(v) : docOf(c, k).delete()); if (b.paper) await docOf('settings', 'paper').set(oldP); if (b.brand) await saveBrand(oldB); }));
};
const pwErr = e => ({ wrong: 'كلمة المرور غير صحيحة.', wait: 'محاولات كثيرة. انتظر ربع ساعة ثم أعد المحاولة.', code: 'رمز الاستعادة غير صحيح.', done: 'سبق إعداد كلمة المرور. أعد فتح الصفحة وادخل بها.' })[e?.code] || 'تعذّر الاتصال بالخادم. تحقق من الإنترنت ثم أعد المحاولة.';
$('pwForm').onsubmit = async e => {
  e.preventDefault(); const err = t => { $('ePw').textContent = t; $('ePw').hidden = !t; }; err(''); if ($('pwNew').value.length < 8) return err('اكتب كلمة جديدة من 8 أحرف أو أكثر.');
  if (!await ask('تغيير كلمة المرور؟', 'ستخرج أجهزتك الأخرى، وتدخلها بالكلمة الجديدة. احفظها جيدًا.', 'غيّرها', false)) return;
  try { await account.change($('pwOld').value, $('pwNew').value); e.target.reset(); e.target.closest('details').open = false; toast('تغيّرت كلمة المرور'); } catch (x) { err(pwErr(x)); }
};
$('logout').onclick = async () => {
  const n = account.pending(); if (!await ask('تسجيل الخروج؟', n ? `لديك ${count(n, 'تعديل واحد لم يُرفع', 'تعديلان لم يُرفعا', 'تعديلات لم تُرفع', 'تعديلًا لم يُرفع')} بعد، وسيضيع إذا خرجت الآن.` : 'بياناتك محفوظة. ستحتاج إلى كلمة المرور لتدخل من جديد من هذا الجهاز.', 'سجّل الخروج')) return;
  try { await account.logout(); } catch (x) { toast(pwErr(x)); }
};

/* ---------- الدخول ---------- */
$('gPyr').innerHTML = $('logoBox').innerHTML = logo; $('gSee').onchange = e => { for (const i of ['gPass', 'gAgain']) $(i).type = e.target.checked ? 'text' : 'password'; };
async function gate() {
  const g = $('gate'), back = all('.top,main,#pick,#fab'); back.forEach(e => e.inert = true); closeAll(); all('dialog[open]').forEach(d => d.close());
  g.hidden = false; $('gText').textContent = 'جارٍ الاتصال…'; $('gGo').disabled = true;
  let st; while (!st) { try { st = await account.state(); } catch { $('gText').textContent = 'لا يوجد اتصال بالإنترنت. سنعيد المحاولة تلقائيًا.'; await new Promise(r => setTimeout(r, 3000)); } }
  if (!st.auth) await new Promise(done => {
    $('gText').textContent = st.setup ? 'اختر كلمة مرور لحماية مخزونك. ستكتبها مرة واحدة في كل جهاز.' : 'اكتب كلمة المرور لفتح مخزونك.';
    $('gAgainL').hidden = !st.setup; $('gCodeL').hidden = !st.code; $('gPass').autocomplete = st.setup ? 'new-password' : 'current-password'; $('gGo').textContent = st.setup ? 'احفظ وابدأ' : 'دخول'; $('gGo').disabled = false; $('gPass').focus();
    $('gForm').onsubmit = async e => {
      e.preventDefault(); const p = $('gPass').value, err = t => { $('eGate').textContent = t; $('eGate').hidden = !t; }; err('');
      if (st.setup && p.length < 8) return err('اكتب 8 أحرف أو أكثر.'); if (st.setup && p !== $('gAgain').value) return err('الكلمتان غير متطابقتين.'); $('gGo').disabled = true;
      try { st.setup ? await account.setup(p, $('gCode').value.trim()) : await account.login(p); $('gForm').reset(); done(); } catch (x) { err(pwErr(x)); } $('gGo').disabled = false;
    };
  });
  g.hidden = true; back.forEach(e => e.inert = false);
}

/* ---------- المزامنة ---------- */
function status(cls, text) { $('sync').className = cls; $('sync').textContent = text; }
let itemT;
function changed() {
  tally(); if (view === 'stock') drawStock(); drawPick(); if (view === 'report') drawReport(); if (view === 'notes') drawNotes();
  if (view === 'compose' && draft) { if (!$('lines').contains(document.activeElement)) { drawLines(); drawRecent(); } paperUI(); }
  const busyIn = id => $(id).contains(document.activeElement) && /INPUT|TEXTAREA/.test(document.activeElement.tagName);
  // بعد لحظة، حتى لا يتبدل الزر تحت إصبعك أثناء الضغط
  clearTimeout(itemT); itemT = setTimeout(() => { if ($('sItem').open && !naming && !busyIn('itemBody')) drawItem(); }, 250); if ($('sMove').open) drawMove(); if ($('sAdd').open) drawHits();
}
/* إصدار جديد: نحدّث فورًا إن كنت للتو فتحت التطبيق، وإلا نعرض زرًا */
function worker() {
  if (!('serviceWorker' in navigator)) return; const had = !!navigator.serviceWorker.controller; let used = false; for (const t of ['pointerdown', 'keydown']) addEventListener(t, () => used = true, { once: true, capture: true });
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!had) return; if (!used && performance.now() < 15000) location.reload(); else toast('وصل تحديث جديد للتطبيق', () => location.reload(), 'حدّث الآن'); });
  navigator.serviceWorker.register('/sw.js').then(r => { addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); }); }, () => {});
}
async function connect() {
  if (own) {
    const m = await import('./own.js'); account = { ...m.account, pending: m.pending }; all('[data-own]').forEach(e => e.hidden = false); worker();
    db = await m.connect({ gate, lost: () => toast('رفض الخادم تعديلًا لم يكن صالحًا.'), status: (s, n) => s === 'ok' ? status('ok', 'متزامن') : s === 'busy' ? status('', 'جارٍ الحفظ') : status('bad', n ? `دون اتصال، ${count(n, 'تعديل واحد ينتظر', 'تعديلان ينتظران', 'تعديلات تنتظر', 'تعديلًا ينتظر')} الرفع` : 'دون اتصال') });
    return listen();
  }
  if (!window.claude?.use) return status('bad', 'افتح الصفحة من حسابك في Claude ليعمل الحفظ');
  claude.use('downloads').then(d => dl = d, () => {}); const late = setTimeout(() => status('bad', 'تعذّر الاتصال، ما زلنا نحاول'), 10000);
  db = await claude.use('db').catch(() => null); if (!db) { clearTimeout(late); return status('bad', 'سجّل الدخول إلى Claude ليعمل الحفظ'); }
  listen(() => clearTimeout(late));
}
function listen(ready) {
  const fresh = {}, fail = () => { ready?.(); status('bad', 'انقطع الاتصال. أعد فتح الصفحة'); };
  const watch = (name, fn) => db.collection(name).onSnapshot(s => {
    fn(new Map(s.docs.map(d => [d.id, d.data()]))); fresh[name] = !s.metadata.fromCache; if (fresh[name] || s.size) live[name] = true;
    if (!own) { if (fresh.items && fresh.transfers) { ready(); status('ok', 'متزامن'); } else if (live.items && live.transfers) status('', 'جارٍ المزامنة'); }
    changed();
  }, fail);
  watch('items', m => items = m); watch('transfers', m => moves = m); watch('notes', m => notes = m);
  db.doc('settings/paper').onSnapshot(s => { if (s.exists) prefs = { ...paperDefaults, ...s.data() }; }, () => {});
  let last = ''; db.doc('settings/brand').onSnapshot(s => { const b = s.exists ? s.data() : {}, k = JSON.stringify(b); if (k !== last) { last = k; setBrand(b); } }, () => {});
}
function start(saved) {
  if (!saved?.view) try { saved = JSON.parse(localStorage.getItem('makhzoni') || 'null'); } catch {}
  if (saved?.view) {
    sel = new Set(saved.sel); repKind = saved.repKind || 'moves'; stockCat = saved.stockCat || ''; if (saved.draft?.lines) draft = { ...saved.draft, ...paperOnly(saved.draft) };
    for (const [i, v] of Object.entries(saved.f || {})) if (KEEP.includes(i)) { $(i).value = v; if ($(i).value !== v) $(i).dataset.want = v; }
  }
  const v = ['report', 'notes'].includes(saved?.view) ? saved.view : saved?.view === 'compose' && draft ? 'compose' : 'stock'; if (v === 'compose') openCompose(); else go(v); bar(); connect();
}
addEventListener('visibilitychange', () => document.hidden && remember());
window.claude?.hot?.snapshot?.(state);
fontsReady().then(() => paperUI(), () => {});
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data);
