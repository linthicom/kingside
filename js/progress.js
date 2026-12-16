// Gamification: XP, levels, daily streak, achievements, history. Everything lives in this browser.
import { store, today, dayNumber, toast, esc, avatar, ART } from './util.js';

const DEF = { xp: 0, streak: { last: null, count: 0, best: 0 }, ach: {}, botWins: {}, games: [], puzzle: { rating: 1000, rd: 350, vol: 0.06, nb: 0, solved: 0, seen: [], streak: 0, bestStreak: 0, rushBest: 0, daily: null, won: [], hist: [], th: {} }, reviews: 0, mistakes: [] };
export const P = Object.assign(structuredClone(DEF), store.get('progress', {}));
for (const k of Object.keys(DEF)) if (P[k] == null) P[k] = structuredClone(DEF[k]);
{ // puzzle rating is Glicko-2 (rating, deviation, volatility); older saves only had an Elo number
  const old = P.puzzle || {}, n = Array.isArray(old.hist) ? old.hist.length : 0;
  P.puzzle = Object.assign(structuredClone(DEF.puzzle), old);
  const pz = P.puzzle;
  if (!Number.isFinite(old.rating)) Object.assign(pz, { rating: 1000, rd: 350, nb: 0 });
  else {
    if (!Number.isFinite(old.rd)) pz.rd = Math.max(80, 350 - 12 * n);
    if (!Number.isFinite(old.nb)) pz.nb = n;
  }
  if (!Number.isFinite(old.vol)) pz.vol = 0.06;
}
export const saveHooks = []; // account.js pushes changes to the cloud save
export const save = () => { store.set('progress', P); renderLevel(); for (const f of saveHooks) f(); };

export const TITLES = [[1, 'Pawn'], [3, 'Knight'], [6, 'Bishop'], [10, 'Rook'], [15, 'Queen'], [21, 'King'], [30, 'Grandmaster']];
export const xpFor = lvl => 60 * (lvl - 1) * lvl; // total xp to reach level
export function level(xp = P.xp) { let l = 1; while (xp >= xpFor(l + 1)) l++; return l; }
export function title(l = level()) { let t = 'Pawn'; for (const [n, s] of TITLES) if (l >= n) t = s; return t; }

export function addXP(n, why) {
  const before = level(); P.xp += n; touchStreak(); save();
  toast(`<span class="x">+${n} XP</span> ${esc(why)}`);
  const after = level(); if (after > before) setTimeout(() => toast(`<span class="x">Level ${after}</span> You’re now a <b>${title(after)}</b>!`, 4500), 400);
}
export function touchStreak() {
  const t = today(); const s = P.streak; if (s.last === t) return;
  s.count = s.last && dayNumber(t) - dayNumber(s.last) === 1 ? s.count + 1 : 1; s.last = t; s.best = Math.max(s.best, s.count);
  if (s.count >= 3) unlock('daily3'); if (s.count >= 7) unlock('daily7');
}
export function streakNow() { const s = P.streak; if (!s.last) return 0; return dayNumber() - dayNumber(s.last) <= 1 ? s.count : 0; }

export const ACH = [
  { id: 'first_game', n: 'First moves', d: 'Finish your first game', i: '1' },
  { id: 'first_win', n: 'Taste of victory', d: 'Win a game against a character', i: 'W' },
  { id: 'beat5', n: 'Rising star', d: 'Beat 5 different characters', i: '5' },
  { id: 'giant', n: 'Giant slayer', d: 'Beat a character rated 2000 or more', i: 'G' },
  { id: 'beatall', n: 'Champion', d: 'Beat every character, Titan included', i: 'C' },
  { id: 'brilliant', n: 'Brilliant!', d: 'Play a brilliant move (found in review)', i: '!!' },
  { id: 'acc90', n: 'Laser focus', d: 'Score 90%+ accuracy in a reviewed game', i: '90' },
  { id: 'clean', n: 'Clean sheet', d: 'Win a reviewed game with no mistakes or blunders', i: '✓' },
  { id: 'comeback', n: 'Comeback kid', d: 'Win a game after being clearly lost', i: '↺' },
  { id: 'reviewer', n: 'Student of the game', d: 'Review 5 games', i: 'R' },
  { id: 'pz10', n: 'Puzzler', d: 'Solve 10 puzzles', i: '10' },
  { id: 'pz100', n: 'Tactician', d: 'Solve 100 puzzles', i: '100' },
  { id: 'pzstreak', n: 'On fire', d: 'Solve 5 puzzles in a row', i: '5×' },
  { id: 'rush15', n: 'Rush hour', d: 'Score 15+ in Puzzle Rush', i: '15' },
  { id: 'daily3', n: 'Habit forming', d: 'Play 3 days in a row', i: '3d' },
  { id: 'daily7', n: 'Week warrior', d: 'Play 7 days in a row', i: '7d' },
  { id: 'knightmate', n: 'Horse play', d: 'Deliver checkmate with a knight', i: 'N#' },
  { id: 'promo', n: 'Glow up', d: 'Promote a pawn', i: '=Q' },
  { id: 'online', n: 'Out in the world', d: 'Finish a game against a real person on Lichess', i: '@' },
];
export function unlock(id) {
  if (P.ach[id]) return; const a = ACH.find(x => x.id === id); if (!a) return;
  P.ach[id] = Date.now(); store.set('progress', P);
  setTimeout(() => toast(`<span class="x">${esc(a.i)}</span> Achievement: <b>${esc(a.n)}</b>`, 4500), 700);
  P.xp += 50;
}

export function recordGame(g) {
  // g: {id, ts, pgn, white, black, result, mode, botId, userColor, reason, opening}
  P.games.unshift(g); if (P.games.length > 200) P.games.length = 200;
  unlock('first_game'); save();
}
export function updateGame(id, patch) { const g = P.games.find(x => x.id === id); if (g) { Object.assign(g, patch); save(); } return g; }

// Profile picture: a character's portrait ({t:'char', id}) or a small photo kept on this device ({t:'img', src}).
// Photos are re-drawn through a canvas into a 128px JPEG before they're saved, so only plain pixels are ever stored.
export const PIC_RE = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
export const CHAR_RE = /^[a-z]{2,20}$/;
export function picHtml(pic, size = 40) {
  if (pic?.t === 'img' && PIC_RE.test(pic.src || '')) return `<img class="av upic" src="${pic.src}" width="${size}" height="${size}" alt="">`;
  if (pic?.t === 'char' && CHAR_RE.test(pic.id || '') && ART.has(pic.id)) return avatar({ id: pic.id, bg: '#2f3134' }, size, 'happy');
  return '';
}
export const myPic = (size = 40) => picHtml(P.profile?.pic, size);
export function renderLevel() {
  const el = document.getElementById('lvl'); if (!el) return;
  const l = level(), a = xpFor(l), b = xpFor(l + 1), pct = Math.round((P.xp - a) / (b - a) * 100), st = streakNow();
  el.innerHTML = `<span>${title(l)}${st ? ` · <span class="fire">${st}-day streak</span>` : ''}</span><span class="ring" style="--p:${pct}"><b>${l}</b></span>`;
  el.title = `Level ${l} · ${P.xp - a}/${b - a} XP to next level`;
}

// ---------- profile identity and friends (used by profile.js) ----------
// P.profile = {name, code, lichess, since}; P.friends = [{code, name, alias, added, updated, card}]
const CODE_ABC = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // no 0/O, 1/I/L
export const CODE_RE = /^KS-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{2}$/;
function newCode() {
  const r = new Uint32Array(6); crypto.getRandomValues(r);
  const s = [...r].map(n => CODE_ABC[n % CODE_ABC.length]).join('');
  return `KS-${s.slice(0, 4)}-${s.slice(4)}`;
}
/** the profile code is made once and kept; also run after restoring a backup */
export function ensureProfile() {
  P.profile = Object.assign({ name: '', code: '', lichess: '', since: Date.now() }, P.profile);
  if (!Array.isArray(P.friends)) P.friends = [];
  if (!CODE_RE.test(P.profile.code)) { P.profile.code = newCode(); store.set('progress', P); }
}
ensureProfile();
