// Stockfish 18 (WASM, single-threaded) running in a Web Worker on the user's own machine.
// One job at a time per engine; newer jobs can cancel older ones.
const BASE = new URL('../engine/', import.meta.url);
const FILE = 'stockfish-18-lite-single.js';

export class Engine {
  constructor(name = 'engine', { hash = 32 } = {}) {
    this.name = name; this.hash = hash;
    this.job = null; this.queue = []; this.listeners = [];
    this.ready = this._boot();
  }
  _boot() {
    return new Promise((resolve, reject) => {
      let w;
      try { w = new Worker(new URL(FILE, BASE)); } catch (e) { reject(e); return; }
      this.w = w;
      const t = setTimeout(() => reject(new Error('Engine did not start in time')), 30000);
      w.onerror = e => { clearTimeout(t); reject(new Error(e.message || 'Engine failed to load')); };
      w.onmessage = e => this._line(String(e.data));
      this._once('uciok', () => {
        this.send(`setoption name Hash value ${this.hash}`);
        this._once('readyok', () => { clearTimeout(t); resolve(this); });
        this.send('isready');
      });
      this.send('uci');
    });
  }
  send(cmd) { this.w && this.w.postMessage(cmd); }
  _once(prefix, fn) { const l = line => { if (line.startsWith(prefix)) { this.listeners = this.listeners.filter(x => x !== l); fn(line); } }; this.listeners.push(l); }
  _line(line) {
    for (const l of [...this.listeners]) l(line);
    const j = this.job; if (!j) return;
    if (line.startsWith('info') && line.includes(' pv ')) {
      if (line.includes('lowerbound') || line.includes('upperbound')) return;
      const g = re => { const m = line.match(re); return m ? m[1] : null; };
      const mpv = +(g(/ multipv (\d+)/) || 1), depth = +g(/ depth (\d+)/);
      const cp = g(/ score cp (-?\d+)/), mate = g(/ score mate (-?\d+)/);
      const pv = line.split(' pv ')[1].trim().split(' ');
      const info = { multipv: mpv, depth, cp: cp == null ? null : +cp, mate: mate == null ? null : +mate, pv, move: pv[0], nodes: +(g(/ nodes (\d+)/) || 0) };
      if (j.white) { if (info.cp != null) info.cp = -info.cp; if (info.mate != null) info.mate = -info.mate; }
      j.lines[mpv - 1] = info;
      if (mpv === 1) j.depth = depth;
      j.onInfo && j.onInfo(j.lines.filter(Boolean), depth);
    } else if (line.startsWith('bestmove')) {
      const best = line.split(' ')[1];
      const done = this.job; this.job = null;
      done.resolve({ lines: done.lines.filter(Boolean), best: best === '(none)' ? null : best, depth: done.depth, aborted: done.aborted });
      this._next();
    }
  }
  /** Analyse a position. Scores come back from WHITE's point of view.
   *  opts: depth | movetime | nodes, multipv, onInfo(lines, depth), skill, elo */
  analyse(fen, opts = {}) {
    return new Promise(resolve => {
      this.queue.push({ fen, opts, resolve });
      if (!this.job) this._next();
    });
  }
  async _next() {
    if (this.job || !this.queue.length) return;
    await this.ready;
    if (this.job || !this.queue.length) return;
    const { fen, opts, resolve } = this.queue.shift();
    // in the engine's own output scores are for side to move; flip to white's view when black moves
    const blackToMove = fen.split(' ')[1] === 'b';
    this.job = { resolve, lines: [], depth: 0, onInfo: opts.onInfo, white: blackToMove, aborted: false };
    this.send(`setoption name MultiPV value ${opts.multipv || 1}`);
    this.send(`setoption name Skill Level value ${opts.skill ?? 20}`);
    if (opts.elo) { this.send('setoption name UCI_LimitStrength value true'); this.send(`setoption name UCI_Elo value ${opts.elo}`); }
    else this.send('setoption name UCI_LimitStrength value false');
    this.send(`position fen ${fen}`);
    let go = 'go';
    if (opts.depth) go += ` depth ${opts.depth}`;
    if (opts.movetime) go += ` movetime ${opts.movetime}`;
    if (opts.nodes) go += ` nodes ${opts.nodes}`;
    if (opts.infinite) go = 'go infinite';
    this.send(go);
  }
  /** stop the running search (it still resolves with what it found) and drop queued jobs */
  stop(dropQueue = true) {
    if (dropQueue) { for (const q of this.queue) q.resolve({ lines: [], best: null, aborted: true }); this.queue = []; }
    if (this.job) { this.job.aborted = true; this.send('stop'); }
  }
  newGame() { this.stop(); this.send('ucinewgame'); }
}

// Shared instances: "play" drives the characters, "think" does analysis, coaching and review.
const pool = {};
export function engine(name) {
  if (!pool[name]) pool[name] = new Engine(name, { hash: name === 'think' ? 64 : 16 });
  return pool[name];
}
