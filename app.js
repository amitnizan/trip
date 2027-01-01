{
const PEOPLE = ['עמית', 'לינוי'];
const ONE = {flight:'טיסה',hotel:'מלון',attraction:'אטרקציה',transport:'תחבורה',food:'אוכל',other:''};
const TYPES = {flight:['plane','טיסות'],hotel:['bed-double','מלונות'],attraction:['ferris-wheel','אטרקציות'],transport:['train-front','תחבורה'],food:['utensils','אוכל'],other:['tag','אחר']};
/* icons live in the sprite at the top of index.html */
const ico = n => `<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const X = `<button type="button" class="x" data-x aria-label="סגירה">${ico('x')}</button>`;
const DEF_RATES = {ILS:1, JPY:0.024, THB:0.105, USD:3.6};
const $ = i => document.getElementById(i);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pd = s => { const [y,m,d] = s.split('-').map(Number); return new Date(y, m-1, d); };
const fd = d => d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const nice = s => s ? pd(s).toLocaleDateString('he-IL',{weekday:'short',day:'numeric',month:'short'}) : '';
const money = (n,c) => Number(n).toLocaleString('he-IL',{maximumFractionDigits:c==='JPY'?0:2})+' '+({ILS:'₪',JPY:'¥',THB:'฿',USD:'$'}[c]||c);
const sd = s => s ? pd(s).getDate()+'.'+(pd(s).getMonth()+1) : '';
const rng = (a,b) => !b ? sd(a) : a.slice(0,7) === b.slice(0,7) ? pd(a).getDate()+'–'+sd(b) : sd(a)+'–'+sd(b);
const nightsTxt = (a,b) => { const n = Math.round((pd(b)-pd(a))/864e5); return n === 1 ? 'לילה אחד' : n+' לילות'; };
/* the trip starts with the earliest booked flight; "big" things must be booked by the day before it */
const firstFlight = () => items.filter(i => i.type === 'flight' && i.date && !isTodo(i)).sort((a,b) => (a.date+(a.time||'')).localeCompare(b.date+(b.time||'')))[0];
const dl = () => { const f = firstFlight(); return f ? minus(f.date, 1) : NODATE; };
const isBig = i => i.big === true || i.big === 'true' || (i.big == null && (i.type === 'hotel' || i.type === 'flight'));
const minus = (d, n) => { const x = pd(d); x.setDate(x.getDate() - n); return fd(x); };
/* big things (hotels, flights, parks, busy restaurants): before the flight · small things: at the latest 3 days before their date */
const NODATE = '9999-12-31';
const dueBy = i => { const cap = isBig(i) ? dl() : (i.date ? minus(i.date, 3) : dl()); return (i.bookBy && i.bookBy < cap) ? i.bookBy : cap; };
const cityEn = c => { const k = Object.keys(CITY_EN).find(h => (c||'').includes(h)); return k ? CITY_EN[k] : ''; };
const mapQ = i => i.place || (/[a-z]/i.test(i.addr||'') ? i.addr : [String(i.title||'').replace(/^[^\w\u0590-\u05FF]+/u,''), cityEn(i.city) || i.city].filter(Boolean).join(' '));
const mapUrl = i => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(mapQ(i));
const okUrl = u => /^https:\/\//.test(u || '');
const isTodo = i => /^⏳|לא הוזמן/.test(i.title||'') || /^⏳/.test(i.notes||'');
const isIdea = i => /^(⏳\s*)?💡/u.test(i.title||'');
const isCheck = i => i.type === 'other' && /^[✅⚠📌]/u.test(i.title||'');
/* title without the marks that the row already shows (icon, "not booked" tag) */
/* title without the "still to book" marks, for editing */
const bare = t => String(t||'').replace(/^⏳\s*/,'').replace(/\s*[–-]?\s*לא הוזמן/,'').trim();
/* a plain expense (coffee, taxi, money sent back) belongs only on the money page, not between the tickets */
const isExp = i => isTransfer(i) || (i.type === 'other' && +i.amount > 0 && !isTodo(i) && !isCheck(i) && !i.conf && !i.link && !i.addr && !i.time && !i.fileId && !i.files?.length && !i.info?.length);
const disp = i => String(i.title||'').replace(/^⏳\s*/,'').replace(/^(✈|🏨)\uFE0F?\s*/u,'').replace(/\s*[–-]\s*לא הוזמן\s*$/,'');
const me = () => localStorage.getItem('trip_me') || '';
const lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const smooth = () => matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth';

let pw = localStorage.getItem('trip_pw') || '';
let docs = {}, items = [], mine = [], recs = [], gyms = [], inbox = [], review = [], asks = [], rmeta = {}, files = {}, plans = {}, rates = {...DEF_RATES}, ranges = {};
let page = 'home', mineId = null, bookFilter = 'all', bookState = 'yes', bookQ = '', recFilter = 'all', infoC = 'JP', infoTab = 'info', editId = null, recId = null;
let seq = 0, busy = 0, lastRaw = '', dirty = false, editing = null;
/* typed but not yet on the server: both survive closing the app without internet */
const drafts = lsGet('trip_drafts', {}), outbox = lsGet('trip_outbox', {});
const rvDraft = {}, folds = {};
const keepDrafts = () => lsSet('trip_drafts', drafts), keepOutbox = () => lsSet('trip_outbox', outbox);

function toast(msg, bad) {
  const t = $('toast'); t.textContent = msg; t.classList.toggle('bad', !!bad);
  try { if (t.matches(':popover-open')) t.hidePopover(); t.showPopover(); } catch { t.style.display = 'block'; }
  clearTimeout(toast.t); toast.t = setTimeout(() => { try { t.hidePopover(); } catch { t.style.display = 'none'; } }, bad ? 6000 : 2600);
}

async function rpc(fn, args, ms = 20000) {
  let r, t;
  try {
    r = await fetch(TRIP.url + '/rest/v1/rpc/' + fn, {
      method: 'POST',
      headers: {'apikey': TRIP.key, 'Content-Type': 'application/json'},
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(ms)          // airport wifi can hang forever
    });
    t = await r.text();
  } catch { throw Object.assign(new Error('offline'), {offline: true}); }
  if (!r.ok) throw new Error(/bad password/.test(t) ? 'bad password' : t);
  return t ? JSON.parse(t) : null;
}
const FILE_MS = 180000;
const failed = e => toast(e?.offline ? 'לא נשמר – אין חיבור. נסו שוב' : 'לא נשמר – תקלה בשרת. נסו שוב', 1);

function absorb(all) {
  docs = {...all, ...outbox}; ranges = {}; rmeta = {}; files = {}; rates = {...DEF_RATES};
  items = []; mine = []; recs = []; gyms = []; inbox = []; review = []; asks = []; plans = {};
  for (const [k, v] of Object.entries(docs)) {
    const [col, id] = k.split('/');
    if (col === 'items') items.push({id, ...v});
    else if (col === 'recs') recs.push({id, ...v});
    else if (col === 'mine') mine.push({id, ...v});
    else if (col === 'gyms') gyms.push({id, ...v});
    else if (col === 'inbox') inbox.push({id, ...v});
    else if (col === 'review') review.push({id, ...v});
    else if (col === 'ask') asks.push({id, ...v});
    else if (k === 'meta/review') rmeta = v || {};
    else if (k === 'meta/files') files = v || {};
    else if (col === 'plans') plans[id] = v.text || '';
    else if (k === 'meta/rates') rates = {...DEF_RATES, ...v};
    else if (k === 'meta/ranges') ranges = {...v};
  }
  for (const c of ['JP','TH']) if (!ranges[c]) { const ds = items.filter(i => i.country === c && i.date && (i.type === 'flight' || i.type === 'hotel')).flatMap(i => [i.date, i.end || i.date]).sort(); ranges[c] = ds.length ? [ds[0], ds[ds.length-1]] : ['2027-01-01','2027-01-01']; }
}

const cacheDocs = t => lsSet('trip_cache', {t: t || readCache()?.t || Date.now(), docs});
const readCache = () => lsGet('trip_cache', null);
function offline(e) {
  const o = $('off'), n = Object.keys(outbox).length + Object.keys(drafts).length; o.hidden = !e; if (!e) return;
  const c = readCache(), at = c ? ' (' + new Date(c.t).toLocaleString('he-IL',{day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'}) + ')' : '';
  o.textContent = (e.offline ? 'אין אינטרנט' : 'השרת לא עונה כרגע') + ' – רואים את מה שנשמר במכשיר' + at + (n ? '. ' + (n === 1 ? 'דבר אחד שכתבתן יעלה' : n + ' דברים שכתבתן יעלו') + ' לבד כשיחזור החיבור' : '');
}
/* someone is in the middle of typing on the page: do not redraw under their fingers */
const typing = () => { const a = document.activeElement; return !!a && $('view').contains(a) && /^(TEXTAREA|INPUT)$/.test(a.tagName); };
async function load() {
  const s = seq;
  const all = await rpc('trip_all', {p: pw});
  offline(null);
  if (s === seq && !busy) take(all);         // otherwise something was saved meanwhile and this answer is already old
  sync();
}
function take(all) {
  const raw = JSON.stringify(all);
  if (raw === lastRaw) { cacheDocs(Date.now()); return; }
  const checked = checkOpen(), asked = openAsks().map(a => a.id); lastRaw = raw; absorb(all); cacheDocs(Date.now());
  if (asks.some(a => a.answer && asked.includes(a.id))) toast('Claude ענה לשאלה ✓'); else if (checked && !checkOpen()) toast('Claude סיים לבדוק, והסקירה עודכנה ✓');
  if (typing()) dirty = true; else render();
}

/* returns false when there is no internet and the change waits on the phone (only for new things: nobody else can be editing them) */
async function save(path, data, isNew) {
  const had = path in docs, prev = docs[path], queued = path in outbox;
  if (queued) outbox[path] = data;
  docs[path] = data; absorb(docs); seq++; busy++;
  try { await rpc('trip_set', {p: pw, k: path, v: data}); if (path in outbox) { delete outbox[path]; keepOutbox(); } cacheDocs(); return true; }
  catch (e) {
    if (e.offline && (isNew || queued)) { outbox[path] = data; if (keepOutbox()) { docs[path] = data; absorb(docs); cacheDocs(); offline(e); return false; } delete outbox[path]; }
    if (queued) outbox[path] = prev;
    if (docs[path] === data) { if (had) docs[path] = prev; else delete docs[path]; absorb(docs); } throw e; }
  finally { busy--; seq++; }
}
async function del(path) {
  seq++; busy++;
  try { await rpc('trip_del', {p: pw, k: path}).catch(e => { if (!e.offline || !(path in outbox)) throw e; }); if (path in outbox) { delete outbox[path]; keepOutbox(); } delete docs[path]; absorb(docs); cacheDocs(); }
  finally { busy--; seq++; }
}
/* the connection works: send everything that waited on the phone */
let syncing = false;
const timers = {};
async function sync() {
  if (syncing) return; syncing = true;
  try {
    let n = 0;
    for (const k of Object.keys(outbox)) { const v = outbox[k]; if (v && await save(k, v)) n++; }
    for (const d of Object.keys(drafts)) if (!timers[d]) await flushPlan(d);
    if (n) { if (typing()) dirty = true; else render(); toast('מה שנכתב בלי אינטרנט עלה ✓'); }
  } catch {} finally { syncing = false; }
}

/* ---------- login ---------- */
const showLogin = msg => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); $('boot').hidden = $('app').hidden = true; $('login').hidden = false; $('loginErr').textContent = msg || ''; };
const wrongPw = () => { localStorage.removeItem('trip_cache'); localStorage.removeItem('trip_pw'); pw = ''; showLogin('סיסמה שגויה'); };
const showApp = () => { $('boot').hidden = $('login').hidden = true; $('app').hidden = false; route(); if (!me()) $('wdlg').showModal(); };
async function tryLogin(p) {
  pw = p;
  try { await load(); localStorage.setItem('trip_pw', p); if ($('app').hidden) showApp(); return true; }
  catch (e) {
    if (e.message === 'bad password') wrongPw();
    else if (!$('app').hidden) offline(e);
    else showLogin(e.offline ? 'אין חיבור, נסו שוב' : 'השרת לא עונה, נסו שוב בעוד רגע');
    return false;
  }
}
/* a second tap while something is being sent does nothing */
const onSubmit = (id, fn) => $(id).addEventListener('submit', async e => {
  e.preventDefault(); const b = $(id).querySelector('[type=submit]'); if (b.disabled) return;
  const was = b.textContent; b.disabled = true; b.textContent = 'רגע…';
  try { await fn(); } finally { b.disabled = false; b.textContent = was; }
});
onSubmit('loginForm', () => tryLogin($('pw').value.trim()));
document.querySelectorAll('.outbtn').forEach(b => b.onclick = () => {
  const n = Object.keys(outbox).length + Object.keys(drafts).length;
  if (!confirm((n ? 'יש דברים שעוד לא עלו לאתר והם יימחקו. ' : '') + 'לצאת? הסיסמה והכרטיסים השמורים יימחקו מהמכשיר הזה, וצריך אינטרנט כדי להיכנס שוב.')) return;
  ['trip_pw','trip_cache','trip_me','trip_drafts','trip_outbox'].forEach(k => localStorage.removeItem(k)); Object.keys(drafts).forEach(k => delete drafts[k]);
  Promise.resolve(window.caches?.delete('trip-files')).finally(() => location.reload()); });

/* ---------- routing ---------- */
function route() {
  page = (location.hash || '#home').slice(1).split('-')[0] || 'home';
  if (!['home','japan','thailand','bookings','tips','info','money','mine','review'].includes(page)) page = 'home';
  editing = null; bookQ = '';
  document.querySelectorAll('dialog[open]:not(#wdlg)').forEach(d => d.close());   // the phone's back button
  render();
  const sub = location.hash.match(/^#\w+-(d\d{4}-\d\d-\d\d)$/);
  if (sub) setTimeout(() => document.getElementById(sub[1])?.scrollIntoView({behavior: smooth()}), 50);
  else if ((page === 'japan' || page === 'thailand') && document.querySelector('.day.today')) setTimeout(() => document.querySelector('.day.today')?.scrollIntoView(), 50);
  else scrollTo(0, 0);
}
addEventListener('hashchange', route);
document.addEventListener('click', e => { const a = e.target.closest('#nav a,#tabs a,.logo'); if (a && a.getAttribute('href') === (location.hash || '#home')) { e.preventDefault(); scrollTo({top: 0, behavior: smooth()}); } });
/* day pages: the strip on top follows the day being read. The strip and the coloured mark slide there, they do not jump */
let spyOn = 0, gl = null;
function spy() {
  spyOn = 0; const dn = $('daynav'); if (!dn) return;
  const line = dn.getBoundingClientRect().bottom + 40; let cur = null;
  for (const s of document.querySelectorAll('.day')) { if (s.getBoundingClientRect().top <= line) cur = s; else break; }
  const a = dn.querySelector(cur ? `a[href$="${cur.id}"]` : 'a'), old = dn.querySelector('.cur');
  if (!a || a === old) return;
  old?.classList.remove('cur'); a.classList.add('cur');
  const max = dn.scrollWidth - dn.clientWidth, box = dn.getBoundingClientRect(), r = a.getBoundingClientRect();
  const to = {s: Math.max(-max, Math.min(0, dn.scrollLeft + r.left + r.width/2 - box.left - box.width/2)), x: a.offsetLeft, w: a.offsetWidth};   // right-to-left page: scrollLeft goes from 0 down
  if (gl?.dn !== dn || smooth() === 'auto') { cancelAnimationFrame(gl?.raf); gl = {dn, to, at: {...to}, free: false}; glideDraw(); return; }
  gl.to = to; if (!gl.raf) { gl.at.s = dn.scrollLeft; gl.free = false; gl.t = performance.now(); gl.raf = requestAnimationFrame(glide); }
}
function glideDraw() {
  const {dn, at, free} = gl, p = dn.querySelector('.pill');
  if (!free) dn.scrollLeft = at.s;
  p.style.width = at.w + 'px'; p.style.transform = `translateX(${at.x}px)`;
  /* the date under the mark is the white one, also on the way */
  let lit = null, best = 1e9; for (const l of dn.querySelectorAll('a')) { const d = Math.abs(l.offsetLeft - at.x); if (d < best) { best = d; lit = l; } }
  if (!lit.classList.contains('lit')) { dn.querySelector('.lit')?.classList.remove('lit'); lit.classList.add('lit'); }
}
function glide(t) {
  if (!gl.dn.isConnected) { gl.raf = 0; return; }
  const k = 1 - Math.exp(-Math.min(50, Math.max(0, t - gl.t)) / 130); gl.t = t; let far = false;
  for (const n of ['s','x','w']) { const d = gl.to[n] - gl.at[n]; if (Math.abs(d) < .5) gl.at[n] = gl.to[n]; else { gl.at[n] += d * k; far = true; } }
  glideDraw(); gl.raf = far ? requestAnimationFrame(glide) : 0;
}
/* a finger on the strip wins over the animation */
for (const ev of ['touchstart','wheel']) document.addEventListener(ev, e => { if (gl?.raf && e.target.closest?.('#daynav')) gl.free = true; }, {passive: true});
addEventListener('scroll', () => { spyOn ||= requestAnimationFrame(spy); }, {passive: true});

/* ---------- render ---------- */
function render() {
  const country = page === 'thailand' ? 'TH' : 'JP';
  document.body.classList.toggle('th', page === 'thailand');
  document.querySelectorAll('#nav a').forEach(a => { const on = a.getAttribute('href') === '#'+page; a.classList.toggle('on', on); on ? a.setAttribute('aria-current','page') : a.removeAttribute('aria-current'); });
  document.title = ({japan:'יפן', thailand:'תאילנד', bookings:'כרטיסים', tips:'המלצות', info:'מידע', money:'כסף', mine:'ההוצאות שלי', review:'מה Claude חושב'}[page] || 'יפן ותאילנד') + ' · הטיול שלנו';
  document.querySelectorAll('#tabs a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#'+page));
  $('more').classList.toggle('on', ['tips','info','money','mine','review'].includes(page));
  const nq = review.filter(r => r.status !== 'done' && (r.kind === 'question' || r.kind === 'urgent')).length;
  document.querySelectorAll('.bdg').forEach(b => { b.textContent = nq; b.hidden = !nq; });
  dirty = false;
  const v = $('view');
  if (page === 'home') v.innerHTML = renderHome();
  else if (page === 'japan' || page === 'thailand') v.innerHTML = renderDays(country);
  else if (page === 'bookings') v.innerHTML = renderBook();
  else if (page === 'tips') v.innerHTML = renderTips();
  else if (page === 'info') v.innerHTML = renderInfo();
  else if (page === 'review') v.innerHTML = renderReview();
  else if (page === 'mine') v.innerHTML = renderMine();
  else v.innerHTML = renderMoney();
  v.querySelectorAll('details[data-k]').forEach(d => { if (d.dataset.k in folds) d.open = folds[d.dataset.k]; });
  v.querySelectorAll('textarea').forEach(grow);
  if (page === 'bookings' && bookQ) filterBook();
  spy();
  tick();
}

const grow = t => { t.style.height = 'auto'; t.style.height = Math.max(t.scrollHeight + 2, 48) + 'px'; };
function itemRow(i, sub, extra = '') {
  const [ic] = TYPES[i.type] || TYPES.other, td = isTodo(i);
  const s = sub ?? [i.time !== '00:00' && i.time !== '00:01' && i.time, ONE[i.type], i.city, i.conf && ('הזמנה '+i.conf)].filter(Boolean).join(' · ');
  return `<div class="it ${i.country === 'TH' ? 'TH' : 'JP'}${td?' todo':''}" role="button" tabindex="0" data-id="${esc(i.id)}"><span class="ic">${ico(ic)}</span><div><b>${esc(disp(i))}</b>${sub == null && td ? ' <span class="tg">עוד להזמין</span>' : ''}${i.missing?.length ? ' <span class="tg m">חסר מידע</span>' : ''}<small>${esc(s)}${i.fileId || i.files?.length ? ' ' + ico('paperclip') : ''}</small></div>${extra}</div>`;
}
const planText = k => drafts[k] ?? plans[k] ?? '';
function planBox(k, ph) {
  const t = planText(k);
  if (editing === k) return `<textarea class="plan" data-d="${esc(k)}" placeholder="${esc(ph)}">${esc(t)}</textarea><button class="btn sm" data-pdone="${esc(k)}">${ico('check')} סיום</button>`;
  return t.trim() ? `<div class="ptext">${esc(t)}</div><button class="lnk" data-pe="${esc(k)}">${ico('pencil')} עריכה</button>` : `<button class="lnk" data-pe="${esc(k)}">${ico('plus')} ${esc(ph)}</button>`;
}

const pk = (c,d) => (c === 'TH' && d === ranges.TH[0]) ? 'TH-'+d : d;
function days(c) { const [a,b] = ranges[c]; const out = []; for (let d = pd(a); d <= pd(b); d.setDate(d.getDate()+1)) out.push(fd(d)); return out; }

function todayCard(today) {
  const cs = ['JP','TH'].filter(c => today >= ranges[c][0] && today <= ranges[c][1]);
  if (!cs.length) return '';
  const c = cs[cs.length-1], n = days(c).indexOf(today) + 1, slug = c === 'JP' ? 'japan' : 'thailand';
  const stay = items.find(i => i.type === 'hotel' && i.date && i.end && today >= i.date && today < i.end);
  const on = d => items.filter(i => i.date === d && !isCheck(i) && !isExp(i) && !(i.type === 'hotel' && isTodo(i))).sort((a,b) => (a.time||'').localeCompare(b.time||''));
  const tm = minus(today, -1), next = on(tm);
  return `<section class="card todayc"><div class="dh"><b>היום · ${esc(nice(today))}</b><span>${c==='JP'?'יפן':'תאילנד'}, יום ${n}${stay?.city ? ' · ' + esc(stay.city) : ''}</span></div>
    ${stay ? `<div class="stay">${ico('bed-double')} ${isTodo(stay) ? 'עוד לא הוזמן מלון ללילה' : `<span>לנים ב: <a href="${esc(mapUrl(stay))}" target="_blank" rel="noopener">${esc(disp(stay))}</a></span>`}</div>` : ''}
    ${on(today).map(i => itemRow(i)).join('')}
    ${cs.map(x => planText(pk(x,today))).filter(Boolean).map(t => `<div class="ptext">${esc(t)}</div>`).join('')}
    ${next.length ? `<p class="note">מחר: ${next.map(i => esc((i.time ? i.time + ' ' : '') + disp(i))).join(' · ')}</p>` : ''}
    <a class="lnk" href="#${slug}-d${today}">לתוכנית המלאה ←</a></section>`;
}
function renderHome() {
  const today = fd(new Date());
  const hotels = items.filter(i => i.type === 'hotel' && i.date && i.end).sort((a,b) => a.date.localeCompare(b.date));
  const upcoming = items.filter(i => i.date && i.date >= today && !isTodo(i) && i.type !== 'other').sort((a,b) => (a.date+(a.time||'')).localeCompare(b.date+(b.time||''))).slice(0, 4);
  const all = items.filter(i => isTodo(i) && !(i.date && i.date < today)).sort((a,b) => (dueBy(a)+(a.prio||'3')).localeCompare(dueBy(b)+(b.prio||'3')));
  const todos = all.filter(i => !isIdea(i)), ideas = all.filter(isIdea);
  const left = d => { if (d === NODATE) return ''; const n = Math.round((pd(d)-pd(today))/864e5); return n < 0 ? 'עבר התאריך!' : n === 0 ? 'היום!' : n === 1 ? 'מחר' : n === 2 ? 'מחרתיים' : 'עוד '+n+' ימים'; };
  const checks = items.filter(isCheck);
  const go = i => okUrl(i.link) ? `<a class="go" href="${esc(i.link)}" target="_blank" rel="noopener">${i.type==='other'?'לאתר':'להזמנה'}${ico('arrow-up-left')}</a>` : '';
  const row = i => itemRow(i, [dueBy(i) !== NODATE && 'עד '+sd(dueBy(i))+' ('+left(dueBy(i))+')', i.date && 'ל-'+sd(i.date), i.city].filter(Boolean).join(' · '), go(i));
  const soon = i => i.prio == '1' || dueBy(i) <= minus(today, -3);
  const G = [['דחוף','p1',todos.filter(soon)], ['בקרוב','p2',todos.filter(i => !soon(i) && i.prio == '2')], ['לא דחוף','p3',todos.filter(i => !soon(i) && i.prio != '2')], ['רעיונות, לא חובה','p4',ideas]];
  const tick2 = i => { const l = String(i.notes||'').split('\n').filter(x => /^[☐☑]/.test(x)); return l.length ? `${l.filter(x => x[0] === '☑').length} מתוך ${l.length} סומנו` : (i.date ? 'עד '+sd(i.date) : ''); };
  const cities = c => [...new Set(hotels.filter(h => h.country === c).map(h => (h.city||'').replace(/\s*\(.*/,'')))].join(', ');
  const half = (c, slug, he) => `<a class="half scene ${c}" href="#${slug}"><h2>${he}</h2><p>${rng(...ranges[c])}</p><p class="ct">${esc(cities(c))}</p></a>`;
  return `
  ${todayCard(today) || timerHtml()}
  <section class="hero">${half('JP','japan','יפן')}${half('TH','thailand','תאילנד')}</section>
  ${reviewCard()}
  <div class="grid2 home">
    <div class="g-route">
      <h2 class="sec">${ico('map')} המסלול</h2>
      ${[['JP','יפן'],['TH','תאילנד']].map(([c,he]) => { const l = hotels.filter(h => (h.country === 'TH' ? 'TH' : 'JP') === c); return l.length ? `<div class="card leg ${c}"><h3>${he}</h3>${l.map(h => `<div class="stop${isTodo(h)?' missing':''}" role="button" tabindex="0" data-id="${esc(h.id)}"><span class="d">${rng(h.date,h.end)}</span><span><span class="c">${esc(h.city||'')}</span><small class="note">${isTodo(h) ? 'עוד לא הוזמן מלון' : esc(disp(h))}</small></span><span class="n">${nightsTxt(h.date,h.end)}</span></div>`).join('')}</div>` : ''; }).join('') || '<p class="empty">כאן יופיע המסלול אחרי שיוזמנו מלונות</p>'}
    </div>
    <div class="g-todo">
      ${inboxHtml(true)}
      <h2 class="sec">${ico('hourglass')} עוד צריך להזמין <span class="cnt">${todos.length}</span></h2>
      <div class="card">${todos.length + ideas.length ? G.map(([t,c,g], n) => g.length ? `<details class="grp ${c}" data-k="g${n}"${n===0?' open':''}><summary><span>${t}</span><i>${g.length}</i></summary>${g.map(row).join('')}</details>` : '').join('') : '<p class="note">הכל מוזמן 🎉</p>'}</div>
      ${checks.length ? `<h2 class="sec">${ico('circle-check')} לא לשכוח</h2><div class="card">${checks.map(i => itemRow({...i, title: String(i.title).replace(/^[✅⚠📌]\uFE0F?\s*/u,'')}, tick2(i))).join('')}</div>` : ''}
      ${upcoming.length ? `<h2 class="sec">${ico('ticket')} הבא בתור</h2><div class="card">${upcoming.map(i => itemRow(i, [nice(i.date), i.time].filter(Boolean).join(' · '))).join('')}</div>` : ''}
    </div>
  </div>`;
}

const startAt = () => { const f = firstFlight(); return f ? new Date(f.date + 'T' + (f.time || '00:00') + ':00+02:00') : null; };
function timerHtml() {
  const f = firstFlight(); if (!f || startAt() < new Date()) return '';
  return `<section class="timer" id="timer"><div><h2>הטיסה ליפן ממריאה בעוד</h2><p>${esc([disp(f), nice(f.date), f.time].filter(Boolean).join(' · '))}</p></div><div class="tnum">${['ימים','שעות','דקות','שניות'].map(u => `<div><b>00</b><span>${u}</span></div>`).join('')}</div></section>`;
}
function tick() {
  const t = $('timer'); if (!t) return;
  const ms = startAt() - new Date();
  if (ms <= 0) { t.querySelector('h2').textContent = 'יצאנו לדרך!'; t.querySelector('.tnum').hidden = true; return; }
  const v = [Math.floor(ms/864e5), Math.floor(ms/36e5)%24, Math.floor(ms/6e4)%60, Math.floor(ms/1e3)%60];
  t.querySelectorAll('.tnum b').forEach((b, n) => b.textContent = n ? String(v[n]).padStart(2,'0') : v[n]);
}
setInterval(tick, 1000);

const RK = {urgent:'דחוף', fix:'כדאי לתקן', question:'שאלות אליכן', missing:'חסר מידע', tip:'שיפורים והמלצות'};
const rvKind = r => r.kind in RK ? r.kind : 'tip';
const rvOpen = r => r.status !== 'done';
function reviewCard() {
  const open = review.filter(rvOpen), c = k => open.filter(r => rvKind(r) === k).length;
  return `<a class="card rvcard" href="#review"><div><h3>${ico('brain')} מה Claude חושב על הטיול</h3><p>${esc(rmeta.summary || 'הסקירה שלי על הטיול: מה לתקן, מה חסר ומה אני ממליץ.')}</p>
    <div class="rvchips">${Object.entries(RK).map(([k,l]) => c(k) ? `<span>${c(k)} ${l}</span>` : '').join('')}${open.length ? '' : '<span>אין הערות פתוחות</span>'}</div></div><b>לכל ההערות ←</b></a>`;
}
/* Asking Claude. A question is kept in ask/<id>, "check everything now" in meta/ask, and the database wakes Claude up
   (setup-refresh.sql). If that is not possible, the request simply waits for Claude's next regular check.
   The phone writes a request once and never again, so it can not cover an answer that is already on its way. */
let askDraft = '', askBusy = '';
const ASK_MS = 10*6e4, asleep = lsGet('trip_asleep', {});           // requests of this phone that did not wake Claude up
const checkOpen = () => { const a = docs['meta/ask']; return a?.at && a.at > (rmeta.updatedAt || '') ? a : null; };
const awake = (a, key) => askBusy === key || (!asleep[a.at] && Date.now() - new Date(a.at) < ASK_MS);
const openAsks = () => asks.filter(a => !a.answer);
const spinner = t => `<p class="asking" role="status"><span class="spin"></span><span>${t}</span></p>`;
const linked = t => esc(t).replace(/https:\/\/[^\s<]+[^\s<.,)]/g, u => `<a href="${u}" target="_blank" rel="noopener">${u.replace(/^https:\/\/(www\.)?/, '').replace(/^([^/]*\/.{18}).+/, '$1…')}</a>`);
function checkHtml() {
  const a = checkOpen();
  if (askBusy === 'check' || (a && awake(a, 'check'))) return spinner('Claude בודק עכשיו את כל הטיול. זה לוקח כמה דקות, והעמוד יתעדכן לבד.');
  return `${a ? `<p class="note">${asleep[a.at] ? 'הבקשה נשמרה, ו-Claude יענה בבדיקה הבאה.' : 'עוד לא הגיע עדכון. אפשר ללחוץ שוב, או לחכות לבדיקה הבאה.'}</p>` : ''}<div class="btns"><button class="btn ghost" data-check>${ico('refresh-cw')} לעדכן עכשיו</button></div>`;
}
function asksHtml() {
  const l = asks.slice().sort((a,b) => (b.at||'').localeCompare(a.at||''));
  const row = a => `<div class="qa"><p class="q"><small>${esc(a.by || '')}</small>${esc(a.q)}</p>${a.answer ? `<p class="a"><small>Claude</small>${linked(a.answer)}</p>` : awake(a, a.id) ? spinner('Claude חושב. התשובה תופיע כאן בעוד כמה דקות.') : `<p class="note">${asleep[a.at] ? 'השאלה נשמרה, ו-Claude יענה בבדיקה הבאה.' : 'עוד אין תשובה. "לעדכן עכשיו" יעיר את Claude שוב.'}</p>`}</div>`;
  return `<div class="card askc"><h3>${ico('message-circle')} לשאול את Claude</h3>
    <textarea rows="2" data-ask-in aria-label="השאלה שלך" placeholder="כל שאלה על הטיול. למשל: לקחת מזוודה קשיחה או רכה?">${esc(askDraft)}</textarea>
    <div class="btns"><button class="btn" data-ask${askBusy ? ' disabled' : ''}>שליחת השאלה</button></div>
    ${l.slice(0,3).map(row).join('')}${l.length > 3 ? `<details class="fold" data-k="asks"><summary>שאלות קודמות (${l.length - 3})</summary>${l.slice(3).map(row).join('')}</details>` : ''}</div>`;
}
/* true when Claude was really woken up */
async function wake() {
  try {
    let r = await rpc('trip_refresh', {p: pw});
    if (r?.state === 'wait') { await new Promise(ok => setTimeout(ok, r.sec*1000 + 500)); r = await rpc('trip_refresh', {p: pw}); }
    if (r?.state !== 'started') return false;
    await new Promise(ok => setTimeout(ok, 5000));                   // the call leaves the database a moment later
    const code = (await rpc('trip_refresh_status', {p: pw}).catch(() => null))?.code;
    return !(code >= 400);
  } catch { return false; }
}
async function ask(q) {
  if (askBusy) return;
  const id = q ? 'q' + Date.now().toString(36) + Math.random().toString(36).slice(2,5) : 'check', at = new Date().toISOString();
  askBusy = id; document.activeElement?.blur();
  try {
    const p = q ? save('ask/' + id, {at, by: me() || '', q}, true) : save('meta/ask', {at, by: me() || ''});
    if (q) askDraft = '';
    render(); const sent = await p;
    if (!sent || !await wake()) { asleep[at] = 1; lsSet('trip_asleep', asleep); toast(q ? 'השאלה נשמרה. Claude יענה בבדיקה הבאה' : 'הבקשה נשמרה. Claude יענה בבדיקה הבאה'); }
  } catch (e) { if (q && !askDraft) askDraft = q; failed(e); }
  askBusy = ''; if (typing()) dirty = true; else render();
}
function renderReview() {
  const when = rmeta.updatedAt ? new Date(rmeta.updatedAt).toLocaleString('he-IL', {day:'numeric', month:'numeric', hour:'2-digit', minute:'2-digit'}) : '';
  const open = review.filter(rvOpen).sort((a,b) => (a.ord||99) - (b.ord||99)), done = review.filter(r => !rvOpen(r)).sort((a,b) => (b.doneAt||'').localeCompare(a.doneAt||''));
  const card = r => `<div class="rv" id="rv-${esc(r.id)}"><b>${esc(r.title)}</b>${r.text ? `<p>${esc(r.text)}</p>` : ''}
    ${r.answer ? `<div class="ans">${esc(r.answerBy || '')}: ${esc(r.answer)}${r.status === 'answered' ? '<small> · Claude יעדכן בבדיקה הבאה</small>' : ''}</div>` : ''}
    ${r.reply ? `<div class="rep">Claude: ${esc(r.reply)}</div>` : ''}
    ${!rvOpen(r) ? '' : `<div class="rvact">${r.kind === 'question' || rvDraft[r.id] != null ? `<textarea rows="1" data-rv-in="${esc(r.id)}" placeholder="${r.kind === 'question' ? 'התשובה שלכן…' : 'תגובה, או מה עשיתן…'}">${esc(rvDraft[r.id]||'')}</textarea>
      <div class="btns"><button class="btn sm" data-rv-send="${esc(r.id)}">שליחה</button>` : `<div class="btns"><button class="btn ghost sm" data-rv-open="${esc(r.id)}">${ico('message-circle')} תגובה</button>`}${r.kind !== 'question' ? `<button class="btn ghost sm" data-rv-done="${esc(r.id)}">${ico('check')} טופל</button>` : ''}</div></div>`}</div>`;
  return `<h2 class="sec">${ico('brain')} מה Claude חושב על הטיול</h2>
  <div class="card rvsum"><p>${esc(rmeta.summary || '')}</p><small class="note">${when ? 'עודכן לאחרונה: ' + esc(when) + ' · ' : ''}מתעדכן לבד כמה פעמים ביום – אחרי כל הזמנה חדשה, תשובה או שינוי באתר.</small>${checkHtml()}</div>
  ${asksHtml()}
  ${Object.entries(RK).map(([k,l]) => { const g = open.filter(r => rvKind(r) === k); return g.length ? `<h3 class="rvh ${k}">${l}</h3>${g.map(card).join('')}` : ''; }).join('') || '<p class="empty">אין הערות פתוחות 🎉</p>'}
  ${done.length ? `<details class="rvdone fold" data-k="rvdone"><summary>טופל (${done.length})</summary>${done.map(card).join('')}</details>` : ''}`;
}

function inboxHtml(compact) {
  const ago = t => { const h = Math.round((Date.now() - new Date(t)) / 36e5); const d = Math.round(h/24); return h < 1 ? 'הרגע' : h === 1 ? 'לפני שעה' : h === 2 ? 'לפני שעתיים' : h < 24 ? 'לפני ' + h + ' שעות' : d === 1 ? 'אתמול' : d === 2 ? 'לפני יומיים' : 'לפני ' + d + ' ימים'; };
  const list = inbox.slice().sort((a,b) => (b.created||'').localeCompare(a.created||''));
  const waiting = list.filter(x => x.status !== 'done'), done = list.filter(x => x.status === 'done' && Date.now() - new Date(x.doneAt||x.created) < 7*864e5);
  const row = x => `<div class="ib ${x.status==='done'?'ok':''}">
    <b>${x.status==='done' ? '✅ ' + esc(x.result || 'עודכן') : '⏳ ' + esc(x.note || (x.files||[]).map(f => f.name).join(', ') || 'הזמנה חדשה')}</b>
    <small>${esc(x.by||'')} · ${ago(x.created)}${x.status==='done'?'':' · Claude יעבור על זה ויכניס את כל הפרטים'}</small>
    ${x.missing?.length ? `<div class="miss">חסר: ${x.missing.map(esc).join(' · ')}</div>` : ''}
    ${x.itemId && items.find(i => i.id === x.itemId) ? `<button class="btn ghost sm" data-id="${esc(x.itemId)}">לפרטים</button>` : ''}</div>`;
  if (compact && !waiting.length && !done.some(x => x.missing?.length)) return `<button class="btn up home-up" data-up="1">${ico('upload')} הזמנו משהו? העלאת קובץ הזמנה</button>`;
  return `<div class="card inbox"><div class="row"><h3>הזמנות חדשות</h3><button class="btn up" data-up="1">${ico('upload')} העלאת הזמנה</button></div>
    <p class="note" style="margin:6px 0 0">מעלים את קובץ ההזמנה והכרטיסים (PDF או צילום מסך) – Claude ממלא לבד את כל הפרטים והתנאים, ואומר אם משהו חסר.</p>
    ${waiting.map(row).join('')}${(compact ? done.filter(x => x.missing?.length) : done).map(row).join('')}</div>`;
}
function openUpload(note = '') {
  $('ufrm').reset(); $('u_by').value = me() || 'עמית'; $('u_note').value = note; $('u_msg').textContent = '';
  $('udlg').showModal();
}

function renderDays(c) {
  const its = items.filter(i => i.country === c), today = fd(new Date()), ds = days(c);
  const name = c === 'JP' ? 'יפן' : 'תאילנד';
  const slug = c === 'JP' ? 'japan' : 'thailand';
  const stayOn = d => its.find(i => i.type === 'hotel' && i.date && i.end && d >= i.date && d < i.end);
  const cities = [...new Set(its.filter(i => i.type === 'hotel' && i.date).sort((a,b) => a.date.localeCompare(b.date)).map(h => (h.city||'').replace(/\s*\(.*/,'')).filter(Boolean))];
  return `<section class="scene banner ${c}"><h1>${name}</h1><p>${rng(...ranges[c])} · ${ds.length} ימים</p><p class="nt">${esc(cities.join(', '))}</p></section>
  <div class="daynav" id="daynav"><i class="pill" aria-hidden="true"></i>${ds.map((d,n) => `<a href="#${slug}-d${d}" class="${d===today?'on':''}"${d===today?'':''}><b>${sd(d)}</b><small>${esc(pd(d).toLocaleDateString('he-IL',{weekday:'short'}).replace('יום ',''))}</small></a>`).join('')}</div>
  ${ds.map((d,n) => {
    const stay = stayOn(d);
    const edge = d === ds[0] || d === ds[ds.length-1];
    const ev = items.filter(i => i.date === d && i.type !== 'hotel' && !isCheck(i) && !isExp(i) && (i.country === c || (edge && i.type === 'flight'))).sort((a,b) => (a.time||'').localeCompare(b.time||''));
    const ins = its.filter(i => i.type === 'hotel' && i.date === d);
    const outs = its.filter(i => i.type === 'hotel' && i.end === d && !isTodo(i));
    return `<section class="day${d===today?' today':d<today?' past':''}" id="d${d}"><div class="dh"><b>יום ${n+1} · ${esc(nice(d))}</b><span>${esc(stay?.city||'')}</span></div>
    ${outs.map(o => `<div class="stay">${ico('log-out')} עוזבות את ${esc(disp(o))}</div>`).join('')}
    ${stay && stay.date !== d ? `<div class="stay">${ico('bed-double')} ${isTodo(stay) ? 'עוד לא הוזמן מלון' : 'לנים ב: ' + esc(disp(stay))}</div>` : ''}
    ${[...ins, ...ev].map(i => itemRow(i)).join('')}
    ${planBox(pk(c,d), 'מה עושים היום?')}</section>`;
  }).join('')}`;
}

function renderBook() {
  const f = bookFilter, st = bookState;
  const its = items.filter(i => !isExp(i) && (f === 'all' || i.country === f) && (st === 'all' || (st === 'yes' ? !isTodo(i) && !isIdea(i) && !isCheck(i) : isTodo(i)))).sort((a,b) => (a.date||'9').localeCompare(b.date||'9'));
  const chip = (attr, cur, l) => l.map(([k,t]) => `<button ${attr}="${k}" class="${cur===k?'on':''}">${t}</button>`).join('');
  const nf = allFids().length;
  return `${inboxHtml()}<h2 class="sec">${ico('ticket')} כרטיסים והזמנות</h2>
  <input id="bq" type="search" placeholder="חיפוש: שם, עיר, מספר הזמנה…" value="${esc(bookQ)}" aria-label="חיפוש">
  <div class="chips">${chip('data-f', f, [['all','הכל'],['JP','יפן'],['TH','תאילנד']])}</div>
  <div class="chips">${chip('data-fs', st, [['yes','הוזמן'],['no','עוד להזמין'],['all','הכל']])}</div>
  ${nf && window.caches ? `<div class="card offl"><span><b>כל הכרטיסים גם בלי אינטרנט</b><small class="note" id="offs">שומר ${nf} קבצים בטלפון הזה, לשדה התעופה ולרכבות</small></span><button class="btn ghost sm" id="saveAll">${ico('download')} שמירה</button></div>` : ''}
  ${Object.entries(TYPES).map(([k,[ic,lb]]) => { const l = its.filter(i => i.type === k); if (!l.length) return '';
    return `<section class="bsec"><h2 class="sec">${ico(ic)} ${lb}</h2>${l.map(i => itemRow(i, [i.date && nice(i.date)+(i.end?' – '+nice(i.end):''), i.time, i.type === 'flight' ? '' : i.city, i.conf && ('הזמנה '+i.conf)].filter(Boolean).join(' · '))).join('')}</section>`; }).join('') || `<p class="empty">${st === 'no' ? 'הכל מוזמן 🎉' : 'עוד אין כאן הזמנות'}</p>`}<p class="empty" id="bnone" hidden>לא מצאתי. אולי זה תחת "עוד להזמין" או במדינה השנייה?</p>`;
}
function filterBook() {
  const q = bookQ.trim().toLowerCase(); let all = 0;
  document.querySelectorAll('.bsec').forEach(sec => { let any = false;
    sec.querySelectorAll('.it').forEach(el => { const i = items.find(x => x.id === el.dataset.id) || {}; const hit = !q || [i.title,i.city,cityEn(i.city),i.conf,i.addr,i.notes,...(i.info||[]).flat()].join(' ').toLowerCase().includes(q); el.hidden = !hit; any ||= hit; });
    sec.hidden = !any; all += any; });
  if ($('bnone')) $('bnone').hidden = !q || !!all;
}

const RCAT = {'אוכל':'utensils','אטרקציה':'ferris-wheel','טבע':'leaf','קניות':'shopping-bag','לילה':'moon','טיפ':'lightbulb'};
const rico = r => ico(RCAT[r.cat] || 'star');
function renderTips() {
  const f = recFilter;
  const list = recs.filter(r => f === 'all' || r.country === f);
  const key = r => (r.country === 'TH' ? '🇹🇭 ' : '🇯🇵 ') + (r.city || 'כללי');
  const order = ['כללי','טוקיו','האקונה','קיוטו','הירושימה','אוסקה','נארה',"צ'אנג מאי",'פוקט','קו פיפי','קראבי','קו סמוי','בנגקוק'];
  const rank = k => (k.startsWith('🇹🇭') ? 100 : 0) + ((order.indexOf(k.slice(5)) + 99) % 99);
  const block = (l, who) => { const cities = [...new Set(l.map(key))].sort((a,b) => rank(a) - rank(b) || a.localeCompare(b));
    return cities.map(c => `<details class="cityd" data-k="${esc(who+c)}"><summary>${esc(c.slice(5))}<i>${l.filter(r => key(r) === c).length}</i></summary><div class="recs">${l.filter(r => key(r) === c).map(r => `<div class="rec" role="button" tabindex="0" data-rid="${esc(r.id)}"><span class="tag">${rico(r)} ${esc(r.cat||'')}</span><b>${esc(r.title)}</b><p>${esc(r.text||'')}</p>${r.by && r.by !== 'Claude' ? `<span class="by">ממליצה: ${esc(r.by)}</span>` : ''}</div>`).join('')}</div></details>`).join(''); };
  const mine = list.filter(r => r.by === 'Claude'), ppl = list.filter(r => r.by !== 'Claude');
  return `<div class="row"><h2 class="sec">${ico('star')} המלצות</h2><button class="btn" id="addRec">${ico('plus')} המלצה</button></div>
  <div class="chips">${[['all','הכל'],['JP','יפן'],['TH','תאילנד']].map(([k,l]) => `<button data-rf="${k}" class="${f===k?'on':''}">${l}</button>`).join('')}</div>
  <section class="card rsec"><div class="rhead"><h3>המלצות מאנשים</h3><span class="note">מחברים, ממשפחה ומאיתנו · ${ppl.length}</span></div>
  ${block(ppl,'p') || '<div class="empty">עוד אין כאן המלצות. שמעתן על מקום טוב? לחצו על <b>המלצה</b> למעלה וכתבו מי המליץ.</div>'}</section>
  <section class="card rsec"><div class="rhead"><h3>ההמלצות של Claude</h3><span class="note">${mine.length} המלצות</span></div>
  ${block(mine,'c') || '<p class="note">אין המלצות</p>'}</section>`;
}
function showRec(r) {
  const ds = days(r.country === 'TH' ? 'TH' : 'JP');
  const inCity = d => items.some(i => i.type === 'hotel' && i.date && d >= i.date && d < i.end && r.city && (i.city||'').includes(r.city));
  const best = ds.find(inCity);
  $('detBody').innerHTML = `<div class="dtop"><h2>${esc(r.title)}</h2>${X}</div>
  <p class="note">${esc([r.cat, r.city].filter(Boolean).join(' · '))} · ${r.by === 'Claude' ? 'המלצה של Claude' : 'ממליצה: ' + esc(r.by||'')}</p><p style="white-space:pre-wrap">${esc(r.text||'')}</p>
  <div class="btns"><a class="btn ghost" href="${esc(mapUrl({title:r.title, city:r.city, place:r.place}))}" target="_blank" rel="noopener">${ico('map-pin')} במפה</a>${okUrl(r.link)?`<a class="btn ghost" href="${esc(r.link)}" target="_blank" rel="noopener">אתר ${ico('arrow-up-left')}</a>`:''}<button class="btn ghost" id="recEdit">${ico('pencil')} עריכה</button></div>
  <label>להוסיף לתוכנית של יום<select id="recDay">${ds.map(d => `<option value="${d}"${d===best?' selected':''}>${esc(nice(d))}${inCity(d)?' · '+esc(r.city):''}</option>`).join('')}</select></label>
  <button class="btn" id="recAdd" style="margin-top:10px">${ico('plus')} הוספה ליום הזה</button>`;
  $('det').showModal();
  $('recEdit').onclick = () => { $('det').close(); openRec(r); };
  $('recAdd').onclick = async e => {
    const d = $('recDay').value, k = pk(r.country === 'TH' ? 'TH' : 'JP', d), t = planText(k);
    if (t.includes(r.title)) { toast('זה כבר בתוכנית של היום הזה'); return; }
    const b = e.currentTarget, text = (t.trim() ? t.trimEnd() + '\n' : '') + '• ' + r.title; b.disabled = true;
    drafts[k] = text; keepDrafts(); await flushPlan(k, true); $('det').close(); toast('נוסף לתוכנית של ' + sd(d) + ' ✓');
  };
}
function openRec(r) {
  recId = r?.id || null; $('rTitle').textContent = r ? 'עריכת המלצה' : 'המלצה חדשה'; $('rDel').hidden = !r;
  $('rDel').textContent = 'מחיקה'; delete $('rDel').dataset.sure;
  const f = {country: recFilter === 'TH' ? 'TH' : 'JP', cat: 'אוכל', by: me() || 'עמית', ...(r||{})};
  ['country','city','cat','by','title','text','link'].forEach(k => $('r_'+k).value = f[k] ?? '');
  $('rdlg').showModal();
}

function renderInfo() {
  const c = infoC, tab = infoTab;
  const head = `<h2 class="sec">${ico('info')} מידע חשוב</h2>
  <div class="chips">${[['JP','יפן'],['TH','תאילנד']].map(([k,l]) => `<button data-ic="${k}" class="${c===k?'on':''}">${l}</button>`).join('')}</div>
  <div class="chips">${[['info','מידע שימושי'],['gym','חדרי כושר'],['map','קובץ למפות']].map(([k,l]) => `<button data-it="${k}" class="${tab===k?'on':''}">${l}</button>`).join('')}</div>`;
  if (tab === 'map') return head + `<div class="card mapcard"><h3>כל המקומות במפות גוגל</h3>
    <p>קובץ אחד עם כל המלונות, שדות התעופה, הכרטיסים שהוזמנו, חדרי הכושר וההמלצות – של יפן וגם של תאילנד. הוא נוצר מחדש מהאתר בכל הורדה, אז תמיד מעודכן.</p>
    <button class="btn" id="dlMap">${ico('download')} הורדת הקובץ למפות גוגל</button>
    <ol><li>במחשב, נכנסות ל-<a href="https://www.google.com/maps/d/" target="_blank" rel="noopener">mymaps.google.com</a> ולוחצות <b>Create a new map</b>.</li>
    <li>לוחצות <b>Import</b> ובוחרות את הקובץ שהורדתן.</li>
    <li>כשהוא שואל על מיקום – מסמנות <b>Address</b>. על כותרת – <b>Name</b>.</li>
    <li>צבע לכל סוג: לוחצות על סמל המברשת ← <b>Group places by</b> ← <b>Category</b>.</li>
    <li>בטלפון: אפליקציית Google Maps ← <b>שמורים</b> ← <b>מפות</b>. כדי ששתיכן תראו אותה – משתפות אותה מכפתור השיתוף.</li></ol>
    <p class="note">אי אפשר לייבא קובץ ישירות לאפליקציית Google Maps בטלפון – רק דרך My Maps, ומשם המפה מופיעה באפליקציה.</p></div>`;
  if (tab === 'gym') {
    const g = gyms.filter(x => x.country === c).sort((a,b) => (a.ord||0) - (b.ord||0));
    const opt = o => `<div class="gopt"><span class="tag">${esc(o.label||'')}</span><b>${esc(o.name)}</b>
      <dl class="info">${[['כתובת',o.addr],['מרחק',o.walk],['מחיר',o.price],['שעות',o.hours],['הרשמה',o.reg],['הערות',o.notes],['טלפון',o.phone]].filter(([,v]) => v).map(([k,v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
      <div class="btns"><a class="btn ghost" href="${esc(mapUrl({title:o.name, place:o.place || (o.name + ' ' + (o.addr||''))}))}" target="_blank" rel="noopener">${ico('map-pin')} במפה</a>${okUrl(o.link)?`<a class="btn ghost" href="${esc(o.link)}" target="_blank" rel="noopener">אתר ${ico('arrow-up-left')}</a>`:''}</div></div>`;
    const f = files['gym'+c];
    return head + `<div class="card"><h3 style="margin-top:0">דברים שחשוב לדעת</h3><ul class="il">${(GYM_TIPS[c]||[]).map(x => `<li>${x}</li>`).join('')}</ul>${f?`<button class="btn ghost" data-file="${esc(f.fid)}" data-fname="${esc(f.name)}">${ico('paperclip')} הקובץ המקורי</button>`:''}</div>
    ${g.map(x => `<section class="gym"><div class="dh"><b>${esc(x.city)} · ${esc(x.hotel)}</b><span>${esc(x.nights||'')}</span></div>
      <p class="inh ${/^יש/.test(x.inHotel||'')?'yes':'no'}">חדר כושר במלון: <b>${esc(x.inHotel||'לא ידוע')}</b></p>
      ${x.note?`<p class="note">${esc(x.note)}</p>`:''}
      ${(x.opts||[]).map(opt).join('')}</section>`).join('') || '<p class="note">עוד אין מידע</p>'}`;
  }
  return head + `<div class="infos">${(INFO[c]||[]).map(s => `<div class="card isec"><h3>${s.ic} ${esc(s.t)}</h3><ul class="il">${s.l.map(x => `<li>${x.replace('{ימים}', days(c).length)}</li>`).join('')}</ul></div>`).join('')}</div>
  <h2 class="sec">${ico('pencil')} ההערות שלנו</h2><div class="card">${planBox('info-'+c, 'מספר פוליסה, טלפון חירום של הביטוח, דברים שגילינו בדרך…')}</div>`;
}

function mapCsv() {
  const rows = [['Name','Address','Category','Country','Dates','Notes']];
  const dt = i => [i.date && nice(i.date), i.end && nice(i.end)].filter(Boolean).join(' – ');
  const cc = c => c === 'TH' ? 'Thailand' : 'Japan';
  const addrOf = i => { const a = (i.info||[]).find(([k]) => k === 'כתובת')?.[1] || ''; return /^[\x00-\x7F]+$/.test(a) ? a : ''; };
  items.filter(i => i.type === 'hotel' && !isTodo(i)).forEach(i => rows.push([i.title, i.place || addrOf(i) || (i.title + ', ' + cityEn(i.city) + ', ' + cc(i.country)), '🏨 מלון', cc(i.country), dt(i), i.conf ? 'הזמנה ' + i.conf : '']));
  AIRPORTS.forEach(([n, a, c]) => rows.push([n, a, '✈ שדה תעופה', cc(c), '', '']));
  items.filter(i => (i.type === 'attraction' || i.type === 'food') && i.date && !isTodo(i)).forEach(i => rows.push([i.title, mapQ(i), '🎟 מוזמן', cc(i.country), dt(i), '']));
  items.filter(i => (i.type === 'attraction' || i.type === 'food') && isTodo(i) && i.place).forEach(i => rows.push([i.title, mapQ(i), '⏳ עוד להזמין', cc(i.country), dt(i), '']));
  gyms.forEach(g => (g.opts||[]).filter(o => o.place).forEach(o => rows.push([o.name, o.place, '🏋️ חדר כושר', cc(g.country), '', [o.label, o.price, o.hours].filter(Boolean).join(' · ')])));
  recs.filter(r => r.place).forEach(r => rows.push([r.title, r.place, (r.by === 'Claude' ? '✨ המלצה של Claude' : '💬 המלצה') , cc(r.country), '', [r.cat, r.text].filter(Boolean).join(' · ')]));
  const cell = v => { const t = String(v ?? '').replace(/[\r\n]+/g, ' ').trim(); return /[",]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
  return rows.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

/* who is going to pay for something that is not paid yet */
const payTxt = i => PEOPLE.includes(i.payer) ? 'תשלם: ' + i.payer : i.payer === 'both' ? 'כל אחת תשלם חצי' : '';
const isTransfer = i => String(i.title||'').startsWith('💸') && PEOPLE.includes(i.split);
function settle() {
  const paid = {}, owe = {}, sent = {}, got = {}; PEOPLE.forEach(p => { paid[p] = 0; owe[p] = 0; sent[p] = 0; got[p] = 0; });
  items.forEach(i => { const a = +i.amount; if (!a || !PEOPLE.includes(i.paidBy)) return; const ils = a*(rates[i.currency]||1);
    if (isTransfer(i)) { sent[i.paidBy] += ils; got[i.split] += ils; return; }
    paid[i.paidBy] += ils;
    if (!i.split || i.split === 'both') PEOPLE.forEach(p => owe[p] += ils/2); else owe[i.split] += ils; });
  const A = PEOPLE[0];
  return {paid, owe, sent, got, net: paid[A] + sent[A] - got[A] - owe[A]};
}
function renderMoney() {
  const {paid, owe, sent, got, net} = settle(), [A,B] = PEOPLE;
  const line = Math.abs(net) < 1 ? 'אתן מאוזנות 🎉' : (net > 0 ? `${B} חייבת ל${A}` : `${A} חייבת ל${B}`);
  const exp = items.filter(i => +i.amount).sort((a,b) => (a.date||'').localeCompare(b.date||''));
  const m0 = n => `<span class="nw">${Math.round(n).toLocaleString('he-IL')} ₪</span>`;
  const rowsM = [['שילמה על הוצאות', paid], ['החלק שלה', owe], ['העבירה לשנייה', sent], ['קיבלה מהשנייה', got]].filter(([,o]) => PEOPLE.some(p => o[p] > 0));
  const open = exp.filter(i => !i.paidBy && !isTransfer(i));
  const ilsOf = i => i.amount*(rates[i.currency]||1), sum = l => l.reduce((s,i) => s + ilsOf(i), 0);
  /* [type, icon, label, items], the most expensive kind first */
  const byType = l => Object.entries(TYPES).map(([k,[ic,lb]]) => [k, ic, k === 'other' ? 'קטנות ואחר' : lb, l.filter(i => (TYPES[i.type] ? i.type : 'other') === k)]).filter(g => g[3].length).sort((a,b) => sum(b[3]) - sum(a[3]));
  const real = exp.filter(i => !isTransfer(i)), cat = byType(real.filter(i => PEOPLE.includes(i.paidBy)));
  const small = exp.filter(isExp).reverse(), each = exp.filter(i => i.paidBy === 'agency');
  const xrow = i => `<div class="xr" role="button" tabindex="0" data-id="${esc(i.id)}"><div><b>${esc(disp(i))}</b><small>${esc([i.date && nice(i.date), isTransfer(i) ? 'העברה ל'+i.split : i.split && i.split !== 'both' ? 'רק '+i.split : '', ('items/'+i.id) in outbox && 'מחכה לאינטרנט'].filter(Boolean).join(' · '))}</small></div>
    <div class="xa"><b class="nw">${esc(money(i.amount,i.currency||'ILS'))}</b>${i.currency && i.currency !== 'ILS' ? `<small>≈ ${m0(i.amount*(rates[i.currency]||1))}</small>` : ''}${i.paidBy==='agency'?'<small>כל אחת לעצמה</small>':i.paidBy?`<span class="who">${esc(i.paidBy)}</span>`:payTxt(i)?`<span class="who next">${esc(payTxt(i))}</span>`:'<small>לא נקבע מי תשלם</small>'}</div></div>`;
  const person = p => { const l = real.filter(i => i.paidBy === p);
    return `<div class="card pp"><div class="pph"><h3>${esc(p)} שילמה</h3><b>${m0(sum(l))}</b></div>${byType(l).map(([k,ic,lb,g]) => `<details class="fold" data-k="${esc('pay-'+p+'-'+k)}"><summary>${ico(ic)}<span>${lb}</span><i>${g.length}</i><b>${m0(sum(g))}</b></summary>${g.map(xrow).join('')}</details>`).join('') || '<p class="note">עוד לא נרשם תשלום.</p>'}</div>`; };
  return `<h2 class="sec">${ico('wallet')} כסף וחשבון</h2>
  <div class="card"><div class="ow">${esc(line)}</div>${Math.abs(net)<1?'':`<div class="big">${m0(Math.abs(net))}</div>`}
  <table class="mini"><thead><tr><th></th>${PEOPLE.map(p => `<th>${esc(p)}</th>`).join('')}</tr></thead><tbody>${rowsM.map(([l,o]) => `<tr><td>${l}</td>${PEOPLE.map(p => `<td>${o[p] ? m0(o[p]) : '–'}</td>`).join('')}</tr>`).join('')}</tbody></table>
  <div class="btns"><button class="btn" data-exp="e">${ico('plus')} הוצאה</button><button class="btn ghost" data-exp="t">${ico('hand-coins')} החזרנו כסף</button></div>
  <details class="fold" data-k="rates"><summary>שערי מטבע (לשקל)</summary><div class="g3">${['JPY','THB','USD'].map(c => `<label>${{JPY:'ין יפני',THB:'באט',USD:'דולר'}[c]}<input class="rate" data-c="${c}" type="number" step="any" inputmode="decimal" value="${rates[c]}"></label>`).join('')}</div></details></div>
  ${open.length ? `<h2 class="sec">עוד לא שולם</h2><div class="xl">${open.map(xrow).join('')}</div><p class="note">כדי לקבוע מי תשלם, או לסמן ששולם: פותחות, ולוחצות "עריכה".</p>` : ''}
  ${cat.length ? `<h2 class="sec">מי שילמה על מה</h2><p class="note">הסכום המלא שכל אחת שילמה, לפני החלוקה ביניכן. לחיצה על שורה פותחת את הפירוט.</p><div class="pps">${PEOPLE.map(person).join('')}</div>
  <h2 class="sec">כמה עלה עד עכשיו</h2><div class="card"><table class="mini cost"><tbody>${cat.map(([,ic,l,g]) => `<tr><td>${ico(ic)} ${l}</td><td>${m0(sum(g))}</td></tr>`).join('')}<tr class="sum"><td>סך הכל לשתינו</td><td>${m0(sum(cat.flatMap(g => g[3])))}</td></tr></tbody></table></div>` : ''}
  ${small.length ? `<h2 class="sec">הוצאות והעברות</h2><div class="xl">${small.map(xrow).join('')}</div>` : ''}
  ${each.length ? `<h2 class="sec">כל אחת לעצמה</h2><div class="xl">${each.map(xrow).join('')}</div>` : ''}
  ${exp.length ? '' : '<p class="empty">עוד אין הוצאות. הראשונה נכנסת בכפתור "הוצאה".</p>'}
  <p class="note">"כל אחת לעצמה" ו"עוד לא שולם" לא נכנסים לחשבון.</p>`;
}
/* the money of the country the day is in */
const curOf = t => t >= ranges.TH[0] && t <= ranges.TH[1] ? 'THB' : t >= ranges.JP[0] && t <= ranges.JP[1] ? 'JPY' : 'ILS';
function openExp(kind) {
  $('efrm').reset(); $('e_kind').value = kind; $('e_who').value = me() || 'עמית'; $('e_date').value = fd(new Date());
  $('e_cur').value = kind === 't' ? 'ILS' : curOf(fd(new Date()));
  $('eTitle').textContent = kind === 't' ? 'החזרנו כסף' : 'הוצאה חדשה';
  $('e_whoL').firstChild.textContent = kind === 't' ? 'מי העבירה' : 'מי שילמה';
  $('e_nameL').hidden = $('e_splitL').hidden = kind === 't'; $('e_name').required = kind !== 't';
  $('edlg').showModal();
}

/* ---------- my own expenses: only the person using this phone, never part of the shared account ---------- */
const MCAT = {food:['utensils','אוכל'], shop:['shopping-bag','קניות'], ride:['train-front','תחבורה'], fun:['ferris-wheel','אטרקציות ובילוי'], other:['tag','אחר']};
const mcat = x => MCAT[x.cat] ? x.cat : 'other';
const mineOf = who => mine.filter(x => x.by === who && +x.amount > 0);
function renderMine() {
  const who = me();
  const head = `<h2 class="sec">${ico('wallet')} ההוצאות שלי</h2>`;
  if (!who) return head + `<p class="empty">קודם בוחרים מי משתמשת במכשיר הזה.<br><button class="btn sm swme2">מי אני?</button></p>`;
  const l = mineOf(who).sort((a,b) => (b.date||'').localeCompare(a.date||'') || (b.created||'').localeCompare(a.created||''));
  const ils = x => +x.amount * (rates[x.currency] || 1), sum = a => a.reduce((s,x) => s + ils(x), 0);
  const m0 = n => `<span class="nw">${Math.round(n).toLocaleString('he-IL')} ₪</span>`;
  const today = fd(new Date()), tl = l.filter(x => x.date === today);
  const byCur = {}; l.forEach(x => byCur[x.currency||'ILS'] = (byCur[x.currency||'ILS']||0) + +x.amount);
  const cats = Object.entries(MCAT).map(([k,[ic,lb]]) => [ic, lb, l.filter(x => mcat(x) === k)]).filter(g => g[2].length).sort((a,b) => sum(b[2]) - sum(a[2]));
  const land = [['JP','יפן'],['TH','תאילנד']].map(([c,lb]) => [lb, l.filter(x => (x.country || (x.date >= ranges.TH[0] ? 'TH' : 'JP')) === c)]).filter(g => g[1].length);
  const days = []; l.forEach(x => { const d = days.find(g => g[0] === (x.date||'')); d ? d[1].push(x) : days.push([x.date||'', [x]]); });
  const row = x => { const [ic, lb] = MCAT[mcat(x)];
    return `<div class="xr" role="button" tabindex="0" data-mine="${esc(x.id)}"><div><b>${ico(ic)} ${esc(x.title || lb)}</b><small>${esc([x.title ? lb : '', ('mine/'+x.id) in outbox && 'מחכה לאינטרנט'].filter(Boolean).join(' · '))}</small></div>
    <div class="xa"><b class="nw">${esc(money(x.amount, x.currency||'ILS'))}</b>${x.currency && x.currency !== 'ILS' ? `<small>≈ ${m0(ils(x))}</small>` : ''}</div></div>`; };
  return head + `<p class="note">רק ההוצאות של ${esc(who)} בטיול עצמו, לעצמה. הן לא נכנסות לחשבון המשותף בדף "כסף".</p>
  <div class="card"><div class="ow">הוצאתי עד עכשיו</div><div class="big">${m0(sum(l))}</div>
  ${Object.keys(byCur).length > 1 || !byCur.ILS ? `<p class="note">${Object.entries(byCur).map(([c,n]) => esc(money(n,c))).join(' · ')}</p>` : ''}
  ${tl.length ? `<p class="note">היום: <b>${m0(sum(tl))}</b> (${tl.length === 1 ? 'הוצאה אחת' : tl.length + ' הוצאות'})</p>` : ''}
  <div class="btns"><button class="btn" data-mine-add>${ico('plus')} הוצאה שלי</button></div></div>
  ${cats.length ? `<h2 class="sec">על מה</h2><div class="card"><table class="mini cost"><tbody>${cats.map(([ic,lb,g]) => `<tr><td>${ico(ic)} ${lb} <small class="note">(${g.length})</small></td><td>${m0(sum(g))}</td></tr>`).join('')}
    ${land.length > 1 ? land.map(([lb,g]) => `<tr class="sub"><td>ב${lb}</td><td>${m0(sum(g))}</td></tr>`).join('') : ''}</tbody></table></div>` : ''}
  ${days.map(([d,g]) => `<div class="dh mday"><b>${esc(d ? nice(d) : 'בלי תאריך')}</b><span>${m0(sum(g))}</span></div><div class="xl">${g.map(row).join('')}</div>`).join('')
    || '<p class="empty">עוד אין כאן כלום. כל קפה, מזכרת או נסיעה – "הוצאה שלי", וזה נכנס לכאן.</p>'}
  <p class="note">הסכומים בשקלים לפי שערי המטבע בדף "כסף".</p>`;
}
/* the country's money on that day; before the trip that is Japan's */
const myCur = d => d && d < ranges.JP[0] ? 'JPY' : curOf(d);
function openMine(x) {
  mineId = x?.id || null; $('myfrm').reset();
  $('myTitle').textContent = x ? 'עריכת הוצאה' : 'הוצאה שלי'; $('myDel').hidden = !x; $('myDel').textContent = 'מחיקה'; delete $('myDel').dataset.sure;
  const t = fd(new Date());
  $('my_amount').value = x?.amount ?? ''; $('my_cur').value = x?.currency || myCur(t); delete $('my_cur').dataset.set; $('my_title').value = x?.title || ''; $('my_date').value = x?.date || t;
  ($('myfrm').querySelector(`input[name=my_cat][value="${x ? mcat(x) : 'food'}"]`)).checked = true;
  $('mydlg').showModal(); if (!x) setTimeout(() => $('my_amount').focus(), 50);
}

/* ---------- files ---------- */
const allFids = () => { const m = new Map(); items.forEach(i => { if (i.fileId) m.set(i.fileId, i.fileName||''); (i.files||[]).forEach(f => m.set(f.fid, f.name||'')); }); Object.values(files).forEach(f => f?.fid && m.set(f.fid, f.name||'')); return [...m]; };
const fkey = id => new URL('__file/' + encodeURIComponent(id), location.href.split('#')[0]).href;
/* a file comes from the phone if it was saved there, otherwise from the network (and is then kept) */
async function getFile(id) {
  let c = null; try { c = await caches.open('trip-files'); const hit = await c.match(fkey(id)); if (hit) return await hit.blob(); } catch {}
  const f = await rpc('file_get', {p: pw, fid: id}, FILE_MS);
  const bin = atob(f.b64), arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  const blob = new Blob([arr], {type: f.type});
  try { await c?.put(fkey(id), new Response(blob, {headers: {'Content-Type': f.type || 'application/octet-stream'}})); } catch {}
  return blob;
}
async function openFile(id, name) {
  /* the window must open right on the tap: phones block one that opens later */
  const w = window.open('', '_blank');
  try { w.document.write('<meta name="viewport" content="width=device-width"><p dir="rtl" style="font:18px sans-serif;padding:24px">פותח את הקובץ…</p>'); } catch {}
  try {
    const blob = await getFile(id), url = URL.createObjectURL(blob);
    if (w && /^(image\/(?!svg)|application\/pdf)/.test(blob.type)) { w.location.href = url; return; }
    w?.close();
    const a = document.createElement('a'); a.href = url; a.download = name || 'file'; document.body.append(a); a.click(); a.remove();
  } catch (e) { w?.close(); toast('לא הצלחתי לפתוח את הקובץ. יש אינטרנט?', 1); }
}
async function saveAll() {
  const b = $('saveAll'), l = allFids(); b.disabled = true; let ok = 0;
  for (const [id] of l) { try { await getFile(id); if (await (await caches.open('trip-files')).match(fkey(id))) ok++; } catch {} if ($('offs')) $('offs').textContent = `שומר… ${ok} מתוך ${l.length}`; }
  if ($('offs')) $('offs').textContent = ok === l.length ? `✅ כל ${ok} הקבצים שמורים בטלפון הזה` : `נשמרו ${ok} מתוך ${l.length}. כדאי לנסות שוב`;
  if ($('saveAll')) $('saveAll').disabled = false;
}
const toB64 = file => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(file); });

/* ---------- dialogs ---------- */
function openForm(it) {
  editId = it?.id || null; $('fTitle').textContent = it ? 'עריכה' : 'הוספה'; $('fDel').hidden = !it;
  $('fDel').textContent = 'מחיקה'; delete $('fDel').dataset.sure;
  const country = page === 'thailand' ? 'TH' : 'JP';
  const f = {type:'attraction', country, currency: country==='JP'?'JPY':'THB', split:'both', ...(it||{})};
  [['type','type'],['country','country'],['title','title'],['date','date'],['end','end'],['time','time'],['city','city'],['conf','conf'],['addr','addr'],['link','link'],['amount','amount'],['cur','currency'],['paid','paidBy'],['payer','payer'],['split','split'],['notes','notes'],['bookby','bookBy'],['prio','prio']].forEach(([i,k]) => $('f_'+i).value = f[k] ?? '');
  $('f_title').value = bare(f.title); $('f_state').value = it && isTodo(it) ? 'todo' : 'ok';
  $('f_big').value = f.big == null ? '' : String(f.big === true || f.big === 'true');
  $('f_info').value = (f.info || []).map(([k,v]) => (k ? k + ': ' : '') + String(v ?? '').replace(/\s*\n\s*/g, ' · ')).join('\n');
  $('f_file').value = ''; $('f_payerL').hidden = !!$('f_paid').value;
  $('f_cur_file').textContent = it?.fileName ? 'קובץ קיים: ' + it.fileName + ' (קובץ חדש יחליף אותו)' : '';
  $('dlg').showModal();
}
$('f_paid').addEventListener('change', () => { $('f_payerL').hidden = !!$('f_paid').value; });
const notesHtml = t => String(t).split('\n').map((l,n) => /^[☐☑]/.test(l) ? `<label class="ck"><input type="checkbox" data-ck="${n}"${l[0]==='☑'?' checked':''}><span>${esc(l.slice(1).trim())}</span></label>` : `<p>${esc(l)}</p>`).join('');
function showDet(it) {
  const [ic, lb] = TYPES[it.type] || TYPES.other;
  const link = okUrl(it.link) ? `<a class="btn${isTodo(it)?'':' ghost'}" href="${esc(it.link)}" target="_blank" rel="noopener">${isTodo(it)?'לאתר ההזמנה':'קישור'} ${ico('arrow-up-left')}</a>` : '';
  const file = (it.fileId ? `<button class="btn ghost" id="dFile">${ico('paperclip')} ${esc(it.fileName || 'פתיחת כרטיס')}</button>` : '') + (it.files||[]).map(f => `<button class="btn ghost" data-file="${esc(f.fid)}" data-fname="${esc(f.name)}">${ico('paperclip')} ${esc(f.label || f.name)}</button>`).join('');
  $('detBody').innerHTML = `<div class="dtop"><h2>${esc(disp(it))}</h2>${X}</div>
  <p class="note">${ico(ic)} ${esc([it.date && nice(it.date) + (it.end ? ' – ' + nice(it.end) : ''), /^00:0[01]$/.test(it.time||'') ? '' : it.time, it.city].filter(Boolean).join(' · '))}</p>
  ${isTodo(it) ? `<p class="dl">עוד לא הוזמן · ${dueBy(it) === NODATE ? '' : `להזמין עד <b>${esc(nice(dueBy(it)))}</b> · `}${isBig(it)?'הזמנה גדולה (לפני הטיסה)':'הזמנה קטנה (עד 3 ימים לפני)'}</p>` : (it.type==='hotel'||it.type==='flight' ? `<p class="note">${ico('circle-check')} מאושר</p>` : '')}
  ${it.missing?.length ? `<div class="miss">חסר: ${it.missing.map(esc).join(' · ')}<br><small>אפשר לשלוח את מה שחסר דרך "העלאת הזמנה".</small></div>` : ''}
  ${it.conf?`<p>מספר הזמנה: <b>${esc(it.conf)}</b></p>`:''}
  ${it.info?.length ? `<dl class="info">${it.info.map(([k,v]) => `${k ? `<dt>${esc(k)}</dt>` : ''}<dd${k ? '' : ' class="w"'}>${esc(v)}</dd>`).join('')}</dl>` : (it.addr?`<p>${esc(it.addr)}</p>`:'')}
  <div class="btns">${file}${link}${(it.addr || it.place || it.type==='hotel' || it.type==='attraction' || it.type==='food') ? `<a class="btn ghost" href="${esc(mapUrl(it))}" target="_blank" rel="noopener">${ico('map-pin')} במפה</a>` : ''}</div>
  ${+it.amount?`<p>${ico('wallet')} ${esc(money(it.amount,it.currency||'ILS'))} · ${esc(it.paidBy==='agency'?'כל אחת לעצמה':it.paidBy?'שילמה: '+it.paidBy:['עוד לא שולם', payTxt(it)].filter(Boolean).join(' · '))}</p>`:''}
  ${it.notes?(it.info?.length?`<details><summary class="note">הערות נוספות</summary><p style="white-space:pre-wrap">${esc(it.notes)}</p></details>`:`<div class="nts">${notesHtml(it.notes)}</div>`):''}
  ${isTodo(it) ? `<div class="btns"><button class="btn up" id="dUp">${ico('upload')} הזמנו! העלאת האישור</button><button class="btn ghost" id="dDone">${ico('check')} סידרנו, בלי קובץ</button></div>` : ''}
  <div class="btns"><button class="btn ghost" id="dEdit">${ico('pencil')} עריכה</button></div>`;
  $('det').showModal();
  $('dEdit').onclick = () => { $('det').close(); openForm(items.find(i => i.id === it.id) || it); };
  if (isTodo(it)) {
    $('dUp').onclick = () => { $('det').close(); openUpload(disp(it)); };
    $('dDone').onclick = async e => {
      const b = e.currentTarget; if (b.disabled) return; if (!b.dataset.sure) { b.dataset.sure = 1; e.target.textContent = 'להוריד מהרשימה? לחצו שוב'; return; }
      const n = {...(items.find(i => i.id === it.id) || it)}; delete n.id;
      n.title = bare(n.title); n.notes = '✅ סודר' + (n.notes ? '\n' + n.notes.replace(/^⏳\s*/,'').replace(/^(עוד לא הוזמן|רעיון – לא הוזמן)\s*·?\s*/,'') : ''); n.bookBy = ''; n.prio = '';
      b.disabled = true;
      try { await save('items/'+it.id, n); $('det').close(); render(); toast('יופי! ירד מהרשימה ✓'); } catch (err) { b.disabled = false; failed(err); }
    };
  }
  $('detBody').querySelectorAll('[data-ck]').forEach(b => b.onchange = async () => {
    const cur = items.find(i => i.id === it.id) || it, l = String(cur.notes).split('\n'), txt = b.nextElementSibling.textContent;
    const n = (l[+b.dataset.ck]||'').slice(1).trim() === txt ? +b.dataset.ck : l.findIndex(x => /^[☐☑]/.test(x) && x.slice(1).trim() === txt); if (n < 0) return;
    l[n] = (b.checked ? '☑' : '☐') + l[n].slice(1); const v = {...cur, notes: l.join('\n')}; delete v.id;
    try { await save('items/'+it.id, v); render(); } catch (err) { b.checked = !b.checked; failed(err); }
  });
  if (it.fileId) $('dFile').onclick = () => openFile(it.fileId, it.fileName);
  $('detBody').querySelectorAll('[data-file]').forEach(b => b.onclick = () => openFile(b.dataset.file, b.dataset.fname));
}

/* ---------- events ---------- */
document.querySelectorAll('.addbtn').forEach(b => b.onclick = () => $('adlg').showModal());
$('more').onclick = () => $('mdlg').showModal();
document.querySelectorAll('dialog').forEach(d => d.addEventListener('click', e => { if ((e.target === d && !d.querySelector('form') && (d.id !== 'wdlg' || me())) || e.target.closest('[data-x]')) d.close(); }));
$('mdlg').addEventListener('click', e => { if (e.target.closest('a')) $('mdlg').close(); });
$('adlg').addEventListener('click', e => { const a = e.target.closest('[data-add]')?.dataset.add; if (!a) return; $('adlg').close(); ({up: () => openUpload(), exp: () => openExp('e'), mine: () => openMine(null), rec: () => openRec(null), man: () => openForm(null), paste: openPaste})[a](); });
$('wdlg').addEventListener('click', e => { const w = e.target.closest('[data-me]')?.dataset.me; if (!w) return; localStorage.setItem('trip_me', w); $('wdlg').close(); $('whoami').textContent = w; toast('היי ' + w + ' 👋'); });
document.querySelectorAll('.swme').forEach(b => b.onclick = e => { e.preventDefault(); $('mdlg').close(); $('wdlg').showModal(); });
$('wdlg').addEventListener('cancel', e => { if (!me()) e.preventDefault(); });
$('whoami').textContent = me() || '?';
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('[role=button]')) { e.preventDefault(); e.target.click(); } });
$('view').addEventListener('toggle', e => { const k = e.target.dataset?.k; if (k) folds[k] = e.target.open; }, true);
$('view').addEventListener('click', e => {
  if (e.target.closest('a.go')) return;
  const dy = e.target.closest('#daynav a'); if (dy) { e.preventDefault(); const h = dy.getAttribute('href'); history.replaceState(null, '', h); document.getElementById(h.split('-').slice(1).join('-'))?.scrollIntoView({behavior: smooth()}); return; }
  if (e.target.closest('[data-up]')) { openUpload(); return; }
  if (e.target.closest('#saveAll')) { saveAll(); return; }
  const ex = e.target.closest('[data-exp]'); if (ex) { openExp(ex.dataset.exp); return; }
  if (e.target.closest('[data-mine-add]')) { openMine(null); return; }
  const mi = e.target.closest('[data-mine]'); if (mi) { const x = mine.find(m => m.id === mi.dataset.mine); if (x) openMine(x); return; }
  if (e.target.closest('.swme2')) { $('wdlg').showModal(); return; }
  const pe = e.target.closest('[data-pe]'); if (pe) { editing = pe.dataset.pe; render(); const t = document.querySelector('textarea.plan'); t?.focus(); t?.setSelectionRange(t.value.length, t.value.length); return; }
  const pn = e.target.closest('[data-pdone]'); if (pn) { flushPlan(pn.dataset.pdone); editing = null; render(); return; }
  if (e.target.closest('[data-check]')) { ask(); return; }
  if (e.target.closest('[data-ask]')) { const q = askDraft.trim(); if (q) ask(q); else document.querySelector('[data-ask-in]').focus(); return; }
  const ro = e.target.closest('[data-rv-open]'); if (ro) { rvDraft[ro.dataset.rvOpen] = ''; render(); document.querySelector(`[data-rv-in="${ro.dataset.rvOpen}"]`)?.focus(); return; }
  const rs = e.target.closest('[data-rv-send]'), rd = e.target.closest('[data-rv-done]');
  if (rs || rd) {
    const id = (rs || rd).dataset[rs ? 'rvSend' : 'rvDone'], r = review.find(x => x.id === id); if (!r) return;
    const txt = document.querySelector(`[data-rv-in="${id}"]`)?.value.trim() || '';
    if (rs && !txt) { document.querySelector(`[data-rv-in="${id}"]`)?.focus(); return; }
    const btn = rs || rd; btn.disabled = true;
    const by = me() || 'עמית', now = new Date().toISOString();
    const nr = {...r}; delete nr.id;
    if (txt) { nr.answer = (r.answer && r.status === 'answered' ? r.answer + ' / ' : '') + txt; nr.answerBy = by; nr.answeredAt = now; nr.status = 'answered'; }
    if (rd) { nr.status = 'done'; nr.doneAt = now; nr.doneBy = by; }
    save('review/' + id, nr).then(() => { delete rvDraft[id]; render(); toast(rd ? 'סומן כטופל ✓' : 'נשלח ✓ Claude יענה בבדיקה הבאה'); }).catch(err => { btn.disabled = false; failed(err); });
    return;
  }
  const fb = e.target.closest('[data-f]'); if (fb) { bookFilter = fb.dataset.f; render(); return; }
  const fs = e.target.closest('[data-fs]'); if (fs) { bookState = fs.dataset.fs; render(); return; }
  const ic = e.target.closest('[data-ic]'); if (ic) { infoC = ic.dataset.ic; render(); return; }
  const itb = e.target.closest('[data-it]'); if (itb) { infoTab = itb.dataset.it; render(); return; }
  const fl = e.target.closest('[data-file]'); if (fl) { openFile(fl.dataset.file, fl.dataset.fname); return; }
  if (e.target.closest('#dlMap')) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([mapCsv()], {type:'text/csv;charset=utf-8'})); a.download = 'trip-map.csv'; document.body.append(a); a.click(); a.remove(); return; }
  const rf = e.target.closest('[data-rf]'); if (rf) { recFilter = rf.dataset.rf; render(); return; }
  if (e.target.closest('#addRec')) { openRec(null); return; }
  const rc = e.target.closest('[data-rid]'); if (rc) { const r = recs.find(x => x.id === rc.dataset.rid); if (r) showRec(r); return; }
  const r = e.target.closest('[data-id]'); if (r) { const it = items.find(i => i.id === r.dataset.id); if (it) showDet(it); }
});
async function flushPlan(d, quiet) {
  clearTimeout(timers[d]); delete timers[d]; if (drafts[d] == null) return; const v = drafts[d];
  try { await save('plans/'+d, {text: v}); if (drafts[d] === v) { delete drafts[d]; keepDrafts(); } if (!quiet) toast('נשמר ✓'); }
  catch (e) { offline(e); if (!quiet) toast('נשמר בטלפון, יעלה לבד כשיחזור החיבור'); }
}
$('view').addEventListener('input', e => {
  const t = e.target;
  if (t.tagName === 'TEXTAREA') grow(t);
  if ('askIn' in t.dataset) askDraft = t.value;
  if (t.dataset.rvIn) rvDraft[t.dataset.rvIn] = t.value;
  if (t.id === 'bq') { bookQ = t.value; filterBook(); }
  if (t.classList.contains('plan')) { const d = t.dataset.d; drafts[d] = t.value; keepDrafts(); clearTimeout(timers[d]); timers[d] = setTimeout(() => flushPlan(d), 1200); }
  if (t.classList.contains('rate') && +t.value > 0) { rates[t.dataset.c] = +t.value; const r = {...rates}; clearTimeout(timers.r); timers.r = setTimeout(() => save('meta/rates', r).then(() => { if (typing()) dirty = true; else render(); toast('נשמר ✓'); }).catch(failed), 1000); }
});
$('view').addEventListener('focusout', () => setTimeout(() => { if (dirty && !typing()) render(); }, 400));
onSubmit('efrm', async () => {
  const g = i => $('e_'+i).value.trim(), t = g('kind') === 't', other = PEOPLE.find(p => p !== g('who'));
  if (!(+g('amount') > 0)) { toast('חסר סכום', 1); return; }
  const it = {type:'other', country: g('date') >= ranges.TH[0] ? 'TH' : 'JP', title: t ? `💸 ${g('who')} העבירה ל${other}` : g('name'), created: new Date().toISOString(), date: g('date'), amount: g('amount'), currency: g('cur'), paidBy: g('who'), split: t ? other : g('split'), notes: ''};
  try { const sent = await save('items/i' + Date.now().toString(36) + Math.random().toString(36).slice(2,6), it, true); $('edlg').close(); render(); toast(sent ? 'נוסף ✓' : 'נשמר בטלפון, יעלה לבד כשיחזור החיבור'); }
  catch (err) { failed(err); }
});
onSubmit('myfrm', async () => {
  const amount = $('my_amount').value.trim(), date = $('my_date').value;
  if (!(+amount > 0)) { toast('חסר סכום', 1); $('my_amount').focus(); return; }
  const old = mine.find(m => m.id === mineId) || {}, isNew = !mineId;
  const x = {by: old.by || me(), title: $('my_title').value.trim(), amount, currency: $('my_cur').value, cat: $('myfrm').querySelector('input[name=my_cat]:checked')?.value || 'other',
    date, country: date && date >= ranges.TH[0] ? 'TH' : 'JP', created: old.created || new Date().toISOString()};
  const id = mineId || ('m' + Date.now().toString(36) + Math.random().toString(36).slice(2,6));
  try { const sent = await save('mine/' + id, x, isNew); $('mydlg').close(); render(); toast(sent ? (isNew ? 'נוסף ✓' : 'נשמר ✓') : 'נשמר בטלפון, יעלה לבד כשיחזור החיבור'); }
  catch (err) { failed(err); }
});
$('my_cur').addEventListener('change', () => { $('my_cur').dataset.set = 1; });
$('my_date').addEventListener('change', () => { if (!mineId && !$('my_cur').dataset.set && $('my_date').value) $('my_cur').value = myCur($('my_date').value); });
$('myDel').onclick = async () => {
  if (!$('myDel').dataset.sure) { $('myDel').dataset.sure = 1; $('myDel').textContent = 'למחוק? לחצו שוב'; return; }
  try { await del('mine/' + mineId); $('mydlg').close(); render(); toast('נמחק'); } catch { toast('לא נמחק – אין חיבור', 1); }
};
onSubmit('frm', async () => {
  const g = i => $('f_'+i).value.trim();
  const old = items.find(i => i.id === editId) || {};
  const {id: _i, ...keep} = old;
  if (g('end') && g('date') && g('end') < g('date')) { toast('תאריך הסיום לפני תאריך ההתחלה', 1); $('f_end').focus(); return; }
  const todo = g('state') === 'todo', same = editId && todo === isTodo(old);
  const title = same && g('title') === bare(old.title) ? old.title : (todo ? '⏳ ' : '') + g('title');
  const notes = todo ? g('notes') : g('notes').replace(/^⏳\s*/, '');
  const it = {...keep, type:g('type'), country:g('country'), title, date:g('date'), end:g('end'), time:g('time'), city:g('city'), conf:g('conf'), addr:g('addr'), link:g('link'), amount:g('amount'), currency:g('cur'), paidBy:g('paid'), payer:g('paid') ? '' : g('payer'), split:g('split'), notes, bookBy:g('bookby'), prio:g('prio'), big: g('big') === '' ? null : g('big') === 'true', place: old.place || '', info:g('info').split('\n').map(l => l.trim()).filter(Boolean).map(l => { const m = l.indexOf(':'); return m > 0 ? [l.slice(0,m).trim(), l.slice(m+1).trim()] : ['', l]; }), fileId:old.fileId||'', fileName:old.fileName||''};
  const file = $('f_file').files[0];
  try {
    if (file) {
      if (file.size > 8e6) { toast('הקובץ גדול מ-8MB', 1); return; }
      const fid = 'f' + Date.now().toString(36);
      await rpc('file_put', {p: pw, fid, fname: file.name, ftype: file.type || 'application/octet-stream', data: await toB64(file)}, FILE_MS);
      it.fileId = fid; it.fileName = file.name;
    }
    const id = editId || ('i' + Date.now().toString(36) + Math.random().toString(36).slice(2,6));
    const sent = await save('items/'+id, it, !editId);
    $('dlg').close(); render(); toast(sent ? 'נשמר ✓' : 'נשמר בטלפון, יעלה לבד כשיחזור החיבור');
  } catch (err) { failed(err); }
});
$('fDel').onclick = async () => {
  if (!$('fDel').dataset.sure) { $('fDel').dataset.sure = 1; $('fDel').textContent = 'למחוק? לחצו שוב'; return; }
  try { await del('items/'+editId); $('dlg').close(); render(); toast('נמחק'); } catch { toast('לא נמחק – אין חיבור', 1); }
};

onSubmit('ufrm', async () => {
  const fl = [...$('u_files').files];
  if (!fl.length) { $('u_msg').textContent = 'צריך לבחור לפחות קובץ אחד'; return; }
  if (fl.some(f => f.size > 8e6)) { $('u_msg').textContent = 'אחד הקבצים גדול מ-8MB'; return; }
  try {
    const id = 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2,5), up = [];
    for (const [n, f] of fl.entries()) {
      $('u_msg').textContent = `מעלה ${n+1} מתוך ${fl.length}…`;
      const fid = id + '-' + n;
      await rpc('file_put', {p: pw, fid, fname: f.name, ftype: f.type || 'application/octet-stream', data: await toB64(f)}, FILE_MS);
      up.push({fid, name: f.name, type: f.type});
    }
    await save('inbox/' + id, {created: new Date().toISOString(), by: $('u_by').value, paidBy: $('u_paid').value, note: $('u_note').value.trim(), files: up, status: 'new'});
    $('udlg').close(); render(); toast('הועלה ✓ Claude יכניס את הפרטים');
  } catch (err) { $('u_msg').textContent = err.offline ? 'ההעלאה נקטעה – אין חיבור. אפשר לנסות שוב' : 'תקלה בשרת, ההעלאה לא הושלמה. אפשר לנסות שוב'; }
});

onSubmit('rfrm', async () => {
  const {id: _r, ...r} = recs.find(x => x.id === recId) || {};
  ['country','city','cat','by','title','text','link'].forEach(k => r[k] = $('r_'+k).value.trim());
  const id = recId || ('r' + Date.now().toString(36) + Math.random().toString(36).slice(2,6));
  try { const sent = await save('recs/'+id, r, !recId); $('rdlg').close(); render(); toast(sent ? 'נשמר ✓' : 'נשמר בטלפון, יעלה לבד כשיחזור החיבור'); }
  catch (err) { failed(err); }
});
$('rDel').onclick = async () => {
  if (!$('rDel').dataset.sure) { $('rDel').dataset.sure = 1; $('rDel').textContent = 'למחוק? לחצו שוב'; return; }
  try { await del('recs/'+recId); $('rdlg').close(); render(); toast('נמחק'); } catch { toast('לא נמחק – אין חיבור', 1); }
};

/* ---------- paste a plan for many days at once ---------- */
/* a line that is only a date ("25.1", "יום ב׳ 25.1:") opens a day; everything until the next date belongs to it */
function parsePlan(txt) {
  const out = new Map(), lost = []; let cur = null;
  for (const raw of String(txt).split(/\r?\n/)) {
    const l = raw.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').trimEnd();
    const m = l.match(/^[\s*#•-]*(?:(?:יום|שבת)[^\d]*)?(\d{1,2})[./](\d{1,2})(?:[./]\d{2,4})?[\s*:]*$/);
    if (!m) { if (cur) cur.push(l); continue; }
    let key = null;
    for (const c of ['TH','JP']) for (const y of new Set(ranges[c].map(d => d.slice(0,4)))) {
      const d = y + '-' + m[2].padStart(2,'0') + '-' + m[1].padStart(2,'0');
      if (!key && d >= ranges[c][0] && d <= ranges[c][1] && fd(pd(d)) === d) key = pk(c, d);
    }
    if (!key) { lost.push(m[1] + '.' + m[2]); cur = null; continue; }
    if (!out.has(key)) out.set(key, []); cur = out.get(key);
  }
  const all = [...out].map(([k, l]) => [k, l.join('\n').trim()]).filter(([, t]) => t);
  return {add: all.filter(([k]) => !planText(k).trim()), keep: all.filter(([k]) => planText(k).trim()), lost};
}
const keyDay = k => sd(k.slice(-10));
function pasteInfo() {
  const {add, keep, lost} = parsePlan($('p_text').value), n = add.length;
  $('pSend').disabled = !n;
  $('p_msg').textContent = !$('p_text').value.trim() ? '' : !n && !keep.length && !lost.length ? 'לא מצאתי תאריכים. כל יום צריך להתחיל בשורה עם התאריך, למשל 25.1' : [
    n ? (n === 1 ? 'יום אחד יתמלא: ' : n + ' ימים יתמלאו: ') + keyDay(add[0][0]) + (n > 1 ? ' עד ' + keyDay(add[n-1][0]) : '') : 'אין ימים ריקים למלא',
    keep.length && 'כבר כתוב בהם ולא ישתנו: ' + keep.map(([k]) => keyDay(k)).join(', '),
    lost.length && 'לא בתאריכי הטיול: ' + lost.join(', ')].filter(Boolean).join('. ');
}
function openPaste() { $('pfrm').reset(); pasteInfo(); $('pdlg').showModal(); }
$('p_text').addEventListener('input', pasteInfo);
onSubmit('pfrm', async () => {
  let n = 0, total = 0;
  try {
    await load();                                  // the newest copy first, so nothing written on the other phone is covered
    const {add} = parsePlan($('p_text').value); total = add.length;
    for (const [k, text] of add) {
      if (planText(k).trim()) continue;
      $('p_msg').textContent = `מכניס יום ${n + 1} מתוך ${total}…`;
      await save('plans/' + k, {text}); n++;
    }
    $('pdlg').close();
    if (add.length) { const h = add[0][0].slice(-10) >= ranges.TH[0] ? '#thailand' : '#japan'; if (location.hash === h) render(); else location.hash = h; }
    toast(n === 1 ? 'יום אחד התמלא ✓' : n + ' ימים התמלאו ✓');
  } catch (e) {
    if (e.message === 'bad password') return wrongPw();
    render(); $('p_msg').textContent = (e.offline ? 'אין חיבור' : 'תקלה בשרת') + (n ? `. נכנסו ${n} מתוך ${total}` : '') + '. אפשר ללחוץ שוב, וימים שכבר נכנסו לא ייכתבו פעמיים';
  }
});

/* ---------- start ---------- */
if (pw) { const c = readCache(); if (c?.docs) { absorb(c.docs); showApp(); } tryLogin(pw); } else showLogin();
const refresh = () => load().catch(e => e.message === 'bad password' ? wrongPw() : offline(e));
addEventListener('online', () => { if (pw && !$('app').hidden) refresh(); });
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});
setInterval(() => { if (pw && !$('app').hidden && !document.querySelector('dialog[open]') && document.visibilityState === 'visible') refresh(); }, 30000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') Object.keys(drafts).forEach(k => flushPlan(k, true)); if (document.visibilityState === 'visible' && pw && !$('app').hidden) refresh(); });
}
