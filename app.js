{
const PEOPLE = ['עמית', 'לינוי'];
const ONE = {flight:'טיסה',hotel:'מלון',attraction:'אטרקציה',transport:'תחבורה',food:'אוכל',other:''};
const TYPES = {flight:['✈','טיסות'],hotel:['🏨','מלונות'],attraction:['★','אטרקציות'],transport:['🚆','תחבורה'],food:['🍜','אוכל'],other:['•','אחר']};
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
const dl = () => { const f = firstFlight(); return f ? minus(f.date, 1) : '9999-12-31'; };
const isBig = i => i.big === true || i.big === 'true' || (i.big == null && (i.type === 'hotel' || i.type === 'flight'));
const minus = (d, n) => { const x = pd(d); x.setDate(x.getDate() - n); return fd(x); };
/* big things (hotels, flights, parks, busy restaurants): before the flight · small things: at the latest 3 days before their date */
const dueBy = i => { const cap = isBig(i) ? dl() : (i.date ? minus(i.date, 3) : dl()); return (i.bookBy && i.bookBy < cap) ? i.bookBy : cap; };
const cityEn = c => { const k = Object.keys(CITY_EN).find(h => (c||'').includes(h)); return k ? CITY_EN[k] : ''; };
const mapQ = i => i.place || (/[a-z]/i.test(i.addr||'') ? i.addr : [String(i.title||'').replace(/^[^\w\u0590-\u05FF]+/u,''), cityEn(i.city) || i.city].filter(Boolean).join(' '));
const mapUrl = i => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(mapQ(i));
const okUrl = u => /^https:\/\//.test(u || '');
const isTodo = i => /^⏳|לא הוזמן/.test(i.title||'') || /^⏳/.test(i.notes||'');
const isIdea = i => /^(⏳\s*)?💡/u.test(i.title||'');
const isCheck = i => i.type === 'other' && /^[✅⚠📌]/u.test(i.title||'');
/* title without the marks that the row already shows (icon, "not booked" tag) */
const disp = i => String(i.title||'').replace(/^⏳\s*/,'').replace(/^(✈|🏨)\uFE0F?\s*/u,'').replace(/\s*[–-]\s*לא הוזמן\s*$/,'');
const me = () => localStorage.getItem('trip_me') || '';

let pw = localStorage.getItem('trip_pw') || '';
let docs = {}, items = [], recs = [], gyms = [], inbox = [], review = [], rmeta = {}, files = {}, plans = {}, rates = {...DEF_RATES}, ranges = {};
let page = 'home', bookFilter = 'all', bookState = 'yes', bookQ = '', recFilter = 'all', infoC = 'JP', infoTab = 'info', editId = null, recId = null;
let seq = 0, busy = 0, lastRaw = '', dirty = false, editing = null;
const drafts = {}, rvDraft = {}, openKeys = new Set();

function toast(msg, bad) {
  const t = $('toast'); t.textContent = msg; t.classList.toggle('bad', !!bad);
  try { if (t.matches(':popover-open')) t.hidePopover(); t.showPopover(); } catch { t.style.display = 'block'; }
  clearTimeout(toast.t); toast.t = setTimeout(() => { try { t.hidePopover(); } catch { t.style.display = 'none'; } }, bad ? 6000 : 2600);
}

async function rpc(fn, args) {
  const r = await fetch(TRIP.url + '/rest/v1/rpc/' + fn, {
    method: 'POST',
    headers: {'apikey': TRIP.key, 'Content-Type': 'application/json'},
    body: JSON.stringify(args)
  });
  if (!r.ok) { const t = await r.text(); throw new Error(/bad password/.test(t) ? 'bad password' : t); }
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

function absorb(all) {
  docs = all || {}; ranges = {};
  items = []; recs = []; gyms = []; inbox = []; review = []; plans = {};
  for (const [k, v] of Object.entries(docs)) {
    const [col, id] = k.split('/');
    if (col === 'items') items.push({id, ...v});
    else if (col === 'recs') recs.push({id, ...v});
    else if (col === 'gyms') gyms.push({id, ...v});
    else if (col === 'inbox') inbox.push({id, ...v});
    else if (col === 'review') review.push({id, ...v});
    else if (k === 'meta/review') rmeta = v || {};
    else if (k === 'meta/files') files = v || {};
    else if (col === 'plans') plans[id] = v.text || '';
    else if (k === 'meta/rates') rates = {...DEF_RATES, ...v};
    else if (k === 'meta/ranges') ranges = {...v};
  }
  for (const c of ['JP','TH']) if (!ranges[c]) { const ds = items.filter(i => i.country === c && i.date && (i.type === 'flight' || i.type === 'hotel')).flatMap(i => [i.date, i.end || i.date]).sort(); ranges[c] = ds.length ? [ds[0], ds[ds.length-1]] : ['2027-01-01','2027-01-01']; }
}

const cacheDocs = () => { try { localStorage.setItem('trip_cache', JSON.stringify({t: Date.now(), docs})); } catch {} };
const readCache = () => { try { return JSON.parse(localStorage.getItem('trip_cache')); } catch { return null; } };
function offline(on) {
  const o = $('off'); o.hidden = !on;
  if (on) { const c = readCache(); o.textContent = '📴 אין אינטרנט – רואים את מה שנשמר בטלפון' + (c ? ' (' + new Date(c.t).toLocaleString('he-IL',{day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'}) + ')' : ''); }
}
/* someone is in the middle of typing on the page: do not redraw under their fingers */
const typing = () => { const a = document.activeElement; return !!a && $('view').contains(a) && /^(TEXTAREA|INPUT)$/.test(a.tagName); };
async function load() {
  const s = seq;
  const all = await rpc('trip_all', {p: pw});
  offline(false);
  if (s !== seq || busy) return;            // something was saved meanwhile, this answer is already old
  const raw = JSON.stringify(all);
  if (raw === lastRaw) return;
  lastRaw = raw; absorb(all); cacheDocs();
  if (typing()) dirty = true; else render();
}

async function save(path, data) {
  const had = path in docs, prev = docs[path];
  docs[path] = data; absorb(docs); seq++; busy++;
  try { await rpc('trip_set', {p: pw, k: path, v: data}); cacheDocs(); }
  catch (e) { if (docs[path] === data) { if (had) docs[path] = prev; else delete docs[path]; absorb(docs); } throw e; }
  finally { busy--; seq++; }
}
async function del(path) {
  seq++; busy++;
  try { await rpc('trip_del', {p: pw, k: path}); delete docs[path]; absorb(docs); cacheDocs(); }
  finally { busy--; seq++; }
}

/* ---------- login ---------- */
const showApp = () => { $('login').hidden = true; $('app').hidden = false; route(); if (!me()) $('wdlg').showModal(); };
async function tryLogin(p) {
  pw = p;
  try { await load(); localStorage.setItem('trip_pw', p); if ($('app').hidden) showApp(); return true; }
  catch (e) {
    const bad = e.message === 'bad password';
    if (!bad && !$('app').hidden) { offline(true); return false; }
    if (bad) { localStorage.removeItem('trip_cache'); localStorage.removeItem('trip_pw'); }
    $('login').hidden = false; $('app').hidden = true; $('loginErr').textContent = bad ? 'סיסמה שגויה' : 'אין חיבור, נסו שוב'; return false;
  }
}
$('loginForm').addEventListener('submit', e => { e.preventDefault(); tryLogin($('pw').value.trim()); });
$('logout').onclick = e => { e.preventDefault(); ['trip_pw','trip_cache','trip_me'].forEach(k => localStorage.removeItem(k)); Promise.resolve(window.caches?.delete('trip-files')).finally(() => location.reload()); };

/* ---------- routing ---------- */
function route() {
  page = (location.hash || '#home').slice(1).split('-')[0] || 'home';
  if (!['home','japan','thailand','bookings','tips','info','money','review'].includes(page)) page = 'home';
  editing = null; bookQ = '';
  render();
  const sub = location.hash.match(/^#\w+-(d\d{4}-\d\d-\d\d)$/);
  if (sub) setTimeout(() => document.getElementById(sub[1])?.scrollIntoView({behavior:'smooth'}), 50);
  else if ((page === 'japan' || page === 'thailand') && document.querySelector('.day.today')) setTimeout(() => document.querySelector('.day.today')?.scrollIntoView(), 50);
  else scrollTo(0, 0);
}
addEventListener('hashchange', route);

/* ---------- render ---------- */
function render() {
  const country = page === 'thailand' ? 'TH' : 'JP';
  document.body.classList.toggle('th', page === 'thailand');
  document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#'+page));
  const navOn = document.querySelector('#nav a.on'); if (navOn) { const nv = $('nav'); nv.scrollLeft += navOn.getBoundingClientRect().left - nv.getBoundingClientRect().left - (nv.clientWidth - navOn.clientWidth) / 2; }
  document.querySelectorAll('#tabs a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#'+page));
  $('more').classList.toggle('on', ['tips','info','money','review'].includes(page));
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
  else v.innerHTML = renderMoney();
  v.querySelectorAll('details[data-k]').forEach(d => { if (openKeys.has(d.dataset.k)) d.open = true; });
  v.querySelectorAll('textarea').forEach(grow);
  if (page === 'bookings' && bookQ) filterBook();
  const dn = $('daynav'), dOn = dn?.querySelector('.on'); if (dOn) dn.scrollLeft += dOn.getBoundingClientRect().left - dn.getBoundingClientRect().left - (dn.clientWidth - dOn.clientWidth) / 2;
  tick();
}

const grow = t => { t.style.height = 'auto'; t.style.height = Math.max(t.scrollHeight + 2, 48) + 'px'; };
function itemRow(i, sub, extra = '') {
  const [ic] = TYPES[i.type] || TYPES.other, td = isTodo(i);
  const s = sub ?? [i.time !== '00:00' && i.time !== '00:01' && i.time, ONE[i.type], i.city, i.conf && ('הזמנה '+i.conf)].filter(Boolean).join(' · ');
  return `<div class="it${td?' todo':''}" role="button" tabindex="0" data-id="${esc(i.id)}"><span class="ic">${ic}</span><div><b>${esc(disp(i))}</b>${sub == null && td ? ' <span class="tg">עוד להזמין</span>' : ''}${i.missing?.length ? ' <span class="tg m">חסר מידע</span>' : ''}<small>${esc(s)}${i.fileId?' · 📎':''}</small></div>${extra}</div>`;
}
const planText = k => drafts[k] ?? plans[k] ?? '';
function planBox(k, ph) {
  const t = planText(k);
  if (editing === k) return `<textarea class="plan" data-d="${esc(k)}" placeholder="${esc(ph)}">${esc(t)}</textarea><button class="btn sm" data-pdone="${esc(k)}">✓ סיום</button>`;
  return t.trim() ? `<div class="ptext">${esc(t)}</div><button class="lnk" data-pe="${esc(k)}">✏️ עריכה</button>` : `<button class="lnk" data-pe="${esc(k)}">+ ${esc(ph)}</button>`;
}

const pk = (c,d) => (c === 'TH' && d === ranges.TH[0]) ? 'TH-'+d : d;
function days(c) { const [a,b] = ranges[c]; const out = []; for (let d = pd(a); d <= pd(b); d.setDate(d.getDate()+1)) out.push(fd(d)); return out; }

function todayCard(today) {
  const cs = ['JP','TH'].filter(c => today >= ranges[c][0] && today <= ranges[c][1]);
  if (!cs.length) return '';
  const c = cs[cs.length-1], n = days(c).indexOf(today) + 1, slug = c === 'JP' ? 'japan' : 'thailand';
  const stay = items.find(i => i.type === 'hotel' && i.date && i.end && today >= i.date && today < i.end);
  const on = d => items.filter(i => i.date === d && !isCheck(i) && !(i.type === 'hotel' && isTodo(i))).sort((a,b) => (a.time||'').localeCompare(b.time||''));
  const tm = minus(today, -1), next = on(tm);
  return `<section class="card todayc"><div class="dh"><b>☀️ היום · ${esc(nice(today))}</b><span>${c==='JP'?'🇯🇵':'🇹🇭'} יום ${n}${stay?.city ? ' · ' + esc(stay.city) : ''}</span></div>
    ${stay ? `<div class="stay">🛏 לנים ב: <a href="${esc(mapUrl(stay))}" target="_blank" rel="noopener">${esc(disp(stay))} 📍</a></div>` : ''}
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
  const left = d => { const n = Math.round((pd(d)-pd(today))/864e5); return n < 0 ? 'עבר התאריך!' : n === 0 ? 'היום!' : n === 1 ? 'מחר' : 'עוד '+n+' ימים'; };
  const checks = items.filter(isCheck);
  const go = i => okUrl(i.link) ? `<a class="go" href="${esc(i.link)}" target="_blank" rel="noopener">${i.type==='other'?'לאתר':'להזמנה'} ↗</a>` : '';
  const row = i => itemRow(i, ['עד '+sd(dueBy(i))+' ('+left(dueBy(i))+')', i.date && 'ל-'+sd(i.date), i.city].filter(Boolean).join(' · '), go(i));
  const soon = i => i.prio == '1' || dueBy(i) <= minus(today, -3);
  const G = [['דחוף','p1',todos.filter(soon)], ['בקרוב','p2',todos.filter(i => !soon(i) && i.prio == '2')], ['לא דחוף','p3',todos.filter(i => !soon(i) && i.prio != '2')], ['💡 רעיונות – לא חובה','p4',ideas]];
  const tick2 = i => { const l = String(i.notes||'').split('\n').filter(x => /^[☐☑]/.test(x)); return l.length ? `${l.filter(x => x[0] === '☑').length} מתוך ${l.length} סומנו` : (i.date ? 'עד '+sd(i.date) : ''); };
  const cities = c => [...new Set(hotels.filter(h => h.country === c).map(h => (h.city||'').replace(/\s*\(.*/,'')))].join(', ');
  const half = (c, slug, n, en, he) => `<a class="half" href="#${slug}"><small>${n} · ${en}</small><h2>${he}</h2><p>${rng(...ranges[c])}</p><p class="ct">${esc(cities(c))}</p></a>`;
  return `
  ${todayCard(today) || timerHtml()}
  <section class="hero">${half('JP','japan','01','JAPAN','יפן')}${half('TH','thailand','02','THAILAND','תאילנד')}</section>
  ${reviewCard()}
  <div class="grid2 home">
    <div class="g-route">
      <h2 class="sec">🧭 המסלול</h2>
      <div class="route">${hotels.map(h => `<div class="stop ${esc(h.country)}${isTodo(h)?' missing':''}" role="button" tabindex="0" data-id="${esc(h.id)}"><span class="d">${rng(h.date,h.end)}</span><span><span class="c">${esc(h.city||'')}</span><br><small class="note">${isTodo(h) ? '⏳ עוד לא הוזמן מלון' : esc(h.title)}</small></span><span class="n">${nightsTxt(h.date,h.end)}</span></div>`).join('')}</div>
    </div>
    <div class="g-todo">
      ${inboxHtml(true)}
      <h2 class="sec">⏳ עוד צריך להזמין <span class="cnt">${todos.length}</span></h2>
      <div class="card">${todos.length + ideas.length ? G.map(([t,c,g], n) => g.length ? `<details class="grp ${c}" data-k="g${n}"${n===0?' open':''}><summary><span>${t}</span><i>${g.length}</i></summary>${g.map(row).join('')}</details>` : '').join('') : '<p class="note">הכל מוזמן 🎉</p>'}</div>
      ${checks.length ? `<h2 class="sec">✅ לא לשכוח</h2><div class="card">${checks.map(i => itemRow({...i, title: String(i.title).replace(/^[✅⚠📌]\uFE0F?\s*/u,'')}, tick2(i))).join('')}</div>` : ''}
      ${upcoming.length ? `<h2 class="sec">הבא בתור</h2><div class="card">${upcoming.map(i => itemRow(i, [nice(i.date), i.time].filter(Boolean).join(' · '))).join('')}</div>` : ''}
    </div>
  </div>`;
}

const startAt = () => { const f = firstFlight(); return f ? new Date(f.date + 'T' + (f.time || '00:00') + ':00+02:00') : null; };
function timerHtml() {
  const f = firstFlight(); if (!f || startAt() < new Date()) return '';
  return `<section class="timer" id="timer"><small>הטיסה ליפן ממריאה בעוד</small><div class="tnum">${['ימים','שעות','דקות','שניות'].map(u => `<div><b>00</b><span>${u}</span></div>`).join('')}</div><small>${esc([nice(f.date), f.time].filter(Boolean).join(' · '))}<br>${esc(disp(f))}</small></section>`;
}
function tick() {
  const t = $('timer'); if (!t) return;
  const ms = startAt() - new Date();
  if (ms <= 0) { t.querySelector('.tnum').innerHTML = '<div><b>✈</b><span>יצאנו לדרך!</span></div>'; return; }
  const v = [Math.floor(ms/864e5), Math.floor(ms/36e5)%24, Math.floor(ms/6e4)%60, Math.floor(ms/1e3)%60];
  t.querySelectorAll('.tnum b').forEach((b, n) => b.textContent = n ? String(v[n]).padStart(2,'0') : v[n]);
}
setInterval(tick, 1000);

const RK = {urgent:['🔴','דחוף'], fix:['🟠','כדאי לתקן'], question:['❓','שאלות אליכן'], missing:['📋','חסר מידע'], tip:['🟢','שיפורים והמלצות']};
const rvOpen = r => r.status !== 'done';
function reviewCard() {
  const open = review.filter(rvOpen), c = k => open.filter(r => r.kind === k).length;
  return `<a class="rvcard" href="#review"><div><small>🧠 מה Claude חושב על הטיול</small><p>${esc(rmeta.summary || 'הסקירה שלי על הטיול: מה לתקן, מה חסר ומה אני ממליץ.')}</p>
    <div class="rvchips">${Object.entries(RK).map(([k,[ic,l]]) => c(k) ? `<span>${ic} ${c(k)} ${l}</span>` : '').join('')}${open.length ? '' : '<span>✅ אין הערות פתוחות</span>'}</div></div><b>לכל ההערות ←</b></a>`;
}
function renderReview() {
  const when = rmeta.updatedAt ? new Date(rmeta.updatedAt).toLocaleString('he-IL', {day:'numeric', month:'numeric', hour:'2-digit', minute:'2-digit'}) : '';
  const open = review.filter(rvOpen).sort((a,b) => (a.ord||99) - (b.ord||99)), done = review.filter(r => !rvOpen(r)).sort((a,b) => (b.doneAt||'').localeCompare(a.doneAt||''));
  const card = r => `<div class="rv ${r.kind}" id="rv-${esc(r.id)}"><b>${esc(r.title)}</b>${r.text ? `<p>${esc(r.text)}</p>` : ''}
    ${r.answer ? `<div class="ans">💬 ${esc(r.answerBy || '')}: ${esc(r.answer)}${r.status === 'answered' ? '<small> · Claude יעדכן בבדיקה הבאה</small>' : ''}</div>` : ''}
    ${r.reply ? `<div class="rep">🧠 ${esc(r.reply)}</div>` : ''}
    ${!rvOpen(r) ? '' : `<div class="rvact">${r.kind === 'question' || rvDraft[r.id] != null ? `<textarea rows="1" data-rv-in="${esc(r.id)}" placeholder="${r.kind === 'question' ? 'התשובה שלכן…' : 'תגובה, או מה עשיתן…'}">${esc(rvDraft[r.id]||'')}</textarea>
      <div class="btns"><button class="btn sm" data-rv-send="${esc(r.id)}">שליחה</button>` : `<div class="btns"><button class="btn ghost sm" data-rv-open="${esc(r.id)}">💬 תגובה</button>`}${r.kind !== 'question' ? `<button class="btn ghost sm" data-rv-done="${esc(r.id)}">✅ טופל</button>` : ''}</div></div>`}</div>`;
  return `<h2 class="sec">🧠 מה Claude חושב על הטיול</h2>
  <div class="card rvsum"><p>${esc(rmeta.summary || '')}</p><small class="note">${when ? 'עודכן לאחרונה: ' + esc(when) + ' · ' : ''}מתעדכן לבד כמה פעמים ביום – אחרי כל הזמנה חדשה, תשובה או שינוי באתר.</small></div>
  ${Object.entries(RK).map(([k,[ic,l]]) => { const g = open.filter(r => r.kind === k); return g.length ? `<h3 class="rvh">${ic} ${l}</h3>${g.map(card).join('')}` : ''; }).join('') || '<p class="note">אין הערות פתוחות 🎉</p>'}
  ${done.length ? `<details class="rvdone" data-k="rvdone"><summary>✅ טופל (${done.length})</summary>${done.map(card).join('')}</details>` : ''}`;
}

function inboxHtml(compact) {
  const ago = t => { const h = Math.round((Date.now() - new Date(t)) / 36e5); return h < 1 ? 'הרגע' : h < 24 ? 'לפני ' + h + ' שעות' : 'לפני ' + Math.round(h/24) + ' ימים'; };
  const list = inbox.slice().sort((a,b) => (b.created||'').localeCompare(a.created||''));
  const waiting = list.filter(x => x.status !== 'done'), done = list.filter(x => x.status === 'done' && Date.now() - new Date(x.doneAt||x.created) < 7*864e5);
  const row = x => `<div class="ib ${x.status==='done'?'ok':''}">
    <b>${x.status==='done' ? '✅ ' + esc(x.result || 'עודכן') : '⏳ ' + esc(x.note || (x.files||[]).map(f => f.name).join(', ') || 'הזמנה חדשה')}</b>
    <small>${esc(x.by||'')} · ${ago(x.created)}${x.status==='done'?'':' · Claude יעבור על זה ויכניס את כל הפרטים'}</small>
    ${x.missing?.length ? `<div class="miss">⚠ חסר לי: ${x.missing.map(esc).join(' · ')}</div>` : ''}
    ${x.itemId && items.find(i => i.id === x.itemId) ? `<button class="btn ghost sm" data-id="${esc(x.itemId)}">לפרטים</button>` : ''}</div>`;
  if (compact && !waiting.length && !done.some(x => x.missing?.length)) return `<button class="btn up" data-up="1">📤 הזמנו משהו? העלאת קובץ הזמנה</button>`;
  return `<div class="card inbox"><div class="row"><h3 style="margin:0">📥 הזמנות חדשות</h3><button class="btn up" data-up="1">📤 העלאת הזמנה</button></div>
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
  return `<h2 class="sec">${c==='JP'?'🇯🇵':'🇹🇭'} ${name} · יום אחר יום</h2>
  <div class="daynav" id="daynav">${ds.map((d,n) => `<a href="#${slug}-d${d}" class="${d===today?'on':''}">${sd(d)}<small>${esc(pd(d).toLocaleDateString('he-IL',{weekday:'short'}).replace('יום ',''))}</small></a>`).join('')}</div>
  ${ds.map((d,n) => {
    const stay = stayOn(d);
    const edge = d === ds[0] || d === ds[ds.length-1];
    const ev = items.filter(i => i.date === d && i.type !== 'hotel' && !isCheck(i) && (i.country === c || (edge && i.type === 'flight'))).sort((a,b) => (a.time||'').localeCompare(b.time||''));
    const ins = its.filter(i => i.type === 'hotel' && i.date === d);
    return `<section class="day${d===today?' today':''}" id="d${d}"><div class="dh"><b>יום ${n+1} · ${esc(nice(d))}</b><span>${esc(stay?.city||'')}</span></div>
    ${stay ? `<div class="stay">🛏 לנים ב: ${isTodo(stay) ? 'עוד לא הוזמן מלון' : esc(disp(stay))}</div>` : ''}
    ${[...ins, ...ev].map(i => itemRow(i)).join('')}
    ${planBox(pk(c,d), 'מה עושים היום?')}</section>`;
  }).join('')}`;
}

function renderBook() {
  const f = bookFilter, st = bookState;
  const its = items.filter(i => (f === 'all' || i.country === f) && (st === 'all' || (st === 'yes' ? !isTodo(i) && !isIdea(i) && !isCheck(i) : isTodo(i)))).sort((a,b) => (a.date||'9').localeCompare(b.date||'9'));
  const chip = (attr, cur, l) => l.map(([k,t]) => `<button ${attr}="${k}" class="${cur===k?'on':''}">${t}</button>`).join('');
  const nf = allFids().length;
  return `${inboxHtml()}<h2 class="sec">🎟 כרטיסים והזמנות</h2>
  <input id="bq" type="search" placeholder="🔎 חיפוש: שם, עיר, מספר הזמנה…" value="${esc(bookQ)}" aria-label="חיפוש">
  <div class="chips">${chip('data-f', f, [['all','הכל'],['JP','🇯🇵 יפן'],['TH','🇹🇭 תאילנד']])}</div>
  <div class="chips">${chip('data-fs', st, [['yes','✅ הוזמן'],['no','⏳ עוד להזמין'],['all','הכל']])}</div>
  ${nf && window.caches ? `<div class="offl"><span>📥 <b>כל הכרטיסים גם בלי אינטרנט</b><br><small class="note" id="offs">שומר ${nf} קבצים בטלפון הזה, לשדה התעופה ולרכבות</small></span><button class="btn ghost sm" id="saveAll">שמירה</button></div>` : ''}
  ${Object.entries(TYPES).map(([k,[ic,lb]]) => { const l = its.filter(i => i.type === k); if (!l.length) return '';
    return `<section class="bsec"><h2 class="sec">${ic} ${lb}</h2>${l.map(i => itemRow(i, [i.date && nice(i.date)+(i.end?' – '+nice(i.end):''), i.time, i.type === 'flight' ? '' : i.city, i.conf && ('הזמנה '+i.conf)].filter(Boolean).join(' · '))).join('')}</section>`; }).join('') || '<p class="note">אין כאן כלום</p>'}`;
}
function filterBook() {
  const q = bookQ.trim().toLowerCase();
  document.querySelectorAll('.bsec').forEach(sec => { let any = false;
    sec.querySelectorAll('.it').forEach(el => { const i = items.find(x => x.id === el.dataset.id) || {}; const hit = !q || [i.title,i.city,i.conf,i.addr,i.notes,...(i.info||[]).flat()].join(' ').toLowerCase().includes(q); el.hidden = !hit; any ||= hit; });
    sec.hidden = !any; });
}

const RCAT = {'אוכל':'🍜','אטרקציה':'★','טבע':'🌿','קניות':'🛍','לילה':'🌙','טיפ':'💡'};
function renderTips() {
  const f = recFilter;
  const list = recs.filter(r => f === 'all' || r.country === f);
  const key = r => (r.country === 'TH' ? '🇹🇭 ' : '🇯🇵 ') + (r.city || 'כללי');
  const order = ['כללי','טוקיו','האקונה','קיוטו','הירושימה','אוסקה','נארה',"צ'אנג מאי",'פוקט','קו פיפי','קראבי','קו סמוי','בנגקוק'];
  const rank = k => (k.startsWith('🇹🇭') ? 100 : 0) + ((order.indexOf(k.slice(5)) + 99) % 99);
  const block = (l, who) => { const cities = [...new Set(l.map(key))].sort((a,b) => rank(a) - rank(b) || a.localeCompare(b));
    return cities.map(c => `<details class="cityd" data-k="${esc(who+c)}"><summary>${esc(c)}<i>${l.filter(r => key(r) === c).length}</i></summary><div class="recs">${l.filter(r => key(r) === c).map(r => `<div class="rec" role="button" tabindex="0" data-rid="${esc(r.id)}"><span class="tag">${RCAT[r.cat]||'•'} ${esc(r.cat||'')}</span><b>${esc(r.title)}</b><p>${esc(r.text||'')}</p>${r.by && r.by !== 'Claude' ? `<span class="by">ממליצה: ${esc(r.by)}</span>` : ''}</div>`).join('')}</div></details>`).join(''); };
  const mine = list.filter(r => r.by === 'Claude'), ppl = list.filter(r => r.by !== 'Claude');
  return `<div class="row"><h2 class="sec">המלצות</h2><button class="btn" id="addRec">+ המלצה</button></div>
  <div class="chips">${[['all','הכל'],['JP','🇯🇵 יפן'],['TH','🇹🇭 תאילנד']].map(([k,l]) => `<button data-rf="${k}" class="${f===k?'on':''}">${l}</button>`).join('')}</div>
  <section class="rsec ppl"><div class="rhead"><h3>💬 המלצות מאנשים</h3><span class="note">מחברים, ממשפחה ומאיתנו · ${ppl.length}</span></div>
  ${block(ppl,'p') || '<div class="empty">עוד אין כאן המלצות. שמעתן על מקום טוב? לחצו על <b>+ המלצה</b> וכתבו מי המליץ.</div>'}</section>
  <section class="rsec ai"><div class="rhead"><h3>✨ ההמלצות של Claude</h3><span class="note">${mine.length} המלצות</span></div>
  ${block(mine,'c') || '<p class="note">אין המלצות</p>'}</section>`;
}
function showRec(r) {
  const ds = days(r.country === 'TH' ? 'TH' : 'JP');
  const inCity = d => items.some(i => i.type === 'hotel' && i.date && d >= i.date && d < i.end && r.city && (i.city||'').includes(r.city));
  const best = ds.find(inCity);
  $('detBody').innerHTML = `<div class="dtop"><h2>${RCAT[r.cat]||'•'} ${esc(r.title)}</h2><button class="x" data-x aria-label="סגירה">✕</button></div>
  <p class="note">📍 ${esc(r.city||'')} · ${r.by === 'Claude' ? '✨ המלצה של Claude' : 'ממליצה: ' + esc(r.by||'')}</p><p style="white-space:pre-wrap">${esc(r.text||'')}</p>
  <div class="btns"><a class="btn ghost" href="${esc(mapUrl({title:r.title, city:r.city, place:r.place}))}" target="_blank" rel="noopener">📍 במפה</a>${okUrl(r.link)?`<a class="btn ghost" href="${esc(r.link)}" target="_blank" rel="noopener">אתר ↗</a>`:''}<button class="btn ghost" id="recEdit">✏️ עריכה</button></div>
  <label>להוסיף לתוכנית של יום<select id="recDay">${ds.map(d => `<option value="${d}"${d===best?' selected':''}>${esc(nice(d))}${inCity(d)?' · '+esc(r.city):''}</option>`).join('')}</select></label>
  <button class="btn" id="recAdd" style="margin-top:10px">+ הוספה ליום הזה</button>`;
  $('det').showModal();
  $('recEdit').onclick = () => { $('det').close(); openRec(r); };
  $('recAdd').onclick = async () => {
    const d = $('recDay').value, k = pk(r.country === 'TH' ? 'TH' : 'JP', d), t = planText(k);
    if (t.includes(r.title)) { toast('זה כבר בתוכנית של היום הזה'); return; }
    try { await save('plans/'+k, {text: (t.trim() ? t.trimEnd() + '\n' : '') + '• ' + r.title}); $('det').close(); toast('נוסף לתוכנית של ' + sd(d) + ' ✓'); } catch { toast('לא נשמר – אין חיבור', 1); }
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
  const head = `<h2 class="sec">מידע חשוב</h2>
  <div class="chips">${[['JP','🇯🇵 יפן'],['TH','🇹🇭 תאילנד']].map(([k,l]) => `<button data-ic="${k}" class="${c===k?'on':''}">${l}</button>`).join('')}</div>
  <div class="chips">${[['info','ℹ️ מידע שימושי'],['gym','🏋️ חדרי כושר'],['map','🗺 קובץ למפות']].map(([k,l]) => `<button data-it="${k}" class="${tab===k?'on':''}">${l}</button>`).join('')}</div>`;
  if (tab === 'map') return head + `<div class="card mapcard"><h3>🗺 כל המקומות במפות גוגל</h3>
    <p>קובץ אחד עם כל המלונות, שדות התעופה, הכרטיסים שהוזמנו, חדרי הכושר וההמלצות – של יפן וגם של תאילנד. הוא נוצר מחדש מהאתר בכל הורדה, אז תמיד מעודכן.</p>
    <button class="btn" id="dlMap">⬇️ הורדת הקובץ למפות גוגל</button>
    <ol><li>במחשב, נכנסות ל-<a href="https://www.google.com/maps/d/" target="_blank" rel="noopener">mymaps.google.com</a> ולוחצות <b>Create a new map</b>.</li>
    <li>לוחצות <b>Import</b> ובוחרות את הקובץ שהורדתן.</li>
    <li>כשהוא שואל על מיקום – מסמנות <b>Address</b>. על כותרת – <b>Name</b>.</li>
    <li>צבע לכל סוג: לוחצות על סמל המברשת ← <b>Group places by</b> ← <b>Category</b>.</li>
    <li>בטלפון: אפליקציית Google Maps ← <b>שמורים</b> ← <b>מפות</b>. משתפות את המפה עם לינוי מכפתור השיתוף.</li></ol>
    <p class="note">אי אפשר לייבא קובץ ישירות לאפליקציית Google Maps בטלפון – רק דרך My Maps, ומשם המפה מופיעה באפליקציה.</p></div>`;
  if (tab === 'gym') {
    const g = gyms.filter(x => x.country === c).sort((a,b) => (a.ord||0) - (b.ord||0));
    const opt = o => `<div class="gopt"><span class="tag">${esc(o.label||'')}</span><b>${esc(o.name)}</b>
      <dl class="info">${[['כתובת',o.addr],['מרחק',o.walk],['מחיר',o.price],['שעות',o.hours],['הרשמה',o.reg],['הערות',o.notes],['טלפון',o.phone]].filter(([,v]) => v).map(([k,v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
      <div class="btns"><a class="btn ghost" href="${esc(mapUrl({title:o.name, place:o.place || (o.name + ' ' + (o.addr||''))}))}" target="_blank" rel="noopener">📍 במפה</a>${okUrl(o.link)?`<a class="btn ghost" href="${esc(o.link)}" target="_blank" rel="noopener">אתר ↗</a>`:''}</div></div>`;
    const f = files['gym'+c];
    return head + `<div class="card"><h3 style="margin-top:0">דברים שחשוב לדעת</h3><ul class="il">${(GYM_TIPS[c]||[]).map(x => `<li>${x}</li>`).join('')}</ul>${f?`<button class="btn ghost" data-file="${esc(f.fid)}" data-fname="${esc(f.name)}">📄 הקובץ המקורי</button>`:''}</div>
    ${g.map(x => `<section class="gym"><div class="dh"><b>${esc(x.city)} · ${esc(x.hotel)}</b><span>${esc(x.nights||'')}</span></div>
      <p class="inh ${/^יש/.test(x.inHotel||'')?'yes':'no'}">🏨 חדר כושר במלון: <b>${esc(x.inHotel||'לא ידוע')}</b></p>
      ${x.note?`<p class="note">${esc(x.note)}</p>`:''}
      ${(x.opts||[]).map(opt).join('')}</section>`).join('') || '<p class="note">עוד אין מידע</p>'}`;
  }
  return head + `<div class="infos">${(INFO[c]||[]).map(s => `<div class="card isec"><h3>${s.ic} ${esc(s.t)}</h3><ul class="il">${s.l.map(x => `<li>${x}</li>`).join('')}</ul></div>`).join('')}</div>
  <h2 class="sec">📝 ההערות שלנו</h2><div class="card">${planBox('info-'+c, 'מספר פוליסה, טלפון חירום של הביטוח, דברים שגילינו בדרך…')}</div>`;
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
  const open = exp.filter(i => !i.paidBy);
  return `<h2 class="sec">💰 כסף וחשבון</h2>
  <div class="card"><div class="ow">${esc(line)}</div>${Math.abs(net)<1?'':`<div class="big">${m0(Math.abs(net))}</div>`}
  <table class="mini"><thead><tr><th></th>${PEOPLE.map(p => `<th>${esc(p)}</th>`).join('')}</tr></thead><tbody>${rowsM.map(([l,o]) => `<tr><td>${l}</td>${PEOPLE.map(p => `<td>${o[p] ? m0(o[p]) : '–'}</td>`).join('')}</tr>`).join('')}</tbody></table>
  <div class="btns"><button class="btn" data-exp="e">+ הוצאה</button><button class="btn ghost" data-exp="t">💸 החזרנו כסף</button></div>
  <details data-k="rates"><summary>שערי מטבע (לשקל)</summary><div class="g3">${['JPY','THB','USD'].map(c => `<label>${{JPY:'ין יפני',THB:'באט',USD:'דולר'}[c]}<input class="rate" data-c="${c}" type="number" step="any" inputmode="decimal" value="${rates[c]}"></label>`).join('')}</div></details></div>
  ${open.length ? `<div class="miss">💡 עוד לא שולם: ${open.map(i => esc(disp(i)) + ' (' + esc(money(i.amount, i.currency||'ILS')) + ')').join(' · ')}. כשמשלמות – פותחות, "עריכה", ומסמנות מי שילמה.</div>` : ''}
  <h2 class="sec">כל ההוצאות</h2>
  <div class="xl">${exp.map(i => `<div class="xr" role="button" tabindex="0" data-id="${esc(i.id)}"><div><b>${esc(disp(i))}</b><small>${esc([i.date && nice(i.date), isTransfer(i) ? 'העברה ל'+i.split : i.split && i.split !== 'both' ? 'רק '+i.split : ''].filter(Boolean).join(' · '))}</small></div>
    <div class="xa"><b class="nw">${esc(money(i.amount,i.currency||'ILS'))}</b>${i.currency && i.currency !== 'ILS' ? `<small>≈ ${m0(i.amount*(rates[i.currency]||1))}</small>` : ''}${i.paidBy==='agency'?'<small>כל אחת לעצמה</small>':i.paidBy?`<span class="who">${esc(i.paidBy)}</span>`:'<small>עוד לא שולם</small>'}</div></div>`).join('') || '<p class="note">עוד אין הוצאות</p>'}</div>
  <p class="note">"כל אחת לעצמה" ו"עוד לא שולם" לא נכנסים לחשבון.</p>`;
}
function openExp(kind) {
  $('efrm').reset(); $('e_kind').value = kind; $('e_who').value = me() || 'עמית'; $('e_date').value = fd(new Date());
  const t = fd(new Date()); $('e_cur').value = kind === 't' ? 'ILS' : t >= ranges.TH[0] && t <= ranges.TH[1] ? 'THB' : t >= ranges.JP[0] && t <= ranges.JP[1] ? 'JPY' : 'ILS';
  $('eTitle').textContent = kind === 't' ? '💸 החזרנו כסף' : '💰 הוצאה חדשה';
  $('e_whoL').firstChild.textContent = kind === 't' ? 'מי העבירה' : 'מי שילמה';
  $('e_nameL').hidden = $('e_splitL').hidden = kind === 't'; $('e_name').required = kind !== 't';
  $('edlg').showModal();
}

/* ---------- files ---------- */
const allFids = () => { const m = new Map(); items.forEach(i => { if (i.fileId) m.set(i.fileId, i.fileName||''); (i.files||[]).forEach(f => m.set(f.fid, f.name||'')); }); Object.values(files).forEach(f => f?.fid && m.set(f.fid, f.name||'')); return [...m]; };
const fkey = id => new URL('__file/' + encodeURIComponent(id), location.href.split('#')[0]).href;
/* a file comes from the phone if it was saved there, otherwise from the network (and is then kept) */
async function getFile(id) {
  let c = null; try { c = await caches.open('trip-files'); const hit = await c.match(fkey(id)); if (hit) return await hit.blob(); } catch {}
  const f = await rpc('file_get', {p: pw, fid: id});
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
  [['type','type'],['country','country'],['title','title'],['date','date'],['end','end'],['time','time'],['city','city'],['conf','conf'],['addr','addr'],['link','link'],['amount','amount'],['cur','currency'],['paid','paidBy'],['split','split'],['notes','notes'],['bookby','bookBy'],['prio','prio']].forEach(([i,k]) => $('f_'+i).value = f[k] ?? '');
  $('f_big').value = f.big == null ? '' : String(f.big === true || f.big === 'true');
  $('f_info').value = (f.info || []).map(([k,v]) => k + ': ' + v).join('\n');
  $('f_file').value = '';
  $('f_cur_file').textContent = it?.fileName ? 'קובץ קיים: ' + it.fileName + ' (קובץ חדש יחליף אותו)' : '';
  $('dlg').showModal();
}
const notesHtml = t => String(t).split('\n').map((l,n) => /^[☐☑]/.test(l) ? `<label class="ck"><input type="checkbox" data-ck="${n}"${l[0]==='☑'?' checked':''}><span>${esc(l.slice(1).trim())}</span></label>` : `<p>${esc(l)}</p>`).join('');
function showDet(it) {
  const [ic, lb] = TYPES[it.type] || TYPES.other;
  const link = okUrl(it.link) ? `<a class="btn${isTodo(it)?'':' ghost'}" href="${esc(it.link)}" target="_blank" rel="noopener">${isTodo(it)?'🔗 לאתר ההזמנה':'קישור ↗'}</a>` : '';
  const file = (it.fileId ? `<button class="btn ghost" id="dFile">📎 ${esc(it.fileName || 'פתיחת כרטיס')}</button>` : '') + (it.files||[]).map(f => `<button class="btn ghost" data-file="${esc(f.fid)}" data-fname="${esc(f.name)}">📎 ${esc(f.label || f.name)}</button>`).join('');
  $('detBody').innerHTML = `<div class="dtop"><h2>${ic} ${esc(disp(it))}</h2><button class="x" data-x aria-label="סגירה">✕</button></div>
  <p>${esc(nice(it.date))}${it.end?' – '+esc(nice(it.end)):''} ${/^00:0[01]$/.test(it.time||'') ? '' : esc(it.time||'')}</p>
  ${isTodo(it) ? `<p class="dl">⏳ עוד לא הוזמן · להזמין עד <b>${esc(nice(dueBy(it)))}</b> · ${isBig(it)?'הזמנה גדולה (לפני הטיסה)':'הזמנה קטנה (עד 3 ימים לפני)'}</p>` : (it.type==='hotel'||it.type==='flight' ? '<p class="note">✅ מאושר</p>' : '')}
  ${it.missing?.length ? `<div class="miss">⚠ חסר לי: ${it.missing.map(esc).join(' · ')}<br><small>אפשר לשלוח את מה שחסר דרך "📤 העלאת הזמנה".</small></div>` : ''}
  ${it.city?`<p>📍 ${esc(it.city)}</p>`:''}
  ${it.conf?`<p>מספר הזמנה: <b>${esc(it.conf)}</b></p>`:''}
  ${it.info?.length ? `<dl class="info">${it.info.map(([k,v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : (it.addr?`<p>${esc(it.addr)}</p>`:'')}
  <div class="btns">${file}${link}${(it.addr || it.place || it.type==='hotel' || it.type==='attraction' || it.type==='food') ? `<a class="btn ghost" href="${esc(mapUrl(it))}" target="_blank" rel="noopener">📍 במפה</a>` : ''}</div>
  ${+it.amount?`<p>💰 ${esc(money(it.amount,it.currency||'ILS'))} · ${esc(it.paidBy==='agency'?'כל אחת לעצמה':it.paidBy?'שילמה: '+it.paidBy:'עוד לא שולם')}</p>`:''}
  ${it.notes?(it.info?.length?`<details><summary class="note">הערות נוספות</summary><p style="white-space:pre-wrap">${esc(it.notes)}</p></details>`:`<div class="nts">${notesHtml(it.notes)}</div>`):''}
  ${isTodo(it) ? `<div class="btns"><button class="btn up" id="dUp">📤 הזמנו! העלאת האישור</button><button class="btn ghost" id="dDone">✅ סידרנו, בלי קובץ</button></div>` : ''}
  <div class="btns"><button class="btn ghost" id="dEdit">✏️ עריכה</button></div>`;
  $('det').showModal();
  $('dEdit').onclick = () => { $('det').close(); openForm(it); };
  if (isTodo(it)) {
    $('dUp').onclick = () => { $('det').close(); openUpload(disp(it)); };
    $('dDone').onclick = async e => {
      if (!e.target.dataset.sure) { e.target.dataset.sure = 1; e.target.textContent = 'להוריד מהרשימה? לחצו שוב'; return; }
      const n = {...it}; delete n.id;
      n.title = String(n.title).replace(/^⏳\s*/,'').replace(/\s*[–-]?\s*לא הוזמן/,''); n.notes = '✅ סודר' + (n.notes ? '\n' + n.notes.replace(/^⏳\s*/,'').replace(/^(עוד לא הוזמן|רעיון – לא הוזמן)\s*·?\s*/,'') : ''); n.bookBy = ''; n.prio = '';
      try { await save('items/'+it.id, n); $('det').close(); render(); toast('יופי! ירד מהרשימה ✓'); } catch { toast('לא נשמר – אין חיבור', 1); }
    };
  }
  $('detBody').querySelectorAll('[data-ck]').forEach(b => b.onchange = async () => {
    const l = String(it.notes).split('\n'), n = +b.dataset.ck; l[n] = (b.checked ? '☑' : '☐') + l[n].slice(1);
    const v = {...it, notes: l.join('\n')}; delete v.id; const old = it.notes; it.notes = v.notes;
    try { await save('items/'+it.id, v); render(); } catch { it.notes = old; b.checked = !b.checked; toast('לא נשמר – אין חיבור', 1); }
  });
  if (it.fileId) $('dFile').onclick = () => openFile(it.fileId, it.fileName);
  $('detBody').querySelectorAll('[data-file]').forEach(b => b.onclick = () => openFile(b.dataset.file, b.dataset.fname));
}

/* ---------- events ---------- */
$('add').onclick = () => $('adlg').showModal();
$('more').onclick = () => $('mdlg').showModal();
document.querySelectorAll('dialog').forEach(d => d.addEventListener('click', e => { if ((e.target === d && !d.querySelector('form:not([hidden])')) || e.target.closest('[data-x]')) d.close(); }));
$('mdlg').addEventListener('click', e => { if (e.target.closest('a')) $('mdlg').close(); });
$('adlg').addEventListener('click', e => { const a = e.target.closest('[data-add]')?.dataset.add; if (!a) return; $('adlg').close(); ({up: () => openUpload(), exp: () => openExp('e'), rec: () => openRec(null), man: () => openForm(null)})[a](); });
$('wdlg').addEventListener('click', e => { const w = e.target.closest('[data-me]')?.dataset.me; if (!w) return; localStorage.setItem('trip_me', w); $('wdlg').close(); $('whoami').textContent = w; toast('היי ' + w + ' 👋'); });
document.querySelectorAll('.swme').forEach(b => b.onclick = e => { e.preventDefault(); $('mdlg').close(); $('wdlg').showModal(); });
$('whoami').textContent = me() || '?';
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('[role=button]')) { e.preventDefault(); e.target.click(); } });
$('view').addEventListener('toggle', e => { const k = e.target.dataset?.k; if (k) e.target.open ? openKeys.add(k) : openKeys.delete(k); }, true);
$('fClose').onclick = () => $('dlg').close();
$('view').addEventListener('click', e => {
  if (e.target.closest('a.go')) return;
  if (e.target.closest('[data-up]')) { openUpload(); return; }
  if (e.target.closest('#saveAll')) { saveAll(); return; }
  const ex = e.target.closest('[data-exp]'); if (ex) { openExp(ex.dataset.exp); return; }
  const pe = e.target.closest('[data-pe]'); if (pe) { editing = pe.dataset.pe; render(); const t = document.querySelector('textarea.plan'); t?.focus(); t?.setSelectionRange(t.value.length, t.value.length); return; }
  const pn = e.target.closest('[data-pdone]'); if (pn) { flushPlan(pn.dataset.pdone); editing = null; render(); return; }
  const ro = e.target.closest('[data-rv-open]'); if (ro) { rvDraft[ro.dataset.rvOpen] = ''; render(); document.querySelector(`[data-rv-in="${ro.dataset.rvOpen}"]`)?.focus(); return; }
  const rs = e.target.closest('[data-rv-send]'), rd = e.target.closest('[data-rv-done]');
  if (rs || rd) {
    const id = (rs || rd).dataset[rs ? 'rvSend' : 'rvDone'], r = review.find(x => x.id === id); if (!r) return;
    const txt = document.querySelector(`[data-rv-in="${id}"]`)?.value.trim() || '';
    if (rs && !txt) return;
    const by = me() || 'עמית', now = new Date().toISOString();
    const nr = {...r}; delete nr.id;
    if (txt) { nr.answer = (r.answer && r.status === 'answered' ? r.answer + ' / ' : '') + txt; nr.answerBy = by; nr.answeredAt = now; nr.status = 'answered'; }
    if (rd) { nr.status = 'done'; nr.doneAt = now; nr.doneBy = by; }
    save('review/' + id, nr).then(() => { delete rvDraft[id]; render(); toast(rd ? 'סומן כטופל ✓' : 'נשלח ✓ Claude יענה בבדיקה הבאה'); }).catch(() => toast('לא נשמר – אין חיבור. נסו שוב', 1));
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
const timers = {};
async function flushPlan(d) {
  clearTimeout(timers[d]); if (drafts[d] == null) return; const v = drafts[d];
  try { await save('plans/'+d, {text: v}); if (drafts[d] === v) delete drafts[d]; toast('נשמר ✓'); }
  catch { toast('לא נשמר – אין חיבור. אנסה שוב לבד', 1); timers[d] = setTimeout(() => flushPlan(d), 15000); }
}
$('view').addEventListener('input', e => {
  const t = e.target;
  if (t.tagName === 'TEXTAREA') grow(t);
  if (t.dataset.rvIn) rvDraft[t.dataset.rvIn] = t.value;
  if (t.id === 'bq') { bookQ = t.value; filterBook(); }
  if (t.classList.contains('plan')) { const d = t.dataset.d; drafts[d] = t.value; clearTimeout(timers[d]); timers[d] = setTimeout(() => flushPlan(d), 1200); }
  if (t.classList.contains('rate')) { rates[t.dataset.c] = +t.value || 0; const r = {...rates}; clearTimeout(timers.r); timers.r = setTimeout(() => save('meta/rates', r).then(() => toast('נשמר ✓')).catch(() => toast('לא נשמר – אין חיבור', 1)), 1000); }
});
$('view').addEventListener('focusout', () => setTimeout(() => { if (dirty && !typing()) render(); }, 400));
$('efrm').addEventListener('submit', async e => {
  e.preventDefault();
  const g = i => $('e_'+i).value.trim(), t = g('kind') === 't', other = PEOPLE.find(p => p !== g('who'));
  if (!(+g('amount') > 0)) { toast('חסר סכום', 1); return; }
  const it = {type:'other', country: g('date') >= ranges.TH[0] ? 'TH' : 'JP', title: t ? `💸 ${g('who')} העבירה ל${other}` : g('name'), date: g('date'), amount: g('amount'), currency: g('cur'), paidBy: g('who'), split: t ? other : g('split'), notes: ''};
  try { await save('items/i' + Date.now().toString(36) + Math.random().toString(36).slice(2,6), it); $('edlg').close(); render(); toast('נוסף ✓'); }
  catch { toast('לא נשמר – אין חיבור. נסו שוב', 1); }
});
$('frm').addEventListener('submit', async e => {
  e.preventDefault();
  const g = i => $('f_'+i).value.trim();
  const old = items.find(i => i.id === editId) || {};
  const {id: _i, ...keep} = old;
  const it = {...keep, type:g('type'), country:g('country'), title:g('title'), date:g('date'), end:g('end'), time:g('time'), city:g('city'), conf:g('conf'), addr:g('addr'), link:g('link'), amount:g('amount'), currency:g('cur'), paidBy:g('paid'), split:g('split'), notes:g('notes'), bookBy:g('bookby'), prio:g('prio'), big: g('big') === '' ? null : g('big') === 'true', place: old.place || '', info:g('info').split('\n').map(l => l.trim()).filter(Boolean).map(l => { const m = l.indexOf(':'); return m > 0 ? [l.slice(0,m).trim(), l.slice(m+1).trim()] : ['', l]; }), fileId:old.fileId||'', fileName:old.fileName||''};
  const file = $('f_file').files[0];
  try {
    if (file) {
      if (file.size > 8e6) throw new Error('הקובץ גדול מ-8MB');
      toast('מעלה קובץ…');
      const fid = 'f' + Date.now().toString(36);
      await rpc('file_put', {p: pw, fid, fname: file.name, ftype: file.type || 'application/octet-stream', data: await toB64(file)});
      it.fileId = fid; it.fileName = file.name;
    }
    const id = editId || ('i' + Date.now().toString(36) + Math.random().toString(36).slice(2,6));
    await save('items/'+id, it);
    $('dlg').close(); render(); toast('נשמר ✓');
  } catch (err) { toast(/8MB/.test(err.message) ? err.message : 'לא נשמר – אין חיבור. נסו שוב', 1); }
});
$('fDel').onclick = async () => {
  if (!$('fDel').dataset.sure) { $('fDel').dataset.sure = 1; $('fDel').textContent = 'בטוחה? לחצי שוב'; return; }
  try { await del('items/'+editId); $('dlg').close(); render(); toast('נמחק'); } catch { toast('לא נמחק – אין חיבור', 1); }
};

$('uClose').onclick = () => $('udlg').close();
$('ufrm').addEventListener('submit', async e => {
  e.preventDefault();
  const fl = [...$('u_files').files];
  if (!fl.length) { $('u_msg').textContent = 'צריך לבחור לפחות קובץ אחד'; return; }
  if (fl.some(f => f.size > 8e6)) { $('u_msg').textContent = 'אחד הקבצים גדול מ-8MB'; return; }
  const btn = $('uSend'); btn.disabled = true;
  try {
    const id = 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2,5), up = [];
    for (const [n, f] of fl.entries()) {
      $('u_msg').textContent = `מעלה ${n+1} מתוך ${fl.length}…`;
      const fid = id + '-' + n;
      await rpc('file_put', {p: pw, fid, fname: f.name, ftype: f.type || 'application/octet-stream', data: await toB64(f)});
      up.push({fid, name: f.name, type: f.type});
    }
        await save('inbox/' + id, {created: new Date().toISOString(), by: $('u_by').value, paidBy: $('u_paid').value, note: $('u_note').value.trim(), files: up, status: 'new'});
    $('udlg').close(); render(); toast('הועלה ✓ Claude יכניס את הפרטים');
  } catch (err) { $('u_msg').textContent = 'שגיאה: ' + (err.message || err); }
  btn.disabled = false;
});

$('rClose').onclick = () => $('rdlg').close();
$('rfrm').addEventListener('submit', async e => {
  e.preventDefault();
  const {id: _r, ...r} = recs.find(x => x.id === recId) || {};
  ['country','city','cat','by','title','text','link'].forEach(k => r[k] = $('r_'+k).value.trim());
  const id = recId || ('r' + Date.now().toString(36) + Math.random().toString(36).slice(2,6));
  try { await save('recs/'+id, r); $('rdlg').close(); render(); toast('נשמר ✓'); }
  catch (err) { toast(/8MB/.test(err.message) ? err.message : 'לא נשמר – אין חיבור. נסו שוב', 1); }
});
$('rDel').onclick = async () => {
  if (!$('rDel').dataset.sure) { $('rDel').dataset.sure = 1; $('rDel').textContent = 'בטוחה? לחצי שוב'; return; }
  try { await del('recs/'+recId); $('rdlg').close(); render(); toast('נמחק'); } catch { toast('לא נמחק – אין חיבור', 1); }
};

/* ---------- start ---------- */
if (pw) { const c = readCache(); if (c?.docs) { absorb(c.docs); showApp(); } tryLogin(pw); } else $('login').hidden = false;
const refresh = () => load().catch(e => { if (e.message !== 'bad password') offline(true); });
addEventListener('online', () => { if (pw && !$('app').hidden) refresh(); });
if ('serviceWorker' in navigator && location.protocol === 'https:' || location.hostname === 'localhost') navigator.serviceWorker.register('sw.js').catch(() => {});
setInterval(() => { if (pw && !$('app').hidden && !document.querySelector('dialog[open]') && document.visibilityState === 'visible') refresh(); }, 30000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') Object.keys(drafts).forEach(flushPlan); if (document.visibilityState === 'visible' && pw && !$('app').hidden) refresh(); });
}
