// Bot lab: runs the real character code (js/bots.js) headless in Node, with the same Stockfish build
// the browser uses, to check how the characters actually play.
//   node tools/bot-lab.mjs openings <botId> [samples]            -> first moves and openings reached
//   node tools/bot-lab.mjs match <botId> <games> <sfElo> [ms]     -> games vs Stockfish limited to sfElo
//   node tools/bot-lab.mjs ref <games.jsonl>                      -> referee pass: centipawn loss per move
// Output is JSON lines on stdout.
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath, pathToFileURL } from 'url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

// ---- just enough browser for the app's modules ----
globalThis.window = globalThis;
globalThis.addEventListener ??= () => { };
const netFetch = globalThis.fetch;
globalThis.fetch = async (u, o) => String(u).startsWith('file:') ? new Response(fs.readFileSync(fileURLToPath(String(u)))) : netFetch(u, o);
// engine.js talks to a Web Worker; here the same Stockfish build runs as a child process
globalThis.Worker = class {
  constructor(url) {
    this.p = spawn(process.execPath, [fileURLToPath(String(url))], { stdio: ['pipe', 'pipe', 'ignore'] });
    let buf = '';
    this.p.stdout.on('data', d => {
      buf += d; let i;
      while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).replace(/\r$/, ''); buf = buf.slice(i + 1); this.onmessage?.({ data: line }); }
    });
  }
  postMessage(c) { this.p.stdin.write(c + '\n'); }
  terminate() { this.p.kill(); }
};

const J = pathToFileURL(path.join(ROOT, 'js')).href + '/';
const { Chess } = await import(J + 'chess.js');
const { Engine } = await import(J + 'engine.js');
const { BOTS, botMove } = await import(J + 'bots.js');
const { loadBook, bookMoves, scoreW, MATE, openingName } = await import(J + 'core.js');
await loadBook();
const out = o => process.stdout.write(JSON.stringify(o) + '\n');
const bot = id => {
  const b = BOTS.find(x => x.id === id); if (!b) throw new Error('no bot ' + id);
  // BOT_P="depth,mpv,temp,rnd" tries other strength settings on the same character
  if (process.env.BOT_P) { const [depth, mpv, temp, rnd] = process.env.BOT_P.split(',').map(Number); return { ...b, p: { depth, mpv, temp, rnd } }; }
  return b;
};
const [mode, ...args] = process.argv.slice(2);

if (mode === 'openings') {
  // first move as White, and the reply to each main first move as Black, sampled n times each
  const b = bot(args[0]), n = +args[1] || 100, eng = new Engine('bot'), tally = {};
  for (const start of ['', 'e4', 'd4', 'c4', 'Nf3']) {
    const t = tally[start || 'white'] = {};
    for (let i = 0; i < n; i++) {
      const chess = new Chess(); if (start) chess.move(start);
      const u = (await botMove(eng, chess, b)).uci, m = chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
      t[m.san] = (t[m.san] || 0) + 1;
    }
  }
  out({ bot: b.id, rating: b.rating, plays: b.plays, tally });
  eng.w.terminate(); process.exit(0);
}

if (mode === 'match') {
  const b = bot(args[0]), games = +args[1] || 2, elo = +args[2], ms = +args[3] || 300, start = +args[4] || 0;
  const me = new Engine('bot'), sf = new Engine('sf');
  for (let g = 0; g < games; g++) {
    const color = (start + g) % 2 ? 'b' : 'w', chess = new Chess(), meta = [];
    me.newGame(); sf.newGame();
    let result = null, reason = '', streak = { w: 0, b: 0 };
    while (!result) {
      const turn = chess.turn(); let uci, ev = null;
      if (turn === color) {
        const r = await botMove(me, chess, b);
        uci = r.uci; ev = r.evalW ?? null;
        meta.push({ ply: chess.history().length, book: !!r.book, top: r.lines?.[0]?.move ?? null, chosen: uci });
      } else {
        const r = await sf.analyse(chess.fen(), { movetime: ms, elo });
        uci = r.best; ev = r.lines[0] ? scoreW(r.lines[0]) : null;
      }
      if (!uci) { result = chess.isCheckmate() ? (turn === 'w' ? '0-1' : '1-0') : '1/2-1/2'; reason = 'no move'; break; }
      chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      if (chess.isCheckmate()) { result = turn === 'w' ? '1-0' : '0-1'; reason = 'mate'; }
      else if (chess.isDraw() || chess.isStalemate() || chess.isThreefoldRepetition() || chess.isInsufficientMaterial()) { result = '1/2-1/2'; reason = 'draw'; }
      else if (chess.history().length >= 240) { result = '1/2-1/2'; reason = 'length'; }
      // adjudicate a decided game: both sides' own searches agree on a 10+ pawn lead for 6 plies
      if (!result && ev != null) {
        const lead = ev >= 1000 ? 'w' : ev <= -1000 ? 'b' : null;
        streak = { w: lead === 'w' ? streak.w + 1 : 0, b: lead === 'b' ? streak.b + 1 : 0 };
        if (streak.w >= 6) { result = '1-0'; reason = 'adjudicated'; } else if (streak.b >= 6) { result = '0-1'; reason = 'adjudicated'; }
      }
    }
    const score = result === '1/2-1/2' ? 0.5 : (result === '1-0') === (color === 'w') ? 1 : 0;
    out({ bot: b.id, rating: b.rating, sfElo: elo, color, result, score, reason, plies: chess.history().length, moves: chess.history({ verbose: true }).map(m => m.from + m.to + (m.promotion || '')), meta });
  }
  me.w.terminate(); sf.w.terminate(); process.exit(0);
}

if (mode === 'ref') {
  // evaluate every position once (depth 14); a move's loss = best for the mover minus what it left
  const eng = new Engine('ref', { hash: 64 });
  const cap = s => Math.max(-1000, Math.min(1000, Math.abs(s) > MATE / 2 ? Math.sign(s) * 1000 : s));
  for (const line of fs.readFileSync(args[0], 'utf8').split('\n').filter(Boolean)) {
    const g = JSON.parse(line), chess = new Chess(), evals = [], best = [];
    for (let i = 0; i <= g.moves.length; i++) {
      const r = await eng.analyse(chess.fen(), { depth: 14 });
      evals.push(r.lines[0] ? cap(scoreW(r.lines[0])) : 0); best.push(r.best);
      if (i === g.moves.length) break;
      const u = g.moves[i]; chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    }
    const mine = g.color === 'w' ? 0 : 1, loss = [], match = [];
    for (let i = mine; i < g.moves.length; i += 2) {
      const side = i % 2 === 0 ? 1 : -1;
      loss.push(Math.max(0, side * (evals[i] - evals[i + 1])));
      match.push(g.moves[i] === best[i]);
    }
    out({ bot: g.bot, color: g.color, score: g.score, loss, match });
  }
  eng.w.terminate(); process.exit(0);
}

console.error('usage: bot-lab.mjs openings|match|ref ...'); process.exit(1);
