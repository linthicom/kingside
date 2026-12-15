// Shared helpers: DOM, storage, sound, avatars, move-class icons, toasts, modal.
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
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
const DEF = { theme: 'walnut', sound: true, coords: true, dots: true, autoQueen: false, anim: 160, evalBar: true };
export const settings = Object.assign({}, DEF, store.get('settings', {}));
export function saveSettings() { store.set('settings', settings); applySettings(); }
export function applySettings() {
  document.body.className = document.body.className.replace(/\bth-\S+/g, '').trim() + ' th-' + settings.theme;
  document.documentElement.style.setProperty('--anim', settings.anim + 'ms');
}

// ---------- sound (synthesized, no files) ----------
let ac;
function ctx() { if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { ac = null; } } return ac; }
function knock(freq, dur, gain, type = 'triangle', when = 0) {
  const a = ctx(); if (!a) return;
  try {
    if (a.state === 'suspended') a.resume();
    const t = a.currentTime + when, o = a.createOscillator(), g = a.createGain(), f = a.createBiquadFilter();
    o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 0.55, t + dur);
    f.type = 'lowpass'; f.frequency.value = 2400;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f).connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
  } catch { }
}
export const sound = {
  move() { if (settings.sound) { knock(420, 0.09, 0.35); knock(180, 0.06, 0.2, 'sine'); } },
  capture() { if (settings.sound) { knock(300, 0.12, 0.45, 'square'); knock(520, 0.05, 0.2, 'triangle', 0.02); } },
  check() { if (settings.sound) { knock(880, 0.12, 0.25, 'sine'); knock(660, 0.12, 0.2, 'sine', 0.08); } },
  castle() { if (settings.sound) { knock(420, 0.08, 0.3); knock(420, 0.08, 0.3, 'triangle', 0.09); } },
  end() { if (settings.sound) { [523, 659, 784].forEach((f, i) => knock(f, 0.35, 0.2, 'sine', i * 0.1)); } },
  good() { if (settings.sound) { knock(660, 0.12, 0.2, 'sine'); knock(990, 0.18, 0.18, 'sine', 0.08); } },
  bad() { if (settings.sound) { knock(220, 0.25, 0.25, 'sawtooth'); } },
  low() { if (settings.sound) knock(1200, 0.05, 0.12, 'square'); },
  forMove(m) { if (!m) return; if (m.san.includes('+') || m.san.includes('#')) this.check(); else if (m.captured) this.capture(); else if (m.san.startsWith('O-')) this.castle(); else this.move(); },
};

// ---------- illustrated avatars ----------
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const f = v => Math.round(clamp(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt, 0, 255));
  return '#' + [f(r), f(g), f(b)].map(v => v.toString(16).padStart(2, '0')).join('');
}
export function avatar(a, size = 64, full = false) {
  const { bg = '#556', skin = '#e8b48f', hair = '#3a2a1e', shirt = '#445', style = 'short', eyes = 'dot', mouth = 'smile', extra = [] } = a;
  const dk = shade(skin, -0.2), hl = shade(skin, 0.18), sd = shade(shirt, -0.25), hd = shade(hair, -0.25);
  const x = new Set(extra);
  let s = `<svg class="av" viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true">`;
  if (!full) s += `<rect width="100" height="100" rx="22" fill="${bg}"/><circle cx="30" cy="22" r="40" fill="${shade(bg, 0.12)}"/>`;
  // body
  s += `<path d="M12 104C14 80 30 71 50 71s36 9 38 33z" fill="${shirt}"/><path d="M60 72c14 3 26 12 28 32H66c2-12-1-24-6-32z" fill="${sd}"/>`;
  if (x.has('cape')) s += `<path d="M14 104C18 84 26 76 36 73l-6 31zM86 104C82 84 74 76 64 73l6 31z" fill="${shade(shirt, -0.45)}"/>`;
  if (x.has('bowtie')) s += `<path d="M42 76l8 4-8 4zM58 76l-8 4 8 4z" fill="#c2183a"/><circle cx="50" cy="80" r="2.4" fill="#8e0f29"/>`;
  if (x.has('tie')) s += `<path d="M48 74h4l2 4-4 18-4-18z" fill="#c2183a"/>`;
  if (x.has('collar')) s += `<path d="M38 72l12 10 12-10" stroke="#fff" stroke-width="4" fill="none" stroke-linejoin="round"/>`;
  if (x.has('medal')) s += `<path d="M46 74l4 12 4-12" stroke="#4f8ff7" stroke-width="3" fill="none"/><circle cx="50" cy="89" r="5" fill="#ffd25e" stroke="#b8902e"/>`;
  // neck
  s += `<path d="M42 60h16v13c-4 5-12 5-16 0z" fill="${dk}"/>`;
  if (style === 'long' || style === 'bun-long') s += `<path d="M24 46C21 16 79 16 76 46l3 30c-8 6-17 2-18-6H39c-1 8-10 12-18 6z" fill="${hair}"/>`;
  if (style === 'hood') s += `<path d="M20 70C14 30 30 12 50 12s36 18 30 58c-6 6-14 6-18 2H38c-4 4-12 4-18-2z" fill="${hair}"/>`;
  // ears
  if (style !== 'hood' && style !== 'helmet') s += `<ellipse cx="28" cy="47" rx="4.5" ry="6" fill="${dk}"/><ellipse cx="72" cy="47" rx="4.5" ry="6" fill="${dk}"/>`;
  // head
  if (style === 'helmet') {
    s += `<rect x="27" y="20" width="46" height="48" rx="14" fill="${skin}"/><path d="M60 20h1c7 0 12 6 12 14v20c0 8-5 14-12 14h-3c8-6 10-14 10-24s-2-18-8-24z" fill="${dk}"/><rect x="47" y="8" width="6" height="12" rx="3" fill="${hair}"/><circle cx="50" cy="8" r="4" fill="${shade(hair, 0.3)}"/>`;
  } else {
    s += `<ellipse cx="50" cy="45" rx="22" ry="25" fill="${skin}"/><path d="M58 21c18 7 18 41-2 48 10-11 12-35 2-48z" fill="${dk}" opacity=".6"/><ellipse cx="40" cy="33" rx="7" ry="4" fill="${hl}" opacity=".5"/>`;
  }
  // blush
  if (x.has('blush')) s += `<ellipse cx="36" cy="54" rx="4" ry="2.4" fill="#ff7b7b" opacity=".45"/><ellipse cx="64" cy="54" rx="4" ry="2.4" fill="#ff7b7b" opacity=".45"/>`;
  if (x.has('beard')) s += `<path d="M29 48c2 18 10 26 21 26s19-8 21-26c-4 8-10 11-21 11S33 56 29 48z" fill="${hair}"/>`;
  if (x.has('stubble')) s += `<path d="M31 52c4 14 10 19 19 19s15-5 19-19c-4 6-10 9-19 9s-15-3-19-9z" fill="${hair}" opacity=".3"/>`;
  // hair front
  const H = {
    short: `<path d="M27 42C25 16 75 16 73 42c-6-10-16-13-27-11-8 1-14 5-19 11z" fill="${hair}"/><path d="M60 20c9 4 14 12 13 22-3-6-7-10-13-12z" fill="${hd}"/>`,
    long: `<path d="M27 46C24 16 76 16 73 46c-3-10-10-17-23-17s-20 7-23 17z" fill="${hair}"/>`,
    'bun-long': `<path d="M27 46C24 16 76 16 73 46c-3-10-10-17-23-17s-20 7-23 17z" fill="${hair}"/>`,
    bun: `<circle cx="50" cy="15" r="10" fill="${hair}"/><path d="M27 42C25 18 75 18 73 42c-5-9-13-14-23-14s-18 5-23 14z" fill="${hair}"/>`,
    spiky: `<path d="M26 40l2-14 6 5 4-12 6 8 6-12 5 11 7-8 3 12 7-4-1 14c-6-8-14-11-23-11s-17 3-22 11z" fill="${hair}"/>`,
    curly: `<g fill="${hair}"><circle cx="32" cy="30" r="9"/><circle cx="44" cy="22" r="10"/><circle cx="57" cy="22" r="10"/><circle cx="68" cy="30" r="9"/><circle cx="27" cy="40" r="6"/><circle cx="73" cy="40" r="6"/></g>`,
    mohawk: `<path d="M44 34c0-14 2-24 6-28 4 4 6 14 6 28z" fill="${hair}"/>`,
    bald: `<path d="M30 40c0-4 1-7 3-10-2 6-2 9-3 10zM70 40c0-4-1-7-3-10 2 6 2 9 3 10z" fill="${hair}"/>`,
    side: `<path d="M27 44C24 16 76 14 74 40c-10-2-26-8-34-16-4 6-8 12-13 20z" fill="${hair}"/>`,
    hood: `<path d="M28 44c0-18 10-26 22-26s22 8 22 26c-6-8-14-12-22-12s-16 4-22 12z" fill="${hd}"/>`,
    helmet: '', cap: '',
  };
  s += H[style] ?? H.short;
  if (style === 'cap' || x.has('cap')) s += `<path d="M26 38c0-16 10-22 24-22s24 6 24 22z" fill="${hair}"/><path d="M50 36h32c2 0 2 4 0 4H48z" fill="${hd}"/>`;
  if (x.has('headband')) s += `<path d="M27 34c14-6 32-6 46 0v6c-14-6-32-6-46 0z" fill="#e2392f"/>`;
  if (x.has('crown')) s += `<path d="M34 22l4-14 7 8 5-10 5 10 7-8 4 14z" fill="#ffd25e" stroke="#b8902e" stroke-width="1.5" stroke-linejoin="round"/>`;
  if (x.has('tophat')) s += `<rect x="33" y="2" width="34" height="20" rx="2" fill="#1b1716"/><rect x="26" y="19" width="48" height="5" rx="2.5" fill="#1b1716"/><rect x="33" y="15" width="34" height="4" fill="#a3125f"/>`;
  if (x.has('bandana')) s += `<path d="M26 36c8-14 40-14 48 0v4c-14-6-34-6-48 0z" fill="#e2392f"/><path d="M74 38l8 6-9 2z" fill="#e2392f"/>`;
  if (x.has('flower')) s += `<g transform="translate(68 28)"><circle r="4" cx="-4" fill="#ff8fb1"/><circle r="4" cx="4" fill="#ff8fb1"/><circle r="4" cy="-4" fill="#ff8fb1"/><circle r="4" cy="4" fill="#ff8fb1"/><circle r="3" fill="#ffd25e"/></g>`;
  // eyes
  const E = {
    dot: `<circle cx="41" cy="46" r="2.8" fill="#1d1612"/><circle cx="59" cy="46" r="2.8" fill="#1d1612"/>`,
    big: `<circle cx="41" cy="46" r="4.6" fill="#fff"/><circle cx="59" cy="46" r="4.6" fill="#fff"/><circle cx="42" cy="47" r="2.8" fill="#1d1612"/><circle cx="60" cy="47" r="2.8" fill="#1d1612"/>`,
    happy: `<path d="M37 47q4-5 8 0M55 47q4-5 8 0" stroke="#1d1612" stroke-width="2.6" fill="none" stroke-linecap="round"/>`,
    sleepy: `<path d="M37 46h8M55 46h8" stroke="#1d1612" stroke-width="2.6" stroke-linecap="round"/>`,
    glasses: `<circle cx="41" cy="46" r="6.5" fill="rgba(255,255,255,.25)" stroke="#1d1612" stroke-width="2"/><circle cx="59" cy="46" r="6.5" fill="rgba(255,255,255,.25)" stroke="#1d1612" stroke-width="2"/><path d="M47.5 46h5" stroke="#1d1612" stroke-width="2"/><circle cx="41" cy="46" r="2.2" fill="#1d1612"/><circle cx="59" cy="46" r="2.2" fill="#1d1612"/>`,
    shades: `<path d="M33 42h15l-1 7c-1 3-11 3-13 0zM52 42h15l-1 7c-1 3-11 3-13 0z" fill="#121010"/><path d="M48 43h4" stroke="#121010" stroke-width="2"/><path d="M36 44h4" stroke="#fff" stroke-width="1.4" opacity=".6"/>`,
    visor: `<rect x="31" y="40" width="38" height="11" rx="5.5" fill="#101418"/><rect x="35" y="43" width="30" height="5" rx="2.5" fill="#4ff0ff"/>`,
    glow: `<circle cx="41" cy="46" r="3" fill="#ff3b3b"/><circle cx="59" cy="46" r="3" fill="#ff3b3b"/><circle cx="41" cy="46" r="6" fill="#ff3b3b" opacity=".25"/><circle cx="59" cy="46" r="6" fill="#ff3b3b" opacity=".25"/>`,
    wink: `<circle cx="41" cy="46" r="2.8" fill="#1d1612"/><path d="M55 47q4-4 8 0" stroke="#1d1612" stroke-width="2.6" fill="none" stroke-linecap="round"/>`,
    monocle: `<circle cx="41" cy="46" r="2.8" fill="#1d1612"/><circle cx="59" cy="46" r="6.5" fill="rgba(255,255,255,.3)" stroke="#c7a23c" stroke-width="2"/><circle cx="59" cy="46" r="2.4" fill="#1d1612"/><path d="M65 48c2 8 0 16-4 22" stroke="#c7a23c" stroke-width="1" fill="none"/>`,
    patch: `<circle cx="41" cy="46" r="2.8" fill="#1d1612"/><ellipse cx="59" cy="46" rx="6" ry="5" fill="#121010"/><path d="M28 36l44 6" stroke="#121010" stroke-width="2"/>`,
  };
  s += E[eyes] ?? E.dot;
  if (!['visor', 'glow', 'shades'].includes(eyes) && style !== 'helmet') s += `<path d="M36 39q5-3 10 0M54 39q5-3 10 0" stroke="${hd}" stroke-width="2" fill="none" stroke-linecap="round" opacity=".8"/>`;
  if (x.has('mustache')) s += `<path d="M40 56c4-4 8-4 10-1 2-3 6-3 10 1-4 1-7 2-10 0-3 2-6 1-10 0z" fill="${hair}"/>`;
  const M = {
    smile: `<path d="M43 57q7 6 14 0" stroke="#5b2b20" stroke-width="2.6" fill="none" stroke-linecap="round"/>`,
    grin: `<path d="M41 55h18q-1 9-9 9t-9-9z" fill="#fff" stroke="#5b2b20" stroke-width="2" stroke-linejoin="round"/>`,
    flat: `<path d="M44 59h12" stroke="#5b2b20" stroke-width="2.6" stroke-linecap="round"/>`,
    smirk: `<path d="M44 59q8 2 13-3" stroke="#5b2b20" stroke-width="2.6" fill="none" stroke-linecap="round"/>`,
    o: `<ellipse cx="50" cy="59" rx="3.5" ry="4.2" fill="#5b2b20"/>`,
    frown: `<path d="M44 61q6-5 12 0" stroke="#5b2b20" stroke-width="2.6" fill="none" stroke-linecap="round"/>`,
    robot: `<rect x="40" y="56" width="20" height="6" rx="2" fill="#101418"/><path d="M45 56v6M50 56v6M55 56v6" stroke="#4ff0ff" stroke-width="1.5"/>`,
    none: '',
  };
  s += M[mouth] ?? M.smile;
  if (x.has('pipe')) s += `<path d="M56 60h10v6c0 3-6 3-6 0" fill="#6b3d1f" stroke="#3a2010" stroke-width="1.2"/>`;
  if (x.has('earring')) s += `<circle cx="27" cy="55" r="2.4" fill="#ffd25e"/><circle cx="73" cy="55" r="2.4" fill="#ffd25e"/>`;
  if (x.has('scar')) s += `<path d="M62 36l6 14" stroke="#a33" stroke-width="1.6"/>`;
  if (x.has('headset')) s += `<path d="M26 46c0-24 48-24 48 0" stroke="#222" stroke-width="4" fill="none"/><rect x="22" y="42" width="8" height="12" rx="3" fill="#222"/><rect x="70" y="42" width="8" height="12" rx="3" fill="#222"/><path d="M26 54c0 8 6 10 14 9" stroke="#222" stroke-width="2.5" fill="none"/>`;
  return s + '</svg>';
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
