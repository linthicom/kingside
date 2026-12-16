// Game review: engine analysis of every position, move classes Brilliant → Megablunder,
// accuracy, eval graph, coach explanations, retry-this-move, and import from chess.com / Lichess.
import { Chess } from './chess.js';
import { $, $$, showCurrentMove, esc, store, avatar, sound, toast, copyText, clsIcon, CLS, CLS_ORDER, fmtDate } from './util.js';
import { Board, destsOf, kingSq, evalBar } from './board.js';
import { engine } from './engine.js';
import { loadBook, openingOf, scoreW, winPct, evalLabel, classifyGame, explain } from './core.js';
import { P, save, addXP, unlock } from './progress.js';
import { COACHES, botById } from './bots.js';
import { app } from './app.js';
import { gameRows } from './profile.js';

const DEPTHS = [[12, 'Fast'], [16, 'Normal'], [20, 'Deep']];
const BAD = ['inaccuracy', 'mistake', 'miss', 'blunder', 'megablunder'];
const SERIOUS = ['mistake', 'miss', 'blunder', 'megablunder'];
const USER_LOOK = { bg: '#ff5b35' };
const PLAIN_LOOK = { bg: '#4a4038' };
const uciObj = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
const hash = s => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return 'p' + (h >>> 0).toString(36); };

export function mount(el) {
  loadBook();
  const S = { alive: true, tok: 0, keys: null };
  const id = app.reviewId; app.reviewId = null;
  const ext = app.reviewPgn; app.reviewPgn = null;
  if (ext) { run(el, S, { id: hash(ext.pgn), pgn: ext.pgn, white: ext.white, black: ext.black, result: ext.result, userColor: null }); return () => { S.alive = false; S.tok++; engine('think').stop(); if (S.keys) document.removeEventListener('keydown', S.keys); }; }
  const g = id ? P.games.find(x => x.id === id) : null;
  if (g) run(el, S, fromHistory(g)); else source(el, S);
  return () => { S.alive = false; S.tok++; engine('think').stop(); if (S.keys) document.removeEventListener('keydown', S.keys); };
}

function fromHistory(g) {
  return { id: g.id, pgn: g.pgn, white: g.white, black: g.black, result: g.result, userColor: g.userColor, game: g, botId: g.botId };
}

// ---------------- pick a game ----------------
function source(el, S) {
  const pref = store.get('importUser', { site: 'chesscom', user: '' });
  let side = 'w';
  el.innerHTML = `
  <div class="grid2">
    <div class="card src">
      <h3>Paste a game</h3>
      <textarea id="pgn" placeholder="Paste a PGN here, e.g. 1. e4 e5 2. Nf3 Nc6 3. Bb5 …"></textarea>
      <div class="opt" style="margin:0"><span>You played</span><div class="seg" id="side"><button data-v="w" class="on">White</button><button data-v="b">Black</button><button data-v="">Neither</button></div></div>
      <button class="btn pri" id="go">Review this game</button>
    </div>
    <div class="card src">
      <h3>Import your games</h3>
      <div class="seg" id="site"><button data-v="chesscom" class="${pref.site === 'chesscom' ? 'on' : ''}">chess.com</button><button data-v="lichess" class="${pref.site === 'lichess' ? 'on' : ''}">Lichess</button></div>
      <div class="row" style="flex-wrap:nowrap"><input type="text" id="user" placeholder="Username" value="${esc(pref.user)}" autocomplete="off" spellcheck="false"><button class="btn" id="fetch">Find games</button></div>
      <div class="glist" id="imported"></div>
    </div>
  </div>
  <section class="sec"><div class="hd"><h2>Your games</h2></div><div class="glist" id="hist" style="max-height:none"></div></section>`;
  gameRows($('#hist', el), P.games);
  $$('#side button', el).forEach(b => b.onclick = () => { side = b.dataset.v; $$('#side button', el).forEach(x => x.classList.toggle('on', x === b)); });
  $$('#site button', el).forEach(b => b.onclick = () => { pref.site = b.dataset.v; $$('#site button', el).forEach(x => x.classList.toggle('on', x === b)); });
  $('#go', el).onclick = () => {
    const text = $('#pgn', el).value.trim();
    const c = new Chess();
    try { c.loadPgn(text); } catch { toast('That PGN couldn’t be read. Check it starts with the moves or [Event …] headers.'); return; }
    if (!c.history().length) { toast('That game has no moves'); return; }
    const h = c.getHeaders();
    const name = (v, d) => v && v !== '?' ? v : d;
    const G = { id: hash(text), pgn: c.pgn(), white: name(h.White, side === 'w' ? 'You' : 'White'), black: name(h.Black, side === 'b' ? 'You' : 'Black'), result: h.Result || '*', userColor: side || null };
    if (side) G.game = saveImported(G, 'paste');
    run(el, S, G);
  };
  const find = async () => {
    const user = $('#user', el).value.trim(); if (!user) return;
    pref.user = user; store.set('importUser', pref);
    const box = $('#imported', el); box.innerHTML = '<p class="mut small" style="margin:0">Looking up games…</p>';
    try {
      const games = pref.site === 'lichess' ? await lichessGames(user) : await chesscomGames(user);
      if (!S.alive) return;
      if (!games.length) { box.innerHTML = '<p class="mut small" style="margin:0">No recent games found for that username.</p>'; return; }
      box.innerHTML = games.map((x, i) => `<button class="gitem" data-i="${i}"><span class="res ${x.out}">${x.out === 'win' ? 'W' : x.out === 'loss' ? 'L' : '½'}</span><span style="flex:1;min-width:0"><b>${esc(x.white)} vs ${esc(x.black)}</b><span class="mut small" style="display:block">${esc(x.speed || '')} · ${fmtDate(x.ts)}</span></span></button>`).join('');
      $$('.gitem', box).forEach(b => b.onclick = () => {
        const x = games[+b.dataset.i];
        const G = { id: x.id, pgn: x.pgn, white: x.white, black: x.black, result: x.result, userColor: x.userColor };
        G.game = saveImported(G, pref.site, x.ts);
        run(el, S, G);
      });
    } catch (e) {
      box.innerHTML = `<div class="note err">${location.protocol === 'file:' || /claudeusercontent|claude\.ai/.test(location.host) ? 'Importing only works when Kingside runs from your own computer (start.bat).' : `Couldn’t load games: ${esc(e.message)}`}</div>`;
    }
  };
  $('#fetch', el).onclick = find;
  $('#user', el).onkeydown = e => { if (e.key === 'Enter') find(); };
}

// keep imported games in history so they show up in Profile and feed "My mistakes"
function saveImported(G, site, ts = Date.now()) {
  let g = P.games.find(x => x.id === G.id);
  if (!g) {
    const c = new Chess(); try { c.loadPgn(G.pgn); } catch { }
    const r = G.result, uc = G.userColor;
    const out = !uc || r === '*' ? null : r === '1/2-1/2' ? 'draw' : (r === '1-0') === (uc === 'w') ? 'win' : 'loss';
    g = { id: G.id, ts, pgn: G.pgn, white: G.white, black: G.black, result: r, reason: null, mode: 'import', site, userColor: uc, out, opening: null, moves: c.history().length };
    P.games.unshift(g); if (P.games.length > 200) P.games.length = 200; save();
  }
  return g;
}

async function chesscomGames(user) {
  const u = encodeURIComponent(user.toLowerCase());
  const a = await fetch(`https://api.chess.com/pub/player/${u}/games/archives`);
  if (!a.ok) throw new Error(a.status === 404 ? 'no chess.com player with that name' : `chess.com said ${a.status}`);
  const arch = (await a.json()).archives || [];
  const out = [];
  for (const url of arch.slice(-2).reverse()) {
    const r = await fetch(url); if (!r.ok) continue;
    for (const g of ((await r.json()).games || []).reverse()) {
      if (!g.pgn || g.rules !== 'chess') continue;
      const uc = g.white.username.toLowerCase() === user.toLowerCase() ? 'w' : 'b';
      const res = (uc === 'w' ? g.white : g.black).result;
      out.push({ id: 'cc' + (g.uuid || g.end_time), pgn: g.pgn, white: g.white.username, black: g.black.username, userColor: uc, ts: g.end_time * 1000, speed: g.time_class, result: res === 'win' ? (uc === 'w' ? '1-0' : '0-1') : ['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient'].includes(res) ? '1/2-1/2' : (uc === 'w' ? '0-1' : '1-0'), out: res === 'win' ? 'win' : ['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient'].includes(res) ? 'draw' : 'loss' });
      if (out.length >= 25) return out;
    }
  }
  return out;
}
async function lichessGames(user) {
  const r = await fetch(`https://lichess.org/api/games/user/${encodeURIComponent(user)}?max=25&pgnInJson=true&clocks=false&evals=false&opening=true`, { headers: { Accept: 'application/x-ndjson' } });
  if (!r.ok) throw new Error(r.status === 404 ? 'no Lichess player with that name' : `Lichess said ${r.status}`);
  const lines = (await r.text()).split('\n').filter(Boolean).map(l => JSON.parse(l));
  return lines.filter(g => g.pgn && g.variant === 'standard').map(g => {
    const wn = g.players.white.user?.name || 'Anonymous', bn = g.players.black.user?.name || 'Anonymous';
    const uc = wn.toLowerCase() === user.toLowerCase() ? 'w' : 'b';
    const result = g.winner === 'white' ? '1-0' : g.winner === 'black' ? '0-1' : '1/2-1/2';
    return { id: 'li' + g.id, pgn: g.pgn, white: wn, black: bn, userColor: uc, ts: g.createdAt, speed: g.speed, result, out: !g.winner ? 'draw' : (g.winner === 'white') === (uc === 'w') ? 'win' : 'loss' };
  });
}

// ---------------- analyse ----------------
// The review screen opens straight away; Stockfish fills in the classifications move by move.
async function run(el, S, G, startPly = 0) {
  const tok = ++S.tok;
  const c = new Chess();
  try { c.loadPgn(G.pgn); } catch { el.innerHTML = '<div class="note err">This game’s PGN couldn’t be read.</div>'; return; }
  const moves = c.history({ verbose: true });
  if (!moves.length) { el.innerHTML = '<div class="note err">This game has no moves to review.</div>'; return; }
  const start = c.getHeaders().FEN || new Chess().fen();
  const fens = [start]; { const r = new Chess(start); for (const m of moves) { r.move(m.san); fens.push(r.fen()); } }
  // Every review starts with a Fast pass so verdicts appear within seconds, then refines to the
  // chosen depth in the background (Fast: one pass; Normal: Fast, then Normal; Deep: Fast, then Deep).
  // A.ready: every move has a verdict. A.done: at the chosen depth. A.depth: depth of the last full pass.
  const target = store.get('rvDepth', 16);
  const key = 'rv:' + G.id;
  const cached = store.get(key, null);
  const A = { moves, fens, positions: [], R: null, depth: 0, target, ready: false, done: false };
  if (cached && cached.pos.length === fens.length) { A.positions = cached.pos.map((p, i) => ({ ...p, fen: fens[i] })); A.depth = cached.depth; A.ready = true; }
  A.done = A.ready && A.depth >= target;
  await loadBook();
  if (!S.alive || tok !== S.tok) return;
  const classify = () => { const k = A.positions.length; A.R = k ? classifyGame(A.positions, moves.slice(0, k - 1)) : null; };
  if (A.ready) classify();
  const view = show(el, S, G, A, startPly);
  if (A.ready) rewards(G, A.R, A.positions);
  if (!A.done) {
    const think = engine('think');
    try { await think.ready; } catch (e) { view.error(`The chess engine couldn’t start. ${e.message}`); return; }
    const passes = [...new Set([A.ready ? target : DEPTHS[0][0], target])].filter(d => d > A.depth || !A.ready);
    for (const depth of passes) {
      const first = !A.ready, label = DEPTHS.find(x => x[0] === depth)?.[1] || 'depth ' + depth;
      const t0 = performance.now(); let lastUpd = 0;
      for (let i = 0; i < fens.length; i++) {
        const p = await analysePos(think, fens[i], depth);
        if (!S.alive || tok !== S.tok || p.aborted) return;
        if (first) A.positions.push(p); else A.positions[i] = p; // a refining pass swaps verdicts in place
        const left = (performance.now() - t0) / (i + 1) * (fens.length - i - 1) / 1000;
        const eta = i > 3 ? ` · about ${left < 60 ? Math.ceil(left) + ' s' : Math.ceil(left / 60) + ' min'} left` : '';
        view.progress((i + 1) / fens.length, (first ? `Quick review · move ${Math.ceil(i / 2) || 1} of ${Math.ceil(moves.length / 2)}` : `Refining to ${label} · move ${Math.ceil(i / 2) || 1} of ${Math.ceil(moves.length / 2)}`) + eta);
        if (performance.now() - lastUpd > 700 && i < fens.length - 1) { classify(); view.update(); lastUpd = performance.now(); }
      }
      A.depth = depth;
      store.set(key, { depth, pos: A.positions.map(p => ({ lines: p.lines, win: p.win, final: p.final })) });
      pruneCache(key);
      classify();
      if (first) { A.ready = true; rewards(G, A.R, A.positions); }
      A.done = depth >= target;
      view.update();
    }
    // the saved accuracy follows the deepest verdicts
    const uc = G.userColor === 'w' || G.userColor === 'b' ? G.userColor : null;
    if (G.game && uc && A.R) { G.game.acc = A.R.accuracy[uc]; save(); }
  }
  view.update();
}
async function analysePos(think, fen, depth) {
  const c = new Chess(fen);
  if (c.isCheckmate()) return { fen, lines: [], win: c.turn() === 'w' ? 0 : 100, final: { cp: c.turn() === 'w' ? -100000 : 100000 } };
  if (c.isStalemate() || c.isInsufficientMaterial() || c.isDraw()) return { fen, lines: [], win: 50, final: { cp: 0 } };
  const r = await think.analyse(fen, { depth, multipv: 2 });
  if (r.aborted && !r.lines.length) return { aborted: true };
  const lines = r.lines.map(l => ({ move: l.move, cp: l.cp, mate: l.mate, pv: l.pv.slice(0, 10), depth: l.depth }));
  return { fen, lines, win: lines.length ? winPct(scoreW(lines[0])) : 50 };
}
function pruneCache(keep) {
  const idx = store.get('rvIndex', []).filter(k => k !== keep); idx.unshift(keep);
  while (idx.length > 30) store.del(idx.pop());
  store.set('rvIndex', idx);
}

// achievements, XP and the mistakes trainer: once per game
function rewards(G, R, positions) {
  const g = G.game; if (!g || g.reviewed) return;
  const uc = G.userColor === 'w' || G.userColor === 'b' ? G.userColor : null;
  g.reviewed = true;
  P.reviews++; if (P.reviews >= 5) unlock('reviewer');
  if (uc) {
    g.acc = R.accuracy[uc];
    const mine = R.moves.filter(r => r.color === uc);
    const won = (g.result === '1-0' && uc === 'w') || (g.result === '0-1' && uc === 'b');
    if (mine.some(r => r.cls === 'brilliant')) unlock('brilliant');
    if (R.accuracy[uc] >= 90 && mine.length >= 10) unlock('acc90');
    if (won && mine.length >= 10 && !mine.some(r => SERIOUS.includes(r.cls))) unlock('clean');
    if (won && positions.some(p => (uc === 'w' ? p.win : 100 - p.win) < 15)) unlock('comeback');
    const vs = uc === 'w' ? G.black : G.white;
    for (const r of mine) if (SERIOUS.includes(r.cls) && r.best) P.mistakes.unshift({ fen: positions[r.i].fen, best: r.best, played: r.san, cls: CLS[r.cls].label.toLowerCase(), vs, ts: g.ts, gameId: g.id });
    const seen = new Set(); P.mistakes = P.mistakes.filter(m => !seen.has(m.fen) && seen.add(m.fen)).slice(0, 150);
  }
  save();
  addXP(20, 'Game reviewed');
}

// ---------------- the review screen ----------------
// Built once; update() redraws the parts that depend on the engine as results come in.
function show(el, S, G, A, startPly = 0) {
  const { moves, fens } = A;
  const n = moves.length, uc = G.userColor === 'w' || G.userColor === 'b' ? G.userColor : null;
  const coach = COACHES[0];
  const bot = G.botId ? botById(G.botId) : null;
  const lookOf = c => (uc && c === uc) ? USER_LOOK : bot ? bot.av : PLAIN_LOOK;
  const nameOf = c => c === 'w' ? G.white : G.black;
  const op = openingOf(fens.slice(1, 30));
  const pct = v => v == null ? '—' : Math.round(v);
  const bottom = uc === 'b' ? 'b' : 'w';
  let ply = Math.max(0, Math.min(n, startPly)), retry = null, shownReady = null;
  const rowAt = k => k ? A.R?.moves[k - 1] || null : null;
  const ready = k => k ? !!rowAt(k) : A.ready; // is there engine data for what go(k) shows?

  el.innerHTML = `
  <div class="game rv">
    <div class="bcol">
      <div class="pstrip" id="ps-top"></div>
      <div class="brow"><div class="evalbar" id="evb"></div><div id="board" style="flex:1"></div></div>
      <div class="pstrip" id="ps-bot"></div>
      <div class="rv-under">
        <div class="panel"><svg class="graph" id="graph" viewBox="0 0 1000 110" preserveAspectRatio="none" role="img" aria-label="Evaluation graph"></svg></div>
        <div class="panel rv-sum"><div class="bd" id="sum"></div></div>
      </div>
    </div>
    <aside class="side">
      <div class="panel rv-prog" id="prog"><div class="bd">
        <div class="row" style="justify-content:space-between;flex-wrap:nowrap"><span class="small" id="pgt">Starting the engine…</span><button class="btn sm ghost" id="cancel">Cancel</button></div>
        <div class="progress"><i id="pg"></i></div>
      </div></div>
      <div class="panel coachbox"><div class="bd speech">${avatar(coach.av, 52)}<div class="bubble" id="coach"></div></div>
        <div class="row" style="padding:0 16px 14px"><button class="btn sm" id="prevbad">◀ Mistake</button><button class="btn sm" id="nextbad">Mistake ▶</button><button class="btn sm" id="retry" style="visibility:hidden">Retry this move</button></div></div>
      <div class="panel">
        <div class="opening">${op ? `<b>${esc(op.eco)}</b> ${esc(op.name)}` : '&nbsp;'}</div>
        <div class="moves" id="moves"></div>
        <div class="navbtns"><button id="n-first" aria-label="Start">⏮</button><button id="n-prev" aria-label="Previous move">◀</button><button id="n-next" aria-label="Next move">▶</button><button id="n-last" aria-label="End">⏭</button></div>
      </div>
      <div class="row">
        <button class="btn sm" id="flip">Flip board</button>
        <button class="btn sm" id="analyse">Analyse position</button>
        <button class="btn sm" id="copy">Copy PGN</button>
        <div class="seg" id="depth" title="Analysis depth">${DEPTHS.map(([d, t]) => `<button data-d="${d}" class="${A.target === d ? 'on' : ''}">${t}</button>`).join('')}</div>
        <button class="btn sm ghost" id="other">Review another game</button>
      </div>
    </aside>
  </div>`;

  const board = new Board($('#board', el), { orientation: bottom, onMove: retryMove });
  const eb = evalBar($('#evb', el));
  const strip = (sel, c) => { $(sel, el).innerHTML = `<div class="who">${avatar({ ...lookOf(c), name: nameOf(c) }, 40)}<div><b>${esc(nameOf(c))}</b>${uc === c && !/^you$/i.test(nameOf(c)) ? ' <span class="mut">(you)</span>' : ''}<div class="caps mut">${A.done ? `${pct(A.R.accuracy[c])}% accuracy` : 'Accuracy after the review'}</div></div></div>`; };
  const strips = () => { const topC = board.o === 'w' ? 'b' : 'w'; strip('#ps-top', topC); strip('#ps-bot', board.o); };

  // move list
  const mv = $('#moves', el), first = +fens[0].split(' ')[5] || 1, off = moves[0].color === 'b' ? 1 : 0;
  function moveList() {
    let h = off ? `<div class="n">${first}.</div><div></div>` : '';
    moves.forEach((m, i) => { const r = A.R?.moves[i]; if (m.color === 'w') h += `<div class="n">${first + Math.floor((i + off) / 2)}.</div>`; h += `<div class="m${r ? '' : ' pending'}${i + 1 === ply ? ' cur' : ''}" data-i="${i + 1}">${r ? clsIcon(r.cls) : ''}${esc(m.san)}</div>`; });
    mv.innerHTML = h;
    $$('.m', mv).forEach(x => x.onclick = () => go(+x.dataset.i));
  }

  // eval graph: drawn as far as the engine has got
  const graph = $('#graph', el);
  const X = i => n ? i / n * 1000 : 0, Y = w => 110 - w / 100 * 110;
  function drawGraph() {
    const P = A.positions, k = P.length;
    const area = k ? `M0 110 ${P.map((p, i) => `L${X(i).toFixed(1)} ${Y(p.win).toFixed(1)}`).join(' ')} L${X(k - 1).toFixed(1)} 110Z` : '';
    const dots = (A.R?.moves || []).map((r, i) => SERIOUS.includes(r.cls) || r.cls === 'brilliant' || r.cls === 'great' ? `<line x1="${X(i + 1)}" y1="${Y(P[i + 1].win)}" x2="${X(i + 1)}" y2="${Y(P[i + 1].win)}" stroke="${CLS[r.cls].color}" stroke-width="9" stroke-linecap="round" vector-effect="non-scaling-stroke"/>` : '').join('');
    graph.innerHTML = `${area ? `<path d="${area}" fill="#ece5da"/>` : ''}<line x1="0" y1="55" x2="1000" y2="55" stroke="rgba(120,110,100,.5)" stroke-width="1" vector-effect="non-scaling-stroke"/><line id="cur" x1="${X(ply)}" y1="0" x2="${X(ply)}" y2="110" stroke="var(--acc)" stroke-width="2" vector-effect="non-scaling-stroke"/>${dots}`;
  }
  graph.onclick = e => { const r = graph.getBoundingClientRect(); go(Math.round((e.clientX - r.left) / r.width * n)); };

  function summary() {
    const box = $('#sum', el);
    if (!A.ready) { box.innerHTML = '<p class="mut small" style="margin:0">Accuracy, the move-class table and phase scores appear in a few seconds, after the quick pass.</p>'; return; }
    const R = A.R, counts = { w: {}, b: {} }; for (const r of R.moves) counts[r.color][r.cls] = (counts[r.color][r.cls] || 0) + 1;
    box.innerHTML = `
      <div class="acc"><div><div class="mut small">${esc(G.white)}</div><div class="box w">${pct(R.accuracy.w)}<small>Accuracy</small></div></div><div class="mut small">vs</div><div><div class="mut small">${esc(G.black)}</div><div class="box b">${pct(R.accuracy.b)}<small>Accuracy</small></div></div></div>
      <div class="acc perf"><div class="mut small">${R.perf.w ? `Played like ~${R.perf.w}` : ''}</div><div></div><div class="mut small">${R.perf.b ? `Played like ~${R.perf.b}` : ''}</div></div>
      <div class="ctab">${CLS_ORDER.map(k => { const a = counts.w[k] || 0, b = counts.b[k] || 0; return `<div class="c" style="color:${a ? CLS[k].color : 'var(--dim)'}">${a}</div><div class="lab ${a || b ? '' : 'zero'}">${clsIcon(k)}${CLS[k].label}</div><div class="c" style="color:${b ? CLS[k].color : 'var(--dim)'}">${b}</div>`; }).join('')}</div>
      <div class="phases">${[['opening', 'Opening'], ['middlegame', 'Middlegame'], ['endgame', 'Endgame']].map(([k, t]) => `<span class="mut">${t}</span><b>${pct(R.phaseAcc[k].w)}</b><b>${pct(R.phaseAcc[k].b)}</b>`).join('')}</div>`;
  }

  function go(k) {
    ply = Math.max(0, Math.min(n, k)); retry = null; shownReady = ready(ply);
    const row = rowAt(ply), m = ply ? moves[ply - 1] : null;
    const c = new Chess(fens[ply]);
    const arrows = row && row.best && row.uci !== row.best && !['book', 'forced'].includes(row.cls) ? [{ from: row.best.slice(0, 2), to: row.best.slice(2, 4), c: 'g' }] : [];
    board.set({ fen: fens[ply], last: m ? [m.from, m.to] : null, check: kingSq(c), movable: null, dests: new Map(), badge: row ? { sq: m.to, cls: row.cls } : null, arrows, marks: [] });
    const p = A.positions[ply];
    if (p) eb.set(p.win, p.lines.length ? evalLabel(p.lines[0]) : c.isCheckmate() ? '#' : '½', board.o === 'b');
    else eb.set(50, '…', board.o === 'b');
    $$('.m', mv).forEach(x => x.classList.toggle('cur', +x.dataset.i === ply));
    showCurrentMove(mv);
    $('#cur', graph)?.setAttribute('x1', X(ply)); $('#cur', graph)?.setAttribute('x2', X(ply));
    coachFor(row, m);
    const canRetry = row && BAD.includes(row.cls) && (!uc || row.color === uc);
    $('#retry', el).style.visibility = canRetry ? '' : 'hidden';
  }
  function coachFor(row, m) {
    const box = $('#coach', el);
    if (!row && ply) { box.innerHTML = `<div class="explain"><div class="t">${esc(m.san)}</div>Stockfish hasn’t reached this move yet. Its verdict will appear here in a moment.</div>`; return; }
    if (!row) {
      if (!A.ready) { box.innerHTML = `<div class="explain"><div class="t">${op ? esc(op.name) : 'Let’s look at this game'}</div>Stockfish is checking every move. Step through the game while it works: each move gets its verdict as soon as it’s checked.</div>`; return; }
      const R = A.R, a = uc ? R.accuracy[uc] : null;
      const worst = uc ? R.moves.filter(r => r.color === uc && SERIOUS.includes(r.cls)).length : 0;
      box.innerHTML = `<div class="explain"><div class="t">${op ? esc(op.name) : 'Let’s look at this game'}</div>${uc ? `You played with <b>${pct(a)}%</b> accuracy${worst ? ` and made ${worst} serious mistake${worst > 1 ? 's' : ''}. Use “Mistake ▶” to jump to ${worst > 1 ? 'them' : 'it'}` : ' with no serious mistakes. Nicely done'}.` : 'Step through the moves, or jump between the mistakes.'}</div>`;
      return;
    }
    const opp = uc ? (row.color === uc ? (uc === 'w' ? G.black : G.white) : 'you') : (row.color === 'w' ? G.black : G.white);
    const ex = explain(A.positions[row.i], A.positions[row.i + 1], m, row, opp);
    box.innerHTML = `<div class="explain"><div class="t">${clsIcon(row.cls)} ${esc(ex.title)}</div><span class="mut small">${esc(nameOf(row.color))}${uc === row.color && !/^you$/i.test(nameOf(row.color)) ? ' (you)' : ''}</span><br>${esc(ex.text)}</div>`;
  }
  // retry a bad move from the position before it
  function startRetry() {
    const row = rowAt(ply); if (!row) return;
    const c = new Chess(fens[ply - 1]);
    retry = { row, c, k: ply };
    board.set({ fen: fens[ply - 1], last: ply > 1 ? [moves[ply - 2].from, moves[ply - 2].to] : null, check: kingSq(c), badge: null, arrows: [], movable: row.color, dests: destsOf(c) });
    $('#coach', el).innerHTML = `<div class="explain"><div class="t">Your turn again</div>Find a better move than ${esc(row.san)}.</div>`;
  }
  async function retryMove(from, to, promotion) {
    if (!retry) return;
    const { row, c, k } = retry;
    let m; try { m = c.move({ from, to, promotion }); } catch { board.set({ fen: c.fen() }); return; }
    sound.forMove(m);
    const uci = m.from + m.to + (m.promotion || '');
    board.set({ fen: c.fen(), last: [m.from, m.to], check: kingSq(c), movable: null, dests: new Map() });
    const box = $('#coach', el);
    let ok = uci === row.best || c.isCheckmate(), loss = 0;
    if (!ok) {
      box.innerHTML = '<div class="explain">Checking…</div>';
      const p = await analysePos(engine('think'), c.fen(), 12);
      if (!S.alive || retry?.k !== k) return;
      const before = row.color === 'w' ? A.positions[k - 1].win : 100 - A.positions[k - 1].win;
      const after = row.color === 'w' ? p.win : 100 - p.win;
      loss = Math.max(0, before - after); ok = loss < 3;
    }
    if (ok) {
      sound.good();
      box.innerHTML = `<div class="explain"><div class="t">${clsIcon(uci === row.best ? 'best' : 'excellent')} ${esc(m.san)} works!</div>${uci === row.best ? 'That’s the engine’s top move.' : `Engine’s first choice was ${esc(row.bestSan)}, but this is just as good.`}</div>`;
      retry = null;
    } else {
      sound.bad();
      box.innerHTML = `<div class="explain"><div class="t">${clsIcon(loss >= 10 ? 'mistake' : 'inaccuracy')} Not quite</div>${esc(m.san)} still lets the advantage slip. Try again.</div>`;
      setTimeout(() => { if (retry?.k === k) { c.undo(); board.set({ fen: c.fen(), last: null, check: kingSq(c), movable: row.color, dests: destsOf(c) }); } }, 900);
    }
  }
  const jump = dir => {
    const list = A.R?.moves || [];
    const mine = r => SERIOUS.includes(r.cls) && (!uc || r.color === uc);
    const more = A.ready ? '' : ' yet';
    if (dir > 0) { const r = list.find(r => r.i + 1 > ply && mine(r)); if (r) go(r.i + 1); else toast(`No more mistakes after this point${more}`); }
    else { const r = [...list].reverse().find(r => r.i + 1 < ply && mine(r)); if (r) go(r.i + 1); else toast('No earlier mistakes'); }
  };
  const leave = () => { S.tok++; engine('think').stop(); if (S.keys) document.removeEventListener('keydown', S.keys); };
  $('#nextbad', el).onclick = () => jump(1);
  $('#prevbad', el).onclick = () => jump(-1);
  $('#retry', el).onclick = startRetry;
  $('#n-first', el).onclick = () => go(0); $('#n-prev', el).onclick = () => go(ply - 1); $('#n-next', el).onclick = () => go(ply + 1); $('#n-last', el).onclick = () => go(n);
  $('#flip', el).onclick = () => { board.flip(); strips(); go(ply); };
  $('#analyse', el).onclick = () => { app.analysisFen = fens[ply]; location.hash = 'analysis'; };
  $('#copy', el).onclick = () => copyText(G.pgn);
  $('#other', el).onclick = () => { leave(); source(el, S); };
  $('#cancel', el).onclick = () => { leave(); source(el, S); };
  $$('#depth button', el).forEach(b => b.onclick = () => { if (+b.dataset.d === A.target) return; store.set('rvDepth', +b.dataset.d); leave(); run(el, S, G, ply); });
  if (S.keys) document.removeEventListener('keydown', S.keys);
  S.keys = e => { if (e.target.closest('input,textarea')) return; if (e.key === 'ArrowLeft') go(ply - 1); if (e.key === 'ArrowRight') go(ply + 1); if (e.key === 'Home') go(0); if (e.key === 'End') go(n); };
  document.addEventListener('keydown', S.keys);

  function update() {
    if (A.done) { $('#pg', el).style.width = '100%'; $('#pgt', el).textContent = `Review complete · depth ${A.depth}`; }
    // once every move has a verdict there's nothing to cancel: refining carries on quietly
    if (A.ready) $('#cancel', el).style.visibility = 'hidden';
    strips(); moveList(); drawGraph(); summary();
    if (!retry && shownReady !== ready(ply)) go(ply);
  }
  update(); go(ply);
  return {
    update,
    progress(frac, text) { const a = $('#pg', el), b = $('#pgt', el); if (a) a.style.width = `${Math.round(frac * 100)}%`; if (b) b.textContent = text; },
    error(msg) { const b = $('#pgt', el); if (b) { b.textContent = msg; b.classList.add('err'); } },
  };
}
