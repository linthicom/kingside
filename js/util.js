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

// ---------- sound: recorded files in sounds/ (Lichess "sfx" set by Enigmahack, AGPLv3+) ----------
const SFX = {};
function play(name) {
  if (!settings.sound) return;
  let a = SFX[name];
  if (!a) { a = SFX[name] = new Audio(`sounds/${name}.mp3`); a.preload = 'auto'; }
  // a sound that's still playing gets a copy, so quick moves overlap instead of cutting each other off
  const n = a.paused || a.ended ? a : a.cloneNode();
  try { n.currentTime = 0; } catch { }
  n.play().catch(() => { }); // autoplay blocked before the first click: stay silent
}
export const sound = {
  move() { play('Move'); },
  capture() { play('Capture'); },
  check() { play('Check'); },
  castle() { play('Move'); },
  start() { play('GenericNotify'); },
  /** out: 'win' | 'loss' | 'draw' from the user's side; anything else (spectating, pass and play) plays a neutral chime */
  end(out) { play(out === 'win' ? 'Victory' : out === 'loss' ? 'Defeat' : out === 'draw' ? 'Draw' : 'GenericNotify'); },
  good() { play('GenericNotify'); },
  bad() { play('LowTime'); },
  low() { play('LowTime'); },
  forMove(m) { if (!m) return; if (m.san.includes('+') || m.san.includes('#')) this.check(); else if (m.captured) this.capture(); else if (m.san.startsWith('O-')) this.castle(); else this.move(); },
};

// ---------- illustrated avatars (cartoon characters with moods) ----------
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const f = v => Math.round(clamp(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt, 0, 255));
  return '#' + [f(r), f(g), f(b)].map(v => v.toString(16).padStart(2, '0')).join('');
}
const MOODS = {
  happy: { eyes: 'happy', mouth: 'grin', brow: 'up' },
  smug: { eyes: 'sleepy', mouth: 'smirk', brow: 'flat' },
  worried: { eyes: 'big', mouth: 'wobble', brow: 'worry', sweat: 1 },
  angry: { eyes: 'dot', mouth: 'frown', brow: 'angry', vein: 1 },
  shock: { eyes: 'big', mouth: 'o', brow: 'up' },
  sad: { eyes: 'sad', mouth: 'frown', brow: 'worry', tear: 1 },
  annoyed: { eyes: 'dot', mouth: 'flat', brow: 'angry' },
  triumph: { eyes: 'sleepy', mouth: 'grin', brow: 'up' },
  thinking: { eyes: 'sleepy', mouth: 'flat', brow: 'worry' },
  victory: { eyes: 'happy', mouth: 'grin', brow: 'up' },
  draw: { eyes: 'sleepy', mouth: 'flat', brow: 'flat' },
};
// Painted portraits: img/chars/<id>/<mood>.png. Characters without a neutral.png keep the SVG face.
// ART: character id -> Set of moods that have a PNG. Read from directory listings
// (serve.js and python's http.server both produce them), so missing files never 404.
export const ART = new Map();
const listing = async url => { try { const r = await fetch(url); return r.ok ? await r.text() : ''; } catch { return ''; } };
export async function loadArt(ids) {
  const root = await listing('img/chars/'), want = new Set(ids), found = [];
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
  return `<img class="av art mood-${mood}" src="img/chars/${a.id}/${m}.png" width="${size}" height="${size}" alt="" draggable="false" style="${bg}">`;
}
/** a: look, size in px, mood: neutral|happy|smug|worried|angry|shock|sad */
export function avatar(a, size = 64, mood = 'neutral', full = false) {
  if (a.id && ART.has(a.id)) return portrait(a, size, mood, full);
  if (mood === 'defeat') mood = a.temper === 'sad' ? 'sad' : 'angry';
  const { bg = '#556', skin = '#e8b48f', hair = '#3a2a1e', shirt = '#445', style = 'short', extra = [] } = a;
  const M0 = MOODS[mood] || {};
  const fixedEyes = ['visor', 'glow', 'shades', 'patch', 'monocle', 'glasses'].includes(a.eyes);
  const eyes = fixedEyes ? a.eyes : (M0.eyes || a.eyes || 'dot');
  const mouth = a.mouth === 'none' || a.mouth === 'robot' ? a.mouth : (M0.mouth || a.mouth || 'smile');
  const brow = M0.brow || 'flat';
  const dk = shade(skin, -0.2), hl = shade(skin, 0.18), sd = shade(shirt, -0.25), hd = shade(hair, -0.25);
  const x = new Set(extra);
  let s = `<svg class="av mood-${mood}" viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true">`;
  if (!full) s += `<rect width="100" height="100" rx="22" fill="${bg}"/><circle cx="30" cy="22" r="40" fill="${shade(bg, 0.12)}"/>`;
  // ---- body ----
  s += `<g class="bd">`;
  s += `<path d="M12 104C14 80 30 71 50 71s36 9 38 33z" fill="${shirt}"/><path d="M60 72c14 3 26 12 28 32H66c2-12-1-24-6-32z" fill="${sd}"/>`;
  if (x.has('toga')) s += `<path d="M30 76c10 2 24 14 32 28H44c-4-10-10-20-14-28z" fill="#f4efe6"/><path d="M62 74l-6 30" stroke="#d9cfbf" stroke-width="3"/>`;
  if (x.has('armor')) s += `<path d="M30 80c6-4 34-4 40 0l2 24H28z" fill="#c48b2f"/><path d="M38 86c8 4 16 4 24 0M40 94c6 3 14 3 20 0" stroke="#8a5a14" stroke-width="2" fill="none"/>`;
  if (x.has('epaulettes')) s += `<ellipse cx="22" cy="82" rx="10" ry="5" fill="#e6b422"/><ellipse cx="78" cy="82" rx="10" ry="5" fill="#e6b422"/><path d="M14 84h16M70 84h16" stroke="#b8902e" stroke-width="2" stroke-dasharray="2 2"/>`;
  if (x.has('buttons')) s += `<g fill="#e6b422"><circle cx="50" cy="84" r="2"/><circle cx="50" cy="92" r="2"/><circle cx="50" cy="100" r="2"/></g>`;
  if (x.has('sash')) s += `<path d="M30 76l40 28h-10L26 82z" fill="#c2183a"/>`;
  if (x.has('cape')) s += `<path d="M14 104C18 84 26 76 36 73l-6 31zM86 104C82 84 74 76 64 73l6 31z" fill="${shade(shirt, -0.45)}"/>`;
  if (x.has('ruff')) s += `<path d="M30 72q5-6 10 0 5-6 10 0 5-6 10 0 5-6 10 0v6q-5 4-10 0-5 4-10 0-5 4-10 0-5 4-10 0z" fill="#fff" stroke="#ddd"/>`;
  if (x.has('bowtie')) s += `<path d="M42 76l8 4-8 4zM58 76l-8 4 8 4z" fill="#c2183a"/><circle cx="50" cy="80" r="2.4" fill="#8e0f29"/>`;
  if (x.has('tie')) s += `<path d="M48 74h4l2 4-4 18-4-18z" fill="#c2183a"/>`;
  if (x.has('collar')) s += `<path d="M38 72l12 10 12-10" stroke="#fff" stroke-width="4" fill="none" stroke-linejoin="round"/>`;
  if (x.has('medal')) s += `<path d="M46 74l4 12 4-12" stroke="#4f8ff7" stroke-width="3" fill="none"/><circle cx="50" cy="89" r="5" fill="#ffd25e" stroke="#b8902e"/>`;
  if (x.has('necklace')) s += `<path d="M36 74q14 14 28 0" stroke="#e6b422" stroke-width="4" fill="none"/><circle cx="50" cy="82" r="3" fill="#1bb5a6"/>`;
  if (x.has('fur')) s += `<path d="M20 86c10-8 50-8 60 0v6c-10-6-50-6-60 0z" fill="#8a6a46"/>`;
  s += `</g><g class="hd">`;
  // neck & back hair
  s += `<path d="M42 60h16v13c-4 5-12 5-16 0z" fill="${dk}"/>`;
  if (['long', 'bun-long', 'bob'].includes(style)) s += `<path d="M24 46C21 16 79 16 76 46l${style === 'bob' ? '2 18c-6 4-14 2-16-2H38c-2 4-10 6-16 2z' : '3 30c-8 6-17 2-18-6H39c-1 8-10 12-18 6z'}" fill="${hair}"/>`;
  if (style === 'hood') s += `<path d="M20 70C14 30 30 12 50 12s36 18 30 58c-6 6-14 6-18 2H38c-4 4-12 4-18-2z" fill="${hair}"/>`;
  if (x.has('veil')) s += `<path d="M22 40c0-24 56-24 56 0l4 36c-8 4-14 0-16-6H34c-2 6-8 10-16 6z" fill="#1d1a1c"/>`;
  if (x.has('nemes')) s += `<path d="M22 36c0-22 56-22 56 0l6 40H72L66 50H34l-6 26H16z" fill="#2c5fb8"/><path d="M24 44l-4 30M76 44l4 30M28 40l-5 34M72 40l5 34" stroke="#e6b422" stroke-width="2.4"/>`;
  if (style !== 'hood' && style !== 'helmet') s += `<ellipse cx="28" cy="47" rx="4.5" ry="6" fill="${dk}"/><ellipse cx="72" cy="47" rx="4.5" ry="6" fill="${dk}"/>`;
  // head
  if (style === 'helmet') s += `<rect x="27" y="20" width="46" height="48" rx="14" fill="${skin}"/><path d="M60 20h1c7 0 12 6 12 14v20c0 8-5 14-12 14h-3c8-6 10-14 10-24s-2-18-8-24z" fill="${dk}"/><rect x="47" y="8" width="6" height="12" rx="3" fill="${hair}"/><circle cx="50" cy="8" r="4" fill="${shade(hair, 0.3)}"/>`;
  else s += `<ellipse cx="50" cy="45" rx="22" ry="25" fill="${skin}"/><path d="M58 21c18 7 18 41-2 48 10-11 12-35 2-48z" fill="${dk}" opacity=".6"/><ellipse cx="40" cy="33" rx="7" ry="4" fill="${hl}" opacity=".5"/>`;
  if (x.has('blush') || mood === 'happy') s += `<ellipse cx="36" cy="54" rx="4" ry="2.4" fill="#ff7b7b" opacity=".45"/><ellipse cx="64" cy="54" rx="4" ry="2.4" fill="#ff7b7b" opacity=".45"/>`;
  if (mood === 'angry') s += `<ellipse cx="50" cy="50" rx="20" ry="16" fill="#ff3b2f" opacity=".18"/>`;
  if (x.has('beard')) s += `<path d="M29 48c2 18 10 26 21 26s19-8 21-26c-4 8-10 11-21 11S33 56 29 48z" fill="${hair}"/>`;
  if (x.has('chinbeard')) s += `<path d="M28 46c0 18 10 30 22 30s22-12 22-30c-2 10-6 16-10 18-4-3-8-4-12-4s-8 1-12 4c-4-2-8-8-10-18z" fill="${hair}"/>`;
  if (x.has('longbeard')) s += `<path d="M42 62c2 14 4 26 8 34 4-8 6-20 8-34-4 3-12 3-16 0z" fill="${hair}"/>`;
  if (x.has('stubble')) s += `<path d="M31 52c4 14 10 19 19 19s15-5 19-19c-4 6-10 9-19 9s-15-3-19-9z" fill="${hair}" opacity=".3"/>`;
  const H = {
    short: `<path d="M27 42C25 16 75 16 73 42c-6-10-16-13-27-11-8 1-14 5-19 11z" fill="${hair}"/><path d="M60 20c9 4 14 12 13 22-3-6-7-10-13-12z" fill="${hd}"/>`,
    long: `<path d="M27 46C24 16 76 16 73 46c-3-10-10-17-23-17s-20 7-23 17z" fill="${hair}"/>`,
    'bun-long': `<path d="M27 46C24 16 76 16 73 46c-3-10-10-17-23-17s-20 7-23 17z" fill="${hair}"/>`,
    bob: `<path d="M26 44C24 16 76 16 74 44H26z" fill="${hair}"/><path d="M28 38h44" stroke="${hd}" stroke-width="1.5"/>`,
    bun: `<circle cx="50" cy="15" r="10" fill="${hair}"/><path d="M27 42C25 18 75 18 73 42c-5-9-13-14-23-14s-18 5-23 14z" fill="${hair}"/>`,
    updo: `<ellipse cx="50" cy="14" rx="18" ry="14" fill="${hair}"/><path d="M26 42C24 16 76 16 74 42c-5-9-13-14-24-14s-19 5-24 14z" fill="${hair}"/><path d="M36 10q14 8 28 0M38 18q12 6 24 0" stroke="${hd}" stroke-width="1.5" fill="none"/>`,
    spiky: `<path d="M26 40l2-14 6 5 4-12 6 8 6-12 5 11 7-8 3 12 7-4-1 14c-6-8-14-11-23-11s-17 3-22 11z" fill="${hair}"/>`,
    curly: `<g fill="${hair}"><circle cx="32" cy="30" r="9"/><circle cx="44" cy="22" r="10"/><circle cx="57" cy="22" r="10"/><circle cx="68" cy="30" r="9"/><circle cx="27" cy="40" r="6"/><circle cx="73" cy="40" r="6"/></g>`,
    fringe: `<path d="M27 42C25 16 75 16 73 42l-4-6-4 5-4-7-4 6-4-7-4 7-4-6-4 6-4-6-4 7z" fill="${hair}"/>`,
    topknot: `<circle cx="50" cy="16" r="7" fill="${hair}"/><path d="M44 16h12" stroke="#c48b2f" stroke-width="2.4"/><path d="M28 40C26 20 74 20 72 40c-5-8-13-12-22-12s-17 4-22 12z" fill="${hair}"/>`,
    mohawk: `<path d="M44 34c0-14 2-24 6-28 4 4 6 14 6 28z" fill="${hair}"/>`,
    bald: `<path d="M30 40c0-4 1-7 3-10-2 6-2 9-3 10zM70 40c0-4-1-7-3-10 2 6 2 9 3 10z" fill="${hair}"/>`,
    side: `<path d="M27 44C24 16 76 14 74 40c-10-2-26-8-34-16-4 6-8 12-13 20z" fill="${hair}"/>`,
    hood: `<path d="M28 44c0-18 10-26 22-26s22 8 22 26c-6-8-14-12-22-12s-16 4-22 12z" fill="${hd}"/>`,
    helmet: '', cap: '',
  };
  s += H[style] ?? H.short;
  // headwear
  if (style === 'cap' || x.has('cap')) s += `<path d="M26 38c0-16 10-22 24-22s24 6 24 22z" fill="${hair}"/><path d="M50 36h32c2 0 2 4 0 4H48z" fill="${hd}"/>`;
  if (x.has('headband')) s += `<path d="M27 34c14-6 32-6 46 0v6c-14-6-32-6-46 0z" fill="#e2392f"/>`;
  if (x.has('crown')) s += `<path d="M34 22l4-14 7 8 5-10 5 10 7-8 4 14z" fill="#ffd25e" stroke="#b8902e" stroke-width="1.5" stroke-linejoin="round"/>`;
  if (x.has('minicrown')) s += `<path d="M41 22l2-8 4 4 3-6 3 6 4-4 2 8z" fill="#ffd25e" stroke="#b8902e" stroke-width="1.2" stroke-linejoin="round"/><circle cx="50" cy="19" r="1.6" fill="#c2183a"/>`;
  if (x.has('tophat')) s += `<rect x="33" y="2" width="34" height="20" rx="2" fill="#1b1716"/><rect x="26" y="19" width="48" height="5" rx="2.5" fill="#1b1716"/><rect x="33" y="15" width="34" height="4" fill="#a3125f"/>`;
  if (x.has('stovepipe')) s += `<rect x="35" y="-6" width="30" height="30" rx="2" fill="#1b1716"/><rect x="26" y="20" width="48" height="5" rx="2.5" fill="#1b1716"/><rect x="35" y="16" width="30" height="4" fill="#3a3330"/>`;
  if (x.has('homburg')) s += `<path d="M34 24c0-14 32-14 32 0z" fill="#2a2522"/><path d="M42 12q8 4 16 0" stroke="#1a1614" stroke-width="2" fill="none"/><rect x="26" y="22" width="48" height="5" rx="2.5" fill="#2a2522"/><rect x="34" y="19" width="32" height="4" fill="#111"/>`;
  if (x.has('bandana')) s += `<path d="M26 36c8-14 40-14 48 0v4c-14-6-34-6-48 0z" fill="#e2392f"/><path d="M74 38l8 6-9 2z" fill="#e2392f"/>`;
  if (x.has('pickelhaube')) s += `<path d="M26 32c0-18 48-18 48 0z" fill="#1d1d1f"/><path d="M58 16c8 3 13 9 15 16h-8c-1-7-3-12-7-16z" fill="#3a3a3e"/><path d="M47 4l3-8 3 8z" fill="#e6b422"/><rect x="45" y="4" width="10" height="7" rx="2" fill="#e6b422"/><path d="M42 18l8 10 8-10-8-4z" fill="#e6b422"/><path d="M22 32h56" stroke="#1d1d1f" stroke-width="4" stroke-linecap="round"/>`;
  if (x.has('bicorne')) s += `<path d="M10 30c10-22 70-22 80 0-10-6-24-8-40-8s-30 2-40 8z" fill="#151317"/><path d="M14 28c12-10 60-10 72 0" stroke="#e6b422" stroke-width="2" fill="none"/><circle cx="62" cy="20" r="5" fill="#2c5fb8"/><circle cx="62" cy="20" r="3.2" fill="#fff"/><circle cx="62" cy="20" r="1.6" fill="#c2183a"/>`;
  if (x.has('laurel')) s += `<g fill="#4f9a3a">${[0, 1, 2, 3, 4, 5].map(i => `<ellipse cx="${30 + i * 3}" cy="${34 - i * 3}" rx="4.5" ry="2.2" transform="rotate(${-30 - i * 8} ${30 + i * 3} ${34 - i * 3})"/><ellipse cx="${70 - i * 3}" cy="${34 - i * 3}" rx="4.5" ry="2.2" transform="rotate(${30 + i * 8} ${70 - i * 3} ${34 - i * 3})"/>`).join('')}</g>`;
  if (x.has('uraeus')) s += `<path d="M26 36c14-6 34-6 48 0v4c-14-6-34-6-48 0z" fill="#e6b422"/><path d="M48 32c0-8 4-8 4-2 0 4-3 4-2 7" stroke="#e6b422" stroke-width="3" fill="none"/>`;
  if (x.has('furhat')) s += `<path d="M24 34c0-24 52-24 52 0z" fill="#c2183a"/><path d="M20 34c0-8 60-8 60 0v8c-10-6-50-6-60 0z" fill="#8a6a46"/><circle cx="50" cy="12" r="4" fill="#e6b422"/>`;
  if (x.has('flower')) s += `<g transform="translate(68 28)"><circle r="4" cx="-4" fill="#ff8fb1"/><circle r="4" cx="4" fill="#ff8fb1"/><circle r="4" cy="-4" fill="#ff8fb1"/><circle r="4" cy="4" fill="#ff8fb1"/><circle r="3" fill="#ffd25e"/></g>`;
  if (x.has('veil')) s += `<path d="M30 30c8-8 32-8 40 0" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/>`;
  // eyes
  const E = {
    dot: `<circle cx="41" cy="46" r="2.8" fill="#1d1612"/><circle cx="59" cy="46" r="2.8" fill="#1d1612"/>`,
    big: `<circle cx="41" cy="46" r="4.6" fill="#fff"/><circle cx="59" cy="46" r="4.6" fill="#fff"/><circle cx="42" cy="47" r="2.8" fill="#1d1612"/><circle cx="60" cy="47" r="2.8" fill="#1d1612"/>`,
    happy: `<path d="M37 47q4-5 8 0M55 47q4-5 8 0" stroke="#1d1612" stroke-width="2.6" fill="none" stroke-linecap="round"/>`,
    sleepy: `<path d="M37 46h8M55 46h8" stroke="#1d1612" stroke-width="2.6" stroke-linecap="round"/><circle cx="41" cy="47.5" r="1.8" fill="#1d1612"/><circle cx="59" cy="47.5" r="1.8" fill="#1d1612"/>`,
    sad: `<path d="M37 45q4 4 8 0M55 45q4 4 8 0" stroke="#1d1612" stroke-width="2.6" fill="none" stroke-linecap="round"/>`,
    liner: `<path d="M35 45q6-5 12 0l3-2M65 45q-6-5-12 0l-3-2" stroke="#1d1612" stroke-width="2" fill="none"/><circle cx="41" cy="46" r="2.6" fill="#1d1612"/><circle cx="59" cy="46" r="2.6" fill="#1d1612"/>`,
    glasses: `<circle cx="41" cy="46" r="6.5" fill="rgba(255,255,255,.25)" stroke="#1d1612" stroke-width="2"/><circle cx="59" cy="46" r="6.5" fill="rgba(255,255,255,.25)" stroke="#1d1612" stroke-width="2"/><path d="M47.5 46h5" stroke="#1d1612" stroke-width="2"/><circle cx="41" cy="46" r="2.2" fill="#1d1612"/><circle cx="59" cy="46" r="2.2" fill="#1d1612"/>`,
    shades: `<path d="M33 42h15l-1 7c-1 3-11 3-13 0zM52 42h15l-1 7c-1 3-11 3-13 0z" fill="#121010"/><path d="M48 43h4" stroke="#121010" stroke-width="2"/><path d="M36 44h4" stroke="#fff" stroke-width="1.4" opacity=".6"/>`,
    visor: `<rect x="31" y="40" width="38" height="11" rx="5.5" fill="#101418"/><rect x="35" y="43" width="30" height="5" rx="2.5" fill="#4ff0ff"/>`,
    glow: `<circle cx="41" cy="46" r="3" fill="#ff3b3b"/><circle cx="59" cy="46" r="3" fill="#ff3b3b"/><circle cx="41" cy="46" r="6" fill="#ff3b3b" opacity=".25"/><circle cx="59" cy="46" r="6" fill="#ff3b3b" opacity=".25"/>`,
    wink: `<circle cx="41" cy="46" r="2.8" fill="#1d1612"/><path d="M55 47q4-4 8 0" stroke="#1d1612" stroke-width="2.6" fill="none" stroke-linecap="round"/>`,
    monocle: `<circle cx="41" cy="46" r="2.8" fill="#1d1612"/><circle cx="59" cy="46" r="6.5" fill="rgba(255,255,255,.3)" stroke="#c7a23c" stroke-width="2"/><circle cx="59" cy="46" r="2.4" fill="#1d1612"/><path d="M65 48c2 8 0 16-4 22" stroke="#c7a23c" stroke-width="1" fill="none"/>`,
    patch: `<circle cx="41" cy="46" r="2.8" fill="#1d1612"/><ellipse cx="59" cy="46" rx="6" ry="5" fill="#121010"/><path d="M28 36l44 6" stroke="#121010" stroke-width="2"/>`,
  };
  s += `<g class="ey">${E[eyes] ?? E.dot}</g>`;
  const B = { flat: 'M36 39q5-3 10 0M54 39q5-3 10 0', up: 'M36 37q5-4 10-1M54 36q5-3 10 1', angry: 'M35 37l11 4M65 37l-11 4', worry: 'M36 40l10-4M64 40l-10-4' };
  if (!['visor', 'glow'].includes(eyes) && style !== 'helmet') s += `<path d="${B[brow]}" stroke="${x.has('greybrow') ? '#ddd' : hd}" stroke-width="${x.has('bushybrow') ? 3.6 : 2.2}" fill="none" stroke-linecap="round" opacity=".9"/>`;
  if (x.has('mustache')) s += `<path d="M40 56c4-4 8-4 10-1 2-3 6-3 10 1-4 1-7 2-10 0-3 2-6 1-10 0z" fill="${hair}"/>`;
  if (x.has('walrus')) s += `<path d="M34 60c2-8 10-8 16-4 6-4 14-4 16 4 2 6-2 10-4 8-2-4-6-5-12-3-6-2-10-1-12 3-2 2-6-2-4-8z" fill="${x.has('greystache') ? '#e9e4dc' : hair}"/>`;
  if (x.has('fumanchu')) s += `<path d="M42 56c-4 2-6 10-6 20M58 56c4 2 6 10 6 20M42 56q8-3 16 0" stroke="${hair}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
  const Mo = {
    smile: `<path d="M43 57q7 6 14 0" stroke="#5b2b20" stroke-width="2.6" fill="none" stroke-linecap="round"/>`,
    grin: `<path d="M41 55h18q-1 9-9 9t-9-9z" fill="#fff" stroke="#5b2b20" stroke-width="2" stroke-linejoin="round"/>`,
    flat: `<path d="M44 59h12" stroke="#5b2b20" stroke-width="2.6" stroke-linecap="round"/>`,
    smirk: `<path d="M44 59q8 2 13-3" stroke="#5b2b20" stroke-width="2.6" fill="none" stroke-linecap="round"/>`,
    o: `<ellipse cx="50" cy="59" rx="3.5" ry="4.2" fill="#5b2b20"/>`,
    frown: `<path d="M44 61q6-5 12 0" stroke="#5b2b20" stroke-width="2.6" fill="none" stroke-linecap="round"/>`,
    wobble: `<path d="M43 60q2-2 4 0t3 0 3 0 4 0" stroke="#5b2b20" stroke-width="2.4" fill="none" stroke-linecap="round"/>`,
    robot: `<rect x="40" y="56" width="20" height="6" rx="2" fill="#101418"/><path d="M45 56v6M50 56v6M55 56v6" stroke="#4ff0ff" stroke-width="1.5"/>`,
    none: '',
  };
  s += `<g class="mo">${Mo[mouth] ?? Mo.smile}</g>`;
  if (x.has('pipe')) s += `<path d="M56 60h10v6c0 3-6 3-6 0" fill="#6b3d1f" stroke="#3a2010" stroke-width="1.2"/>`;
  if (x.has('cigar')) s += `<rect x="54" y="58" width="18" height="4.5" rx="2" fill="#7a4a24" transform="rotate(12 54 60)"/><circle cx="72" cy="64" r="1.8" fill="#ff7a2a"/><path d="M74 60q3-6 0-10" stroke="#bbb" stroke-width="1.4" fill="none" opacity=".7" class="smoke"/>`;
  if (x.has('earring')) s += `<circle cx="27" cy="55" r="2.4" fill="#ffd25e"/><circle cx="73" cy="55" r="2.4" fill="#ffd25e"/>`;
  if (x.has('scar')) s += `<path d="M62 36l6 14" stroke="#a33" stroke-width="1.6"/>`;
  if (x.has('headset')) s += `<path d="M26 46c0-24 48-24 48 0" stroke="#222" stroke-width="4" fill="none"/><rect x="22" y="42" width="8" height="12" rx="3" fill="#222"/><rect x="70" y="42" width="8" height="12" rx="3" fill="#222"/><path d="M26 54c0 8 6 10 14 9" stroke="#222" stroke-width="2.5" fill="none"/>`;
  if (M0.sweat) s += `<path class="sweat" d="M74 30c3 5 4 8 2 10s-6 0-5-3 2-4 3-7z" fill="#7fd0ff" stroke="#3a9ad9" stroke-width=".8"/>`;
  if (M0.tear) s += `<path class="sweat" d="M38 52c2 4 3 6 1.5 7.5S35 60 36 57.5z" fill="#7fd0ff"/>`;
  if (M0.vein) s += `<path d="M66 26l4 2-2 4 4 2M70 22l3 3" stroke="#e2392f" stroke-width="2" fill="none" stroke-linecap="round"/>`;
  return s + '</g></svg>';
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
