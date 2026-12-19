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
const dueBy = i => (!i.bookBy || i.bookBy > DL) ? DL : i.bookBy;
const mapUrl = i => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(/[a-z]/i.test(i.addr||'') ? i.addr : [i.title, i.city].filter(Boolean).join(' '));
const isTodo = i => /^⏳|לא הוזמן/.test(i.title||'') || /^⏳/.test(i.notes||'');

let pw = localStorage.getItem('trip_pw') || '';
let docs = {}, items = [], recs = [], plans = {}, rates = {...DEF_RATES}, ranges = {...DEF_RANGE};
let page = 'home', bookFilter = 'all', recFilter = 'all', editId = null, recId = null;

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
  items = []; recs = []; plans = {};
  for (const [k, v] of Object.entries(docs)) {
    const [col, id] = k.split('/');
    if (col === 'items') items.push({id, ...v});
    else if (col === 'recs') recs.push({id, ...v});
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
  if (!['home','japan','thailand','bookings','tips','money'].includes(page)) page = 'home';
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
  if (document.activeElement?.classList.contains('plan')) return;
  const v = $('view');
  if (page === 'home') v.innerHTML = renderHome();
  else if (page === 'japan' || page === 'thailand') v.innerHTML = renderDays(country);
  else if (page === 'bookings') v.innerHTML = renderBook();
  else if (page === 'tips') v.innerHTML = renderTips();
  else v.innerHTML = renderMoney();
}

function itemRow(i, sub) {
  const [ic, lb] = TYPES[i.type] || TYPES.other;
  const s = sub ?? [i.time, lb.replace(/ות$|ים$/, ''), i.city, i.conf && ('הזמנה '+i.conf)].filter(Boolean).join(' · ');
  return `<div class="it${isTodo(i)?' todo':''}" data-id="${esc(i.id)}"><span class="ic">${ic}</span><div><b>${esc(i.title)}</b><small>${esc(s)}${(i.fileId||i.link)?' · 📎':''}</small></div></div>`;
}

const pk = (c,d) => (c === 'TH' && d === ranges.TH[0]) ? 'TH-'+d : d;
function days(c) { const [a,b] = ranges[c]; const out = []; for (let d = pd(a); d <= pd(b); d.setDate(d.getDate()+1)) out.push(fd(d)); return out; }

function renderHome() {
  const now = new Date(), ms = START - now;
  const dd = Math.max(0, Math.floor(ms/864e5)), hh = Math.max(0, Math.floor(ms/36e5)%24);
  const hotels = items.filter(i => i.type === 'hotel' && i.date && i.end).sort((a,b) => a.date.localeCompare(b.date));
  const today = fd(now);
  const upcoming = items.filter(i => i.date && i.date >= today && !isTodo(i) && i.type !== 'other').sort((a,b) => (a.date+(a.time||'')).localeCompare(b.date+(b.time||''))).slice(0, 4);
  const todos = items.filter(isTodo).sort((a,b) => ((a.prio||'3')+dueBy(a)).localeCompare((b.prio||'3')+dueBy(b)));
  const PR = {'1':['דחוף','p1'],'2':['בקרוב','p2'],'3':['לא דחוף','p3']};
  const left = d => { const n = Math.ceil((pd(d)-pd(today))/864e5); return n < 0 ? 'עבר התאריך!' : n === 0 ? 'היום!' : 'עוד '+n+' ימים'; };
  const checks = items.filter(i => i.type === 'other' && /^[✅⚠📌]/.test(i.title));
  const nights = (a,b) => Math.round((pd(b)-pd(a))/864e5);
  return `
  <section class="hero">
    <a class="half jp" href="#japan" style="color:#fff;text-decoration:none"><small>01 · JAPAN</small><h2>יפן</h2><p>2–24 בינואר · טוקיו, האקונה, קיוטו, הירושימה, אוסקה</p></a>
    <a class="half th" href="#thailand" style="color:#fff;text-decoration:none"><small>02 · THAILAND</small><h2>תאילנד</h2><p>24 בינואר – 21 בפברואר · צ'אנג מאי, פוקט, פי פי, קראבי, סמוי, בנגקוק</p></a>
  </section>
  ${ms > 0 ? `<div class="count"><div><b>${dd}</b><span>ימים</span></div><div><b>${hh}</b><span>שעות</span></div><div><b>51</b><span>ימי טיול</span></div><div><b>2</b><span>מדינות</span></div></div>` : ''}
  <div class="grid2">
    <div>
      <h2 class="sec">המסלול</h2>
      <div class="route">${hotels.map(h => `<div class="stop ${esc(h.country)}${isTodo(h)?' missing':''}" data-id="${esc(h.id)}"><span class="d">${esc(nice(h.date).replace(/^\S+ /,''))}–${esc(nice(h.end).replace(/^\S+ /,''))}</span><span><span class="c">${esc(h.city||'')}</span><br><small class="note">${esc(h.title)}</small></span><span class="n">${nights(h.date,h.end)} לילות</span></div>`).join('')}</div>
    </div>
    <div>
      <h2 class="sec">⏳ עוד צריך להזמין</h2>
      <div class="dl">🎯 המטרה: <b>הכל מוזמן עד 1.1</b> – יום לפני הטיסה · נשארו ${todos.length} פריטים</div>
      <div class="card">${todos.length ? [1,2,3].map(p => { const g = todos.filter(i => (i.prio||'3') == p); return g.length ? `<div class="prh ${PR[p][1]}">${PR[p][0]}</div>` + g.map(i => itemRow(i, ['להזמין עד '+nice(dueBy(i))+' ('+left(dueBy(i))+')', nice(i.date), i.city].filter(Boolean).join(' · '))).join('') : ''; }).join('') : '<p class="note">הכל מוזמן 🎉</p>'}</div>
      ${checks.length ? `<h2 class="sec">✅ לא לשכוח</h2><div class="card">${checks.map(i => itemRow(i, nice(i.date))).join('')}</div>` : ''}
      ${upcoming.length ? `<h2 class="sec">הבא בתור</h2><div class="card">${upcoming.map(i => itemRow(i, [nice(i.date), i.time].filter(Boolean).join(' · '))).join('')}</div>` : ''}
    </div>
  </div>`;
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
  return `<h2 class="sec">כל הכרטיסים וההזמנות</h2>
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
  const cities = [...new Set(list.map(key))].sort((a,b) => rank(a) - rank(b) || a.localeCompare(b));
  return `<div class="row"><h2 class="sec">המלצות</h2><button class="btn" id="addRec">+ המלצה</button></div>
  <div class="chips">${[['all','הכל'],['JP','🇯🇵 יפן'],['TH','🇹🇭 תאילנד']].map(([k,l]) => `<button data-rf="${k}" class="${f===k?'on':''}">${l}</button>`).join('')}</div>
  ${cities.map(c => `<div class="city">${esc(c)}</div><div class="recs">${list.filter(r => key(r) === c).map(r => `<div class="rec" data-rid="${esc(r.id)}"><span class="tag">${RCAT[r.cat]||'•'} ${esc(r.cat||'')}</span><b>${esc(r.title)}</b><p>${esc(r.text||'')}</p>${r.by?`<span class="by">ממליצה: ${esc(r.by)}</span>`:''}</div>`).join('')}</div>`).join('') || '<p class="note">עוד אין המלצות</p>'}`;
}
function openRec(r) {
  recId = r?.id || null; $('rTitle').textContent = r ? 'עריכת המלצה' : 'המלצה חדשה'; $('rDel').hidden = !r;
  $('rDel').textContent = 'מחיקה'; delete $('rDel').dataset.sure;
  const f = {country: recFilter === 'TH' ? 'TH' : 'JP', cat: 'אוכל', ...(r||{})};
  ['country','city','cat','by','title','text','link'].forEach(k => $('r_'+k).value = f[k] ?? '');
  $('rdlg').showModal();
}

function settle() {
  const paid = {}, owe = {}; PEOPLE.forEach(p => { paid[p] = 0; owe[p] = 0; });
  items.forEach(i => { const a = +i.amount; if (!a || !PEOPLE.includes(i.paidBy)) return; const ils = a*(rates[i.currency]||1); paid[i.paidBy] += ils;
    if (!i.split || i.split === 'both') PEOPLE.forEach(p => owe[p] += ils/2); else owe[i.split] += ils; });
  return {paid, owe, net: paid[PEOPLE[0]] - owe[PEOPLE[0]]};
}
function renderMoney() {
  const {paid, owe, net} = settle(), [A,B] = PEOPLE;
  const line = Math.abs(net) < 1 ? 'אתן מאוזנות 🎉' : (net > 0 ? `${B} חייבת ל${A}` : `${A} חייבת ל${B}`);
  const exp = items.filter(i => +i.amount).sort((a,b) => (a.date||'').localeCompare(b.date||''));
  return `<h2 class="sec">כסף וחשבון</h2>
  <div class="card"><div>${esc(line)}</div><div class="big">${Math.abs(net)<1?'':money(Math.abs(net),'ILS')}</div>
  <p class="note">${PEOPLE.map(p => `${p} שילמה ${money(paid[p],'ILS')}, החלק שלה ${money(owe[p],'ILS')}`).join(' · ')}</p>
  <details><summary>שערים (לשקל)</summary><div class="g2" style="margin-top:8px">${['JPY','THB','USD'].map(c => `<label>${c}<input class="rate" data-c="${c}" type="number" step="any" value="${rates[c]}"></label>`).join('')}</div></details></div>
  <h2 class="sec">כל ההוצאות</h2>
  <table><thead><tr><th>מה</th><th>סכום</th><th>מי שילמה</th></tr></thead><tbody>
  ${exp.map(i => `<tr data-id="${esc(i.id)}"><td>${esc(i.title)}<br><span class="note">${esc(nice(i.date))}${i.split&&i.split!=='both'?' · רק '+esc(i.split):''}</span></td><td>${esc(money(i.amount,i.currency||'ILS'))}</td><td>${i.paidBy==='agency'?'כל אחת לעצמה':i.paidBy?`<span class="who">${esc(i.paidBy)}</span>`:'<span class="note">עוד לא שולם</span>'}</td></tr>`).join('') || '<tr><td colspan="3" class="note">עוד אין הוצאות</td></tr>'}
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
  $('f_info').value = (f.info || []).map(([k,v]) => k + ': ' + v).join('\n');
  $('f_file').value = '';
  $('f_cur_file').textContent = it?.fileName ? 'קובץ קיים: ' + it.fileName + ' (קובץ חדש יחליף אותו)' : '';
  $('dlg').showModal();
}
function showDet(it) {
  const [ic, lb] = TYPES[it.type] || TYPES.other;
  const link = it.link && /^https:\/\//.test(it.link) ? `<a class="btn ghost" href="${esc(it.link)}" target="_blank" rel="noopener">קישור ↗</a>` : '';
  const file = it.fileId ? `<button class="btn ghost" id="dFile">📎 ${esc(it.fileName || 'פתיחת כרטיס')}</button>` : '';
  $('detBody').innerHTML = `<h2 style="margin:0 0 6px">${ic} ${esc(it.title)}</h2>
  <p>${esc(nice(it.date))}${it.end?' – '+esc(nice(it.end)):''} ${esc(it.time||'')}</p>
  ${isTodo(it) ? `<p class="dl">⏳ עוד לא הוזמן · להזמין עד <b>${esc(nice(dueBy(it)))}</b></p>` : (it.type==='hotel'||it.type==='flight' ? '<p class="note">✅ מאושר</p>' : '')}
  ${it.city?`<p>📍 ${esc(it.city)}</p>`:''}
  ${it.conf?`<p>מספר הזמנה: <b>${esc(it.conf)}</b></p>`:''}
  ${it.info?.length ? `<dl class="info">${it.info.map(([k,v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : (it.addr?`<p>${esc(it.addr)}</p>`:'')}
  <div class="btns">${file}${link}${(it.addr || it.type==='hotel' || it.type==='attraction' || it.type==='food') ? `<a class="btn ghost" href="${esc(mapUrl(it))}" target="_blank" rel="noopener">📍 במפה</a>` : ''}</div>
  ${+it.amount?`<p>💰 ${esc(money(it.amount,it.currency||'ILS'))} · ${esc(it.paidBy==='agency'?'כל אחת לעצמה':it.paidBy?'שילמה: '+it.paidBy:'עוד לא שולם')}</p>`:''}
  ${it.notes?(it.info?.length?`<details><summary class="note">הערות נוספות</summary><p style="white-space:pre-wrap">${esc(it.notes)}</p></details>`:`<p style="white-space:pre-wrap">${esc(it.notes)}</p>`):''}
  <div class="row"><button class="btn" id="dEdit">עריכה</button><button class="btn ghost" id="dClose">סגירה</button></div>`;
  $('det').showModal();
  $('dEdit').onclick = () => { $('det').close(); openForm(it); };
  $('dClose').onclick = () => $('det').close();
  if (it.fileId) $('dFile').onclick = () => openFile(it.fileId, it.fileName);
}

/* ---------- events ---------- */
$('add').onclick = () => openForm(null);
$('fClose').onclick = () => $('dlg').close();
$('view').addEventListener('click', e => {
  const fb = e.target.closest('[data-f]'); if (fb) { bookFilter = fb.dataset.f; render(); return; }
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
  const it = {type:g('type'), country:g('country'), title:g('title'), date:g('date'), end:g('end'), time:g('time'), city:g('city'), conf:g('conf'), addr:g('addr'), link:g('link'), amount:g('amount'), currency:g('cur'), paidBy:g('paid'), split:g('split'), notes:g('notes'), bookBy:g('bookby'), prio:g('prio'), info:g('info').split('\n').map(l => l.trim()).filter(Boolean).map(l => { const m = l.indexOf(':'); return m > 0 ? [l.slice(0,m).trim(), l.slice(m+1).trim()] : ['', l]; }), fileId:old.fileId||'', fileName:old.fileName||''};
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

$('rClose').onclick = () => $('rdlg').close();
$('rfrm').addEventListener('submit', async e => {
  e.preventDefault();
  const r = {}; ['country','city','cat','by','title','text','link'].forEach(k => r[k] = $('r_'+k).value.trim());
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
