// Shared helpers: DOM, storage, sound, avatars, move-class icons, toasts, modal.
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
/** fetch, but give up on a response that hasn't started in 3s (then 6s, 9s) and ask again.
 *  The host now and then holds a cold request ~20s before answering; a fresh request is fast.
 *  Only the wait for headers is timed, so a big download on a slow phone isn't cut off. */
export async function fetchRetry(url, opts = {}, tries = 3) {
  for (let i = 1; ; i++) {
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), 3000 * i);
    try { const r = await fetch(url, { ...opts, signal: ac.signal }); clearTimeout(t); return r; }
    catch (e) { clearTimeout(t); if (i >= tries) throw e; }
  }
}
/** scroll a move list so its current move shows. Only the list moves: scrollIntoView would also
 *  scroll the page, and on a phone (list under the board) that slid the board away after every move. */
export function showCurrentMove(list) {
  const cur = list && $('.m.cur', list); if (!cur) return;
  const i = cur.getBoundingClientRect(), b = list.getBoundingClientRect();
  if (i.top < b.top) list.scrollTop -= b.top - i.top;
  else if (i.bottom > b.bottom) list.scrollTop += i.bottom - b.bottom;
}
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const pick = a => a[Math.floor(Math.random() * a.length)];
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// ---------- storage (never throws) ----------
const NS = 'kingside:v1:';
export const store = {
  get(k, d) { try { const v = localStorage.getItem(NS + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(NS + k, JSON.stringify(v)); } catch { } },
  del(k) { try { localStorage.removeItem(NS + k); } catch { } },
};

export function today() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
export function dayNumber(s = today()) { const [y, m, d] = s.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); }
export function fmtDate(ts) { return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); }
export function fmtClock(ms) {
  if (ms == null) return '';
  ms = Math.max(0, ms);
  const s = ms / 1000;
  if (s < 10) return `0:0${s.toFixed(1)}`;
  const m = Math.floor(s / 60), r = Math.floor(s % 60);
  return `${m}:${String(r).padStart(2, '0')}`;
}

// ---------- settings ----------
const DEF = { accent: 'green', theme: 'walnut', sound: true, soundPack: 'wood', volume: 0.6, coords: true, dots: true, autoQueen: false, anim: 160, evalBar: true };
export const settings = Object.assign({}, DEF, store.get('settings', {}));
if (!settings.v2) { if (settings.accent === 'orange') settings.accent = 'green'; settings.v2 = 1; store.set('settings', settings); }
export const settingsHooks = []; // account.js pushes changes to the cloud save
export function saveSettings() { store.set('settings', settings); applySettings(); for (const f of settingsHooks) f(); }
export function applySettings() {
  document.body.className = document.body.className.replace(/\bth-\S+/g, '').trim() + ' th-' + settings.theme;
  document.documentElement.style.setProperty('--anim', settings.anim + 'ms');
}

// ---------- sound: recorded packs in sounds/<pack>/ plus shared sounds/common/ (all CC0, see sounds/README.md) ----------
// Every file is a real recording, trimmed and level-matched. Nothing is synthesized.
export const SOUND_PACKS = [
  { id: 'wood', name: 'Wood', desc: 'Wooden pieces on a board' },
  { id: 'soft', name: 'Soft wood', desc: 'Wood, further off and muffled' },
  { id: 'piano', name: 'Piano', desc: 'Quiet low upright piano' },
  { id: 'marimba', name: 'Marimba', desc: 'Mellow marimba notes' },
];
const PACK_FILES = new Set(['move', 'capture', 'check']); // the rest come from sounds/common/
// per-sound level on top of the volume setting: notifications and the low-time warning sit under the moves
const GAIN = { move: 1, capture: 1, check: 1, win: .75, loss: .7, draw: .7, notify: .55, good: .55, bad: .45, low: .5 };
// Web Audio, not <audio> elements: every file is fetched and decoded once up front, so a move sound
// starts the instant it's asked for. <audio> fetched on first use (late or silent over the network),
// re-fetched for each overlapping copy, and each element needed its own autoplay permission.
const LATE_MS = 250; // a click that arrives this late is worse than none
let ctx = null, previewTimers = [];
const BUF = new Map(); // url -> Promise<AudioBuffer | null>
const urlOf = (name, pack) => PACK_FILES.has(name) ? `sounds/${pack}/${name}.mp3` : `sounds/common/${name}.mp3`;
function audioCtx() {
  if (!ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) ctx = new AC(); }
  return ctx;
}
function load(url) {
  let p = BUF.get(url);
  if (!p) {
    const c = audioCtx(); if (!c) return Promise.resolve(null);
    p = fetchRetry(url).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then(b => new Promise((res, rej) => c.decodeAudioData(b, res, rej))) // callback form: older Safari has no promise version
      .catch(() => { BUF.delete(url); return null; }); // try again next time
    BUF.set(url, p);
  }
  return p;
}
const packOk = pack => SOUND_PACKS.some(p => p.id === pack) ? pack : DEF.soundPack;
/** fetch and decode a pack's sounds plus the shared ones, so the first move doesn't wait on the network */
export function preloadSounds(pack = settings.soundPack) {
  pack = packOk(pack);
  return Promise.all(Object.keys(GAIN).map(n => load(urlOf(n, pack))));
}
// Browsers start audio suspended until the user interacts; resume on every gesture until it runs.
// iOS can also drop back to suspended/"interrupted" after a call or a locked screen.
const wake = () => { const c = audioCtx(); if (c && c.state !== 'running') c.resume().catch(() => { }); };
for (const ev of ['pointerdown', 'keydown', 'touchend']) addEventListener(ev, wake, { capture: true, passive: true });
(window.requestIdleCallback || (f => setTimeout(f, 300)))(() => preloadSounds());
function play(name, pack = settings.soundPack, force = false) {
  if (!settings.sound && !force) return;
  const c = audioCtx(); if (!c) return;
  pack = packOk(pack);
  const t0 = performance.now(), vol = clamp((+settings.volume >= 0 ? +settings.volume : DEF.volume) * (GAIN[name] ?? 1), 0, 1);
  const start = buf => {
    if (!buf || performance.now() - t0 > LATE_MS) return;
    // each play is its own source node, so quick moves overlap instead of cutting each other off
    const src = c.createBufferSource(), g = c.createGain();
    src.buffer = buf; g.gain.value = vol;
    src.connect(g); g.connect(c.destination); src.start();
  };
  load(urlOf(name, pack)).then(buf => {
    if (c.state === 'running') start(buf);
    else c.resume().then(() => start(buf), () => { }); // still locked (no click yet): stay silent rather than queue
  });
}
export const sound = {
  move() { play('move'); },
  capture() { play('capture'); },
  check() { play('check'); },
  castle() { play('move'); },
  start() { play('notify'); },
  /** out: 'win' | 'loss' | 'draw' from the user's side; anything else (spectating, pass and play) plays a neutral chime */
  end(out) { play(out === 'win' ? 'win' : out === 'loss' ? 'loss' : out === 'draw' ? 'draw' : 'notify'); },
  good() { play('good'); },
  bad() { play('bad'); },
  low() { play('low'); },
  forMove(m) { if (!m) return; if (m.san.includes('+') || m.san.includes('#')) this.check(); else if (m.captured) this.capture(); else if (m.san.startsWith('O-')) this.castle(); else this.move(); },
  /** settings preview: move, capture, check in a pack (plays even when sound is off, since the user asked) */
  preview(pack = settings.soundPack) {
    previewTimers.forEach(clearTimeout); previewTimers = [];
    wake(); // called from a click, so this is the moment the browser lets audio start
    const asked = previewTimers;
    preloadSounds(pack).then(() => { // a pack not heard yet may still be downloading
      if (asked !== previewTimers) return; // another preview was asked for meanwhile
      previewTimers = ['move', 'capture', 'check'].map((s, i) => setTimeout(() => play(s, pack, true), i * 420));
    });
  },
  /** play one named sound now, ignoring the on/off setting (for settings screens) */
  test(name = 'move', pack = settings.soundPack) { play(name, pack, true); },
};

// ---------- avatars: painted portraits, or a plain initial badge ----------
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const f = v => Math.round(clamp(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt, 0, 255));
  return '#' + [f(r), f(g), f(b)].map(v => v.toString(16).padStart(2, '0')).join('');
}
// Names for the initial badge. Looks carry no name, so map them (and ids) from the roster.
// Loaded lazily: bots.js imports this file, so a static import would be circular.
const NAMES = new Map();
import('./bots.js').then(m => { for (const c of [...m.BOTS, ...m.COACHES]) { NAMES.set(c.av, c.name); NAMES.set(c.id, c.name); } }).catch(() => {});
const TITLES = /^(coach|professor|prof\.?|captain|grandma|grandpa|mr\.?|mrs\.?|ms\.?|dr\.?|sir|the|a|an)$/i;
function initialOf(name) {
  const w = String(name || '').trim().split(/\s+/).filter(Boolean);
  const k = w.find(x => !TITLES.test(x)) || w[0] || '';
  return (k.match(/[\p{L}\d]/u)?.[0] || '').toUpperCase();
}
// Painted portraits: img/chars/<id>/<mood>.png. Characters without a neutral.png get the initial badge.
// ART: character id -> Set of moods that have a PNG, from img/chars/manifest.json ({id: [moods]}):
// one request instead of one per character. tools/export-web.js writes it for the hosted copy and
// serve.js builds it live, so new portraits show up without rebuilding anything. Without it (e.g.
// python's http.server) it falls back to directory listings. Either way, missing files never 404.
export const ART = new Map();
const ART_V = new Map(); // 'id/mood' -> content hash, for cache-busting image URLs
const listing = async url => { try { const r = await fetchRetry(url); return r.ok ? await r.text() : ''; } catch { return ''; } };
export async function loadArt(ids) {
  const want = new Set(ids);
  try {
    const r = await fetchRetry('img/chars/manifest.json', { cache: 'no-cache' }) /* new characters show up straight after a deploy */;
    if (r.ok) {
      const man = await r.json();
      for (const [id, moods] of Object.entries(man)) if (want.has(id) && Array.isArray(moods) && moods.includes('neutral')) ART.set(id, new Set(moods));
      for (const [k, v] of Object.entries(man._v || {})) if (/^[0-9a-f]{8}$/.test(v)) ART_V.set(k, v);
      return;
    }
  } catch { }
  const root = await listing('img/chars/'), found = [];
  for (const m of root.matchAll(/href="(?:\.\/)?([\w-]+)\/"/g)) if (want.has(m[1])) found.push(m[1]);
  await Promise.all(found.map(async id => {
    const moods = new Set([...(await listing(`img/chars/${id}/`)).matchAll(/href="(?:\.\/)?([\w-]+)\.png"/g)].map(m => m[1]));
    if (moods.has('neutral')) ART.set(id, moods);
  }));
}
// what to show when a mood's image hasn't been made yet
const MOOD_FALLBACK = { smug: 'neutral', happy: 'smug', worried: 'neutral', angry: 'worried', sad: 'worried', shock: 'worried', annoyed: 'worried', triumph: 'smug', thinking: 'neutral', victory: 'happy', draw: 'neutral' };
const fallbackOf = (m, a) => m === 'defeat' ? (a.temper === 'sad' ? 'sad' : 'angry') : MOOD_FALLBACK[m] || 'neutral';
function portrait(a, size, mood, full) {
  const have = ART.get(a.id);
  let m = mood; for (let i = 0; i < 6 && !have.has(m); i++) m = fallbackOf(m, a);
  if (!have.has(m)) m = 'neutral';
  const bg = full ? '' : `background:radial-gradient(circle at 30% 20%,${shade(a.bg || '#556', 0.14)},${a.bg || '#556'} 70%);`;
  return `<img class="av art mood-${mood}" src="img/chars/${a.id}/${m}.png${ART_V.has(a.id + '/' + m) ? '?v=' + ART_V.get(a.id + '/' + m) : ''}" width="${size}" height="${size}" alt="" draggable="false" style="${bg}">`;
}
/** a: look ({bg, id?, name?}), size in px, full: no tile behind (portrait cards), mood: neutral|happy|smug|worried|angry|shock|sad */
export function avatar(a, size = 64, mood = 'neutral', full = false) {
  if (a.id && ART.has(a.id)) return portrait(a, size, mood, full);
  // No painted portrait: a badge with the character's initial in their colour.
  const bg = /^#[0-9a-f]{6}$/i.test(a.bg || '') ? a.bg : '#5a5048';
  const n = parseInt(bg.slice(1), 16), lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  const fg = lum < 0.62 ? '#fff8ef' : '#211a14';
  const ch = initialOf(a.name || NAMES.get(a) || NAMES.get(a.id) || a.id);
  const inner = ch ? `<b>${esc(ch)}</b>` : '<b><i class="pi wP"></i></b>';
  return `<span class="av av-ph${full ? ' full' : ''} mood-${esc(mood)}" style="--s:${size}px;--c:${bg};--fg:${fg}" aria-hidden="true">${inner}</span>`;
}

/** portrait card for a character (setup grid, home) */
export function charCard(b, { won = false, attrs = '', tag = 'button', sub } = {}) {
  return `<${tag} class="bot" ${attrs} style="--c:${b.av.bg}">${won ? '<span class="won" title="Beaten">✓</span>' : ''}<div class="art">${avatar(b.av, 180, 'neutral', true)}</div><div class="meta"><b>${esc(b.name)}</b><span class="rt">${esc(sub ?? b.rating ?? '')}</span></div></${tag}>`;
}

// ---------- move classification metadata ----------
const I = {
  star: '<svg viewBox="0 0 24 24"><path fill="#fff" d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6L2.5 9.4l6.6-.8z"/></svg>',
  thumb: '<svg viewBox="0 0 24 24"><path fill="#fff" d="M2 10h4v11H2zM8 21V10l4.5-7.5c1.6 0 2.6 1.4 2.2 3L14 9h6c1.3 0 2.2 1.3 1.9 2.5l-2 8c-.3 1-1.1 1.5-2 1.5z"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M4 12.5l5 5L20 6.5" stroke="#fff" stroke-width="3.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  book: '<svg viewBox="0 0 24 24"><path fill="#fff" d="M3 5c3-1.5 6-1.5 8.5.5V20c-2.5-2-5.5-2-8.5-.5zM12.5 5.5C15 3.5 18 3.5 21 5v14.5c-3-1.5-6-1.5-8.5.5z"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" stroke="#fff" stroke-width="3.6" stroke-linecap="round"/></svg>',
  arrow: '<svg viewBox="0 0 24 24"><path d="M4 12h14M13 6l6 6-6 6" stroke="#fff" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};
export const CLS = {
  brilliant: { label: 'Brilliant', sym: '!!', color: 'var(--c-brilliant)' },
  great: { label: 'Great', sym: '!', color: 'var(--c-great)' },
  best: { label: 'Best', icon: I.star, color: 'var(--c-best)' },
  excellent: { label: 'Excellent', icon: I.thumb, color: 'var(--c-excellent)' },
  good: { label: 'Good', icon: I.check, color: 'var(--c-good)' },
  book: { label: 'Book', icon: I.book, color: 'var(--c-book)' },
  forced: { label: 'Forced', icon: I.arrow, color: 'var(--c-forced)' },
  inaccuracy: { label: 'Inaccuracy', sym: '?!', color: 'var(--c-inaccuracy)' },
  mistake: { label: 'Mistake', sym: '?', color: 'var(--c-mistake)' },
  miss: { label: 'Miss', icon: I.x, color: 'var(--c-miss)' },
  blunder: { label: 'Blunder', sym: '??', color: 'var(--c-blunder)' },
  megablunder: { label: 'Megablunder', sym: '???', color: 'var(--c-megablunder)' },
};
export const CLS_ORDER = ['brilliant', 'great', 'best', 'excellent', 'good', 'book', 'inaccuracy', 'mistake', 'miss', 'blunder', 'megablunder'];
export function clsIcon(c, cls = 'ic') {
  const m = CLS[c]; if (!m) return '';
  return `<span class="${cls}" style="background:${m.color}" title="${m.label}">${m.icon || m.sym}</span>`;
}

// ---------- toasts & modal ----------
export function toast(html, ms = 3200) {
  const t = document.createElement('div'); t.className = 'toast'; t.innerHTML = html;
  $('#toasts').append(t); setTimeout(() => t.remove(), ms);
}
export function modal(html, onBind) {
  const m = $('#modal'); m.innerHTML = `<div class="dlg" role="dialog" aria-modal="true">${html}</div>`; m.hidden = false;
  const close = () => { m.hidden = true; m.innerHTML = ''; };
  m.onclick = e => { if (e.target === m) close(); };
  onBind && onBind(m.firstElementChild, close);
  return close;
}
export function closeModal() { const m = $('#modal'); m.hidden = true; m.innerHTML = ''; }

export async function copyText(t) {
  try { await navigator.clipboard.writeText(t); toast('Copied to clipboard'); return true; }
  catch { toast('Copy was blocked — select the text and copy it by hand'); return false; }
}
export const PIECE_NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
export const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
