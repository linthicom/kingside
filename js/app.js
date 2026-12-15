// App shell: router, home dashboard, boot.
import { $, $$, esc, store, avatar, applySettings, fmtDate } from './util.js';
import { P, renderLevel, level, title, xpFor, streakNow, ACH } from './progress.js';

export const app = { game: store.get('game', null), reviewId: null, route };

const ROUTES = {
  home: async el => mountHome(el),
  play: async el => (await import('./play.js')).mountSetup(el),
  game: async el => (await import('./play.js')).mountGame(el),
  puzzles: async el => (await import('./puzzles.js')).mount(el),
  review: async el => (await import('./review.js')).mount(el),
  analysis: async el => (await import('./analysis.js')).mount(el),
  online: async el => (await import('./online.js')).mount(el),
  profile: async el => (await import('./profile.js')).mount(el),
};
let cleanup = null, current = null;
async function route() {
  const name = (location.hash.slice(1) || 'home');
  const r = ROUTES[name] ? name : 'home';
  if (cleanup) { try { cleanup(); } catch { } cleanup = null; }
  if (current === 'game' || r !== 'game') { try { (await import('./play.js')).cleanupGame(); } catch { } }
  current = r;
  $$('#nav a').forEach(a => a.classList.toggle('on', a.dataset.r === r || (r === 'game' && a.dataset.r === 'play')));
  const el = $('#view'); el.innerHTML = '';
  window.scrollTo(0, 0);
  try { const c = await ROUTES[r](el); if (typeof c === 'function') cleanup = c; }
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
      <h1>Play history’s greatest egos. Learn from every move.</h1>
      <p class="lead">Free chess with animated characters — from Grandma Mabel to Otto von Bismarck — who gloat when they’re winning and make excuses when they’re not. Every game gets a full review from Stockfish 18 running on your own computer.</p>
      <div class="row"><a class="btn pri big" href="#play">Play a character</a><a class="btn big" href="#puzzles">Solve puzzles</a></div>
      <div class="stats">
        <div class="stat"><b>${lvl}</b><span>Level · ${esc(title(lvl))}</span><div class="xpbar" style="margin-top:6px"><i style="width:${Math.round((P.xp - a) / (b - a) * 100)}%"></i></div></div>
        <div class="stat"><b>${streakNow()}</b><span>Day streak</span></div>
        <div class="stat"><b>${Math.round(P.puzzle.rating)}</b><span>Puzzle rating</span></div>
        <div class="stat"><b>${Object.keys(P.botWins).length}/${BOTS.length}</b><span>Characters beaten</span></div>
      </div>
    </div>
    <div class="lineup">
      <div class="glow"></div><div class="floor"></div>
      <span class="tag">History’s greats</span>
      <div class="cast">${cast.map((c, i) => `<a href="#play" data-bot="${c.id}" title="${esc(c.name)} · ${c.rating}" class="char idle" style="width:${i === 2 ? 30 : 21}%;height:auto;z-index:${i === 2 ? 3 : 1}">${avatar(c.av, 200, moods[i], true)}</a>`).join('')}</div>
    </div>
  </section>
  <section class="sec">
    <div class="hd"><h2>Today</h2></div>
    <div class="tiles">
      <a class="tile" href="#play" data-bot="${next.id}"><div class="row">${avatar(next.av, 56, 'smug')}<div><b>Next on your ladder</b><div class="mut small">${esc(next.name)} · ${next.rating}</div></div></div><p class="small mut" style="margin:0">${esc(next.bio)}</p></a>
      <a class="tile" href="#puzzles" data-mode="daily"><div><b>Daily puzzle</b><div class="mut small">${P.puzzle.daily === new Date().toDateString() ? 'Solved today — come back tomorrow' : 'A fresh tactic every day'}</div></div><div class="mini" id="dailymini"></div></a>
      ${last ? `<button class="tile" id="lastrev" style="text-align:left;font:inherit;cursor:pointer"><div><b>Review your last game</b><div class="mut small">${esc(last.white)} vs ${esc(last.black)} · ${esc(last.result.replace('1/2-1/2', '½–½'))} · ${fmtDate(last.ts)}</div></div><p class="small mut" style="margin:0">See every move rated from Brilliant to Megablunder, your accuracy, and what you should have played.</p><span class="btn sm pri" style="justify-self:start">Open review</span></button>` :
      `<a class="tile" href="#review"><div><b>Review any game</b><div class="mut small">Paste a PGN, or play a character first</div></div><p class="small mut" style="margin:0">Every move rated from Brilliant to Megablunder, with accuracy and the move you should have played.</p></a>`}
    </div>
  </section>
  <section class="sec">
    <div class="hd"><h2>History’s greats</h2><a href="#play" class="btn sm">See all ${BOTS.length} characters</a></div>
    <div class="bots">${legends.map(c => `<a class="bot" href="#play" data-bot="${c.id}" style="text-decoration:none;color:inherit">${P.botWins[c.id] ? '<span class="won">✓</span>' : ''}${avatar(c.av, 72)}<b>${esc(c.name)}</b><span class="rt">${c.rating}</span></a>`).join('')}</div>
  </section>
  ${P.games.length ? `<section class="sec"><div class="hd"><h2>Recent games</h2><a href="#profile" class="btn sm">All games</a></div><div class="glist" id="recent"></div></section>` : ''}`;
  $$('[data-bot]', el).forEach(a => a.addEventListener('click', () => { const p = store.get('playPrefs', {}); p.bot = a.dataset.bot; store.set('playPrefs', p); }));
  const lr = $('#lastrev', el); if (lr) lr.onclick = () => { app.reviewId = last.id; location.hash = 'review'; };
  const rec = $('#recent', el); if (rec) { const { gameRows } = await import('./profile.js'); gameRows(rec, P.games.slice(0, 5)); }
  try { const { dailyPuzzle, miniBoard } = await import('./puzzles.js'); const d = await dailyPuzzle(); if (d) miniBoard($('#dailymini', el), d.fen); } catch { }
}

// ---------- boot ----------
function start(data) {
  if (data && data.game) app.game = data.game;
  applySettings(); renderLevel();
  window.addEventListener('hashchange', route);
  route();
}
window.claude?.hot?.snapshot?.(() => ({ game: app.game }));
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
