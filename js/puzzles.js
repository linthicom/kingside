// Puzzles: a Glicko-2 puzzle rating like Lichess, checkmate and theme collections, Puzzle Rush,
// the daily puzzle, and positions from your own reviewed mistakes.
import { Chess } from './chess.js';
import { $, $$, esc, store, sound, modal, dayNumber, pick, fmtDate, clamp, clsIcon, fetchRetry } from './util.js';
import { Board, destsOf, kingSq, fenPieces } from './board.js';
import { P, save, addXP, unlock } from './progress.js';
import { engine } from './engine.js';
import { scoreW, winPct, evalLabel, classifyGame, explain } from './core.js';
import { app } from './app.js';

let DB = null, dbP = null;
export function loadPuzzles() {
  if (!dbP) dbP = fetchRetry(new URL('../data/puzzles.json', import.meta.url), { cache: 'no-cache' }).then(r => r.json())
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

// ---------- rating: Glicko-2, the system Lichess uses for puzzles ----------
// Everyone starts at 1000 with a wide deviation, so early results swing the rating a lot;
// the deviation shrinks as you play and the swings settle to roughly ±10.
const GL = { scale: 173.7178, tau: 0.75, minRd: 45, maxRd: 350, maxVol: 0.1, pzRd: 80, maxDelta: 250, floor: 400 };
export const PROVISIONAL_RD = 110;
export const isProvisional = (pz = P.puzzle) => !(pz.rd <= PROVISIONAL_RD);
/** "1000?" while provisional, "1234" after */
export const puzzleRatingLabel = (pz = P.puzzle) => `${Math.round(pz.rating)}${isProvisional(pz) ? '?' : ''}`;

function glicko2(r, rd, vol, oppR, oppRd, score) {
  const S = GL.scale, mu = (r - 1500) / S, phi = rd / S, muj = (oppR - 1500) / S, phij = oppRd / S;
  const g = 1 / Math.sqrt(1 + 3 * phij * phij / (Math.PI * Math.PI));
  const E = 1 / (1 + Math.exp(-g * (mu - muj)));
  const v = 1 / (g * g * E * (1 - E));
  const delta = v * g * (score - E);
  // new volatility (Illinois iteration from Glickman's paper)
  const a = Math.log(vol * vol), t2 = GL.tau * GL.tau, p2 = phi * phi;
  const f = x => { const ex = Math.exp(x); return ex * (delta * delta - p2 - v - ex) / (2 * (p2 + v + ex) ** 2) - (x - a) / t2; };
  let A = a, B;
  if (delta * delta > p2 + v) B = Math.log(delta * delta - p2 - v);
  else { let k = 1; while (f(a - k * GL.tau) < 0 && k < 50) k++; B = a - k * GL.tau; }
  let fA = f(A), fB = f(B);
  for (let i = 0; Math.abs(B - A) > 1e-6 && i < 100; i++) {
    const C = A + (A - B) * fA / (fB - fA), fC = f(C);
    if (fC * fB <= 0) { A = B; fA = fB; } else fA /= 2;
    B = C; fB = fC;
  }
  const vol2 = Math.min(GL.maxVol, Math.exp(A / 2));
  const phiStar = Math.sqrt(p2 + vol2 * vol2);
  const phi2 = 1 / Math.sqrt(1 / (phiStar * phiStar) + 1 / v);
  const mu2 = mu + phi2 * phi2 * g * (score - E);
  return { r: 1500 + S * mu2, rd: clamp(S * phi2, GL.minRd, GL.maxRd), vol: vol2 };
}

// ---------- modes and collections ----------
const MODES = [['rated', 'Rated'], ['mates', 'Mates'], ['themes', 'Themes'], ['rush', 'Rush'], ['daily', 'Daily'], ['mistakes', 'Mistakes']];
const RATED = new Set(['rated', 'mates', 'themes']);
const DIFFS = [['easiest', -600, 'Easiest'], ['easier', -300, 'Easier'], ['normal', 0, 'Normal'], ['harder', 300, 'Harder'], ['hardest', 600, 'Hardest']];
const mateIn = n => p => n >= 5 ? p.mateIn >= 5 : p.mateIn === n;
const hasTheme = t => p => p.themes?.includes(t);
// [key, name, blurb, test]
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
const SET_TITLE = { mates: 'Checkmates', themes: 'Themes' };
const SET_BLURB = { mates: 'Pick a mating pattern. Puzzles are matched to your rating.', themes: 'Pick a tactic to drill. Puzzles are matched to your rating.' };
const THEME_NAMES = { mateIn1: 'Mate in 1', mateIn2: 'Mate in 2', mateIn3: 'Mate in 3', mateIn4: 'Mate in 4', mateIn5: 'Mate in 5+', oneMove: 'One-mover', short: 'Short', long: 'Long', veryLong: 'Very long', crushing: 'Crushing', advantage: 'Advantage', equality: 'Equality', middlegame: 'Middlegame', opening: 'Opening', master: 'Master game' };
const themeName = k => THEME_NAMES[k] || [...SETS.mates, ...SETS.themes].find(s => s[0] === k)?.[1] || k.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, c => c.toUpperCase()).replace(/ ([A-Z])(?=[a-z])/g, (m, c) => ' ' + c.toLowerCase());
const setOf = (mode, key) => SETS[mode]?.find(s => s[0] === key);
const LISTS = new Map();
const listOf = set => { if (!LISTS.has(set[0])) LISTS.set(set[0], DB.filter(set[3])); return LISTS.get(set[0]); };

function spark(hist) {
  const pts = hist.slice(-80);
  if (pts.length < 2) return `<div class="pz-spark empty">Your rating graph fills in as you solve.</div>`;
  const w = 300, h = 56, rs = pts.map(x => x[1]), lo = Math.min(...rs) - 8, hi = Math.max(...rs) + 8;
  const xy = pts.map((x, i) => [i / (pts.length - 1) * w, h - 4 - (x[1] - lo) / (hi - lo) * (h - 8)]);
  const d = xy.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  return `<svg class="pz-spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-label="Puzzle rating history">
    <polygon points="0,${h} ${d} ${w},${h}" fill="var(--acc)" opacity=".1"/>
    <polyline points="${d}" fill="none" stroke="var(--acc)" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`;
}
const chevron = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"/></svg>';

export async function mount(el) {
  el.innerHTML = '<p class="boot">Loading puzzles…</p>';
  await loadPuzzles();
  let mode = app.puzzleMode || store.get('pzMode', 'rated'); app.puzzleMode = null;
  if (!MODES.some(m => m[0] === mode)) mode = 'rated';
  const S = { tok: 0, p: null, chess: null, solver: 'w', step: 0, counted: false, failed: false, done: false, hint: 0, delta: null, rush: null, rushT: null, set: {}, keep: {}, browsing: false };

  el.innerHTML = `
  <div class="game pz">
    <div class="bcol"><div class="brow"><div class="pz-stage">
      <div id="board"></div>
      <div class="pz-coll" id="pz-coll" hidden></div>
    </div></div></div>
    <aside class="side pz-side">
      <div class="pz-tabs" id="pz-tabs" role="tablist" aria-label="Puzzle modes">
        <i class="pz-ind" aria-hidden="true"></i>
        ${MODES.map(([k, t]) => `<button role="tab" data-m="${k}" aria-selected="false" tabindex="-1">${t}${k === 'mistakes' ? '<span class="pz-count" id="pz-mcount"></span>' : ''}</button>`).join('')}
      </div>
      <div class="panel pz-card" id="pz-info"></div>
      <div class="pz-msg go" id="pz-msg"><b></b><span></span></div>
      <div class="pz-btns" id="pz-btns"></div>
      <div class="pz-explore" hidden>
        <span aria-live="polite"></span>
        <button class="btn sm" type="button">Undo</button>
      </div>
      <div class="pz-diffrow" id="pz-diffrow"><span>Difficulty</span><div class="seg" id="pz-diff">${DIFFS.map(([k, , t]) => `<button data-d="${k}">${t}</button>`).join('')}</div></div>
    </aside>
  </div>`;
  const board = new Board($('#board', el), { onMove });
  const tabs = $('#pz-tabs', el), ind = $('.pz-ind', tabs), coll = $('#pz-coll', el);
  const info = $('#pz-info', el), msgEl = $('#pz-msg', el), btns = $('#pz-btns', el), diffRow = $('#pz-diffrow', el);
  const explore = $('.pz-explore', el), undo = $('button', explore);
  let extraMoves = 0;
  const msg = (kind, main = '', sub = '') => { msgEl.className = 'pz-msg ' + kind; msgEl.firstChild.innerHTML = main; msgEl.lastChild.innerHTML = sub; };
  const buttons = list => {
    explore.hidden = true;
    extraMoves = 0;
    btns.innerHTML = list.map(([id, t, pri]) => `<button class="btn ${pri ? 'pri' : ''}" data-b="${id}">${t}</button>`).join('');
    $$('button', btns).forEach(b => b.onclick = () => ACT[b.dataset.b]?.());
  };
  const mcount = () => { const n = P.mistakes.length; $('#pz-mcount', el).textContent = n ? n : ''; };
  mcount();

  // ---------- one puzzle ----------
  function load(p, resume) {
    S.p = p; S.free = null; S.step = 0; S.counted = false; S.failed = false; S.done = false; S.hint = 0; S.bestWin = null; S.delta = null;
    if (resume) Object.assign(S, resume);
    S.browsing = false;
    const tok = ++S.tok;
    showColl(false);
    S.chess = new Chess(p.fen);
    S.solver = p.last ? (S.chess.turn() === 'w' ? 'b' : 'w') : S.chess.turn();
    board.setOrientation(S.solver);
    board.cancelPremoves();
    // you can pick a piece up (as a premove) while the opponent's move is still coming in
    board.set({ fen: p.fen, last: null, check: kingSq(S.chess), movable: null, premovable: S.solver, dests: new Map(), arrows: [], marks: [], badge: null, animate: false, clearUser: true });
    const side = S.solver === 'w' ? 'White' : 'Black';
    const task = p.mistake ? 'Find a better move than the one you played.' : p.mateIn ? `Find mate in ${p.mateIn}.` : 'Find the best move.';
    if (p.last) {
      msg('go', 'Your opponent moves…', task);
      setTimeout(() => { if (tok !== S.tok) return; play(p.last); arm(); msg('go', `${side} to move`, task); }, 500);
    } else { arm(); msg('go', `${side} to move`, task); }
    if (mode !== 'rush') buttons(mode === 'daily' ? [['hint', 'Hint'], ['solution', 'Solution']] : [['hint', 'Hint'], ['solution', 'Solution'], ['skip', 'Skip']]);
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
    if (S.free) return freeMove(from, to, promo);
    if (!explore.hidden) {
      if (play(from + to + (promo || ''))) extraMoves++;
      return exploreTurn();
    }
    if (S.done || !S.p || S.chess.turn() !== S.solver) return;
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
    msg('ok', 'Best move', 'Keep going.');
    setTimeout(() => {
      if (tok !== S.tok) return;
      play(S.p.moves[S.step]); S.step++;
      if (S.step >= S.p.moves.length) return solved();
      arm(); msg('go', 'Your move', 'Find the next one.');
    }, 400);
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

// ---------- play on: after a puzzle, keep playing against the engine to see why the line works ----------
  async function evalPos(fen) {
    const F = S.free; if (F.cache[fen]) return F.cache[fen];
    const c = new Chess(fen); let p;
    if (c.isCheckmate()) p = { fen, lines: [], win: c.turn() === 'w' ? 0 : 100 };
    else if (c.isGameOver()) p = { fen, lines: [], win: 50 };
    else { const r = await engine('think').analyse(fen, { depth: 12, multipv: 2 }); p = { fen, lines: r.lines.map(l => ({ move: l.move, cp: l.cp, mate: l.mate, pv: l.pv.slice(0, 8), depth: l.depth })), win: r.lines.length ? winPct(scoreW(r.lines[0])) : 50 }; }
    return (F.cache[fen] = p);
  }
  const evalText = p => p.lines.length ? `Eval ${evalLabel(p.lines[0])}` : '';
  function freeOver() {
    if (!S.chess.isGameOver()) return false;
    const mate = S.chess.isCheckmate(), youWon = mate && S.chess.turn() !== S.solver;
    msg(youWon ? 'ok' : mate ? 'no' : 'go', mate ? (youWon ? 'Checkmate. You converted it.' : 'Checkmated') : 'Draw', 'Take back to try another way, or go to the next puzzle.');
    return true;
  }
  function freeArm(main, sub) {
    if (freeOver()) return;
    msg('go', main || 'Your move', sub || 'Play on from here. The engine answers every move.');
    arm();
  }
  // Both sides are playable after scoring. Only Play on hands the other side to Stockfish.
  function doneButtons() {
    const on = S.chess.isGameOver() ? [] : [['playon', 'Play on']];
    buttons(mode === 'daily' ? [['rated', 'Play rated puzzles', 1], ...on] : [['next', 'Next puzzle', 1], ...on, ['analyse', 'Analyse']]);
    if (on.length) {
      explore.hidden = false;
      exploreTurn();
    }
  }
  function exploreTurn() {
    const over = S.chess.isGameOver(), turn = S.chess.turn();
    const side = turn === 'w' ? 'White' : 'Black';
    $('span', explore).textContent = over ? (S.chess.isCheckmate() ? 'Checkmate' : 'Draw') : `${side} to move · You control both sides`;
    undo.hidden = !extraMoves;
    $('[data-b="playon"]', btns).hidden = over;
    board.set({ movable: over ? null : turn, dests: over ? new Map() : destsOf(S.chess), marks: [], arrows: [], clearUser: true });
  }
  undo.onclick = () => {
    if (!extraMoves) return;
    S.chess.undo();
    extraMoves--;
    redrawAfterUndo();
    exploreTurn();
  };
  async function playOn() {
    const tok = ++S.tok;
    disarm();
    S.free = { cache: {}, start: S.chess.history().length, busy: false };
    board.set({ arrows: [], marks: [], clearUser: true });
    buttons([['next', 'Next puzzle', 1], ['freebest', 'Show best'], ['freeback', 'Take back']]);
    if (freeOver()) return;
    if (S.chess.turn() !== S.solver) await freeReply(tok, null);
    else { const p = await evalPos(S.chess.fen()); if (tok === S.tok) freeArm('Your move', `${evalText(p)}. Play on from here; the engine answers every move.`); }
  }
  async function freeMove(from, to, promo) {
    const F = S.free; if (F.busy || S.chess.turn() !== S.solver) return;
    const before = S.chess.fen();
    let m; try { m = S.chess.move({ from, to, promotion: promo }); } catch { board.set({ fen: S.chess.fen() }); return; }
    sound.forMove(m);
    board.set({ fen: S.chess.fen(), last: [m.from, m.to], check: kingSq(S.chess), arrows: [], marks: [] });
    disarm(); F.busy = true;
    const tok = S.tok;
    msg('go', 'Checking your move…', '');
    const P0 = await evalPos(before), Q0 = await evalPos(S.chess.fen());
    if (tok !== S.tok) return;
    const row = classifyGame([P0, Q0], [m]).moves[0];
    const ex = explain(P0, Q0, m, row, 'the engine');
    await freeReply(tok, { title: `${clsIcon(row.cls)} ${esc(ex.title)}`, why: esc(ex.text) });
  }
  async function freeReply(tok, note) {
    const F = S.free; F.busy = true;
    if (freeOver()) { F.busy = false; if (note) msg(msgEl.className.split(' ')[1], note.title, note.why); return; }
    const t0 = performance.now();
    const p = await evalPos(S.chess.fen());
    const wait = 350 - (performance.now() - t0); if (wait > 0) await new Promise(r => setTimeout(r, wait));
    if (tok !== S.tok) return;
    const mv = p.lines[0]?.move; const m = mv ? play(mv) : null;
    F.busy = false;
    const after = await evalPos(S.chess.fen()); if (tok !== S.tok) return;
    const reply = m ? `The engine replied ${esc(m.san)}. ${evalText(after)}.` : '';
    if (note) freeArm(note.title, `${note.why} ${reply}`); else freeArm('Your move', reply);
  }
  async function freeBest() {
    if (!S.free || S.free.busy || S.chess.turn() !== S.solver || S.chess.isGameOver()) return;
    const tok = S.tok, p = await evalPos(S.chess.fen()); if (tok !== S.tok || !p.lines[0]) return;
    const best = p.lines[0], c = new Chess(S.chess.fen()), san = c.move(uciObj(best.move))?.san;
    board.set({ arrows: [{ from: best.move.slice(0, 2), to: best.move.slice(2, 4), c: 'g' }] });
    msg('go', `Best here: ${esc(san || best.move)}`, `${evalText(p)}. Line: ${esc(pvLine(S.chess.fen(), best.pv))}`);
  }
  function pvLine(fen, pv) { const c = new Chess(fen), out = []; for (const u of pv.slice(0, 6)) { try { out.push(c.move(uciObj(u)).san); } catch { break; } } return out.join(' '); }
  function freeBack() {
    const F = S.free; if (!F || F.busy) return;
    const n = S.chess.history().length - F.start; if (n <= 0) return;
    S.tok++;
    S.chess.undo(); if (S.chess.turn() !== S.solver && S.chess.history().length > F.start) S.chess.undo();
    redrawAfterUndo();
    if (S.chess.turn() === S.solver) freeArm('Your move', 'Try a different move.');
    else freeReply(S.tok, null);
  }
  function redrawAfterUndo() {
    const h = S.chess.history({ verbose: true }), last = h[h.length - 1];
    board.set({ fen: S.chess.fen(), last: last ? [last.from, last.to] : null, check: kingSq(S.chess), arrows: [], marks: [] });
  }


  function wrong(fenBefore) {
    board.cancelPremoves();
    const first = !S.counted;
    S.failed = true; result(false);
    sound.bad();
    if (mode === 'rush') { rushNext(false); return; }
    msg('no', 'Not the move', first && S.delta != null ? `Rating ${fmtDelta(S.delta)}. Try again, or see the solution.` : 'Try again, or see the solution.');
    const tok = S.tok;
    setTimeout(() => { if (tok !== S.tok) return; S.chess.load(fenBefore); board.set({ fen: fenBefore, check: kingSq(S.chess), last: null }); arm(); }, 600);
  }
  function solved() {
    board.set({ premovable: null });
    S.done = true; disarm();
    const clean = !S.counted;
    result(true);
    sound.good();
    if (mode === 'rush') { rushNext(true); return; }
    delete S.keep[mode];
    const themes = S.p.themes?.length ? S.p.themes.map(themeName).map(esc).join(' · ') : '';
    const gain = clean && S.delta != null ? ` <span class="pz-d up">${fmtDelta(S.delta)}</span>` : '';
    msg('ok', `${clean ? 'Solved' : 'Solved, counted as a miss'}${gain}`, themes);
    doneButtons();
    renderInfo();
  }
  const fmtDelta = d => { const n = Math.round(d); return n >= 0 ? `+${n}` : `−${-n}`; };

  // the first attempt at a puzzle is the one that counts
  function result(win) {
    if (S.counted) return; S.counted = true;
    const pz = P.puzzle, p = S.p;
    if (RATED.has(mode) && p.rating) {
      const before = pz.rating;
      const g = glicko2(pz.rating, pz.rd, pz.vol, p.rating, GL.pzRd, win ? 1 : 0);
      const d = clamp(g.r - before, -GL.maxDelta, GL.maxDelta);
      pz.rating = Math.max(GL.floor, before + d); pz.rd = g.rd; pz.vol = g.vol; pz.nb = (pz.nb || 0) + 1;
      S.delta = pz.rating - before;
      if (!pz.hist.length) pz.hist.push([Date.now() - 1, Math.round(before)]); // so the graph has a start point
      pz.hist.push([Date.now(), Math.round(pz.rating)]); if (pz.hist.length > 500) pz.hist.splice(0, pz.hist.length - 500);
      for (const t of p.themes || []) { const s = pz.th[t] || (pz.th[t] = [0, 0]); s[1]++; if (win) s[0]++; }
      if (p.mateIn) { const t = 'mateIn' + Math.min(5, p.mateIn); if (!p.themes?.includes(t)) { const s = pz.th[t] || (pz.th[t] = [0, 0]); s[1]++; if (win) s[0]++; } }
    }
    if (p.id && mode !== 'mistakes' && !pz.seen.includes(p.id)) { pz.seen.push(p.id); if (pz.seen.length > 3000) pz.seen.splice(0, pz.seen.length - 3000); }
    if (win && !S.failed && !S.hint && p.id && !pz.won.includes(p.id)) { pz.won.push(p.id); if (pz.won.length > 20000) pz.won.shift(); }
    if (win) {
      pz.solved++;
      if (mode !== 'rush') { pz.streak++; pz.bestStreak = Math.max(pz.bestStreak, pz.streak); }
      if (mode === 'daily') pz.daily = new Date().toDateString();
      if (mode === 'mistakes') { P.mistakes = P.mistakes.filter(x => x !== p.mistake); mcount(); }
    } else if (mode !== 'rush') pz.streak = 0;
    if (pz.solved >= 10) unlock('pz10');
    if (pz.solved >= 100) unlock('pz100');
    if (pz.streak >= 5) unlock('pzstreak');
    save();
    if (win && RATED.has(mode)) addXP(6, 'Puzzle solved');
    if (win && mode === 'daily') addXP(15, 'Daily puzzle solved');
    if (win && mode === 'mistakes') addXP(8, 'Fixed one of your mistakes');
    if (mode !== 'rush') renderInfo();
  }

  // ---------- info card (fixed size; every mode fills the same slots) ----------
  function head(left, right = '', bar = null) {
    return `<div class="pz-hd">${left}<span class="pz-hd-r">${right}</span></div><div class="pz-bar${bar == null ? ' off' : ''}"><i style="width:${bar ?? 0}%"></i></div>`;
  }
  function renderInfo() {
    const pz = P.puzzle;
    if (RATED.has(mode)) {
      const set = !S.browsing && setOf(mode, S.set[mode]);
      let hd;
      if (set) {
        const all = listOf(set), won = new Set(pz.won), n = all.filter(p => won.has(p.id)).length;
        hd = head(`<span class="pz-crumb"><button class="pz-back" id="pz-back" title="Back to all ${SET_TITLE[mode].toLowerCase()}">${chevron}<span>${SET_TITLE[mode]}</span></button><b>${esc(set[1])}</b></span>`, `${n}/${all.length} solved`, all.length ? n / all.length * 100 : 0);
      } else if (mode === 'rated') hd = head('<span class="pz-title">Rated puzzles</span>', `${pz.nb || 0} played`);
      else hd = head(`<span class="pz-title">${SET_TITLE[mode]}</span>`, `${SETS[mode].length} collections`);
      const d = S.counted && S.delta != null ? Math.round(S.delta) : null;
      const prov = isProvisional(pz);
      const showPz = S.p && (S.counted || S.done);
      info.innerHTML = `${hd}
        <div class="pz-rate">
          <div class="pz-rnum"><b>${Math.round(pz.rating)}</b><i class="${prov ? '' : 'off'}">?</i><span class="pz-d ${d == null ? 'off' : d >= 0 ? 'up' : 'down'}">${d == null ? '+0' : fmtDelta(d)}</span></div>
          <div class="pz-rside"><span>Puzzle <b>${S.p && !S.browsing ? (showPz ? S.p.rating : '<em title="Shown once you finish">hidden</em>') : '—'}</b></span><span>Streak <b>${pz.streak}</b> · Best <b>${pz.bestStreak}</b></span></div>
        </div>
        <div class="pz-sub">${prov ? 'Provisional rating. It settles after a few more puzzles.' : `Puzzle rating · deviation ±${Math.round(pz.rd)}`}</div>
        ${spark(pz.hist)}`;
      $('#pz-back', info)?.addEventListener('click', () => browse());
    } else if (mode === 'daily') {
      const done = pz.daily === new Date().toDateString();
      info.innerHTML = `${head('<span class="pz-title">Daily puzzle</span>', new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' }))}
        <div class="pz-rate"><div class="pz-rnum"><b>${S.p?.rating ?? '—'}</b></div><div class="pz-rside"><span><b>${done ? 'Solved today' : 'Not solved yet'}</b></span><span>Puzzle rating</span></div></div>
        <div class="pz-sub">The same puzzle for everyone today. Solving it earns 15 XP and doesn’t change your rating.</div>
        <div class="pz-spark empty">${done ? 'Come back tomorrow for the next one.' : 'A new puzzle every day.'}</div>`;
    } else if (mode === 'mistakes') {
      const m = S.p?.mistake, n = P.mistakes.length;
      info.innerHTML = `${head('<span class="pz-title">Your mistakes</span>', `${n} saved`)}
        ${m ? `<div class="pz-mist"><div>From your game${m.vs ? ` vs <b>${esc(m.vs)}</b>` : ''}${m.ts ? ` <span class="mut">· ${fmtDate(m.ts)}</span>` : ''}</div>
          <div>You played <b>${esc(m.played)}</b>${m.cls ? ` <span class="pz-tag">${esc(m.cls)}</span>` : ''}</div>
          <div class="mut">Any move close to the engine’s best counts. Solved positions leave the list.</div></div>`
        : `<div class="pz-mist"><div class="mut">Mistakes and blunders from games you review land here, so you can practise finding the better move.</div></div>`}`;
    } else if (mode === 'rush') renderRush();
  }

  // ---------- picking ----------
  // nearest-rated puzzle you haven't seen; the difficulty setting shifts the target like on Lichess
  function pickFrom(list) {
    const off = (DIFFS.find(d => d[0] === S.diff) || DIFFS[2])[1];
    const r = P.puzzle.rating + off, seen = new Set(P.puzzle.seen), won = new Set(P.puzzle.won);
    let pool = list.filter(p => !seen.has(p.id));
    if (!pool.length) pool = list.filter(p => !won.has(p.id));
    if (!pool.length) pool = list.slice();
    pool.sort((a, b) => Math.abs(a.rating - r) - Math.abs(b.rating - r));
    return pick(pool.slice(0, 8));
  }
  function resumeOr(fresh) {
    const k = S.keep[mode];
    if (k) load(k.p, k.st); else fresh();
  }
  function startRated() {
    if (!DB.length) return empty('No puzzles found', 'Check that data/puzzles.json is there.');
    resumeOr(() => load(pickFrom(DB)));
  }
  function startSet(fresh) {
    const set = setOf(mode, S.set[mode]);
    if (!set || !listOf(set).length) return browse();
    S.browsing = false;
    if (fresh) delete S.keep[mode];
    resumeOr(() => load(pickFrom(listOf(set))));
  }
  function showColl(on) { coll.hidden = !on; el.querySelector('.pz-stage').classList.toggle('browsing', on); }
  // a grid of collection cards over the board: name, size, your success rate, how much you've solved
  function browse() {
    S.tok++; S.p = null; S.browsing = true; S.counted = false; S.delta = null; disarm();
    delete S.keep[mode];
    const won = new Set(P.puzzle.won), th = P.puzzle.th;
    const cards = SETS[mode].map(set => {
      const [k, n, d] = set, all = listOf(set); if (!all.length) return '';
      const done = all.filter(p => won.has(p.id)).length, st = th[k], pct = st && st[1] ? Math.round(st[0] / st[1] * 100) : null;
      return `<button class="pz-tile${S.set[mode] === k ? ' last' : ''}" data-k="${k}">
        <span class="pz-tile-n">${esc(n)}</span><span class="pz-tile-d">${esc(d)}</span>
        <span class="pz-tile-meta"><span>${all.length} puzzles</span><span class="pz-rate-pct ${pct == null ? '' : pct >= 60 ? 'good' : pct < 40 ? 'bad' : 'mid'}">${pct == null ? 'Not tried' : `${pct}% success`}</span></span>
        <span class="pz-bar"><i style="width:${done / all.length * 100}%"></i></span></button>`;
    }).join('');
    coll.innerHTML = `<div class="pz-coll-hd"><h2>${SET_TITLE[mode]}</h2><p>${SET_BLURB[mode]}</p></div><div class="pz-grid">${cards}</div>`;
    coll.scrollTop = 0;
    showColl(true);
    $$('.pz-tile', coll).forEach(b => b.onclick = () => { S.set[mode] = b.dataset.k; store.set('pzSet:' + mode, b.dataset.k); startSet(true); });
    msg('go', 'Choose a collection', 'Your rating changes the same way as in Rated.');
    buttons([]);
    renderInfo();
  }
  function startDaily() { if (!DB.length) return empty('No puzzles found'); load(dailyRaw()); }
  function startMistakes() {
    if (!P.mistakes.length) { S.p = null; renderInfo(); return empty('Nothing saved yet', 'Review a game and its mistakes show up here.', [['review', 'Review a game', 1]], true); }
    const m = P.mistakes[0];
    load({ id: 'm' + (m.ts || 0), fen: m.fen, last: null, moves: [m.best], rating: null, themes: [], mistake: m });
  }
  function empty(main, sub = '', b = [], keepInfo = false) {
    S.tok++; S.p = null; disarm(); showColl(false);
    board.set({ fen: '8/8/8/8/8/8/8/8 w - - 0 1', last: null, check: null, arrows: [], marks: [], animate: false });
    if (!keepInfo) info.innerHTML = ''; msg('go', esc(main), esc(sub)); buttons(b);
  }

  // ---------- Puzzle Rush: 3 minutes, 3 strikes, rising difficulty ----------
  function rushIntro() {
    S.tok++; clearInterval(S.rushT); S.rush = null; S.p = null; disarm(); showColl(false);
    const b = DB.find(p => p.rating >= 600) || DB[0];
    if (b) { board.setOrientation('w'); board.set({ fen: afterLast(b), last: null, check: null, arrows: [], marks: [], animate: false }); }
    info.innerHTML = `${head('<span class="pz-title">Puzzle Rush</span>', '3 minutes · 3 strikes')}
      <div class="pz-rate"><div class="pz-rnum"><b>${P.puzzle.rushBest}</b></div><div class="pz-rside"><span><b>Your best</b></span><span>They get harder as you go</span></div></div>
      <div class="pz-sub">Rush doesn’t change your puzzle rating.</div>
      <div class="pz-spark empty">A wrong move is a strike and skips ahead.</div>`;
    msg('go', 'Ready?', 'Solve as many as you can before time runs out.');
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
    const tok = S.tok; setTimeout(() => { if (tok === S.tok && S.rush) rushLoad(); }, ok ? 300 : 700);
  }
  function renderRush() {
    const R = S.rush; if (!R) return;
    const left = Math.max(0, R.end - Date.now()), s = Math.ceil(left / 1000);
    info.innerHTML = `${head('<span class="pz-title">Puzzle Rush</span>', `Best ${P.puzzle.rushBest}`, left / 1800)}
      <div class="pz-rate"><div class="pz-rnum"><b class="${s <= 20 ? 'low' : ''}">${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}</b></div><div class="pz-rside pz-score"><b>${R.score}</b><span>solved</span></div></div>
      <div class="strikes">${[0, 1, 2].map(i => `<i class="${i < R.strikes ? 'x' : ''}"></i>`).join('')}</div>
      <div class="rushbar">${R.res.slice(-20).map((ok, i, a) => `<i class="${ok ? 'ok' : 'no'}">${ok ? R.res.length - a.length + i + 1 : '✕'}</i>`).join('')}</div>`;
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
    next: () => start(true),
    skip: () => {
      if (!S.done && S.p) result(false);
      delete S.keep[mode];
      if (mode === 'mistakes' && P.mistakes.length > 1 && P.mistakes[0] === S.p?.mistake) { P.mistakes.push(P.mistakes.shift()); save(); }
      start(true);
    },
    rated: () => setMode('rated'),
    review: () => { location.hash = 'review'; },
    rushgo: rushStart,
    rushstop: rushEnd,
    playon: playOn,
    freebest: freeBest,
    freeback: freeBack,
    analyse: () => { app.analysisFen = extraMoves ? S.chess.fen() : S.p.fen; location.hash = 'analysis'; },
    hint() {
      if (S.done || !S.p || S.chess.turn() !== S.solver) return;
      const mv = S.p.moves[S.step];
      if (!S.hint) { result(false); S.failed = true; S.hint = 1; board.set({ marks: [mv.slice(0, 2)] }); msg('go', 'Hint: the highlighted piece', 'A hint counts as a miss for your rating.'); }
      else board.set({ marks: [], arrows: [{ from: mv.slice(0, 2), to: mv.slice(2, 4), c: 'g' }] });
    },
    async solution() {
      if (S.done || !S.p) return;
      result(false); S.failed = true; S.done = true; disarm(); delete S.keep[mode];
      buttons([]); msg('no', 'Showing the solution', S.delta != null ? `Rating ${fmtDelta(S.delta)}` : '');
      // Cancel pending puzzle replies and start the replay from the last confirmed step.
      const tok = ++S.tok;
      S.chess = new Chess(afterLast(S.p));
      for (const move of S.p.moves.slice(0, S.step)) S.chess.move(uciObj(move));
      board.set({ fen: S.chess.fen(), check: kingSq(S.chess), last: null, marks: [], arrows: [], clearUser: true });
      while (S.step < S.p.moves.length) {
        const mv = S.p.moves[S.step];
        board.set({ arrows: [{ from: mv.slice(0, 2), to: mv.slice(2, 4), c: 'g' }] });
        await new Promise(r => setTimeout(r, 600)); if (tok !== S.tok) return;
        board.set({ arrows: [] }); play(mv); S.step++;
        await new Promise(r => setTimeout(r, 400)); if (tok !== S.tok) return;
      }
      msg('no', 'That was the solution', S.delta != null ? `Rating ${fmtDelta(S.delta)}` : '');
      if (mode === 'mistakes' && P.mistakes.length > 1 && P.mistakes[0] === S.p.mistake) { P.mistakes.push(P.mistakes.shift()); save(); }
      doneButtons();
    },
  };

  function start(fresh) {
    diffRow.classList.toggle('off', !RATED.has(mode));
    if (mode === 'rated') { if (fresh) delete S.keep.rated; startRated(); }
    else if (mode === 'mates' || mode === 'themes') {
      if (fresh && S.set[mode]) startSet(true);
      else if (S.keep[mode]) { S.browsing = false; startSet(); }
      else browse();
    }
    else if (mode === 'daily') startDaily();
    else if (mode === 'mistakes') startMistakes();
    else rushIntro();
  }

  // ---------- tabs: a sliding indicator, nothing reflows ----------
  function placeInd() {
    const b = $(`button[data-m="${mode}"]`, tabs); if (!b) return;
    ind.style.width = b.offsetWidth + 'px'; ind.style.transform = `translateX(${b.offsetLeft}px)`;
  }
  function setMode(m) {
    // keep an unfinished puzzle so coming back to the tab resumes it (and switching tabs can't dodge a hard one)
    if (S.p && !S.done && !S.rush && mode !== 'daily' && mode !== 'mistakes') S.keep[mode] = { p: S.p, st: { counted: S.counted, failed: S.failed, hint: S.hint, delta: S.delta } };
    if (S.rush) { clearInterval(S.rushT); S.rush = null; }
    mode = m; store.set('pzMode', m);
    $$('button', tabs).forEach(b => { const on = b.dataset.m === m; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; });
    placeInd();
    start();
  }
  // clicking the open Checkmates/Themes tab again goes back to its collection grid
  $$('button', tabs).forEach(b => b.onclick = () => { if (b.dataset.m !== mode) setMode(b.dataset.m); else if (SETS[mode] && !S.browsing) browse(); });
  tabs.addEventListener('keydown', e => {
    const i = MODES.findIndex(x => x[0] === mode), d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return;
    e.preventDefault(); const n = MODES[(i + d + MODES.length) % MODES.length][0]; setMode(n); $(`button[data-m="${n}"]`, tabs).focus();
  });
  const ro = new ResizeObserver(placeInd); ro.observe(tabs);

  const setDiff = d => { S.diff = d; store.set('pzDiff', d); $$('#pz-diff button', el).forEach(b => b.classList.toggle('on', b.dataset.d === d)); };
  setDiff(store.get('pzDiff', 'normal'));
  // a new difficulty takes effect now unless you're midway through a puzzle you've already attempted
  $$('#pz-diff button', el).forEach(b => b.onclick = () => { setDiff(b.dataset.d); if (!S.browsing && (S.done || !S.counted) && mode !== 'rush') { delete S.keep[mode]; start(true); } });
  for (const k of ['mates', 'themes']) S.set[k] = store.get('pzSet:' + k, null);
  setMode(mode);
  requestAnimationFrame(() => tabs.classList.add('ready'));

  return () => { S.tok++; clearInterval(S.rushT); S.rush = null; ro.disconnect(); engine('think').stop(); };
}
