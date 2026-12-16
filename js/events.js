// Events: live and upcoming over-the-board tournaments, from Lichess broadcasts (public API, CORS-enabled,
// no account needed). Standings are worked out here from the games' results, and any game opens in Review.
import { $, $$, esc, fmtDate } from './util.js';
import { app } from './app.js';

const API = 'https://lichess.org/api';
const cache = new Map(); // url -> { t, p }: a short memory cache, so moving around the site doesn't refetch
function get(url, as = 'json', ttl = 120000) {
  const c = cache.get(url); if (c && Date.now() - c.t < ttl) return c.p;
  const p = fetch(url, { headers: { Accept: as === 'json' ? 'application/json' : 'application/x-chess-pgn' }, signal: AbortSignal.timeout(12000) })
    .then(r => { if (!r.ok) throw new Error(`Lichess said ${r.status}`); return as === 'json' ? r.json() : r.text(); });
  cache.set(url, { t: Date.now(), p }); p.catch(() => cache.delete(url));
  return p;
}

// only links and pictures from Lichess's own hosts are ever put on the page
const safeUrl = (u, hosts = ['lichess.org']) => { try { const x = new URL(u); return x.protocol === 'https:' && hosts.includes(x.hostname) ? x.href : ''; } catch { return ''; } };
const IMG_HOSTS = ['image.lichess.org', 'image.lichess1.org'];

/** live events (biggest first) and upcoming ones */
export async function broadcasts() {
  const d = await get(`${API}/broadcast/top?page=1`);
  const rank = b => (b.tour.tier || 0) * 10 + (b.round?.ongoing ? 5 : 0);
  return { active: (d.active || []).sort((a, b) => rank(b) - rank(a)), upcoming: (d.upcoming || []).sort((a, b) => (b.tour.tier || 0) - (a.tour.tier || 0)) };
}

// ---- PGN helpers: just the header tags we need ----
function splitGames(pgn) {
  return pgn.split(/\n\s*\n(?=\[Event )/).map(g => {
    const tag = k => (g.match(new RegExp(`^\\[${k} "([^"]*)"\\]`, 'm')) || [])[1] || '';
    return { white: tag('White'), black: tag('Black'), result: tag('Result') || '*', wElo: tag('WhiteElo'), bElo: tag('BlackElo'), wTitle: tag('WhiteTitle'), bTitle: tag('BlackTitle'),
      round: tag('Round'), url: tag('GameURL'), pgn: g.trim() };
  }).filter(g => g.white && g.black);
}
function standings(games) {
  const T = new Map(), add = (name, elo, title, pts, done) => {
    const p = T.get(name) || { name, elo: 0, title: '', pts: 0, n: 0 };
    p.elo = +elo || p.elo; p.title = title || p.title; if (done) { p.pts += pts; p.n++; } T.set(name, p);
  };
  for (const g of games) {
    const done = g.result !== '*', w = g.result === '1-0' ? 1 : g.result === '0-1' ? 0 : 0.5;
    add(g.white, g.wElo, g.wTitle, w, done); add(g.black, g.bElo, g.bTitle, 1 - w, done);
  }
  return [...T.values()].sort((a, b) => b.pts - a.pts || a.n - b.n || b.elo - a.elo);
}
const pts = x => (Math.floor(x) || (x % 1 ? '' : '0')) + (x % 1 ? '½' : '');
const ttl = t => t ? `<span class="ev-ttl">${esc(t)}</span>` : '';
const resultText = r => r === '1/2-1/2' ? '½–½' : r === '*' ? 'live' : r.replace('-', '–');

export async function mount(el, arg) {
  let alive = true;
  el.innerHTML = `<div class="ev">
    <p class="eyebrow">Over-the-board chess, live</p>
    <h1 style="margin-bottom:6px">Events</h1>
    <p class="mut" style="margin:0 0 24px;max-width:62ch">Tournaments being played right now, from the Lichess broadcast service. Follow the standings, then open any game in Kingside’s review.</p>
    <div id="ev-main"><div class="card mut">Loading events…</div></div>
  </div>`;
  let list;
  try { list = await broadcasts(); }
  catch (e) { if (alive) $('#ev-main', el).innerHTML = `<div class="note err">Couldn’t reach Lichess: ${esc(e.message)}. Try again in a moment.</div>`; return () => { alive = false; }; }
  if (!alive) return;
  const pickId = /^[A-Za-z0-9]{8}$/.test(arg || '') ? arg : list.active[0]?.tour.id;
  const others = list.active.filter(b => b.tour.id !== pickId).slice(0, 9);
  $('#ev-main', el).innerHTML = `
    <div id="ev-feat"></div>
    ${others.length ? `<section class="sec"><div class="hd"><h2>Also live</h2></div><div class="ev-grid">${others.map(card).join('')}</div></section>` : ''}
    ${list.upcoming.length ? `<section class="sec"><div class="hd"><h2>Coming up</h2></div><div class="ev-grid">${list.upcoming.slice(0, 6).map(card).join('')}</div></section>` : ''}
    <p class="dim small" style="margin-top:28px">Data: <a href="https://lichess.org/broadcast" target="_blank" rel="noopener">Lichess broadcasts</a>. Standings here count the broadcast games only; tie-breaks aren’t applied.</p>`;
  if (pickId) featured($('#ev-feat', el), pickId, () => alive);
  return () => { alive = false; };
}

export const eventCards = list => list.map(card).join('');
function card(b) {
  const t = b.tour, img = safeUrl(t.image, IMG_HOSTS), info = t.info || {};
  const when = b.round?.ongoing ? '<span class="ev-live">Live</span>' : b.round?.startsAt ? esc(fmtDate(b.round.startsAt)) : t.dates?.[0] ? esc(fmtDate(t.dates[0])) : '';
  return `<a class="ev-card" href="#events/${esc(t.id)}">
    <div class="ev-img">${img ? `<img src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}</div>
    <div class="ev-body"><b>${esc(t.name)}</b><span class="mut small">${esc(b.round?.name || '')}${when ? ' · ' : ''}${when}</span>
    <span class="dim small">${esc([info.location, info.fideTC && info.fideTC[0].toUpperCase() + info.fideTC.slice(1)].filter(Boolean).join(' · '))}</span></div></a>`;
}

async function featured(box, id, alive) {
  box.innerHTML = `<div class="card mut">Loading the event…</div>`;
  let d;
  try { d = await get(`${API}/broadcast/${id}`); } catch (e) { if (alive()) box.innerHTML = `<div class="note err">Couldn’t load this event: ${esc(e.message)}</div>`; return; }
  if (!alive()) return;
  const t = d.tour, info = t.info || {}, rounds = d.rounds || [];
  const cur = rounds.find(r => r.ongoing) || [...rounds].reverse().find(r => r.finished) || rounds.find(r => r.id === d.defaultRoundId) || rounds[0];
  const img = safeUrl(t.image, IMG_HOSTS), link = safeUrl(cur?.url || t.url);
  box.innerHTML = `<section class="card ev-feat">
    ${img ? `<img class="ev-hero" src="${esc(img)}" alt="" referrerpolicy="no-referrer">` : ''}
    <div class="ev-fhd">
      <div><h2 style="margin:0">${esc(t.name)}</h2>
        <div class="mut small">${esc([info.format, info.tc, info.location].filter(Boolean).join(' · '))}</div></div>
      ${link ? `<a class="btn sm" href="${esc(link)}" target="_blank" rel="noopener">Watch on Lichess</a>` : ''}
    </div>
    <div class="ev-cols">
      <div><h3>Standings</h3><div id="ev-std" class="mut small">Adding up results…</div></div>
      <div><h3>${esc(cur?.name || 'Games')}${cur?.ongoing ? ' <span class="ev-live">Live</span>' : ''}</h3><div id="ev-games" class="mut small">Loading games…</div></div>
    </div></section>`;
  // the round on show first (it appears at once); earlier rounds after, all together, for the standings.
  // A big open has hundreds of games a round and Lichess takes seconds per round, so it gets top boards only.
  const round = r => get(`${API}/broadcast/round/${r.id}.pgn`, 'pgn', r.finished ? 600000 : 60000).then(t => splitGames(t).map(x => ({ ...x, rid: r.id }))).catch(() => []);
  const std = $('#ev-std', box), gm = $('#ev-games', box);
  const now = cur ? await round(cur) : [];
  if (!alive()) return;
  const big = now.length > 40;
  showGames(gm, now);
  const official = (() => { try { const u = new URL(info.standings); return u.protocol === 'https:' ? u.href : ''; } catch { return ''; } })();
  if (big) { std.innerHTML = official ? `Too many players to list here. <a href="${esc(official)}" target="_blank" rel="noopener noreferrer">Official standings</a>` : 'Too many players to list here.'; return; }
  // one request for every game of the event: Lichess turns away quick bursts of per-round requests (HTTP 429)
  let all;
  try { all = splitGames(await get(`${API}/broadcast/${t.id}.pgn`, 'pgn', 120000)); }
  catch { if (alive()) std.textContent = 'Lichess is busy right now. Open the event again in a minute for the standings.'; return; }
  if (!alive()) return;
  if (!all.length) { std.textContent = 'No games yet.'; return; }
  std.innerHTML = `<table class="ev-table"><thead><tr><th>#</th><th>Player</th><th>Elo</th><th>Pts</th></tr></thead><tbody>${standings(all).slice(0, 16).map((p, i) =>
    `<tr><td class="dim">${i + 1}</td><td>${ttl(p.title)}${esc(p.name)}</td><td class="dim">${p.elo || ''}</td><td><b>${pts(p.pts)}</b><span class="dim">/${p.n}</span></td></tr>`).join('')}</tbody></table>`;
}

function showGames(gm, list) {
  const games = list.slice(0, 24);
  gm.innerHTML = games.length ? `<div class="ev-pairs">${games.map((g, i) => `<button class="ev-pair" data-i="${i}" title="Open in Review">
      <span>${ttl(g.wTitle)}${esc(g.white)}</span><b class="${g.result === '*' ? 'ev-live' : ''}">${resultText(g.result)}</b><span>${ttl(g.bTitle)}${esc(g.black)}</span></button>`).join('')}</div>
      <p class="dim small" style="margin:8px 0 0">Tap a game to replay it with Stockfish.</p>` : 'This round hasn’t started.';
  $$('.ev-pair', gm).forEach(b => b.onclick = () => {
    const g = games[+b.dataset.i];
    // keep the moves, drop the clock and eval comments
    app.reviewPgn = { pgn: g.pgn.replace(/\{[^}]*\}/g, '').replace(/[ \t]+/g, ' '), white: g.white, black: g.black, result: g.result };
    location.hash = 'review';
  });
}
