// App shell: router, home dashboard, boot.
import { $, $$, esc, store, avatar, applySettings, fmtDate, loadArt, charCard, settings } from './util.js';
import { P, renderLevel, level, title, xpFor, streakNow, ACH } from './progress.js';

// site accent colour (picked on the profile page); applied as soon as this module runs
export const ACCENTS = [
  { id: 'orange', name: 'Orange', hex: '#ff5b35', rgb: '255 91 53' },
  { id: 'red', name: 'Red', hex: '#e5484d', rgb: '229 72 77' },
  { id: 'rose', name: 'Rose', hex: '#e0577f', rgb: '224 87 127' },
  { id: 'green', name: 'Green', hex: '#4c9a52', rgb: '76 154 82' },
  { id: 'teal', name: 'Teal', hex: '#139a8c', rgb: '19 154 140' },
  { id: 'blue', name: 'Blue', hex: '#3d7fe0', rgb: '61 127 224' },
];
export function applyAccent(id = settings.accent) {
  const a = ACCENTS.find(x => x.id === id) || ACCENTS[0], r = document.documentElement.style;
  r.setProperty('--acc', a.hex); r.setProperty('--acc-rgb', a.rgb);
}
applyAccent(); applySettings();

export const app = { game: store.get('game', null), reviewId: null, route };

const ROUTES = {
  home: async el => mountHome(el),
  play: async el => (await import('./play.js')).mountSetup(el),
  game: async el => (await import('./play.js')).mountGame(el),
  puzzles: async el => (await import('./puzzles.js')).mount(el),
  review: async el => (await import('./review.js')).mount(el),
  analysis: async el => (await import('./analysis.js')).mount(el),
  online: async el => (await import('./online.js')).mount(el),
  watch: async el => (await import('./watch.js')).mount(el),
  profile: async el => (await import('./profile.js')).mount(el),
  u: async (el, arg) => (await import('./profile.js')).mountCard(el, arg),
};
let cleanup = null, current = null;
async function route() {
  const [name, ...rest] = (location.hash.slice(1) || 'home').split('/'), arg = rest.join('/');
  const r = ROUTES[name] ? name : 'home';
  if (cleanup) { try { cleanup(); } catch { } cleanup = null; }
  if (current === 'game' || r !== 'game') { try { (await import('./play.js')).cleanupGame(); } catch { } }
  current = r;
  $$('#nav a').forEach(a => a.classList.toggle('on', a.dataset.r === r || (r === 'game' && a.dataset.r === 'play') || (r === 'u' && a.dataset.r === 'profile')));
  const el = $('#view'); el.innerHTML = '';
  window.scrollTo(0, 0);
  try { const c = await ROUTES[r](el, arg); if (typeof c === 'function') cleanup = c; }
  catch (e) { console.error(e); el.innerHTML = `<div class="note err"><b>Something went wrong loading this page.</b> ${esc(e.message)}</div>`; }
}
export function setCleanup(fn) { cleanup = fn; }

// ---------- home ----------
async function mountHome(el) {
  const { BOTS } = await import('./bots.js');
  const legends = BOTS.filter(b => b.tier === 'Legends');
  const cast = ['caesar', 'cleopatra', 'bismarck', 'napoleon', 'genghis'].map(id => BOTS.find(b => b.id === id));
  const lvl = level(), a = xpFor(lvl), b = xpFor(lvl + 1);
  const wins = P.games.filter(g => g.out === 'win').length;
  const next = BOTS.find(x => !P.botWins[x.id] && x.tier !== 'Boss') || BOTS[0];
  const last = P.games[0];
  const moods = ['smug', 'happy', 'neutral', 'smug', 'angry'];
  el.innerHTML = `
  <section class="hero">
    <div>
      <h1>Beat history’s biggest egos.</h1>
      <div class="row"><a class="btn pri big" href="#play">Play a character</a><a class="btn big" href="#puzzles">Puzzles</a></div>
      <div class="stats">
        <div class="stat"><b>${lvl}</b><span>${esc(title(lvl))}</span><div class="xpbar"><i style="width:${Math.round((P.xp - a) / (b - a) * 100)}%"></i></div></div>
        <div class="stat"><b>${streakNow()}</b><span>Day streak</span></div>
        <div class="stat"><b>${Math.round(P.puzzle.rating)}${(P.puzzle.rd ?? 0) > 110 ? "?" : ""}</b><span>Puzzle rating</span></div>
        <div class="stat"><b>${Object.keys(P.botWins).length}<span style="font-size:18px;color:var(--dim)">/${BOTS.length}</span></b><span>Beaten</span></div>
      </div>
    </div>
    <div class="lineup">
      <div class="glow"></div><div class="floor"></div>
      <div class="cast">${cast.map((c, i) => `<a href="#play" data-bot="${c.id}" title="${esc(c.name)} · ${c.rating}" class="char idle" style="width:${i === 2 ? 34 : 23}%;height:auto;z-index:${i === 2 ? 3 : 1}">${avatar(c.av, 240, moods[i], true)}</a>`).join('')}</div>
    </div>
  </section>
  <section class="sec">
    <div class="tiles">
      <a class="tile" href="#play" data-bot="${next.id}"><span class="k">Next on your ladder</span><div class="row" style="flex-wrap:nowrap">${avatar(next.av, 64, 'smug')}<div><b>${esc(next.name)}</b><div class="mut small">${next.rating}</div></div></div></a>
      <a class="tile" href="#puzzles" data-mode="daily"><span class="k">Daily puzzle</span><b>${P.puzzle.daily === new Date().toDateString() ? 'Solved. Back tomorrow.' : 'Today’s tactic'}</b><div class="mini" id="dailymini"></div></a>
      ${last ? `<button class="tile" id="lastrev" style="text-align:left;font:inherit;cursor:pointer;border:0"><span class="k">Last game</span><b>${esc(last.white)} vs ${esc(last.black)}</b><div class="mut small">${esc(last.result.replace('1/2-1/2', '½–½'))} · ${fmtDate(last.ts)}</div><span class="btn sm pri" style="justify-self:start">Open review</span></button>` :
      `<a class="tile" href="#review"><span class="k">Game review</span><b>Review any game</b></a>`}
    </div>
  </section>
  <section class="sec">
    <div class="hd"><h2>History’s greats</h2><a href="#play" class="btn sm">All ${BOTS.length} characters</a></div>
    <div class="bots">${legends.map(c => charCard(c, { won: !!P.botWins[c.id], tag: 'a', attrs: `href="#play" data-bot="${c.id}"` })).join('')}</div>
  </section>
  ${P.games.length ? `<section class="sec"><div class="hd"><h2>Recent games</h2><a href="#profile" class="btn sm">All games</a></div><div class="glist" id="recent"></div></section>` : ''}`;
  $$('[data-bot]', el).forEach(a => a.addEventListener('click', () => { const p = store.get('playPrefs', {}); p.bot = a.dataset.bot; store.set('playPrefs', p); }));
  $$('[data-mode]', el).forEach(a => a.addEventListener('click', () => { app.puzzleMode = a.dataset.mode; }));
  const lr = $('#lastrev', el); if (lr) lr.onclick = () => { app.reviewId = last.id; location.hash = 'review'; };
  const rec = $('#recent', el); if (rec) { const { gameRows } = await import('./profile.js'); gameRows(rec, P.games.slice(0, 5)); }
  try { const { dailyPuzzle, miniBoard } = await import('./puzzles.js'); const d = await dailyPuzzle(); if (d) miniBoard($('#dailymini', el), d.fen); } catch { }
}

// ---------- boot ----------
async function start(data) {
  if (data && data.game) app.game = data.game;
  applySettings(); renderLevel();
  try { const { BOTS } = await import('./bots.js'); await loadArt(BOTS.map(b => b.id)); } catch { }
  window.addEventListener('hashchange', route);
  route();
}
window.claude?.hot?.snapshot?.(() => ({ game: app.game }));
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
