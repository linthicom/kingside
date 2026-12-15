// Puzzles: rated (Elo), Puzzle Rush, daily puzzle, and positions from your own reviewed mistakes.
import { Chess } from './chess.js';
import { $, $$, esc, store, sound, modal, dayNumber, pick, fmtDate } from './util.js';
import { Board, destsOf, kingSq, fenPieces } from './board.js';
import { P, save, addXP, unlock } from './progress.js';
import { engine } from './engine.js';
import { scoreW, winPct } from './core.js';
import { app } from './app.js';

let DB = null, dbP = null;
export function loadPuzzles() {
  if (!dbP) dbP = fetch(new URL('../data/puzzles.json', import.meta.url), { cache: 'no-cache' }).then(r => r.json())
    .then(j => (DB = j.sort((a, b) => a.rating - b.rating))).catch(() => (DB = []));
  return dbP;
}
const uciObj = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
function afterLast(p) { const c = new Chess(p.fen); if (p.last) { try { c.move(uciObj(p.last)); } catch { } } return c.fen(); }
function dailyRaw() { const pool = DB.filter(p => p.rating >= 800); const list = pool.length ? pool : DB; return list[(dayNumber() * 7919) % list.length]; }

/** today's puzzle, with `fen` set to the position the solver sees */
export async function dailyPuzzle() { await loadPuzzles(); if (!DB.length) return null; const p = dailyRaw(); return { ...p, fen: afterLast(p) }; }

/** static thumbnail board, oriented for the side to move */
export function miniBoard(el, fen, orient) {
  if (!el) return;
  const pcs = fenPieces(fen), o = orient || fen.split(' ')[1];
  let h = '';
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const sq = 'abcdefgh'[o === 'w' ? x : 7 - x] + (o === 'w' ? 8 - y : y + 1), p = pcs[sq];
    h += `<div class="${(x + y) % 2 ? 'd' : 'l'}${p ? ' pi ' + p : ''}"></div>`;
  }
  el.innerHTML = h;
}

const MODES = [['rated', 'Rated'], ['mates', 'Checkmates'], ['themes', 'Themes'], ['rush', 'Rush'], ['daily', 'Daily'], ['mistakes', 'Mistakes']];
const K = 24;
const RATED = new Set(['rated', 'mates', 'themes']);
const DIFFS = [['easiest', -600, 'Easiest'], ['easier', -300, 'Easier'], ['normal', 0, 'Normal'], ['harder', 300, 'Harder'], ['hardest', 600, 'Hardest']];
// collections: [key, name, blurb, test]
const mateIn = n => p => n >= 5 ? p.mateIn >= 5 : p.mateIn === n;
const hasTheme = t => p => p.themes?.includes(t);
const SETS = {
  mates: [
    ['mateIn1', 'Mate in 1', 'One move ends it', mateIn(1)],
    ['mateIn2', 'Mate in 2', 'Two-move finishes', mateIn(2)],
    ['mateIn3', 'Mate in 3', 'Three moves, forced', mateIn(3)],
    ['mateIn4', 'Mate in 4', 'Longer forcing lines', mateIn(4)],
    ['mateIn5', 'Mate in 5+', 'Deep calculation', mateIn(5)],
    ['backRankMate', 'Back-rank mate', 'The king trapped by its own pawns', hasTheme('backRankMate')],
    ['smotheredMate', 'Smothered mate', 'A knight mates a boxed-in king', hasTheme('smotheredMate')],
    ['anastasiaMate', 'Anastasia’s mate', 'Knight and rook on the edge', hasTheme('anastasiaMate')],
    ['arabianMate', 'Arabian mate', 'Knight and rook in the corner', hasTheme('arabianMate')],
    ['hookMate', 'Hook mate', 'Rook, knight and pawn', hasTheme('hookMate')],
    ['bodenMate', 'Boden’s mate', 'Two bishops crossing', hasTheme('bodenMate')],
    ['doubleBishopMate', 'Two-bishop mate', 'Bishops on adjacent diagonals', hasTheme('doubleBishopMate')],
    ['dovetailMate', 'Dovetail mate', 'The queen’s swallow-tail', hasTheme('dovetailMate')],
  ],
  themes: [
    ['fork', 'Fork', 'Attack two things at once'], ['pin', 'Pin', 'Freeze a piece in place'], ['skewer', 'Skewer', 'Through one piece to another'],
    ['discoveredAttack', 'Discovered attack', 'Move one piece, unleash another'], ['doubleCheck', 'Double check', 'Two checks at once'],
    ['sacrifice', 'Sacrifice', 'Give material to win more'], ['deflection', 'Deflection', 'Pull a defender away'], ['attraction', 'Attraction', 'Lure a piece onto a bad square'],
    ['hangingPiece', 'Hanging piece', 'Grab what’s undefended'], ['trappedPiece', 'Trapped piece', 'Nowhere left to run'], ['promotion', 'Promotion', 'Push a pawn to the end'],
    ['intermezzo', 'In-between move', 'A stronger move first'], ['xRayAttack', 'X-ray', 'Attacking through a piece'], ['interference', 'Interference', 'Cut the defender’s line'],
    ['clearance', 'Clearance', 'Clear a square or line'], ['quietMove', 'Quiet move', 'No check, no capture, still wins'], ['defensiveMove', 'Defence', 'Find the only save'],
    ['zugzwang', 'Zugzwang', 'Any move makes it worse'], ['endgame', 'Endgames', 'Fewer pieces, precise play'], ['rookEndgame', 'Rook endgames', 'The most common endgame'],
  ].map(([k, n, d]) => [k, n, d, hasTheme(k)]),
};
const setOf = (mode, key) => SETS[mode]?.find(s => s[0] === key);
function spark(hist, w = 260, h = 44) {
  const pts = hist.slice(-60); if (pts.length < 2) return '';
  const rs = pts.map(x => x[1]), lo = Math.min(...rs) - 10, hi = Math.max(...rs) + 10;
  const d = pts.map((x, i) => `${(i / (pts.length - 1) * w).toFixed(1)},${(h - (x[1] - lo) / (hi - lo) * h).toFixed(1)}`).join(' ');
  return `<svg class="pz-spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><polyline points="${d}" fill="none" stroke="var(--acc)" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
}

export async function mount(el) {
  el.innerHTML = '<p class="boot">Loading puzzles…</p>';
  await loadPuzzles();
  let mode = app.puzzleMode || store.get('pzMode', 'rated'); app.puzzleMode = null;
  if (!MODES.some(m => m[0] === mode)) mode = 'rated';
  const S = { tok: 0, p: null, chess: null, solver: 'w', step: 0, counted: false, failed: false, done: false, hint: 0, rush: null, rushT: null };

  el.innerHTML = `
  <div class="game">
    <div class="bcol"><div class="brow"><div id="board" style="flex:1"></div></div></div>
    <aside class="side">
      <div class="seg pz-modes" id="pz-mode">${MODES.map(([k, t]) => `<button data-m="${k}">${t}${k === 'mistakes' && P.mistakes.length ? ` (${P.mistakes.length})` : ''}</button>`).join('')}</div>
      <div class="seg pz-diff" id="pz-diff" hidden>${DIFFS.map(([k, , t]) => `<button data-d="${k}">${t}</button>`).join('')}</div>
      <div class="panel"><div class="bd" id="pz-info"></div></div>
      <div class="pz-sets" id="pz-sets" hidden></div>
      <div class="pz-msg go" id="pz-msg"></div>
      <div class="row" id="pz-btns"></div>
    </aside>
  </div>`;
  const board = new Board($('#board', el), { onMove });
  const setsEl = $('#pz-sets', el), info = $('#pz-info', el), msgEl = $('#pz-msg', el), btns = $('#pz-btns', el);
  const msg = (kind, html) => { msgEl.className = 'pz-msg ' + kind; msgEl.innerHTML = html; msgEl.hidden = !html; };
  const buttons = list => {
    btns.innerHTML = list.map(([id, t, pri]) => `<button class="btn ${pri ? 'pri' : ''}" data-b="${id}">${t}</button>`).join('');
    $$('button', btns).forEach(b => b.onclick = () => ACT[b.dataset.b]?.());
  };

  // ---------- one puzzle ----------
  function load(p) {
    S.p = p; S.step = 0; S.counted = false; S.failed = false; S.done = false; S.hint = 0; S.bestWin = null;
    const tok = ++S.tok;
    S.chess = new Chess(p.fen);
    S.solver = p.last ? (S.chess.turn() === 'w' ? 'b' : 'w') : S.chess.turn();
    board.setOrientation(S.solver);
    board.set({ fen: p.fen, last: null, check: kingSq(S.chess), movable: null, dests: new Map(), arrows: [], marks: [], badge: null, animate: false, clearUser: true });
    const side = S.solver === 'w' ? 'White' : 'Black';
    if (p.last) {
      msg('go', 'Watch your opponent’s move…');
      setTimeout(() => { if (tok !== S.tok) return; play(p.last); arm(); msg('go', `<b>${side} to move.</b> ${p.mateIn ? `Find mate in ${p.mateIn}.` : 'Find the best move.'}`); }, 650);
    } else { arm(); msg('go', `<b>${side} to move.</b> Find a better move than the one you played.`); }
    if (mode !== 'rush') buttons([['hint', 'Hint'], ['solution', 'Show solution'], ['skip', 'Skip']]);
    renderInfo();
  }
  function play(uci) {
    let m; try { m = S.chess.move(uciObj(uci)); } catch { return null; }
    sound.forMove(m);
    board.set({ fen: S.chess.fen(), last: [m.from, m.to], check: kingSq(S.chess) });
    return m;
  }
  function arm() { board.set({ movable: S.solver, dests: destsOf(S.chess) }); }
  function disarm() { board.set({ movable: null, dests: new Map() }); }

  async function onMove(from, to, promo) {
    if (S.done || S.chess.turn() !== S.solver) return;
    const fenBefore = S.chess.fen();
    let m; try { m = S.chess.move({ from, to, promotion: promo }); } catch { board.set({ fen: S.chess.fen() }); return; }
    const uci = m.from + m.to + (m.promotion || '');
    sound.forMove(m);
    board.set({ fen: S.chess.fen(), last: [m.from, m.to], check: kingSq(S.chess), marks: [], arrows: [] });
    disarm();
    const tok = S.tok;
    let ok = uci === S.p.moves[S.step] || S.chess.isCheckmate();
    if (!ok && S.p.mistake) ok = await goodEnough(fenBefore, tok);
    if (tok !== S.tok) return;
    if (!ok) return wrong(fenBefore);
    S.step++;
    if (S.chess.isCheckmate() || S.step >= S.p.moves.length) return solved();
    msg('ok', 'Best move! Keep going.');
    setTimeout(() => {
      if (tok !== S.tok) return;
      play(S.p.moves[S.step]); S.step++;
      if (S.step >= S.p.moves.length) return solved();
      arm(); msg('go', 'Now find the next move.');
    }, 450);
  }
  // for your own mistakes, any move close to the engine's best counts
  async function goodEnough(fenBefore, tok) {
    msg('go', 'Checking your move…');
    const think = engine('think');
    if (S.bestWin == null) { const r = await think.analyse(fenBefore, { depth: 12 }); S.bestWin = r.lines[0] ? winPct(scoreW(r.lines[0])) : 50; }
    if (tok !== S.tok) return false;
    const c = new Chess(S.chess.fen());
    let w;
    if (c.isGameOver()) w = c.isCheckmate() ? (c.turn() === 'w' ? 0 : 100) : 50;
    else { const r = await think.analyse(c.fen(), { depth: 12 }); w = r.lines[0] ? winPct(scoreW(r.lines[0])) : 50; }
    const mine = v => (S.solver === 'w' ? v : 100 - v);
    return mine(w) >= mine(S.bestWin) - 4;
  }

  function wrong(fenBefore) {
    S.failed = true; result(false);
    sound.bad();
    if (mode === 'rush') { rushNext(false); return; }
    msg('no', 'That’s not it. Try again, or look at the solution.');
    const tok = S.tok;
    setTimeout(() => { if (tok !== S.tok) return; S.chess.load(fenBefore); board.set({ fen: fenBefore, check: kingSq(S.chess), last: null }); arm(); }, 700);
  }
  function solved() {
    S.done = true; disarm();
    result(true);
    sound.good();
    if (mode === 'rush') { rushNext(true); return; }
    const themes = S.p.themes?.length ? ` <span class="mut small">${S.p.themes.map(esc).join(' · ')}</span>` : '';
    msg('ok', `${S.failed || S.hint ? 'Solved — but it won’t count as clean.' : 'Solved!'}${themes}`);
    buttons(mode === 'daily' ? [['rated', 'Play rated puzzles', 1]] : [['next', 'Next puzzle', 1], ['analyse', 'Analyse']]);
    renderInfo();
  }

  // the first attempt at a puzzle is the one that counts
  function result(win) {
    if (S.counted) return; S.counted = true;
    const pz = P.puzzle, p = S.p;
    if (RATED.has(mode) && p.rating) {
      const exp = 1 / (1 + 10 ** ((p.rating - pz.rating) / 400));
      const d = K * ((win ? 1 : 0) - exp);
      pz.rating = Math.max(100, pz.rating + d); S.delta = d;
      pz.hist.push([Date.now(), Math.round(pz.rating)]); if (pz.hist.length > 500) pz.hist.splice(0, pz.hist.length - 500);
      pz.seen.push(p.id); if (pz.seen.length > 3000) pz.seen.splice(0, pz.seen.length - 3000);
      for (const t of p.themes || []) { const s = pz.th[t] || (pz.th[t] = [0, 0]); s[1]++; if (win) s[0]++; }
      if (p.mateIn) { const t = 'mateIn' + Math.min(5, p.mateIn); if (!p.themes?.includes(t)) { const s = pz.th[t] || (pz.th[t] = [0, 0]); s[1]++; if (win) s[0]++; } }
    }
    if (win && !S.failed && !S.hint && p.id && !pz.won.includes(p.id)) { pz.won.push(p.id); if (pz.won.length > 20000) pz.won.shift(); }
    if (win) {
      pz.solved++;
      if (mode !== 'rush') { pz.streak++; pz.bestStreak = Math.max(pz.bestStreak, pz.streak); }
      if (mode === 'daily') pz.daily = new Date().toDateString();
      if (mode === 'mistakes') P.mistakes = P.mistakes.filter(x => x !== p.mistake);
    } else if (mode !== 'rush') pz.streak = 0;
    if (pz.solved >= 10) unlock('pz10');
    if (pz.solved >= 100) unlock('pz100');
    if (pz.streak >= 5) unlock('pzstreak');
    save();
    if (win && RATED.has(mode)) addXP(6, 'Puzzle solved');
    if (win && mode === 'daily') addXP(15, 'Daily puzzle solved');
    if (win && mode === 'mistakes') addXP(8, 'Fixed one of your mistakes');
  }

  // ---------- info panel ----------
  function renderInfo() {
    const pz = P.puzzle;
    if (RATED.has(mode)) {
      const d = S.counted && S.delta != null ? Math.round(S.delta) : null;
      const set = setOf(mode, S.set);
      let head = '';
      if (set) {
        const all = DB.filter(set[3]), won = new Set(pz.won), n = all.filter(p => won.has(p.id)).length;
        head = `<div class="pz-sethd"><div><b>${esc(set[1])}</b><div class="mut small">${n} of ${all.length} solved</div></div><button class="btn sm ghost" id="pz-change">All ${mode === 'mates' ? 'checkmates' : 'themes'}</button></div><div class="pz-prog"><i style="width:${all.length ? n / all.length * 100 : 0}%"></i></div>`;
      }
      info.innerHTML = `${head}<div class="pz-top"><div><div class="pz-rating">${Math.round(pz.rating)}${d != null ? ` <span class="small" style="color:${d >= 0 ? 'var(--good)' : 'var(--bad)'}">${d >= 0 ? '+' : ''}${d}</span>` : ''}</div><div class="mut small">Your puzzle rating</div></div>
        <div class="mut small" style="margin-left:auto;text-align:right">${S.p ? `Puzzle rated <b style="color:var(--ink)">${S.p.rating ?? '—'}</b><br>` : ''}Solved ${pz.solved} · Streak ${pz.streak} · Best ${pz.bestStreak}</div></div>${spark(pz.hist)}`;
      $('#pz-change', info)?.addEventListener('click', () => { S.set = null; store.set('pzSet:' + mode, null); start(); });
    } else if (mode === 'daily') {
      const done = pz.daily === new Date().toDateString();
      info.innerHTML = `<div class="pz-top"><div><b style="font-size:18px">Daily puzzle</b><div class="mut small">${new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</div></div><span class="chip" style="margin-left:auto">${done ? 'Solved today' : `Rated ${S.p?.rating ?? ''}`}</span></div>`;
    } else if (mode === 'mistakes') {
      const m = S.p?.mistake;
      info.innerHTML = m ? `<b>From your game${m.vs ? ` vs ${esc(m.vs)}` : ''}</b>${m.ts ? ` <span class="mut small">· ${fmtDate(m.ts)}</span>` : ''}<p class="small mut" style="margin:6px 0 0">You played <b style="color:var(--ink)">${esc(m.played)}</b>${m.cls ? ` (${esc(m.cls)})` : ''}. ${P.mistakes.length} saved position${P.mistakes.length === 1 ? '' : 's'} left.</p>` : '';
    } else if (mode === 'rush') renderRush();
  }

  // ---------- modes ----------
  // nearest-rated puzzle you haven't tried yet; the difficulty setting shifts the target like on Lichess
  function pickFrom(list) {
    const off = (DIFFS.find(d => d[0] === S.diff) || DIFFS[2])[1];
    const r = P.puzzle.rating + off, seen = new Set(P.puzzle.seen), won = new Set(P.puzzle.won);
    let pool = list.filter(p => !seen.has(p.id));
    if (!pool.length) pool = list.filter(p => !won.has(p.id));
    if (!pool.length) pool = list.slice();
    pool.sort((a, b) => Math.abs(a.rating - r) - Math.abs(b.rating - r));
    return pick(pool.slice(0, 8));
  }
  function startRated() { if (!DB.length) return empty('No puzzles found. Check that data/puzzles.json is there.'); load(pickFrom(DB)); }
  function startSet() {
    const set = setOf(mode, S.set);
    if (!set) return showSets();
    const list = DB.filter(set[3]);
    if (!list.length) { S.set = null; return showSets(); }
    setsEl.hidden = true; load(pickFrom(list));
  }
  // grid of collections with how many you've solved and your success rate
  function showSets() {
    S.tok++; S.p = null; disarm();
    board.set({ fen: '8/8/8/8/8/8/8/8 w - - 0 1', last: null, check: null, arrows: [], marks: [], animate: false });
    msg('', ''); buttons([]);
    renderInfo();
    const won = new Set(P.puzzle.won), th = P.puzzle.th;
    const rows = SETS[mode].map(([k, n, d, test]) => {
      const all = DB.filter(test); if (!all.length) return '';
      const done = all.filter(p => won.has(p.id)).length, st = th[k], pct = st && st[1] ? Math.round(st[0] / st[1] * 100) : null;
      const rs = all.map(p => p.rating);
      return `<button class="pzset" data-k="${k}"><b>${esc(n)}</b><span class="pzset-meta"><span>${done}/${all.length}</span><span>${Math.min(...rs)}–${Math.max(...rs)}</span>${pct != null ? `<span class="${pct >= 60 ? 'good' : pct < 40 ? 'bad' : ''}">${pct}% right</span>` : ''}</span><span class="pz-prog"><i style="width:${done / all.length * 100}%"></i></span></button>`;
    }).join('');
    setsEl.innerHTML = `<div class="pzset-grid">${rows}</div>`;
    setsEl.hidden = false;
    $$('.pzset', setsEl).forEach(b => b.onclick = () => { S.set = b.dataset.k; store.set('pzSet:' + mode, S.set); startSet(); });
  }
  function startDaily() { if (!DB.length) return empty('No puzzles found.'); load(dailyRaw()); }
  function startMistakes() {
    if (!P.mistakes.length) return empty('No saved mistakes yet. When you review a game, your mistakes and blunders are saved here so you can practise finding the better move.', [['review', 'Review a game', 1]]);
    const m = P.mistakes[0];
    load({ id: 'm' + (m.ts || 0), fen: m.fen, last: null, moves: [m.best], rating: null, themes: [], mistake: m });
  }
  function empty(text, b = []) {
    S.tok++; S.p = null; disarm();
    board.set({ fen: '8/8/8/8/8/8/8/8 w - - 0 1', last: null, check: null, arrows: [], marks: [], animate: false });
    info.innerHTML = ''; msg('go', esc(text)); buttons(b);
  }

  // Puzzle Rush: 3 minutes, 3 strikes, rising difficulty
  function rushIntro() {
    S.tok++; clearInterval(S.rushT); S.rush = null; disarm();
    const b = DB.find(p => p.rating >= 600) || DB[0];
    if (b) { board.setOrientation('w'); board.set({ fen: afterLast(b), last: null, check: null, arrows: [], marks: [], animate: false }); }
    info.innerHTML = `<div class="pz-top"><div><b style="font-size:20px">Puzzle Rush</b><div class="mut small">3 minutes · 3 strikes · they get harder</div></div><div style="margin-left:auto;text-align:right"><div class="big-num" style="font-size:34px">${P.puzzle.rushBest}</div><div class="mut small">Your best</div></div></div>`;
    msg('go', 'Solve as many as you can. A wrong move is a strike and skips to the next puzzle.');
    buttons([['rushgo', 'Start Rush', 1]]);
  }
  function rushStart() {
    S.rush = { score: 0, strikes: 0, end: Date.now() + 180000, res: [], used: new Set() };
    clearInterval(S.rushT); S.rushT = setInterval(() => { if (!S.rush) return; if (Date.now() >= S.rush.end) rushEnd(); else renderRush(); }, 200);
    buttons([['rushstop', 'End run']]);
    rushLoad();
  }
  function rushLoad() {
    const R = S.rush, target = 450 + R.score * 55;
    const pool = DB.filter(p => !R.used.has(p.id)).sort((a, b) => Math.abs(a.rating - target) - Math.abs(b.rating - target)).slice(0, 5);
    if (!pool.length) return rushEnd();
    const p = pick(pool); R.used.add(p.id); load(p);
  }
  function rushNext(ok) {
    const R = S.rush; if (!R) return;
    R.res.push(ok); if (ok) R.score++; else R.strikes++;
    renderRush();
    if (R.strikes >= 3) { setTimeout(rushEnd, 500); return; }
    const tok = S.tok; setTimeout(() => { if (tok === S.tok && S.rush) rushLoad(); }, ok ? 350 : 800);
  }
  function renderRush() {
    const R = S.rush; if (!R) return;
    const left = Math.max(0, R.end - Date.now()), s = Math.ceil(left / 1000);
    info.innerHTML = `<div class="pz-top"><div class="big-num" style="${s <= 20 ? 'color:var(--bad)' : ''}">${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}</div><div style="margin-left:auto;text-align:right"><div class="big-num" style="font-size:40px">${R.score}</div><div class="mut small">Score</div></div></div>
      <div class="strikes" style="margin:10px 0">${[0, 1, 2].map(i => `<i class="${i < R.strikes ? 'x' : ''}"></i>`).join('')}</div>
      <div class="rushbar">${R.res.map((ok, i) => `<i class="${ok ? 'ok' : 'no'}">${ok ? i + 1 : '✕'}</i>`).join('')}</div>`;
  }
  function rushEnd() {
    const R = S.rush; if (!R) return;
    clearInterval(S.rushT); S.rush = null; S.tok++; disarm();
    const best = R.score > P.puzzle.rushBest; if (best) P.puzzle.rushBest = R.score;
    if (R.score >= 15) unlock('rush15');
    save();
    if (R.score) addXP(Math.max(5, R.score * 2), `Puzzle Rush: ${R.score}`);
    modal(`<div class="res-hd"><h2>Rush over</h2><div class="big-num">${R.score}</div><p class="mut" style="margin:0">${best ? 'A new personal best!' : `Your best is ${P.puzzle.rushBest}.`}</p></div>
      <div class="row" style="justify-content:center;margin-top:16px"><button class="btn pri" id="again">Go again</button><button class="btn ghost" id="cl">Close</button></div>`, (d, close) => {
      $('#again', d).onclick = () => { close(); rushStart(); };
      $('#cl', d).onclick = () => { close(); rushIntro(); };
    });
  }

  // ---------- actions ----------
  const ACT = {
    next: () => start(),
    skip: () => { if (!S.done) result(false); start(); },
    rated: () => setMode('rated'),
    review: () => { location.hash = 'review'; },
    rushgo: rushStart,
    rushstop: rushEnd,
    analyse: () => { app.analysisFen = S.p.fen; location.hash = 'analysis'; },
    hint() {
      if (S.done || !S.p || S.chess.turn() !== S.solver) return;
      const mv = S.p.moves[S.step];
      if (!S.hint) { result(false); S.failed = true; S.hint = 1; board.set({ marks: [mv.slice(0, 2)] }); msg('go', 'Look at the highlighted piece. Hints mean this one won’t count as solved.'); renderInfo(); }
      else board.set({ marks: [], arrows: [{ from: mv.slice(0, 2), to: mv.slice(2, 4), c: 'g' }] });
    },
    async solution() {
      if (S.done || !S.p) return;
      result(false); S.failed = true; S.done = true; disarm(); renderInfo();
      const tok = S.tok;
      while (S.step < S.p.moves.length) {
        if (S.chess.turn() !== S.solver && S.step === 0) break;
        const mv = S.p.moves[S.step];
        board.set({ arrows: [{ from: mv.slice(0, 2), to: mv.slice(2, 4), c: 'g' }] });
        await new Promise(r => setTimeout(r, 650)); if (tok !== S.tok) return;
        board.set({ arrows: [] }); play(mv); S.step++;
        await new Promise(r => setTimeout(r, 450)); if (tok !== S.tok) return;
      }
      msg('no', 'That was the solution.');
      buttons(mode === 'daily' ? [['rated', 'Play rated puzzles', 1]] : [['next', 'Next puzzle', 1], ['analyse', 'Analyse']]);
    },
  };

  function start() {
    setsEl.hidden = true;
    $('#pz-diff', el).hidden = !RATED.has(mode);
    if (mode === 'rated') startRated();
    else if (mode === 'mates' || mode === 'themes') { S.set = store.get('pzSet:' + mode, null); startSet(); }
    else if (mode === 'daily') startDaily();
    else if (mode === 'mistakes') startMistakes();
    else rushIntro();
  }
  function setMode(m) {
    if (S.rush) { clearInterval(S.rushT); S.rush = null; }
    mode = m; store.set('pzMode', m);
    $$('#pz-mode button', el).forEach(b => b.classList.toggle('on', b.dataset.m === m));
    start();
  }
  $$('#pz-mode button', el).forEach(b => b.onclick = () => setMode(b.dataset.m));
  const setDiff = d => { S.diff = d; store.set('pzDiff', d); $$('#pz-diff button', el).forEach(b => b.classList.toggle('on', b.dataset.d === d)); };
  setDiff(store.get('pzDiff', 'normal'));
  // a new difficulty takes effect now unless you're midway through a puzzle you've already attempted
  $$('#pz-diff button', el).forEach(b => b.onclick = () => { setDiff(b.dataset.d); if (S.done || !S.counted) start(); });
  setMode(mode);

  return () => { S.tok++; clearInterval(S.rushT); S.rush = null; engine('think').stop(); };
}
