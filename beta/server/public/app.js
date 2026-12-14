'use strict';
/* beta (Wall Time) web app: check in at Isaac, log climbs, see the week and stats.
   Data lives in Wall Time's Supabase through /api/data; a local copy and a write queue keep it working offline. */
{
const GOAL = 180; // minutes per week
/* Isaac's colour levels, easiest first (from the Isaac route tracker) */
const LV = [['pink','Pink','#f37caa'],['green','Green','#15844f'],['yellow','Yellow','#fcb945'],['red','Red','#ff3131'],['blue','Blue','#014aab'],['white','White','#ffffff'],['lightblue','Light blue','#5bcadf'],['orange','Orange','#ff7e18'],['brown','Brown','#8c450f'],['lime','Lime','#b8f07c'],['black','Black','#000000']];
const DARKTXT = new Set(['yellow','white','lightblue','lime','pink','orange']);
// Hold colours, separate from the level: the colour of the plastic, used to highlight a climb's holds in its photo.
const HOLDC = [['red','Red','#e23b32'],['orange','Orange','#f47c20'],['yellow','Yellow','#f7c731'],['lime','Lime','#a8d94a'],['green','Green','#2e9b52'],['lightblue','Light blue','#5bc4e6'],['blue','Blue','#2457c5'],['purple','Purple','#7d4cc2'],['pink','Pink','#f27db0'],['white','White','#f4f4f0'],['grey','Grey','#8d8d8d'],['black','Black','#1d1d1f'],['brown','Brown','#8a5a2b']];
const holdOf = k => HOLDC.find(h => h[0] === k);
const LIGHTHOLD = new Set(['yellow','white','lightblue','lime','pink','orange','grey']);
const SEC = [['shapirit','Shapirit','#f0b23e'],['mirror','The Mirror','#3f9a63'],['shiitake','Shiitake','#6cc3d5'],['swiss','Little Switzerland','#c63d63'],['training','Training room','#888888']];
const RES = [['flash','Flash'],['send','Sent'],['project','Project']];
const HOLD_MS = 1200;

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = n => String(n).padStart(2, '0');
const lvOf = k => LV.find(l => l[0] === k) || [k, k, '#999'];
const secOf = k => SEC.find(s => s[0] === k);
const uuid = () => crypto.randomUUID();
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const rot = id => { let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) | 0; return ((h % 9) - 4) + 'deg'; };
const stamp = (lv, txt, extra = '') => { const l = lvOf(lv); return `<span class="st ${extra}" style="--c:${l[2]};--t:${DARKTXT.has(l[0]) ? '#1a1b20' : '#fff'};--r:${rot(lv + txt)}">${esc(txt)}</span>`; };
const fmtMin = m => m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${pad(m % 60)}m`;
const fmtDay = d => d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
const fmtTime = d => d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

/* ---------- auth ---------- */
const hashK = new URLSearchParams(location.hash.slice(1)).get('k');
if (hashK) { localStorage.setItem('wt.k', hashK); history.replaceState(null, '', location.pathname); }
/* #demo: sample data, nothing saved or sent. For screenshots and design checks. */
const DEMO = location.hash === '#demo';
const KEY = DEMO ? 'demo' : localStorage.getItem('wt.k');
/* A Home Screen app may not share Safari's storage, so the locked screen takes the link (or bare key) by paste. */
$('lockForm').onsubmit = e => {
  e.preventDefault();
  const v = $('lockIn').value.trim(), k = (/[#&]k=([0-9a-f]{32,})/i.exec(v) || /^([0-9a-f]{32,})$/i.exec(v) || [])[1];
  if (!k) { $('lockErr').textContent = 'That is not a beta link. Copy the whole link and paste it here.'; return; }
  localStorage.setItem('wt.k', k); location.replace(location.pathname);
};
function lockOut(msg) {
  localStorage.removeItem('wt.k');
  $('app').hidden = true; $('locked').hidden = false;
  if (msg) $('lockMsg').textContent = msg;
}
if (!KEY) { $('locked').hidden = false; throw new Error('locked'); }
const store = DEMO ? { getItem: () => null, setItem() {} } : localStorage;
$('app').hidden = false;

/* ---------- data, cache and offline queue ---------- */
let data = DEMO ? demoData() : JSON.parse(store.getItem('wt.data') || '{"sessions":[],"sends":[]}');
let queue = JSON.parse(store.getItem('wt.queue') || '[]');
let live = JSON.parse(store.getItem('wt.live') || 'null'); // { id, start }
const save = () => { store.setItem('wt.data', JSON.stringify(data)); store.setItem('wt.queue', JSON.stringify(queue)); store.setItem('wt.live', JSON.stringify(live)); };
function demoData() {
  const sessions = [], sends = [], lv = ['yellow', 'red', 'blue', 'blue', 'white', 'lightblue', 'red', 'orange'], sec = ['shapirit', 'mirror', 'shiitake', 'swiss'];
  let n = 7;
  for (let w = 0; w < 12; w++) for (const [day, min] of [[0, 70 + (w * 13) % 50], [2, 60 + (w * 7) % 40], [4, w % 3 ? 55 : 0]]) {
    const st = new Date(); st.setHours(18, 0, 0, 0); st.setDate(st.getDate() - st.getDay() - 7 * w + day);
    if (!min || st > new Date()) continue;
    const id = 'demo-' + w + '-' + day;
    sessions.push({ id, start: st.toISOString(), end: new Date(+st + min * 6e4).toISOString(), minutes: min, source: w === 0 && day === 0 ? 'claude' : 'timer' });
    for (let k = 0; k < 4; k++) { n = (n * 7 + 3) % 97; sends.push({ id: id + k, sessionId: id, climbedAt: new Date(+st + k * 9e5).toISOString(), level: lv[n % lv.length], sector: sec[n % 4], result: n % 5 === 0 ? 'flash' : n % 7 === 0 ? 'project' : 'send', attempts: 1 + n % 4, notes: null }); }
  }
  return { sessions, sends };
}

function applyLocal(op) {
  if (op.op === 'saveSession') { data.sessions = data.sessions.filter(s => s.id !== op.id).concat({ id: op.id, start: op.start, end: op.end, minutes: op.minutes, source: op.source }); }
  if (op.op === 'deleteSession') { data.sessions = data.sessions.filter(s => s.id !== op.id); data.sends = data.sends.filter(s => s.sessionId !== op.id); }
  if (op.op === 'saveSend') { const { op: _, ...s } = op; data.sends = data.sends.filter(x => x.id !== s.id).concat(s); }
  if (op.op === 'deleteSend') { data.sends = data.sends.filter(s => s.id !== op.id); }
}
function commit(op) { applyLocal(op); queue.push(op); save(); render(); flush(); }

const api = (method, body) => fetch('/api/data', { method, headers: { Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body), cache: 'no-store' });
let flushing = false;
async function flush() {
  if (flushing || DEMO) { if (DEMO) queue = []; return; } flushing = true;
  try {
    while (queue.length) {
      const r = await api('POST', queue[0]);
      if (r.status === 401) { lockOut('That link no longer works. Paste your current beta link.'); break; }
      if (r.status === 400) { const e = await r.json().catch(() => ({})); toast('Not saved: ' + (e.error || 'rejected')); queue.shift(); save(); continue; }
      if (!r.ok) break;
      queue.shift(); save();
    }
  } catch { /* offline: try again later */ }
  flushing = false;
}
async function pull() {
  if (DEMO) return;
  await flush();
  if (queue.length) return; // keep local edits until they are on the server
  try {
    const r = await api('GET');
    if (r.status === 401) { lockOut('That link no longer works. Paste your current beta link.'); return; }
    if (!r.ok) return;
    const j = await r.json();
    data = { sessions: j.sessions, sends: j.sends }; save(); render();
  } catch { /* offline */ }
}
addEventListener('online', pull);
document.addEventListener('visibilitychange', () => { if (!document.hidden) pull(); });

/* ---------- week math: Sunday to Saturday, phone's local time ---------- */
const weekStart = (t, off = 0) => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - d.getDay() - 7 * off); return d; };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const inWeek = (iso, ws) => { const t = new Date(iso); return t >= ws && t < addDays(ws, 7); };
const weekMinutes = ws => data.sessions.filter(s => inWeek(s.start, ws)).reduce((a, s) => a + s.minutes, 0);

/* ---------- Odometer: digits roll only when the value changes on screen ---------- */
function odo(el, text) {
  const prev = el.dataset.v;
  if (prev === text) return;
  el.dataset.v = text;
  el.setAttribute('aria-label', text);
  const digit = c => /\d/.test(c);
  const same = prev !== undefined && prev.length === text.length && [...prev].every((c, i) => digit(c) === digit(text[i]));
  if (!same) { // first paint or a new shape: appear in place, no roll
    el.innerHTML = [...text].map(c => digit(c) ? `<span class="d"><i>${[...'0123456789'].map(n => `<b>${n}</b>`).join('')}</i></span>` : `<span class="c">${esc(c)}</span>`).join('');
    el.classList.add('flat');
  }
  [...text].forEach((c, i) => { const d = el.children[i]?.querySelector('i'); if (d) d.style.transform = `translateY(${-c}em)`; });
  if (!same) { el.offsetWidth; el.classList.remove('flat'); }
}

/* ---------- toast with undo ---------- */
let undoFn = null, toastTimer = 0;
function toast(msg, undo) {
  $('toastT').textContent = msg; undoFn = undo || null; $('undo').hidden = !undo;
  $('toast').classList.add('on'); clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('on'), undo ? 6000 : 4000);
}
$('undo').onclick = () => { $('toast').classList.remove('on'); if (undoFn) undoFn(); undoFn = null; };

/* ---------- tabs ---------- */
let view = 'now';
document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => {
  view = b.dataset.v;
  document.querySelectorAll('.tabs button').forEach(x => x === b ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current'));
  for (const v of ['now', 'week', 'climbs', 'stats']) $('v-' + v).hidden = v !== view;
  scrollTo(0, 0); render();
});

/* ---------- NOW: TimerOrb ---------- */
const orb = $('orb');
function elapsedMin() { return live ? Math.max(0, Math.round((Date.now() - new Date(live.start)) / 60000)) : 0; }
function renderNow() {
  const ws = weekStart(Date.now());
  const before = weekMinutes(ws);
  const total = before + elapsedMin();
  const left = Math.max(0, GOAL - total);
  $('weekLine').innerHTML = total >= GOAL ? `<b>${fmtMin(total)}</b> this week. Goal met.` : `<b>${fmtMin(total)}</b> of 3h this week, ${fmtMin(left)} to go.`;
  orb.classList.toggle('running', !!live);
  orb.classList.toggle('met', total >= GOAL);
  $('ring').style.strokeDashoffset = 1000 - Math.min(1, total / GOAL) * 1000;
  if (live) {
    const s = Math.floor((Date.now() - new Date(live.start)) / 1000);
    odo($('clock'), `${Math.floor(s / 3600)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`);
    $('orbState').textContent = 'Climbing';
    $('orbHint').textContent = 'Hold the ring to end the session';
    orb.setAttribute('aria-label', `Session running, ${fmtMin(elapsedMin())}. Press and hold to end it.`);
  } else {
    odo($('clock'), '0:00:00');
    $('orbState').textContent = 'Not checked in';
    $('orbHint').textContent = 'Tap to check in at Isaac';
    orb.setAttribute('aria-label', 'Check in');
  }
  $('logBtn').textContent = live ? 'Log a climb' : 'Log a climb without a session';
  $('logBtn').className = live ? 'pri' : '';
  const mine = live ? data.sends.filter(s => s.sessionId === live.id) : [];
  $('sessBlock').hidden = !live;
  $('sessSends').innerHTML = mine.length ? mine.slice().reverse().map(sendRow).join('') : '<li class="empty">Nothing logged yet. Log each climb as you finish it.</li>';
}
function sendRow(s) {
  const l = lvOf(s.level), sec = secOf(s.sector);
  const what = s.result === 'flash' ? 'Flashed' : s.result === 'send' ? 'Sent' : 'Project';
  const tries = s.attempts ? `, ${s.attempts} ${s.attempts === 1 ? 'try' : 'tries'}` : '';
  return `<li class="${s.id === freshId ? 'fresh' : ''}"><button type="button" class="rowb" data-send="${s.id}">${stamp(s.level, s.result === 'flash' ? 'F' : s.result === 'send' ? (s.attempts || '') : '', s.result === 'project' ? 'pj' : '')}<span class="t"><b>${esc(l[1])}</b><span>${what}${tries}${sec ? ' · ' + esc(sec[1]) : ''}${s.notes ? ' · ' + esc(s.notes) : ''}</span></span>${s.hasPhoto ? CAM : ''}</button></li>`;
}
let freshId = null;
const CAM = '<svg class="cam" viewBox="0 0 24 24" role="img" aria-label="Has photo"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';

function checkIn() { live = { id: uuid(), start: new Date().toISOString() }; save(); render(); }
function checkOut() {
  const end = new Date(), start = new Date(live.start);
  const minutes = Math.round((end - start) / 60000);
  const was = live; live = null; save();
  if (minutes < 1) { data.sends.filter(s => s.sessionId === was.id).forEach(s => commit({ op: 'deleteSend', id: s.id })); render(); toast('Session under a minute, not saved'); return; }
  const capped = Math.min(minutes, 720);
  commit({ op: 'saveSession', id: was.id, start: start.toISOString(), end: end.toISOString(), minutes: capped, source: 'timer' });
  toast(`Saved ${fmtMin(capped)}`, () => { commit({ op: 'deleteSession', id: was.id }); live = was; save(); render(); });
}

/* Hold-to-end on the orb: the inner ring is honest progress while held; release early and it drains back. */
let holdStart = 0, holdRaf = 0, endedAt = 0;
const holdRing = $('hold');
function holdBegin() {
  if (!live || holdStart) return;
  holdStart = performance.now(); orb.classList.add('holding');
  holdRing.style.transition = 'none';
  const tick = now => {
    const p = Math.min(1, (now - holdStart) / HOLD_MS);
    holdRing.style.strokeDashoffset = 1000 - p * 1000;
    if (p >= 1) { holdEnd(true); return; }
    holdRaf = requestAnimationFrame(tick);
  };
  holdRaf = requestAnimationFrame(tick);
}
function holdEnd(done) {
  if (!holdStart) return;
  cancelAnimationFrame(holdRaf); holdStart = 0;
  holdRing.style.transition = reduce.matches ? 'none' : 'stroke-dashoffset .45s cubic-bezier(.3,1.35,.5,1)';
  holdRing.style.strokeDashoffset = 1000;
  setTimeout(() => orb.classList.remove('holding'), 450);
  if (done) { navigator.vibrate?.(30); endedAt = Date.now(); checkOut(); }
}
orb.addEventListener('pointerdown', e => { if (live) { e.preventDefault(); holdBegin(); } });
['pointerup', 'pointerleave', 'pointercancel'].forEach(t => orb.addEventListener(t, () => holdEnd(false)));
orb.addEventListener('click', () => { if (!live && Date.now() - endedAt > 800) checkIn(); });
orb.addEventListener('contextmenu', e => e.preventDefault());
orb.addEventListener('keydown', e => { if (live && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); if (!e.repeat) holdBegin(); } });
orb.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') holdEnd(false); });
setInterval(() => { if (live && view === 'now' && !document.hidden) renderNow(); }, 1000);

/* ---------- Log a climb ---------- */
const dClimb = $('dClimb');
let draft = null;
function radios(el, items, get, set, html) {
  el.innerHTML = items.map(it => `<button type="button" role="radio" data-k="${it[0]}" aria-checked="${get() === it[0]}">${html(it)}</button>`).join('');
  requestAnimationFrame(() => el.querySelector('[aria-checked=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' }));
  el.onclick = e => { const b = e.target.closest('button'); if (!b) return; set(b.dataset.k === get() && (el.id === 'secPick' || el.id === 'holdPick') ? null : b.dataset.k); el.querySelectorAll('button').forEach(x => x.setAttribute('aria-checked', x.dataset.k === get())); };
}
function openClimb(s) {
  const last = data.sends.slice().sort((a, b) => a.climbedAt < b.climbedAt ? 1 : -1)[0];
  draft = s ? { ...s } : { id: uuid(), sessionId: live?.id ?? null, climbedAt: null, level: last?.level || 'yellow', sector: last?.sector || null, result: 'send', attempts: 1, notes: '', holdColor: last?.holdColor || null };
  $('dClimbH').textContent = s ? 'Edit climb' : 'Log a climb';
  $('cDelete').hidden = !s;
  radios($('lvPick'), LV, () => draft.level, v => draft.level = v, l => `${stamp(l[0], '')}<span>${esc(l[1])}</span>`);
  radios($('holdPick'), HOLDC, () => draft.holdColor, v => draft.holdColor = v, h => `<span class="dot hc" style="--c:${h[2]}"></span>${esc(h[1])}`);
  radios($('resPick'), RES, () => draft.result, v => draft.result = v, r => r[1]);
  radios($('secPick'), SEC, () => draft.sector, v => draft.sector = v, s => `<span class="dot" style="--c:${s[2]}"></span>${esc(s[1])}`);
  $('attOut').value = draft.attempts || 1;
  $('cNotes').value = draft.notes || '';
  pendingPhoto = null; showClimbPhoto();
  dClimb.showModal();
}
$('attMinus').onclick = () => { draft.attempts = Math.max(1, (draft.attempts || 1) - 1); $('attOut').value = draft.attempts; };
$('attPlus').onclick = () => { draft.attempts = Math.min(200, (draft.attempts || 1) + 1); $('attOut').value = draft.attempts; };
$('cSave').onclick = () => {
  const d = { ...draft, notes: $('cNotes').value.trim() || null, attempts: draft.result === 'flash' ? 1 : draft.attempts };
  if (!d.climbedAt) d.climbedAt = new Date().toISOString();
  const photo = pendingPhoto; pendingPhoto = null;
  delete d.photo;
  if (photo) d.hasPhoto = true;
  if (!d.hasPhoto) d.holdColor = null; // hold colour only goes with a photo
  freshId = d.id;
  commit({ op: 'saveSend', ...d });
  dClimb.close();
  if (photo) uploadPhoto(d.id, photo);
  setTimeout(() => { freshId = null; }, 400);
};
$('cDelete').onclick = () => {
  const s = data.sends.find(x => x.id === draft.id); dClimb.close();
  if (!s) return;
  commit({ op: 'deleteSend', id: s.id });
  toast('Climb deleted', () => commit({ op: 'saveSend', ...s }));
};
$('logBtn').onclick = () => openClimb(null);
document.addEventListener('click', e => {
  const b = e.target.closest('[data-send]'); if (b) { const s = data.sends.find(x => x.id === b.dataset.send); if (s) { dSess.open && dSess.close(); openClimb(s); } }
  const c = e.target.closest('[data-close]'); if (c) c.closest('dialog').close();
  const ss = e.target.closest('[data-sess]'); if (ss) openSess(ss.dataset.sess);
});

/* ---------- Climb photos ----------
   Taken in the climb sheet, shrunk on the phone (about 1600px JPEG), uploaded after the climb itself is saved.
   Viewing fetches it with the key (an <img src> can't send one) and keeps it in memory for this visit. */
let pendingPhoto = null; // { blob, w, h, url } chosen in the open climb sheet, not uploaded yet
const photoUrls = new Map(); // send id -> object URL
async function shrink(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d').drawImage(bmp, 0, 0, w, h); bmp.close?.();
  let blob = null;
  for (const q of [0.82, 0.7, 0.55]) { blob = await new Promise(r => c.toBlob(r, 'image/jpeg', q)); if (blob && blob.size < 1_400_000) break; }
  return { blob, w, h, url: URL.createObjectURL(blob) };
}
function showClimbPhoto(msg = '') {
  const url = pendingPhoto?.url || photoUrls.get(draft.id);
  const has = !!pendingPhoto || !!draft.hasPhoto;
  $('cThumb').hidden = !has;
  const wasHidden = $('holdBlock').hidden;
  $('holdBlock').hidden = !has;
  if (has && wasHidden) $('holdPick').querySelector('[aria-checked=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  $('cThumb').querySelector('img').src = url || '';
  $('cFileT').textContent = has ? 'Retake photo' : 'Add photo';
  $('cPhotoMsg').textContent = msg;
  if (has && !url) getPhotoUrl(draft.id).then(u => { if (u && dClimb.open && !pendingPhoto) $('cThumb').querySelector('img').src = u; });
}
$('cFile').onchange = async e => {
  const f = e.target.files?.[0]; e.target.value = '';
  if (!f) return;
  $('cPhotoMsg').textContent = 'Preparing photo…';
  try { pendingPhoto = await shrink(f); showClimbPhoto(draft.hasPhoto ? 'New photo replaces the old one when you save.' : 'Saved with the climb.'); }
  catch { showClimbPhoto('Couldn’t read that photo. Try again.'); }
};
$('cThumb').onclick = () => openPhoto(draft, pendingPhoto?.url);
async function getPhotoUrl(id) {
  if (photoUrls.has(id)) return photoUrls.get(id);
  if (DEMO) return null;
  try {
    const r = await fetch('/api/photo?send=' + id, { headers: { Authorization: 'Bearer ' + KEY }, cache: 'no-store' });
    if (!r.ok) return null;
    const u = URL.createObjectURL(await r.blob()); photoUrls.set(id, u); return u;
  } catch { return null; }
}
async function uploadPhoto(id, p, tries = 0) {
  photoUrls.set(id, p.url);
  if (DEMO) { render(); return; }
  await flush(); // the climb has to exist on the server first
  try {
    const r = queue.length ? null : await fetch(`/api/photo?send=${id}&w=${p.w}&h=${p.h}`, { method: 'PUT', headers: { Authorization: 'Bearer ' + KEY, 'Content-Type': 'image/jpeg' }, body: p.blob });
    if (r?.ok) return;
    if (r && r.status !== 409 && r.status < 500) throw new Error();
  } catch { /* offline or rejected: fall through */ }
  if (tries < 4) { setTimeout(() => uploadPhoto(id, p, tries + 1), 4000 * (tries + 1)); return; }
  const s = data.sends.find(x => x.id === id); if (s) { s.hasPhoto = false; save(); render(); }
  toast('Photo not saved. Open the climb and add it again.');
}

/* Hold highlighter: keeps pixels whose colour matches the climb's level, drops specks and big areas (wall, mats),
   then dims everything else and outlines what's left. Plain colour rules, so it's fast and works offline;
   white, black and brown are the least reliable. */
const HUE = { // [hue from, hue to] degrees, min saturation, min value, max value
  pink:      [[[298, 352]], .22, .55, 1],
  red:       [[[352, 360], [0, 14]], .5, .3, 1],
  orange:    [[[14, 38]], .55, .55, 1],
  brown:     [[[8, 40]], .3, .12, .55],
  yellow:    [[[40, 68]], .4, .5, 1],
  lime:      [[[68, 100]], .3, .5, 1],
  green:     [[[100, 170]], .3, .18, 1],
  lightblue: [[[172, 205]], .22, .55, 1],
  blue:      [[[200, 255]], .42, .12, 1],
  purple:    [[[255, 298]], .22, .15, 1],
};
function matcher(level) {
  if (level === 'white') return (h, s, v) => s < .14 && v > .8;
  if (level === 'black') return (h, s, v) => v < .17;
  if (level === 'grey') return (h, s, v) => s < .12 && v > .3 && v < .72;
  const [ranges, smin, vmin, vmax] = HUE[level];
  return (h, s, v) => s >= smin && v >= vmin && v <= vmax && ranges.some(([a, b]) => h >= a && h < b);
}
function highlight(img, level) {
  const k = Math.min(1, 1000 / Math.max(img.width, img.height));
  const W = Math.round(img.width * k), H = Math.round(img.height * k), N = W * H;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, W, H);
  const im = g.getImageData(0, 0, W, H), px = im.data, hit = matcher(level);
  let m = new Uint8Array(N);
  for (let i = 0, p = 0; i < N; i++, p += 4) {
    const r = px[p] / 255, gg = px[p + 1] / 255, b = px[p + 2] / 255, mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), d = mx - mn;
    let h = 0;
    if (d) h = mx === r ? 60 * (((gg - b) / d) % 6) : mx === gg ? 60 * ((b - r) / d + 2) : 60 * ((r - gg) / d + 4);
    if (h < 0) h += 360;
    m[i] = hit(h, mx ? d / mx : 0, mx) ? 1 : 0;
  }
  // open (erode then dilate) to drop chalk specks and edge noise
  const morph = (src, keep) => { const o = new Uint8Array(N); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; const n = src[i - 1] + src[i + 1] + src[i - W] + src[i + W] + src[i]; o[i] = keep(n) ? 1 : 0; } return o; };
  m = morph(morph(m, n => n === 5), n => n > 0);
  // connected blobs; keep hold-sized ones
  const lab = new Int32Array(N), minA = N * 0.0003, maxA = N * 0.04, keep = new Uint8Array(N), stack = [];
  let count = 0, id = 0;
  for (let s = 0; s < N; s++) {
    if (!m[s] || lab[s]) continue;
    id++; const members = []; stack.push(s); lab[s] = id; let x0 = W, x1 = 0, y0 = H, y1 = 0;
    while (stack.length) {
      const i = stack.pop(); members.push(i); const x = i % W, y = (i - x) / W;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < N && m[j] && !lab[j]) { lab[j] = id; stack.push(j); }
    }
    const long = x1 - x0 > W * 0.45 || y1 - y0 > H * 0.45; // mats, tape lines, wall edges: not holds
    if (members.length >= minA && members.length <= maxA && !long) { count++; for (const i of members) keep[i] = 1; }
  }
  // dim the rest, outline the holds
  const line = LIGHTHOLD.has(level) ? [26, 27, 32] : [255, 255, 255];
  const out = g.createImageData(W, H), o = out.data;
  for (let i = 0, p = 0; i < N; i++, p += 4) {
    const x = i % W;
    const edge = keep[i] && (x === 0 || x === W - 1 || !keep[i - 1] || !keep[i + 1] || !keep[i - W] || !keep[i + W]);
    const near = !keep[i] && ((x > 0 && keep[i - 1]) || (x < W - 1 && keep[i + 1]) || keep[i - W] || keep[i + W]);
    if (edge || near) { o[p] = line[0]; o[p + 1] = line[1]; o[p + 2] = line[2]; }
    else if (keep[i]) { o[p] = px[p]; o[p + 1] = px[p + 1]; o[p + 2] = px[p + 2]; }
    else { const y = (px[p] * .3 + px[p + 1] * .59 + px[p + 2] * .11) * .32; o[p] = o[p + 1] = o[p + 2] = y; }
    o[p + 3] = 255;
  }
  g.putImageData(out, 0, 0);
  return { canvas: c, count };
}

const dPhoto = $('dPhoto');
let photoSend = null, photoImg = null;
async function openPhoto(s, url) {
  photoSend = s; photoImg = null;
  $('dPhotoH').textContent = `${lvOf(s.level)[1]} climb`;
  $('phMsg').textContent = 'Loading photo…';
  $('phDelete').hidden = !s.hasPhoto || !data.sends.some(x => x.id === s.id);
  radios($('phHolds'), HOLDC, () => photoSend.holdColor, setHoldColor, h => `<span class="dot hc" style="--c:${h[2]}"></span>${esc(h[1])}`);
  setHi(false); $('phToggle').disabled = true;
  dPhoto.showModal();
  url = url || await getPhotoUrl(s.id);
  if (!url) { $('phMsg').textContent = 'Couldn’t load the photo. Check your connection.'; return; }
  const img = new Image(); img.src = url; await img.decode();
  photoImg = img;
  const plain = $('phPlain'); plain.width = img.width; plain.height = img.height; plain.getContext('2d').drawImage(img, 0, 0);
  runHighlight();
}
/* Picking a hold colour in the viewer re-runs the highlight and saves it on the climb. */
function setHoldColor(v) {
  photoSend.holdColor = v;
  if (dClimb.open && draft.id === photoSend.id) { draft.holdColor = v; $('holdPick').querySelectorAll('button').forEach(x => x.setAttribute('aria-checked', x.dataset.k === v)); }
  const s = data.sends.find(x => x.id === photoSend.id);
  if (s && s.holdColor !== v) commit({ op: 'saveSend', ...s, holdColor: v });
  runHighlight();
}
function runHighlight() {
  if (!photoImg) return;
  const h = holdOf(photoSend.holdColor);
  if (!h) { $('phMsg').textContent = 'Pick the hold colour above to highlight this climb.'; $('phToggle').disabled = true; setHi(false); return; }
  const { canvas, count } = highlight(photoImg, h[0]);
  const hi = $('phHi'); hi.width = canvas.width; hi.height = canvas.height; hi.getContext('2d').drawImage(canvas, 0, 0);
  const name = h[1].toLowerCase();
  $('phMsg').textContent = count ? `${count} ${name} ${count === 1 ? 'hold' : 'holds'} found. Colour matching can miss holds or catch tape and chalk.` : `No ${name} holds found. A closer photo in even light works best.`;
  $('phToggle').disabled = false; setHi(true);
}
function setHi(on) {
  dPhoto.querySelector('.pframe').classList.toggle('on', on);
  const h = holdOf(photoSend?.holdColor);
  $('phToggle').textContent = on ? 'Show original' : h ? `Highlight ${h[1].toLowerCase()} holds` : 'Highlight holds';
}
$('phToggle').onclick = () => setHi(!dPhoto.querySelector('.pframe').classList.contains('on'));
$('phDelete').onclick = async () => {
  const s = data.sends.find(x => x.id === photoSend?.id); if (!s) return;
  if (!DEMO) {
    const r = await fetch('/api/photo?send=' + s.id, { method: 'DELETE', headers: { Authorization: 'Bearer ' + KEY } }).catch(() => null);
    if (!r?.ok) { $('phMsg').textContent = 'Couldn’t delete it. Check your connection.'; return; }
  }
  s.hasPhoto = false; photoUrls.delete(s.id); save(); render();
  dPhoto.close(); if (dClimb.open) { draft.hasPhoto = false; showClimbPhoto(); }
  toast('Photo deleted');
};

/* ---------- CLIMBS: every climb, newest first, with photos ---------- */
let climbFilter = 'all', climbShown = 60;
$('climbFilter').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  climbFilter = b.dataset.k; climbShown = 60;
  $('climbFilter').querySelectorAll('button').forEach(x => x.setAttribute('aria-checked', x === b));
  renderClimbs();
};
$('climbMore').onclick = () => { climbShown += 60; renderClimbs(); };
function renderClimbs() {
  const all = data.sends.slice().sort((a, b) => a.climbedAt < b.climbedAt ? 1 : -1);
  const withPh = all.filter(s => s.hasPhoto);
  const sent = all.filter(s => s.result !== 'project').length;
  $('climbLead').innerHTML = all.length ? `<b>${sent}</b> sent, ${all.length - sent} ${all.length - sent === 1 ? 'project' : 'projects'}, ${withPh.length} with ${withPh.length === 1 ? 'a photo' : 'photos'}.` : 'Climbs you log show up here.';
  const list = climbFilter === 'photos' ? withPh : all, shown = list.slice(0, climbShown);
  $('climbMore').hidden = list.length <= climbShown;
  if (!list.length) { $('climbList').innerHTML = `<p class="lead">${climbFilter === 'photos' ? 'No photos yet. Open a climb and tap Add photo.' : 'Nothing logged yet.'}</p>`; return; }
  if (climbFilter === 'photos') {
    $('climbList').innerHTML = `<div class="pgrid">${shown.map(s => { const l = lvOf(s.level); return `<button type="button" data-photo="${s.id}" aria-label="${esc(l[1])} climb, ${esc(fmtDay(new Date(s.climbedAt)))}"><img data-ph="${s.id}" alt="">${stamp(s.level, '')}</button>`; }).join('')}</div>`;
  } else {
    let day = '', html = '';
    for (const s of shown) {
      const d = fmtDay(new Date(s.climbedAt));
      if (d !== day) { html += `${day ? '</ul>' : ''}<h2 class="dayh">${esc(d)}</h2><ul class="rows">`; day = d; }
      html += sendRow(s).replace(CAM, '').replace('</button></li>', `</button>${s.hasPhoto ? `<button type="button" class="rthumb" data-photo="${s.id}" aria-label="Photo"><img data-ph="${s.id}" alt=""></button>` : ''}</li>`);
    }
    $('climbList').innerHTML = html + '</ul>';
  }
  loadThumbs($('climbList'));
}
const thumbObs = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return; thumbObs.unobserve(e.target);
  getPhotoUrl(e.target.dataset.ph).then(u => { if (u) e.target.src = u; });
}), { rootMargin: '300px' }) : null;
function loadThumbs(root) {
  root.querySelectorAll('img[data-ph]').forEach(img => {
    const u = photoUrls.get(img.dataset.ph);
    if (u) img.src = u; else if (thumbObs) thumbObs.observe(img); else getPhotoUrl(img.dataset.ph).then(x => { if (x) img.src = x; });
  });
}
document.addEventListener('click', e => {
  const p = e.target.closest('[data-photo]'); if (!p) return;
  e.stopPropagation();
  const s = data.sends.find(x => x.id === p.dataset.photo); if (s) openPhoto(s);
}, true);

/* ---------- Past session, saved with a HoldButton ---------- */
const dPast = $('dPast');
let pastMin = 90;
$('pastBtn').onclick = () => {
  const now = new Date(), ymd = x => `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
  $('pDate').max = ymd(now);
  pastMin = 90; $('pMin').value = pastMin; $('pErr').textContent = ''; $('pTime').value = '18:00';
  /* Default to today at 18:00 only if that session would already be over; otherwise yesterday. */
  const today6 = new Date(now); today6.setHours(18, 0, 0, 0);
  $('pDate').value = ymd(today6.getTime() + pastMin * 60000 <= now.getTime() ? now : addDays(now, -1));
  dPast.showModal();
};
$('pMinus').onclick = () => { pastMin = Math.max(15, pastMin - 15); $('pMin').value = pastMin; };
$('pPlus').onclick = () => { pastMin = Math.min(720, pastMin + 15); $('pMin').value = pastMin; };
function pastSession() {
  const [y, m, d] = $('pDate').value.split('-').map(Number), [h, mi] = ($('pTime').value || '').split(':').map(Number);
  if (!y || Number.isNaN(h)) return 'Pick a date and start time';
  const start = new Date(y, m - 1, d, h, mi), end = new Date(start.getTime() + pastMin * 60000);
  if (end > new Date()) return 'That session ends in the future';
  return { op: 'saveSession', id: uuid(), start: start.toISOString(), end: end.toISOString(), minutes: pastMin, source: 'manual' };
}
holdButton($('pHold'), () => {
  const s = pastSession();
  if (typeof s === 'string') { $('pErr').textContent = s; return false; }
  commit(s); dPast.close();
  toast(`Added ${fmtMin(s.minutes)} on ${fmtDay(new Date(s.start))}`, () => commit({ op: 'deleteSession', id: s.id }));
  return true;
});

function holdButton(btn, fire) {
  const fill = btn.querySelector('i'); let t0 = 0, raf = 0;
  const step = now => {
    const p = Math.min(1, (now - t0) / HOLD_MS);
    fill.style.transform = `scaleX(${p})`; btn.classList.toggle('over', p > .5);
    if (p >= 1) { t0 = 0; btn.classList.add('full'); navigator.vibrate?.(30); const ok = fire(); setTimeout(() => reset(), ok ? 300 : 0); return; }
    raf = requestAnimationFrame(step);
  };
  const begin = () => { if (t0) return; btn.classList.remove('drain', 'full'); t0 = performance.now(); raf = requestAnimationFrame(step); };
  const reset = () => { cancelAnimationFrame(raf); t0 = 0; btn.classList.add('drain'); btn.classList.remove('over', 'full'); fill.style.transform = 'scaleX(0)'; };
  btn.addEventListener('pointerdown', e => { e.preventDefault(); begin(); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => btn.addEventListener(ev, () => { if (t0) reset(); }));
  btn.addEventListener('contextmenu', e => e.preventDefault());
  btn.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) begin(); } });
  btn.addEventListener('keyup', e => { if ((e.key === ' ' || e.key === 'Enter') && t0) reset(); });
}

/* ---------- WEEK ---------- */
let wkOff = 0;
$('wkPrev').onclick = () => { wkOff++; renderWeek(); };
$('wkNext').onclick = () => { wkOff = Math.max(0, wkOff - 1); renderWeek(); };
function renderWeek() {
  const ws = weekStart(Date.now(), wkOff), we = addDays(ws, 6);
  const sess = data.sessions.filter(s => inWeek(s.start, ws)).sort((a, b) => a.start < b.start ? 1 : -1);
  const total = sess.reduce((a, s) => a + s.minutes, 0);
  $('h-week').textContent = wkOff === 0 ? 'This week' : wkOff === 1 ? 'Last week' : `${wkOff} weeks ago`;
  $('wkRange').textContent = `${ws.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – ${we.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
  $('wkNext').disabled = wkOff === 0;
  odo($('wkTotal'), `${Math.floor(total / 60)}:${pad(total % 60)}`);
  $('wkGoal').textContent = total >= GOAL ? `Goal met${total > GOAL ? `, ${fmtMin(total - GOAL)} over` : ''}` : `${fmtMin(GOAL - total)} short of 3h`;
  // FirstLight: the light slides down the ridge as the week fills; the summit turns to lit snow at 3h.
  const f = Math.min(1, total / GOAL);
  $('flLight').style.transform = `translateY(${((1 - f) * -531).toFixed(1)}px)`;
  $('flSummit').classList.toggle('lit', f >= 1);
  const fl = $('wkFL'); fl.setAttribute('aria-valuenow', Math.min(total, GOAL)); fl.setAttribute('aria-valuetext', `${fmtMin(total)} of 3h`);
  // Readout: a changed total widens for a moment, then settles.
  const tEl = $('wkTotal');
  if (tEl.dataset.v && tEl.dataset.v !== String(total) && tEl.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches)
    tEl.animate([{ fontStretch: '110%' }, { fontStretch: '134%', offset: .35 }, { fontStretch: '110%' }], { duration: 520, easing: 'cubic-bezier(.22,1,.36,1)' });
  tEl.dataset.v = total;
  const perDay = Array.from({ length: 7 }, (_, i) => sess.filter(s => new Date(s.start).getDay() === i).reduce((a, s) => a + s.minutes, 0));
  const maxDay = Math.max(90, ...perDay), today = new Date().getDay();
  $('wkDays').innerHTML = perDay.map((m, i) => `<div class="dy ${wkOff === 0 && i === today ? 'today' : ''}"><i class="${m ? '' : 'z'}" style="height:${Math.round(m / maxDay * 100)}%"></i><span>${'SMTWTFS'[i]}</span></div>`).join('');
  $('wkSessions').innerHTML = sess.length ? sess.map(s => {
    const st = new Date(s.start), n = data.sends.filter(x => x.sessionId === s.id).length;
    const src = s.source === 'claude' ? ' · from Claude' : s.source === 'manual' ? ' · added by hand' : '';
    return `<li><button type="button" class="rowb" data-sess="${s.id}"><span class="t"><b>${fmtDay(st)}</b><span>${fmtTime(st)}–${fmtTime(new Date(s.end))}${n ? ` · ${n} climb${n > 1 ? 's' : ''}` : ''}${src}</span></span><span class="n">${fmtMin(s.minutes)}</span></button></li>`;
  }).join('') : '<li class="empty">No sessions this week.</li>';
  const sends = data.sends.filter(s => inWeek(s.climbedAt, ws) && s.result !== 'project');
  const byLv = LV.map(l => [l, sends.filter(s => s.level === l[0]).length]).filter(x => x[1]);
  $('wkTally').innerHTML = byLv.length ? byLv.map(([l, n]) => `<div class="tl">${stamp(l[0], n)}<span>${esc(l[1])}</span></div>`).join('') : '<p class="meta">No climbs logged this week.</p>';
}

/* Session details */
const dSess = $('dSess');
let openSessId = null;
function openSess(id) {
  const s = data.sessions.find(x => x.id === id); if (!s) return;
  openSessId = id;
  const st = new Date(s.start);
  $('dSessH').textContent = fmtDay(st);
  $('sDetail').innerHTML = `<b>${fmtMin(s.minutes)}</b>, ${fmtTime(st)} to ${fmtTime(new Date(s.end))}${s.source === 'claude' ? ', logged by Claude' : s.source === 'manual' ? ', added by hand' : ''}.`;
  const mine = data.sends.filter(x => x.sessionId === id);
  $('sSends').innerHTML = mine.map(sendRow).join('');
  dSess.showModal();
}
$('sDelete').onclick = () => {
  const s = data.sessions.find(x => x.id === openSessId), sends = data.sends.filter(x => x.sessionId === openSessId);
  dSess.close(); if (!s) return;
  commit({ op: 'deleteSession', id: s.id });
  toast(`Deleted ${fmtMin(s.minutes)} session`, () => { commit({ op: 'saveSession', ...s }); sends.forEach(x => commit({ op: 'saveSend', ...x })); });
};

/* ---------- STATS ---------- */
function renderStats() {
  const weeks = Array.from({ length: 12 }, (_, i) => weekStart(Date.now(), 11 - i));
  const mins = weeks.map(weekMinutes);
  const max = Math.max(GOAL * 1.25, ...mins);
  let streak = 0; for (let i = 10; i >= 0 && mins[i] >= GOAL; i--) streak++;
  if (mins[11] >= GOAL) streak++;
  const firstStart = data.sessions.reduce((m, s) => s.start < m ? s.start : m, new Date().toISOString());
  const past = weeks.slice(0, 11).map((w, i) => [w, mins[i]]).filter(([w]) => addDays(w, 7) > new Date(firstStart)).map(x => x[1]);
  const avg = past.length ? Math.round(past.reduce((a, b) => a + b, 0) / past.length) : 0;
  const over = past.length ? ` over the last ${past.length} week${past.length > 1 ? 's' : ''}` : '';
  $('statLead').innerHTML = streak ? `<b>${streak}</b> week${streak > 1 ? 's' : ''} in a row at 3h. Average <b>${fmtMin(avg)}</b> a week${over}.` : `Average <b>${fmtMin(avg)}</b> a week${over}.`;
  $('hpw').innerHTML = `<div class="goal" style="bottom:${GOAL / max * 100}%"><span>3h</span></div>` + mins.map((m, i) => `<div class="b ${m >= GOAL ? 'met' : ''} ${i === 11 ? 'now' : ''}" role="img" aria-label="Week of ${weeks[i].toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}: ${fmtMin(m)}"><i style="height:${Math.max(1, m / max * 100)}%"></i></div>`).join('');
  $('hpwLab').innerHTML = weeks.map((w, i) => `<span>${i % 3 === 2 || i === 11 ? w.toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' }) : ''}</span>`).join('');
  const sent = data.sends.filter(s => s.result !== 'project');
  const rows = LV.map(l => [l, sent.filter(s => s.level === l[0]).length, sent.filter(s => s.level === l[0] && s.result === 'flash').length]).filter(x => x[1]);
  const top = Math.max(1, ...rows.map(r => r[1]));
  $('grades').innerHTML = rows.length ? rows.map(([l, n, f]) => `<div class="gr" role="img" aria-label="${esc(l[1])}: ${n} sent, ${f} flashed">${stamp(l[0], '')}<span class="bar"><i style="--c:${l[2]};width:${n / top * 100}%"></i></span><em>${n}</em></div>`).join('') : '<p class="meta">Log climbs to see your grade spread.</p>';
  const secRows = SEC.map(s => [s, sent.filter(x => x.sector === s[0]).length]).filter(x => x[1]).sort((a, b) => b[1] - a[1]);
  $('sectors').innerHTML = secRows.length ? secRows.map(([s, n]) => `<li><span class="dot" style="--c:${s[2]}"></span><span class="t"><b>${esc(s[1])}</b></span><span class="n">${n}</span></li>`).join('') : '<li class="empty">No sectors logged yet.</li>';
}

function render() { if (view === 'now') renderNow(); if (view === 'week') renderWeek(); if (view === 'climbs') renderClimbs(); if (view === 'stats') renderStats(); }
render(); pull();
}
