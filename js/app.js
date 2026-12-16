// App shell: router, home dashboard, boot.
import { $, $$, esc, store, avatar, applySettings, fmtDate, loadArt, charCard, settings, ART, dayNumber } from './util.js';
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
  const a = ACCENTS.find(x => x.id === id) || ACCENTS[3], r = document.documentElement.style;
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
  events: async (el, arg) => (await import('./events.js')).mount(el, arg),
  new: async el => (await import('./news.js')).mount(el),
  profile: async el => (await import('./profile.js')).mount(el),
  u: async (el, arg) => (await import('./profile.js')).mountCard(el, arg),
  player: async (el, arg) => (await import('./player.js')).mount(el, arg),
  friend: async (el, arg) => (await import('./friend.js')).mount(el, arg),
  signin: async (el, arg, q) => (await import('./account.js')).mountSignin(el, arg, q),
  welcome: async el => (await import('./account.js')).mountWelcome(el),
};
let cleanup = null, current = null, enterTimer = 0;
// the bar under the current nav item slides to the next one
function moveNavMark() {
  const nav = $('#nav'); if (!nav) return;
  let mark = $('.nav-mark', nav); if (!mark) { mark = document.createElement('i'); mark.className = 'nav-mark'; mark.setAttribute('aria-hidden', 'true'); nav.append(mark); }
  const on = $('a.on', nav);
  if (!on) { mark.style.opacity = '0'; return; }
  mark.style.opacity = '1';
  mark.style.transform = `translateX(${on.offsetLeft + 14}px)`; mark.style.width = `${on.offsetWidth - 28}px`;
  if (nav.scrollWidth > nav.clientWidth) on.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
}
addEventListener('resize', () => moveNavMark());
document.fonts?.ready.then(() => moveNavMark());
async function route() {
  const [h, q = ''] = (location.hash.slice(1) || 'home').split('?');
  const [name, ...rest] = h.split('/'), arg = rest.join('/');
  const r = ROUTES[name] ? name : 'home';
  if (cleanup) { try { cleanup(); } catch { } cleanup = null; }
  if (current === 'game' || r !== 'game') { try { (await import('./play.js')).cleanupGame(); } catch { } }
  const from = current; current = r;
  const navOf = x => x === 'game' || x === 'friend' ? 'play' : x === 'u' || x === 'player' || x === 'welcome' ? 'profile' : x;
  const links = $$('#nav a'), order = n => links.findIndex(a => a.dataset.r === navOf(n));
  const el = $('#view');
  const swap = () => {
    links.forEach(a => a.classList.toggle('on', a.dataset.r === navOf(r)));
    moveNavMark();
    el.innerHTML = '';
    window.scrollTo(0, 0);
    el.classList.remove('entering'); void el.offsetWidth; el.classList.add('entering');
    clearTimeout(enterTimer); enterTimer = setTimeout(() => el.classList.remove('entering'), 900);
    return (async () => {
      try { const c = await ROUTES[r](el, arg, q); if (typeof c === 'function') cleanup = c; }
      catch (e) { console.error(e); el.innerHTML = `<div class="note err"><b>Something went wrong loading this page.</b> ${esc(e.message)}</div>`; }
    })();
  };
  // a soft slide between pages, towards the side of the nav you're heading; skipped on first load,
  // when the system asks for less motion, and where the browser can't do it
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (from && document.startViewTransition && !calm) {
    const a = order(from), b = order(r);
    document.documentElement.dataset.dir = a < 0 || b < 0 || a === b ? 'up' : b > a ? 'fwd' : 'back';
    let done;
    // the old page stays on screen only until the new one has drawn something (or 160 ms)
    const vt = document.startViewTransition(() => { done = swap(); return Promise.race([done, new Promise(res => setTimeout(res, 160))]); });
    try { await vt.updateCallbackDone; } catch { }
    await done;
  } else await swap();
}
export function setCleanup(fn) { cleanup = fn; }

// ---------- home ----------
async function mountHome(el) {
  const { BOTS } = await import('./bots.js');
  // the hero carousel: every character with a painted portrait, weakest to strongest
  const cast = BOTS.filter(b => ART.has(b.id) && b.id !== 'engine');
  const lvl = level(), a = xpFor(lvl), b = xpFor(lvl + 1);
  const wins = P.games.filter(g => g.out === 'win').length;
  const next = BOTS.find(x => !P.botWins[x.id] && x.id !== 'engine') || BOTS[0];
  const last = P.games[0];
  const moods = ['smug', 'happy', 'neutral', 'smug', 'angry'];
  const cod = cast[dayNumber() % cast.length]; // character of the day
  const { NEWS, unseenNews } = await import('./news.js');
  el.innerHTML = `
  <section class="hero">
    <div>
      <a class="newpill" href="#new">${unseenNews() ? '<b>New</b>' : '<span>Latest</span>'}${esc(NEWS[0].title)} <span aria-hidden="true">→</span></a>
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
      <div class="floor"></div>
      <div class="cap" id="cap" aria-live="polite"></div>
      <div class="cast" id="cast" aria-label="Characters: drag or swipe to browse"><div class="track">${[...cast, ...cast].map((c, i) => `<a href="#play" data-bot="${c.id}" title="${esc(c.name)} · ${c.rating}" class="char idle" draggable="false"${i >= cast.length ? ' aria-hidden="true" tabindex="-1"' : ''}>${avatar(c.av, 240, moods[i % moods.length], true)}</a>`).join('')}</div>
    </div>
  </section>
  <section class="sec">
    <div class="tiles">
      <a class="tile" href="#play" data-bot="${next.id}"><span class="k">Next on your ladder</span><div class="row" style="flex-wrap:nowrap">${avatar(next.av, 64, 'smug')}<div><b>${esc(next.name)}</b><div class="mut small">${next.rating}</div></div></div></a>
      <a class="tile cod" href="#play" data-bot="${cod.id}"><span class="k">Character of the day</span><div class="row" style="flex-wrap:nowrap;align-items:flex-start">${avatar(cod.av, 64, 'smug')}<div><b>${esc(cod.name)}</b><div class="mut small">${cod.rating}${cod.plays ? ' · ' + esc(cod.plays.split(' · ')[0]) : ''}</div></div></div><p class="mut small" style="margin:0">${esc(cod.bio)}</p></a>
      <a class="tile" href="#puzzles" data-mode="daily"><span class="k">Daily puzzle</span><b>${P.puzzle.daily === new Date().toDateString() ? 'Solved. Back tomorrow.' : 'Today’s tactic'}</b><div class="mini" id="dailymini"></div></a>
      ${last ? `<button class="tile" id="lastrev" style="text-align:left;font:inherit;cursor:pointer;border:0"><span class="k">Last game</span><b>${esc(last.white)} vs ${esc(last.black)}</b><div class="mut small">${esc(last.result.replace('1/2-1/2', '½–½'))} · ${fmtDate(last.ts)}</div><span class="btn sm pri" style="justify-self:start">Open review</span></button>` :
      `<a class="tile" href="#review"><span class="k">Game review</span><b>Review any game</b></a>`}
    </div>
  </section>
  <section class="sec" id="home-ev" hidden>
    <div class="hd"><h2>Live tournaments</h2><a href="#events" class="btn sm">All events</a></div>
    <div class="ev-grid" id="home-ev-list"></div>
  </section>
  <section class="sec">
    <div class="hd"><h2>Characters</h2><a href="#play" class="btn sm">All ${BOTS.length} characters</a></div>
    <div class="bots">${cast.map(c => charCard(c, { won: !!P.botWins[c.id], tag: 'a', attrs: `href="#play" data-bot="${c.id}"` })).join('')}</div>
  </section>
  ${P.games.length ? `<section class="sec"><div class="hd"><h2>Recent games</h2><a href="#profile" class="btn sm">All games</a></div><div class="glist" id="recent"></div></section>` : ''}`;
  $$('[data-bot]', el).forEach(a => a.addEventListener('click', () => { const p = store.get('playPrefs', {}); p.bot = a.dataset.bot; store.set('playPrefs', p); app.openPick = true; }));
  $$('[data-mode]', el).forEach(a => a.addEventListener('click', () => { app.puzzleMode = a.dataset.mode; }));
  carousel($('#cast', el), Math.max(0, cast.findIndex(c => c.id === 'bismarck')), i => {
    const c = cast[i % cast.length], cap = $('#cap', el);
    if (cap) cap.innerHTML = `<b>${esc(c.name)}</b><span>${c.rating}${c.plays ? ' · ' + esc(c.plays.split(' · ')[0]) : ''}</span>`;
  });
  const lr = $('#lastrev', el); if (lr) lr.onclick = () => { app.reviewId = last.id; location.hash = 'review'; };
  const rec = $('#recent', el); if (rec) { const { gameRows } = await import('./profile.js'); gameRows(rec, P.games.slice(0, 5)); }
  // live over-the-board events (quietly left out if Lichess can't be reached)
  import('./events.js').then(async m => { const { active } = await m.broadcasts(); const box = $('#home-ev-list', el); if (!box || !active.length) return; box.innerHTML = m.eventCards(active.slice(0, 3)); $('#home-ev', el).hidden = false; }).catch(() => { });
  try { const { dailyPuzzle, miniBoard } = await import('./puzzles.js'); const d = await dailyPuzzle(); if (d) miniBoard($('#dailymini', el), d.fen); } catch { }
}

// Endless carousel: drifts slowly, pauses under the mouse, and can be dragged (mouse) or swiped (touch),
// with a little momentum when let go. The track holds the cast twice, so wrapping at half its width is seamless.
function carousel(view, startIdx, onCentre) {
  if (!view) return;
  const track = view.firstElementChild, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let x = 0, v = 0, drag = null, hover = false, moved = false, idleUntil = 0, last = performance.now(), mid = -1, centres = [];
  const measure = () => { centres = [...track.children].map(a => a.offsetLeft + a.offsetWidth / 2); };
  // whoever stands in the middle is brought forward and named in the caption
  const centre = () => {
    const c = x + view.clientWidth / 2; let best = 0;
    for (let i = 1; i < centres.length; i++) if (Math.abs(centres[i] - c) < Math.abs(centres[best] - c)) best = i;
    if (best === mid) return;
    track.children[mid]?.classList.remove('mid'); track.children[best]?.classList.add('mid'); mid = best; onCentre?.(best);
  };
  const put = () => { const h = track.scrollWidth / 2; if (h) x = ((x % h) + h) % h; track.style.transform = `translate3d(${-x}px,0,0)`; centre(); };
  measure(); new ResizeObserver(() => { measure(); put(); }).observe(view);
  const first = track.children[startIdx];
  if (first) x = first.offsetLeft + first.offsetWidth / 2 - view.clientWidth / 2;
  put();
  view.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') hover = true; });
  view.addEventListener('pointerleave', () => { hover = false; });
  view.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    drag = { id: e.pointerId, x0: e.clientX, x: e.clientX, t: performance.now(), on: false }; v = 0; moved = false;
  });
  view.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    // a few pixels of travel turns a press into a drag (so plain clicks still open the character)
    if (!drag.on) { if (Math.abs(e.clientX - drag.x0) < 6) return; drag.on = moved = true; view.setPointerCapture(e.pointerId); view.classList.add('grabbing'); }
    const now = performance.now(), dx = e.clientX - drag.x;
    x -= dx; v = Math.max(-1.2, Math.min(1.2, -dx / Math.max(8, now - drag.t))); drag.x = e.clientX; drag.t = now; put(); // a hard flick travels a few characters, not the whole cast
  });
  const end = e => {
    if (!drag || e.pointerId !== drag.id) return;
    if (performance.now() - drag.t > 80) v = 0; // held still before letting go: no fling
    drag = null; view.classList.remove('grabbing'); idleUntil = performance.now() + 2500;
  };
  view.addEventListener('pointerup', end); view.addEventListener('pointercancel', end);
  view.addEventListener('click', e => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
  view.addEventListener('dragstart', e => e.preventDefault());
  const tick = now => {
    if (!view.isConnected) return; // left the home page
    const dt = Math.min(50, now - last); last = now;
    if (!drag) {
      if (Math.abs(v) > 0.05) { x += v * dt; v *= Math.pow(0.92, dt / 16); put(); }
      else if (now < idleUntil) {
        // after a drag, ease the nearest character into the middle
        v = 0; const off = centres[mid] - view.clientWidth / 2 - x;
        if (Math.abs(off) > 0.5) { x += off * Math.min(1, dt / 90); put(); }
      } else if (!still && !hover) { x += 0.028 * dt; put(); }
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

// ---------- boot ----------
async function start(data) {
  if (data && data.game) app.game = data.game;
  applySettings(); renderLevel();
  try { const { BOTS } = await import('./bots.js'); await loadArt(BOTS.map(b => b.id)); } catch { }
  window.addEventListener('hashchange', route);
  route();
  import('./account.js').then(m => { m.setAvatarFn(avatar); return m.initAccount(); }).catch(e => console.warn('accounts unavailable', e));
}
window.claude?.hot?.snapshot?.(() => ({ game: app.game }));
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
