const { Chess } = require('./chess.cjs');
const { Engine, score } = require('./uci.js');
const fs = require('fs');
const out = process.argv[2], games = +process.argv[3] || 50, seed0 = +process.argv[4] || 1;
let seed = seed0 * 9973 + 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const lines = [];
for (const f of 'abcde') for (const l of fs.readFileSync(f + '.tsv', 'utf8').split('\n').slice(1)) { const p = l.split('\t'); if (p[2]) lines.push(p[2]); }
const uciToObj = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
function material(ch, color) { let s = 0; for (const row of ch.board()) for (const sq of row) if (sq) s += (sq.color === color ? 1 : -1) * VAL[sq.type]; return s; }

async function solve(eng, fen) {
  // returns solution moves (uci) starting with player's move, or null
  const ch = new Chess(fen); const sol = []; let mateLine = false;
  for (let k = 0; k < 4; k++) {
    const r = await eng.analyse(ch.fen(), { depth: 18, multipv: 2 });
    if (!r.length) break;
    const b = score(r[0]), s2 = r[1] ? score(r[1]) : -99999;
    const bestMate = r[0].mate !== null && r[0].mate > 0;
    let unique;
    if (bestMate) { unique = !(r[1] && r[1].mate !== null && r[1].mate > 0) || (s2 < 99000 && false); if (r[1] && r[1].mate > 0 && r[1].mate <= r[0].mate + 1 && sol.length === 0) unique = false; if (r[1] && r[1].mate > 0 && sol.length > 0) unique = r[1].mate > r[0].mate + 1 ? true : false; mateLine = true; }
    else unique = b >= 200 && s2 <= b - 220 && s2 <= 180;
    if (!unique) break;
    if (k === 0 && !(b >= 250)) return null;
    sol.push(r[0].move); ch.move(uciToObj(r[0].move));
    if (ch.isGameOver()) break;
    // opponent reply
    const o = await eng.analyse(ch.fen(), { depth: 16, multipv: 1 });
    if (!o.length) break;
    // only continue if more to do; tentatively add reply
    const reply = o[0].move;
    const save = ch.fen();
    ch.move(uciToObj(reply));
    if (ch.isGameOver()) { ch.load(save); break; }
    // check next player move uniqueness before committing reply
    const r2 = await eng.analyse(ch.fen(), { depth: 18, multipv: 2 });
    const nb = score(r2[0]), ns = r2[1] ? score(r2[1]) : -99999;
    let u2;
    if (r2[0] && r2[0].mate > 0) u2 = !(r2[1] && r2[1].mate > 0 && r2[1].mate <= r2[0].mate + 1);
    else u2 = nb >= 200 && ns <= nb - 220 && ns <= 180 && !mateLine;
    // stop if material already won and next is just "keep winning" (not unique)
    if (!u2) { ch.load(save); break; }
    sol.push(reply);
    // loop continues and re-analyses (cached in hash)
  }
  if (!sol.length) return null;
  return { sol, mate: mateLine };
}

async function difficulty(eng, fen, move) {
  for (const d of [1, 2, 3, 4, 5, 6, 8, 10, 12, 14]) {
    const r = await eng.analyse(fen, { depth: d, multipv: 1 });
    if (r[0] && r[0].move === move) {
      // check stable at d+2
      const r2 = await eng.analyse(fen, { depth: d + 2, multipv: 1 });
      if (r2[0] && r2[0].move === move) return d;
    }
  }
  return 16;
}

(async () => {
  const eng = new Engine();
  const found = [];
  for (let g = 0; g < games; g++) {
    const ch = new Chess();
    const line = lines[Math.floor(rnd() * lines.length)].replace(/\d+\.\s*/g, '').trim().split(/\s+/);
    const cut = Math.min(line.length, 2 + Math.floor(rnd() * 8));
    try { for (const m of line.slice(0, cut)) ch.move(m); } catch (e) { continue; }
    let prev = null; // {fen, evalStm}
    let ply = 0;
    while (!ch.isGameOver() && ply < 140) {
      const fen = ch.fen();
      const r = await eng.analyse(fen, { depth: 10, multipv: 4 });
      if (!r.length) break;
      const ev = score(r[0]);
      // detect blunder by previous mover
      if (prev && ev >= 300 && -prev.ev <= 160 && -prev.ev >= -250 && ev < 90000 || (prev && r[0].mate > 0 && r[0].mate <= 5 && Math.abs(prev.ev) < 90000 && -prev.ev <= 300)) {
        const s = await solve(eng, fen);
        if (s) {
          const p = new Chess(prev.fen); const lm = p.move(uciToObj(prev.move));
          const dif = await difficulty(eng, fen, s.sol[0]);
          const first = new Chess(fen).move(uciToObj(s.sol[0]));
          const themes = [];
          if (s.mate) themes.push('mate');
          if (first.captured) themes.push('capture');
          if (/[+#]/.test(first.san)) themes.push('check');
          if (first.promotion) themes.push('promotion');
          if (!first.captured && !/[+#]/.test(first.san)) themes.push('quiet');
          // sacrifice: player's material after full solution lower than before first move? approximate: first move puts piece en prise -> moved piece value > captured
          const nPlayer = Math.ceil(s.sol.length / 2);
          const rating = Math.round(Math.max(400, Math.min(2900, 450 + dif * 110 + (nPlayer - 1) * 170 + (themes.includes('quiet') ? 150 : 0) + (rnd() * 120 - 60))));
          found.push({ fen: prev.fen, last: prev.move, moves: s.sol, rating, themes, mateIn: s.mate ? nPlayer : 0 });
          process.stderr.write(`[${out}] game ${g} ply ${ply} puzzles=${found.length} r=${rating} ${themes}\n`);
          fs.writeFileSync(out, JSON.stringify(found));
        }
      }
      // choose move with noise
      let mv;
      const x = rnd();
      if (x < 0.7) mv = r[0].move;
      else if (x < 0.93) mv = r[Math.floor(rnd() * r.length)].move;
      else { const ms = ch.moves({ verbose: true }); const m = ms[Math.floor(rnd() * ms.length)]; mv = m.from + m.to + (m.promotion || ''); }
      prev = { fen, ev, move: mv };
      ch.move(uciToObj(mv)); ply++;
      if (Math.abs(ev) > 1500 && ev < 90000) break; // game decided
      if (ply % 20 === 0) process.stderr.write(`[${out}] g${g} ply ${ply} ev ${ev}\n`);
    }
  }
  fs.writeFileSync(out, JSON.stringify(found));
  eng.quit(); process.exit(0);
})();
