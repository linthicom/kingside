// Review brain: opening book, win%, move classification, accuracy, explanations.
import { Chess } from './chess.js';
import { VAL, PIECE_NAME, fetchRetry } from './util.js';

// ---------- opening book ----------
let BOOK = null, bookP = null;
export const epd = fen => fen.split(' ').slice(0, 4).join(' ');
export function loadBook() {
  if (!bookP) bookP = fetchRetry(new URL('../data/openings.json', import.meta.url)).then(r => r.json()).then(j => (BOOK = j)).catch(() => (BOOK = { names: [], pos: {} }));
  return bookP;
}
export const inBook = fen => !!BOOK && epd(fen) in BOOK.pos;
export function openingName(fen) { if (!BOOK) return null; const i = BOOK.pos[epd(fen)]; if (i == null || i < 0) return null; const [eco, name] = BOOK.names[i].split('|'); return { eco, name }; }
/** name of the deepest named position along a list of fens */
export function openingOf(fens) { let o = null; for (const f of fens) { const n = openingName(f); if (n) o = n; else if (!inBook(f)) break; } return o; }
export function bookMoves(chess) {
  if (!BOOK) return [];
  const out = [];
  for (const m of chess.moves({ verbose: true })) { const c = new Chess(chess.fen()); c.move(m); if (inBook(c.fen())) out.push({ san: m.san, uci: m.from + m.to + (m.promotion || ''), name: openingName(c.fen()) }); }
  return out;
}

// ---------- evaluation helpers ----------
export const MATE = 100000;
/** score for white in centipawns, mates mapped to big numbers */
export function scoreW(line) { if (!line) return 0; if (line.mate != null) return line.mate > 0 ? MATE - line.mate : line.mate < 0 ? -MATE - line.mate : 0; return line.cp ?? 0; }
export function winPct(cpW) {
  if (cpW >= MATE - 1000) return 100; if (cpW <= -MATE + 1000) return 0;
  const cp = Math.max(-1000, Math.min(1000, cpW));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}
export function evalLabel(line) {
  if (!line) return '0.0';
  if (line.mate != null) return line.mate === 0 ? '#' : (line.mate > 0 ? 'M' : '-M') + Math.abs(line.mate);
  const v = (line.cp ?? 0) / 100; if (Math.abs(v) < 0.05) return '0.0';
  return (v > 0 ? '+' : '') + v.toFixed(Math.abs(v) >= 10 ? 0 : 1);
}
export function moveAccuracy(before, after) { // win% for the mover
  if (after >= before) return 100;
  const raw = 103.1668100711649 * Math.exp(-0.04354415386753951 * (before - after)) - 3.166924740191411;
  return Math.max(0, Math.min(100, raw + 1));
}
const mean = a => a.reduce((s, x) => s + x, 0) / (a.length || 1);
const stdev = a => { const m = mean(a); return Math.sqrt(mean(a.map(x => (x - m) ** 2))); };
/** Lichess-style game accuracy: volatility-weighted mean blended with harmonic mean. winsW has n+1 entries */
export function gameAccuracy(winsW, accs) {
  const n = accs.length; if (!n) return { w: null, b: null };
  const ws = Math.max(2, Math.min(8, Math.floor(n / 10)));
  const windows = [];
  for (let i = 0; i < ws - 2; i++) windows.push(winsW.slice(0, ws));
  for (let i = 0; i + ws <= winsW.length; i++) windows.push(winsW.slice(i, i + ws));
  const weights = windows.slice(0, n).map(w => Math.max(0.5, Math.min(12, stdev(w))));
  const out = {};
  for (const [c, par] of [['w', 0], ['b', 1]]) {
    const idx = accs.map((_, i) => i).filter(i => i % 2 === par);
    if (!idx.length) { out[c] = null; continue; }
    const wsum = idx.reduce((s, i) => s + (weights[i] ?? 1), 0);
    const wmean = idx.reduce((s, i) => s + accs[i] * (weights[i] ?? 1), 0) / wsum;
    const hmean = idx.length / idx.reduce((s, i) => s + 1 / Math.max(accs[i], 1), 0);
    out[c] = (wmean + hmean) / 2;
  }
  return out;
}

// ---------- material & tactics helpers ----------
export function material(chess, color) { let s = 0; for (const row of chess.board()) for (const q of row) if (q) s += (q.color === color ? 1 : -1) * VAL[q.type]; return s; }
const other = c => (c === 'w' ? 'b' : 'w');
function attackersOf(chess, sq, color) { try { return chess.attackers(sq, color); } catch { return []; } }
/** pieces of `color` that are en prise: attacked and undefended, or attacked by something cheaper */
export function hanging(chess, color) {
  const out = [];
  for (const row of chess.board()) for (const q of row) {
    if (!q || q.color !== color || q.type === 'k') continue;
    const att = attackersOf(chess, q.square, other(color)); if (!att.length) continue;
    const def = attackersOf(chess, q.square, color);
    const cheapest = Math.min(...att.map(s => VAL[chess.get(s).type] || 0));
    if (!def.length || cheapest < VAL[q.type]) out.push({ sq: q.square, type: q.type, by: att });
  }
  return out;
}
/** squares of valuable enemy pieces attacked by the piece on `sq` */
function forkTargets(chess, sq) {
  const p = chess.get(sq); if (!p) return [];
  const t = [];
  for (const row of chess.board()) for (const q of row) {
    if (!q || q.color === p.color) continue;
    if ((q.type === 'k' || VAL[q.type] > VAL[p.type] || (VAL[q.type] >= 3 && !attackersOf(chess, q.square, q.color).length)) && attackersOf(chess, q.square, p.color).includes(sq)) t.push(q);
  }
  return t;
}
const uciObj = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
export function pvSan(fen, pv, max = 8) {
  const c = new Chess(fen); const out = [];
  for (const u of pv.slice(0, max)) { try { out.push(c.move(uciObj(u)).san); } catch { break; } }
  return out;
}
/** material swing (for `color`) along an engine line */
function pvGain(fen, pv, color, plies = 6) {
  const c = new Chess(fen); const start = material(c, color); let best = start;
  for (const u of pv.slice(0, plies)) { try { c.move(uciObj(u)); } catch { break; } }
  return material(c, color) - start;
}

// ---------- classification ----------
/**
 * positions[i] = { fen, lines:[{move,cp,mate,pv}...] (white-pov), } for i = 0..n
 * moves[i] = chess.js verbose move played from positions[i]
 */
export function classifyGame(positions, moves, opts = {}) {
  const n = moves.length;
  const wins = positions.map(p => p.win);
  const accs = []; const res = [];
  let bookOpen = true;
  for (let i = 0; i < n; i++) {
    const m = moves[i], P = positions[i], Q = positions[i + 1];
    const mover = m.color; const sign = mover === 'w' ? 1 : -1;
    const wpBefore = mover === 'w' ? P.win : 100 - P.win;
    const wpAfter = mover === 'w' ? Q.win : 100 - Q.win;
    const loss = Math.max(0, wpBefore - wpAfter);
    const acc = moveAccuracy(wpBefore, wpAfter); accs.push(acc);
    const uci = m.from + m.to + (m.promotion || '');
    const best = P.lines[0]; const second = P.lines[1];
    const isBest = best && best.move === uci;
    const cBefore = new Chess(P.fen); const legal = cBefore.moves().length;
    const cAfter = new Chess(Q.fen);
    let cls;
    const book = bookOpen && inBook(Q.fen) && i < 30;
    if (!book) bookOpen = false;
    const prev = res[i - 1];
    if (book) cls = 'book';
    else if (legal === 1) cls = 'forced';
    else {
      // sacrifice test (for brilliant): the move leaves material en prise that wasn't before
      const hangBefore = new Set(hanging(cBefore, mover).map(h => h.sq));
      const hangAfter = hanging(cAfter, mover).filter(h => !hangBefore.has(h.sq) || h.sq === m.to);
      const gave = hangAfter.filter(h => VAL[h.type] >= 3 && VAL[h.type] > (m.captured ? VAL[m.captured] : 0));
      const sacrifice = gave.length > 0 && !(m.promotion);
      const secondW = second ? (mover === 'w' ? winPct(scoreW(second)) : 100 - winPct(scoreW(second))) : null;
      const bestW = mover === 'w' ? winPct(scoreW(best)) : 100 - winPct(scoreW(best));
      const onlyMove = secondW != null && bestW - secondW >= 18;
      const prevCap = i > 0 && moves[i - 1].captured && moves[i - 1].to === m.to; // obvious recapture
      const nearBest = isBest || loss < 1.2;
      if (nearBest && sacrifice && wpAfter >= 50 && wpBefore < 97) cls = 'brilliant';
      else if (nearBest && onlyMove && !prevCap && legal > 2 && wpBefore < 96 && bestW >= 30) cls = 'great';
      else if (isBest) cls = 'best';
      else if (loss < 2) cls = 'excellent';
      else if (loss < 5) cls = 'good';
      else if (loss < 10) cls = 'inaccuracy';
      else {
        const missedChance = prev && ['mistake', 'blunder', 'megablunder', 'miss'].includes(prev.cls) && wpAfter >= 30;
        const allowsMate = Q.lines[0]?.mate != null && Math.sign(Q.lines[0].mate) === -sign && Math.abs(Q.lines[0].mate) <= 3 && wpBefore > 30;
        if (missedChance && loss < 30) cls = 'miss';
        else if (loss >= 20 && ((wpBefore >= 70 && wpAfter <= 15) || loss >= 50 || allowsMate)) cls = 'megablunder';
        else if (loss >= 20) cls = 'blunder';
        else cls = 'mistake';
      }
    }
    res.push({ i, san: m.san, uci, color: mover, cls, loss, acc, wpBefore, wpAfter, best: best?.move, bestSan: best ? pvSan(P.fen, [best.move])[0] : null });
  }
  const ga = gameAccuracy(wins, accs);
  // phases: opening = book or first 20 plies, endgame = low material
  const phaseOf = i => {
    const c = new Chess(positions[i].fen); let np = 0;
    for (const row of c.board()) for (const q of row) if (q && q.type !== 'p' && q.type !== 'k') np += VAL[q.type];
    if (np <= 26) return 'endgame';
    if (i < 20 || res[i]?.cls === 'book') return 'opening';
    return 'middlegame';
  };
  const phases = { opening: { w: [], b: [] }, middlegame: { w: [], b: [] }, endgame: { w: [], b: [] } };
  res.forEach((r, i) => { r.phase = phaseOf(i); phases[r.phase][r.color].push(r.acc); });
  const phaseAcc = {}; for (const [k, v] of Object.entries(phases)) phaseAcc[k] = { w: v.w.length ? mean(v.w) : null, b: v.b.length ? mean(v.b) : null };
  // average centipawn loss & rough performance estimate
  const acpl = { w: 0, b: 0 }, cnt = { w: 0, b: 0 };
  for (let i = 0; i < n; i++) {
    const a = Math.max(-1000, Math.min(1000, scoreW(positions[i].lines[0]))), b = Math.max(-1000, Math.min(1000, scoreW(positions[i + 1].lines[0] || positions[i + 1].final)));
    const c = moves[i].color; const l = c === 'w' ? a - b : b - a; acpl[c] += Math.max(0, Math.min(l, 1000)); cnt[c]++;
  }
  for (const c of ['w', 'b']) acpl[c] = cnt[c] ? acpl[c] / cnt[c] : 0;
  const perf = c => { const a = ga[c]; if (a == null) return null; return Math.round(Math.max(100, Math.min(3200, 3100 - 31 * acpl[c] + (a - 75) * 6)) / 25) * 25; };
  return { moves: res, accuracy: ga, phaseAcc, acpl, perf: { w: perf('w'), b: perf('b') } };
}

// ---------- explanations ----------
const nm = t => PIECE_NAME[t];
export function explain(P, Q, mv, r, opp = 'your opponent') {
  // P,Q positions before/after; mv chess.js move; r classification row
  const out = { title: '', text: '' };
  const label = { brilliant: 'is brilliant', great: 'is a great move', best: 'is best', excellent: 'is excellent', good: 'is good', book: 'is a book move', forced: 'is forced', inaccuracy: 'is an inaccuracy', mistake: 'is a mistake', miss: 'is a miss', blunder: 'is a blunder', megablunder: 'is a megablunder' }[r.cls];
  out.title = `${r.san} ${label}`;
  const cAfter = new Chess(Q.fen);
  const reply = Q.lines[0];
  const bestSan = r.bestSan;
  const parts = [];
  if (r.cls === 'book') { parts.push('A well-known opening move.'); }
  else if (r.cls === 'forced') parts.push('The only legal move.');
  else if (r.cls === 'brilliant') {
    const h = hanging(cAfter, r.color)[0];
    parts.push(h ? `You offer your ${nm(h.type)} on ${h.sq}, and taking it doesn't work out for ${opp}.` : 'A sacrifice that the engine fully backs.');
    if (Q.lines[0]?.mate != null && Math.sign(Q.lines[0].mate) === (r.color === 'w' ? 1 : -1)) parts.push(`It leads to a forced mate in ${Math.abs(Q.lines[0].mate)}.`);
  } else if (r.cls === 'great') parts.push(r.wpBefore < 50 && r.wpAfter >= 45 ? 'The only move that holds the position together.' : 'The only move that keeps your advantage — everything else lets it slip.');
  else if (['best', 'excellent', 'good'].includes(r.cls)) {
    if (mv.captured) parts.push(`Takes the ${nm(mv.captured)} on ${mv.to}.`);
    const f = forkTargets(cAfter, mv.to); if (f.length >= 2) parts.push(`Your ${nm(mv.piece)} now attacks the ${f.map(q => nm(q.type)).join(' and the ')}.`);
    if (cAfter.isCheckmate()) parts.push('Checkmate!');
    if (r.cls !== 'best' && bestSan) parts.push(`${bestSan} was slightly stronger.`);
  } else {
    // bad moves: say what goes wrong
    const sign = r.color === 'w' ? 1 : -1;
    if (reply?.mate != null && Math.sign(reply.mate) === -sign) {
      const line = pvSan(Q.fen, reply.pv, Math.min(8, Math.abs(reply.mate) * 2 - 1));
      parts.push(`This allows mate in ${Math.abs(reply.mate)}: ${line.join(' ')}.`);
    } else if (reply) {
      const rs = pvSan(Q.fen, [reply.move])[0]; const rm = uciObj(reply.move);
      const target = cAfter.get(rm.to);
      const lost = -pvGain(Q.fen, reply.pv, r.color);
      if (target && target.color === r.color) {
        const hang = !attackersOf(cAfter, rm.to, r.color).length;
        parts.push(`It leaves your ${nm(target.type)} on ${rm.to} ${hang ? 'hanging' : 'open to attack'} — ${opp} can play ${rs}.`);
      } else {
        const c2 = new Chess(Q.fen); try { c2.move(rm); } catch { }
        const f = forkTargets(c2, rm.to);
        if (f.length >= 2) parts.push(`${opp[0].toUpperCase() + opp.slice(1)} has ${rs}, forking your ${f.map(q => nm(q.type)).join(' and ')}.`);
        else if (lost >= 2) parts.push(`After ${rs}, ${opp} wins material.`);
        else parts.push(`${opp[0].toUpperCase() + opp.slice(1)} gets the upper hand with ${rs}.`);
      }
    }
    if (bestSan) {
      const b = P.lines[0];
      let why = '';
      if (b?.mate != null && Math.sign(b.mate) === sign) why = `, with mate in ${Math.abs(b.mate)}`;
      else { const g = pvGain(P.fen, b?.pv || [], r.color); if (g >= 2) why = ', winning material'; }
      parts.push(`${r.cls === 'miss' ? 'You missed' : 'Better was'} ${bestSan}${why}.`);
    }
  }
  out.text = parts.join(' ');
  return out;
}
