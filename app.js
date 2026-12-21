{
const PEOPLE = ['עמית', 'לינוי'];
const TYPES = {flight:['✈','טיסות'],hotel:['🏨','מלונות'],attraction:['★','אטרקציות'],transport:['🚆','תחבורה'],food:['🍜','אוכל'],other:['•','אחר']};
const DEF_RANGE = {JP:['2027-01-02','2027-01-24'], TH:['2027-01-24','2027-02-21']};
const DEF_RATES = {ILS:1, JPY:0.024, THB:0.105, USD:3.6};
const START = new Date('2027-01-02T21:45:00+02:00');
const $ = i => document.getElementById(i);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pd = s => { const [y,m,d] = s.split('-').map(Number); return new Date(y, m-1, d); };
const fd = d => d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const nice = s => s ? pd(s).toLocaleDateString('he-IL',{weekday:'short',day:'numeric',month:'short'}) : '';
const money = (n,c) => Number(n).toLocaleString('he-IL',{maximumFractionDigits:c==='JPY'?0:2})+' '+({ILS:'₪',JPY:'¥',THB:'฿',USD:'$'}[c]||c);
const DL = '2027-01-01';
const isBig = i => i.big === true || i.big === 'true' || (i.big == null && (i.type === 'hotel' || i.type === 'flight'));
const minus = (d, n) => { const x = pd(d); x.setDate(x.getDate() - n); return fd(x); };
/* big things (hotels, flights, parks, busy restaurants): by 1.1 · small things: at the latest 3 days before their date */
const dueBy = i => { const cap = isBig(i) ? DL : (i.date ? minus(i.date, 3) : DL); return (i.bookBy && i.bookBy < cap) ? i.bookBy : cap; };
const cityEn = c => { const k = Object.keys(CITY_EN).find(h => (c||'').includes(h)); return k ? CITY_EN[k] : ''; };
const mapQ = i => i.place || (/[a-z]/i.test(i.addr||'') ? i.addr : [String(i.title||'').replace(/^[^\w\u0590-\u05FF]+/u,''), cityEn(i.city) || i.city].filter(Boolean).join(' '));
const mapUrl = i => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(mapQ(i));
const okUrl = u => /^https:\/\//.test(u || '');
const isTodo = i => /^⏳|לא הוזמן/.test(i.title||'') || /^⏳/.test(i.notes||'');

let pw = localStorage.getItem('trip_pw') || '';
let docs = {}, items = [], recs = [], gyms = [], inbox = [], review = [], rmeta = {}, files = {}, plans = {}, rates = {...DEF_RATES}, ranges = {...DEF_RANGE};
let page = 'home', bookFilter = 'all', recFilter = 'all', infoC = 'JP', infoTab = 'info', editId = null, recId = null;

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
  docs = all || {};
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
    else if (k === 'meta/ranges') ranges = {...DEF_RANGE, ...v};
  }
}

async function load() {
  absorb(await rpc('trip_all', {p: pw}));
  render();
}

async function save(path, data) {
  docs[path] = data; absorb(docs);
  await rpc('trip_set', {p: pw, k: path, v: data});
}

/* ---------- login ---------- */
async function tryLogin(p) {
  pw = p;
  try { await load(); localStorage.setItem('trip_pw', p); $('login').hidden = true; $('app').hidden = false; route(); return true; }
  catch (e) { $('login').hidden = false; $('app').hidden = true; $('loginErr').textContent = e.message === 'bad password' ? 'סיסמה שגויה' : 'אין חיבור, נסו שוב'; return false; }
}
$('loginForm').addEventListener('submit', e => { e.preventDefault(); tryLogin($('pw').value.trim()); });
$('logout').onclick = e => { e.preventDefault(); localStorage.removeItem('trip_pw'); location.reload(); };

/* ---------- routing ---------- */
function route() {
  page = (location.hash || '#home').slice(1).split('-')[0] || 'home';
  if (!['home','japan','thailand','bookings','tips','info','money','review'].includes(page)) page = 'home';
  render();
  const sub = location.hash.match(/^#\w+-(d\d{4}-\d\d-\d\d)$/);
  if (sub) setTimeout(() => document.getElementById(sub[1])?.scrollIntoView({behavior:'smooth'}), 50);
  else scrollTo(0, 0);
}
addEventListener('hashchange', route);

/* ---------- render ---------- */
function render() {
  const country = page === 'thailand' ? 'TH' : 'JP';
  document.body.classList.toggle('th', page === 'thailand');
  document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#'+page));
  const navOn = document.querySelector('#nav a.on'); if (navOn) { const nv = $('nav'); nv.scrollLeft += navOn.getBoundingClientRect().left - nv.getBoundingClientRect().left - (nv.clientWidth - navOn.clientWidth) / 2; }
  if (document.activeElement?.classList.contains('plan')) return;
  const v = $('view');
  if (page === 'home') v.innerHTML = renderHome();
  else if (page === 'japan' || page === 'thailand') v.innerHTML = renderDays(country);
  else if (page === 'bookings') v.innerHTML = renderBook();
  else if (page === 'tips') v.innerHTML = renderTips();
  else if (page === 'info') v.innerHTML = renderInfo();
  else if (page === 'review') v.innerHTML = renderReview();
  else v.innerHTML = renderMoney();
  tick();
}

function itemRow(i, sub, extra = '') {
  const [ic, lb] = TYPES[i.type] || TYPES.other;
  const s = sub ?? [i.time, lb.replace(/ות$|ים$/, ''), i.city, i.conf && ('הזמנה '+i.conf)].filter(Boolean).join(' · ');
  return `<div class="it${isTodo(i)?' todo':''}" data-id="${esc(i.id)}"><span class="ic">${ic}</span><div><b>${esc(i.title)}</b><small>${esc(s)}${(i.fileId||(i.link&&!isTodo(i)))?' · 📎':''}</small></div>${extra}</div>`;
}

const pk = (c,d) => (c === 'TH' && d === ranges.TH[0]) ? 'TH-'+d : d;
function days(c) { const [a,b] = ranges[c]; const out = []; for (let d = pd(a); d <= pd(b); d.setDate(d.getDate()+1)) out.push(fd(d)); return out; }

function renderHome() {
  const now = new Date();
  const hotels = items.filter(i => i.type === 'hotel' && i.date && i.end).sort((a,b) => a.date.localeCompare(b.date));
  const today = fd(now);
  const upcoming = items.filter(i => i.date && i.date >= today && !isTodo(i) && i.type !== 'other').sort((a,b) => (a.date+(a.time||'')).localeCompare(b.date+(b.time||''))).slice(0, 4);
  const todos = items.filter(isTodo).sort((a,b) => (dueBy(a)+(a.prio||'3')).localeCompare(dueBy(b)+(b.prio||'3')));
  const PR = {'1':['דחוף','p1'],'2':['בקרוב','p2'],'3':['לא דחוף','p3']};
  const left = d => { const n = Math.ceil((pd(d)-pd(today))/864e5); return n < 0 ? 'עבר התאריך!' : n === 0 ? 'היום!' : 'עוד '+n+' ימים'; };
  const checks = items.filter(i => i.type === 'other' && /^[✅⚠📌]/.test(i.title));
  const nights = (a,b) => Math.round((pd(b)-pd(a))/864e5);
  const big = todos.filter(isBig).length;
  const go = i => okUrl(i.link) ? `<a class="go" href="${esc(i.link)}" target="_blank" rel="noopener">להזמנה ↗</a>` : '';
  return `
  ${timerHtml()}
  <section class="hero">
    <a class="half jp" href="#japan" style="color:#fff;text-decoration:none"><small>01 · JAPAN</small><h2>יפן</h2><p>2–24 בינואר · טוקיו, האקונה, קיוטו, הירושימה, אוסקה</p></a>
    <a class="half th" href="#thailand" style="color:#fff;text-decoration:none"><small>02 · THAILAND</small><h2>תאילנד</h2><p>24 בינואר – 21 בפברואר · צ'אנג מאי, פוקט, פי פי, קראבי, סמוי, בנגקוק</p></a>
  </section>
  ${reviewCard()}
  <div class="grid2">
    <div>
      <h2 class="sec">המסלול</h2>
      <div class="route">${hotels.map(h => `<div class="stop ${esc(h.country)}${isTodo(h)?' missing':''}" data-id="${esc(h.id)}"><span class="d">${esc(nice(h.date).replace(/^\S+ /,''))}–${esc(nice(h.end).replace(/^\S+ /,''))}</span><span><span class="c">${esc(h.city||'')}</span><br><small class="note">${esc(h.title)}</small></span><span class="n">${nights(h.date,h.end)} לילות</span></div>`).join('')}</div>
    </div>
    <div>
      ${inboxHtml(true)}
      <h2 class="sec">⏳ עוד צריך להזמין</h2>
      <div class="dl">🎯 <b>הזמנות גדולות</b> (מלונות, טיסות, פארקים, מסעדות מבוקשות) – עד 1.1 · <b>קטנות</b> – לכל המאוחר 3 ימים לפני התאריך<br>נשארו ${todos.length} פריטים · ${big} גדולים</div>
      <div class="card">${todos.length ? [1,2,3].map(p => { const g = todos.filter(i => (i.prio||'3') == p); return g.length ? `<div class="prh ${PR[p][1]}">${PR[p][0]}</div>` + g.map(i => itemRow(i, [(isBig(i)?'גדול · ':'')+'להזמין עד '+nice(dueBy(i))+' ('+left(dueBy(i))+')', nice(i.date), i.city].filter(Boolean).join(' · '), go(i))).join('') : ''; }).join('') : '<p class="note">הכל מוזמן 🎉</p>'}</div>
      ${checks.length ? `<h2 class="sec">✅ לא לשכוח</h2><div class="card">${checks.map(i => itemRow(i, nice(i.date))).join('')}</div>` : ''}
      ${upcoming.length ? `<h2 class="sec">הבא בתור</h2><div class="card">${upcoming.map(i => itemRow(i, [nice(i.date), i.time].filter(Boolean).join(' · '))).join('')}</div>` : ''}
    </div>
  </div>`;
}

function timerHtml() {
  return `<section class="timer" id="timer"><small>הטיסה ליפן ממריאה בעוד</small><div class="tnum">${['ימים','שעות','דקות','שניות'].map(u => `<div><b>00</b><span>${u}</span></div>`).join('')}</div><small>LY 091 · שבת 2.1 · 21:45 · נתב"ג ← נאריטה</small></section>`;
}
function tick() {
  const t = $('timer'); if (!t) return;
  const ms = START - new Date();
  if (ms <= 0) { t.querySelector('.tnum').innerHTML = '<div><b>✈</b><span>יצאנו לדרך!</span></div>'; return; }
  const v = [Math.floor(ms/864e5), Math.floor(ms/36e5)%24, Math.floor(ms/6e4)%60, Math.floor(ms/1e3)%60];
  t.querySelectorAll('.tnum b').forEach((b, n) => b.textContent = n ? String(v[n]).padStart(2,'0') : v[n]);
}
setInterval(tick, 1000);

const RK = {urgent:['🔴','דחוף'], fix:['🟠','כדאי לתקן'], question:['❓','שאלות שלי אלייך'], missing:['📋','חסר מידע'], tip:['🟢','שיפורים והמלצות']};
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
    ${rvOpen(r) ? `<div class="rvact"><textarea rows="2" data-rv-in="${esc(r.id)}" placeholder="${r.kind === 'question' ? 'התשובה שלך…' : 'תגובה, או מה עשיתן…'}"></textarea>
      <div class="btns"><button class="btn sm" data-rv-send="${esc(r.id)}">שליחה</button>${r.kind !== 'question' ? `<button class="btn ghost sm" data-rv-done="${esc(r.id)}">✅ טופל</button>` : ''}</div></div>` : ''}</div>`;
  return `<h2 class="sec">🧠 מה אני חושב על הטיול</h2>
  <div class="card rvsum"><p>${esc(rmeta.summary || '')}</p><small class="note">${when ? 'עודכן לאחרונה: ' + esc(when) + ' · ' : ''}מתעדכן לבד כמה פעמים ביום – אחרי כל הזמנה חדשה, תשובה או שינוי באתר.</small></div>
  ${Object.entries(RK).map(([k,[ic,l]]) => { const g = open.filter(r => r.kind === k); return g.length ? `<h3 class="rvh">${ic} ${l}</h3>${g.map(card).join('')}` : ''; }).join('') || '<p class="note">אין הערות פתוחות 🎉</p>'}
  ${done.length ? `<details class="rvdone"><summary>✅ טופל (${done.length})</summary>${done.map(card).join('')}</details>` : ''}`;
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
function openUpload() {
  $('ufrm').reset(); $('u_by').value = localStorage.getItem('trip_me') || 'עמית'; $('u_msg').textContent = '';
  $('udlg').showModal();
}

function renderDays(c) {
  const its = items.filter(i => i.country === c), today = fd(new Date()), ds = days(c);
  const name = c === 'JP' ? 'יפן' : 'תאילנד';
  const slug = c === 'JP' ? 'japan' : 'thailand';
  const stayOn = d => its.find(i => i.type === 'hotel' && i.date && i.end && d >= i.date && d < i.end);
  return `<h2 class="sec">${c==='JP'?'🇯🇵':'🇹🇭'} ${name} · יום אחר יום</h2>
  <div class="daynav">${ds.map((d,n) => `<a href="#${slug}-d${d}">${n+1}<small>${esc(pd(d).getDate()+'.'+(pd(d).getMonth()+1))}</small></a>`).join('')}</div>
  ${ds.map((d,n) => {
    const stay = stayOn(d);
    const edge = d === ds[0] || d === ds[ds.length-1];
    const ev = items.filter(i => i.date === d && i.type !== 'hotel' && (i.country === c || (edge && i.type === 'flight'))).sort((a,b) => (a.time||'').localeCompare(b.time||''));
    const ins = its.filter(i => i.type === 'hotel' && i.date === d);
    return `<section class="day${d===today?' today':''}" id="d${d}"><div class="dh"><b>יום ${n+1} · ${esc(nice(d))}</b><span>${esc(stay?.city||'')}</span></div>
    ${stay ? `<div class="stay">🛏 לנים ב: ${esc(stay.title)}</div>` : ''}
    ${[...ins, ...ev].map(i => itemRow(i)).join('')}
    <textarea class="plan" data-d="${pk(c,d)}" placeholder="מה עושים היום?">${esc(plans[pk(c,d)]||'')}</textarea></section>`;
  }).join('')}`;
}

function renderBook() {
  const f = bookFilter;
  const its = items.filter(i => f === 'all' || i.country === f).sort((a,b) => (a.date||'9').localeCompare(b.date||'9'));
  return `${inboxHtml()}<h2 class="sec">כל הכרטיסים וההזמנות</h2>
  <div class="chips">${[['all','הכל'],['JP','🇯🇵 יפן'],['TH','🇹🇭 תאילנד']].map(([k,l]) => `<button data-f="${k}" class="${f===k?'on':''}">${l}</button>`).join('')}</div>
  ${Object.entries(TYPES).map(([k,[ic,lb]]) => { const l = its.filter(i => i.type === k); if (!l.length) return '';
    return `<h2 class="sec">${ic} ${lb}</h2>${l.map(i => itemRow(i, [nice(i.date)+(i.end?' – '+nice(i.end):''), i.time, i.city, i.conf && ('הזמנה '+i.conf)].filter(Boolean).join(' · '))).join('')}`; }).join('')}`;
}

const RCAT = {'אוכל':'🍜','אטרקציה':'★','טבע':'🌿','קניות':'🛍','לילה':'🌙','טיפ':'💡'};
function renderTips() {
  const f = recFilter;
  const list = recs.filter(r => f === 'all' || r.country === f);
  const key = r => (r.country === 'TH' ? '🇹🇭 ' : '🇯🇵 ') + (r.city || 'כללי');
  const order = ['כללי','טוקיו','האקונה','קיוטו','הירושימה','אוסקה','נארה',"צ'אנג מאי",'פוקט','קו פיפי','קראבי','קו סמוי','בנגקוק'];
  const rank = k => (k.startsWith('🇹🇭') ? 100 : 0) + ((order.indexOf(k.slice(5)) + 99) % 99);
  const block = l => { const cities = [...new Set(l.map(key))].sort((a,b) => rank(a) - rank(b) || a.localeCompare(b));
    return cities.map(c => `<div class="city">${esc(c)}</div><div class="recs">${l.filter(r => key(r) === c).map(r => `<div class="rec" data-rid="${esc(r.id)}"><span class="tag">${RCAT[r.cat]||'•'} ${esc(r.cat||'')}</span><b>${esc(r.title)}</b><p>${esc(r.text||'')}</p>${r.by && r.by !== 'Claude' ? `<span class="by">ממליצה: ${esc(r.by)}</span>` : ''}</div>`).join('')}</div>`).join(''); };
  const mine = list.filter(r => r.by === 'Claude'), ppl = list.filter(r => r.by !== 'Claude');
  return `<div class="row"><h2 class="sec">המלצות</h2><button class="btn" id="addRec">+ המלצה</button></div>
  <div class="chips">${[['all','הכל'],['JP','🇯🇵 יפן'],['TH','🇹🇭 תאילנד']].map(([k,l]) => `<button data-rf="${k}" class="${f===k?'on':''}">${l}</button>`).join('')}</div>
  <section class="rsec ppl"><div class="rhead"><h3>💬 המלצות מאנשים</h3><span class="note">מחברים, ממשפחה ומאיתנו · ${ppl.length}</span></div>
  ${block(ppl) || '<div class="empty">עוד אין כאן המלצות. שמעתן על מקום טוב? לחצו על <b>+ המלצה</b> וכתבו מי המליץ.</div>'}</section>
  <section class="rsec ai"><div class="rhead"><h3>✨ ההמלצות של Claude</h3><span class="note">${mine.length} המלצות</span></div>
  ${block(mine) || '<p class="note">אין המלצות</p>'}</section>`;
}
function openRec(r) {
  recId = r?.id || null; $('rTitle').textContent = r ? 'עריכת המלצה' : 'המלצה חדשה'; $('rDel').hidden = !r;
  $('rDel').textContent = 'מחיקה'; delete $('rDel').dataset.sure;
  const f = {country: recFilter === 'TH' ? 'TH' : 'JP', cat: 'אוכל', by: 'עמית', ...(r||{})};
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
  <h2 class="sec">📝 ההערות שלנו</h2><textarea class="plan" data-d="info-${c}" placeholder="מספר פוליסת ביטוח, טלפון חירום של הביטוח, דברים שגילינו בדרך…">${esc(plans['info-'+c]||'')}</textarea>`;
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
  return `<h2 class="sec">כסף וחשבון</h2>
  <div class="card"><div>${esc(line)}</div><div class="big">${Math.abs(net)<1?'':money(Math.abs(net),'ILS')}</div>
  <p class="note">${PEOPLE.map(p => `${p} שילמה על הוצאות ${money(paid[p],'ILS')}, החלק שלה ${money(owe[p],'ILS')}${sent[p]?` · העבירה ל${PEOPLE.find(q=>q!==p)} ${money(sent[p],'ILS')}`:''}`).join('<br>')}</p>
  <details><summary>שערים (לשקל)</summary><div class="g2" style="margin-top:8px">${['JPY','THB','USD'].map(c => `<label>${c}<input class="rate" data-c="${c}" type="number" step="any" value="${rates[c]}"></label>`).join('')}</div></details></div>
  <h2 class="sec">כל ההוצאות</h2>
  <table><thead><tr><th>מה</th><th>סכום</th><th>מי שילמה</th></tr></thead><tbody>
  ${exp.map(i => `<tr data-id="${esc(i.id)}"><td>${esc(i.title)}<br><span class="note">${esc(nice(i.date))}${i.split&&i.split!=='both'?(String(i.title).startsWith('💸')?' · העברה ל'+esc(i.split):' · רק '+esc(i.split)):''}</span></td><td>${esc(money(i.amount,i.currency||'ILS'))}</td><td>${i.paidBy==='agency'?'כל אחת לעצמה':i.paidBy?`<span class="who">${esc(i.paidBy)}</span>`:'<span class="note">עוד לא שולם</span>'}</td></tr>`).join('') || '<tr><td colspan="3" class="note">עוד אין הוצאות</td></tr>'}
  </tbody></table>
  <p class="note">"כל אחת לעצמה" ו"עוד לא שולם" לא נכנסים לחשבון.</p>`;
}

/* ---------- files ---------- */
async function openFile(id, name) {
  $('status').textContent = 'פותח קובץ…';
  try {
    const f = await rpc('file_get', {p: pw, fid: id});
    const bin = atob(f.b64), arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([arr], {type: f.type}));
    const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener';
    if (!/^image|pdf/.test(f.type)) a.download = name || f.name;
    document.body.append(a); a.click(); a.remove();
    $('status').textContent = '';
  } catch (e) { $('status').textContent = 'לא הצלחתי לפתוח את הקובץ'; }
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
function showDet(it) {
  const [ic, lb] = TYPES[it.type] || TYPES.other;
  const link = okUrl(it.link) ? `<a class="btn${isTodo(it)?'':' ghost'}" href="${esc(it.link)}" target="_blank" rel="noopener">${isTodo(it)?'🔗 לאתר ההזמנה':'קישור ↗'}</a>` : '';
  const file = (it.fileId ? `<button class="btn ghost" id="dFile">📎 ${esc(it.fileName || 'פתיחת כרטיס')}</button>` : '') + (it.files||[]).map(f => `<button class="btn ghost" data-file="${esc(f.fid)}" data-fname="${esc(f.name)}">📎 ${esc(f.label || f.name)}</button>`).join('');
  $('detBody').innerHTML = `<h2 style="margin:0 0 6px">${ic} ${esc(it.title)}</h2>
  <p>${esc(nice(it.date))}${it.end?' – '+esc(nice(it.end)):''} ${esc(it.time||'')}</p>
  ${isTodo(it) ? `<p class="dl">⏳ עוד לא הוזמן · להזמין עד <b>${esc(nice(dueBy(it)))}</b> · ${isBig(it)?'הזמנה גדולה (עד 1.1)':'הזמנה קטנה (עד 3 ימים לפני)'}</p>` : (it.type==='hotel'||it.type==='flight' ? '<p class="note">✅ מאושר</p>' : '')}
  ${it.missing?.length ? `<div class="miss">⚠ חסר לי: ${it.missing.map(esc).join(' · ')}<br><small>אפשר לשלוח את מה שחסר דרך "📤 העלאת הזמנה".</small></div>` : ''}
  ${it.city?`<p>📍 ${esc(it.city)}</p>`:''}
  ${it.conf?`<p>מספר הזמנה: <b>${esc(it.conf)}</b></p>`:''}
  ${it.info?.length ? `<dl class="info">${it.info.map(([k,v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : (it.addr?`<p>${esc(it.addr)}</p>`:'')}
  <div class="btns">${file}${link}${(it.addr || it.place || it.type==='hotel' || it.type==='attraction' || it.type==='food') ? `<a class="btn ghost" href="${esc(mapUrl(it))}" target="_blank" rel="noopener">📍 במפה</a>` : ''}</div>
  ${+it.amount?`<p>💰 ${esc(money(it.amount,it.currency||'ILS'))} · ${esc(it.paidBy==='agency'?'כל אחת לעצמה':it.paidBy?'שילמה: '+it.paidBy:'עוד לא שולם')}</p>`:''}
  ${it.notes?(it.info?.length?`<details><summary class="note">הערות נוספות</summary><p style="white-space:pre-wrap">${esc(it.notes)}</p></details>`:`<p style="white-space:pre-wrap">${esc(it.notes)}</p>`):''}
  <div class="row"><button class="btn" id="dEdit">עריכה</button><button class="btn ghost" id="dClose">סגירה</button></div>`;
  $('det').showModal();
  $('dEdit').onclick = () => { $('det').close(); openForm(it); };
  $('dClose').onclick = () => $('det').close();
  if (it.fileId) $('dFile').onclick = () => openFile(it.fileId, it.fileName);
  $('detBody').querySelectorAll('[data-file]').forEach(b => b.onclick = () => openFile(b.dataset.file, b.dataset.fname));
}

/* ---------- events ---------- */
$('add').onclick = () => openForm(null);
$('fClose').onclick = () => $('dlg').close();
$('view').addEventListener('click', e => {
  if (e.target.closest('a.go')) return;
  if (e.target.closest('[data-up]')) { openUpload(); return; }
  const rs = e.target.closest('[data-rv-send]'), rd = e.target.closest('[data-rv-done]');
  if (rs || rd) {
    const id = (rs || rd).dataset[rs ? 'rvSend' : 'rvDone'], r = review.find(x => x.id === id); if (!r) return;
    const txt = document.querySelector(`[data-rv-in="${id}"]`)?.value.trim() || '';
    if (rs && !txt) return;
    const me = localStorage.getItem('trip_me') || 'עמית', now = new Date().toISOString();
    const nr = {...r}; delete nr.id;
    if (txt) { nr.answer = (r.answer && r.status === 'answered' ? r.answer + ' / ' : '') + txt; nr.answerBy = me; nr.answeredAt = now; nr.status = 'answered'; }
    if (rd) { nr.status = 'done'; nr.doneAt = now; nr.doneBy = me; }
    save('review/' + id, nr).then(() => { $('status').textContent = 'נשמר ✓'; render(); }).catch(() => $('status').textContent = 'שמירה נכשלה');
    return;
  }
  const fb = e.target.closest('[data-f]'); if (fb) { bookFilter = fb.dataset.f; render(); return; }
  const ic = e.target.closest('[data-ic]'); if (ic) { infoC = ic.dataset.ic; render(); return; }
  const itb = e.target.closest('[data-it]'); if (itb) { infoTab = itb.dataset.it; render(); return; }
  const fl = e.target.closest('[data-file]'); if (fl) { openFile(fl.dataset.file, fl.dataset.fname); return; }
  if (e.target.closest('#dlMap')) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([mapCsv()], {type:'text/csv;charset=utf-8'})); a.download = 'trip-map.csv'; document.body.append(a); a.click(); a.remove(); return; }
  const rf = e.target.closest('[data-rf]'); if (rf) { recFilter = rf.dataset.rf; render(); return; }
  if (e.target.closest('#addRec')) { openRec(null); return; }
  const rc = e.target.closest('[data-rid]'); if (rc) { const r = recs.find(x => x.id === rc.dataset.rid); if (r) openRec(r); return; }
  const r = e.target.closest('[data-id]'); if (r) { const it = items.find(i => i.id === r.dataset.id); if (it) showDet(it); }
});
const timers = {};
$('view').addEventListener('input', e => {
  const t = e.target;
  if (t.classList.contains('plan')) { const d = t.dataset.d; plans[d] = t.value; clearTimeout(timers[d]); timers[d] = setTimeout(() => save('plans/'+d, {text: t.value}).catch(() => $('status').textContent = 'שמירה נכשלה'), 800); }
  if (t.classList.contains('rate')) { rates[t.dataset.c] = +t.value || 0; clearTimeout(timers.r); timers.r = setTimeout(() => save('meta/rates', rates), 800); }
});
$('view').addEventListener('focusout', e => { if (e.target.classList.contains('plan')) setTimeout(render, 50); });
$('frm').addEventListener('submit', async e => {
  e.preventDefault();
  const g = i => $('f_'+i).value.trim();
  const old = items.find(i => i.id === editId) || {};
  const it = {type:g('type'), country:g('country'), title:g('title'), date:g('date'), end:g('end'), time:g('time'), city:g('city'), conf:g('conf'), addr:g('addr'), link:g('link'), amount:g('amount'), currency:g('cur'), paidBy:g('paid'), split:g('split'), notes:g('notes'), bookBy:g('bookby'), prio:g('prio'), big: g('big') === '' ? null : g('big') === 'true', place: old.place || '', info:g('info').split('\n').map(l => l.trim()).filter(Boolean).map(l => { const m = l.indexOf(':'); return m > 0 ? [l.slice(0,m).trim(), l.slice(m+1).trim()] : ['', l]; }), fileId:old.fileId||'', fileName:old.fileName||''};
  const file = $('f_file').files[0];
  try {
    if (file) {
      if (file.size > 8e6) throw new Error('הקובץ גדול מ-8MB');
      $('status').textContent = 'מעלה קובץ…';
      const fid = 'f' + Date.now().toString(36);
      await rpc('file_put', {p: pw, fid, fname: file.name, ftype: file.type || 'application/octet-stream', data: await toB64(file)});
      it.fileId = fid; it.fileName = file.name;
    }
    const id = editId || ('i' + Date.now().toString(36) + Math.random().toString(36).slice(2,6));
    await save('items/'+id, it);
    $('dlg').close(); $('status').textContent = 'נשמר ✓'; render();
  } catch (err) { $('status').textContent = 'שגיאה: ' + (err.message || err); }
});
$('fDel').onclick = async () => {
  if (!$('fDel').dataset.sure) { $('fDel').dataset.sure = 1; $('fDel').textContent = 'בטוחה? לחצי שוב'; return; }
  await rpc('trip_del', {p: pw, k: 'items/'+editId}); delete docs['items/'+editId]; absorb(docs);
  $('dlg').close(); render();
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
    localStorage.setItem('trip_me', $('u_by').value);
    await save('inbox/' + id, {created: new Date().toISOString(), by: $('u_by').value, paidBy: $('u_paid').value, note: $('u_note').value.trim(), files: up, status: 'new'});
    $('udlg').close(); $('status').textContent = 'הועלה ✓ – Claude יכניס את הפרטים'; render();
  } catch (err) { $('u_msg').textContent = 'שגיאה: ' + (err.message || err); }
  btn.disabled = false;
});

$('rClose').onclick = () => $('rdlg').close();
$('rfrm').addEventListener('submit', async e => {
  e.preventDefault();
  const r = {};
  ['country','city','cat','by','title','text','link'].forEach(k => r[k] = $('r_'+k).value.trim());
  const oldR = recs.find(x => x.id === recId); if (oldR?.place) r.place = oldR.place;
  const id = recId || ('r' + Date.now().toString(36) + Math.random().toString(36).slice(2,6));
  try { await save('recs/'+id, r); $('rdlg').close(); $('status').textContent = 'נשמר ✓'; render(); }
  catch (err) { $('status').textContent = 'שגיאה: ' + (err.message || err); }
});
$('rDel').onclick = async () => {
  if (!$('rDel').dataset.sure) { $('rDel').dataset.sure = 1; $('rDel').textContent = 'בטוחה? לחצי שוב'; return; }
  await rpc('trip_del', {p: pw, k: 'recs/'+recId}); delete docs['recs/'+recId]; absorb(docs);
  $('rdlg').close(); render();
};

/* ---------- start ---------- */
if (pw) tryLogin(pw); else $('login').hidden = false;
setInterval(() => { if (pw && !$('app').hidden && !document.querySelector('dialog[open]') && document.visibilityState === 'visible') load().catch(() => {}); }, 30000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && pw && !$('app').hidden) load().catch(() => {}); });
}
