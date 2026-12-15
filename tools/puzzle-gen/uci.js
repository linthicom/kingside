const { spawn } = require('child_process');
class Engine {
  constructor() {
    this.p = spawn('/usr/games/stockfish');
    this.buf = ''; this.waiters = [];
    this.p.stdout.on('data', d => {
      this.buf += d.toString();
      let i;
      while ((i = this.buf.indexOf('\n')) >= 0) {
        const line = this.buf.slice(0, i).trim(); this.buf = this.buf.slice(i + 1);
        for (const w of [...this.waiters]) w(line);
      }
    });
    this.send('uci'); this.send('setoption name Threads value 1'); this.send('setoption name Hash value 64');
  }
  send(s) { this.p.stdin.write(s + '\n'); }
  waitFor(pred) {
    return new Promise(res => {
      const lines = [];
      const w = line => { lines.push(line); if (pred(line)) { this.waiters = this.waiters.filter(x => x !== w); res(lines); } };
      this.waiters.push(w);
    });
  }
  async ready() { const p = this.waitFor(l => l === 'readyok'); this.send('isready'); await p; }
  // returns array of {move, cp, mate, pv} sorted by multipv
  async analyse(fen, { depth = 12, multipv = 1, nodes } = {}) {
    await this.ready();
    this.send(`setoption name MultiPV value ${multipv}`);
    this.send(`position fen ${fen}`);
    const p = this.waitFor(l => l.startsWith('bestmove'));
    this.send(nodes ? `go nodes ${nodes}` : `go depth ${depth}`);
    const lines = await p;
    const res = {};
    for (const l of lines) {
      if (!l.startsWith('info') || !l.includes(' pv ')) continue;
      const mpv = +(l.match(/ multipv (\d+)/) || [0, 1])[1];
      const cp = l.match(/ score cp (-?\d+)/), mate = l.match(/ score mate (-?\d+)/);
      if (l.includes('lowerbound') || l.includes('upperbound')) continue;
      const pv = l.split(' pv ')[1].split(' ');
      const d = +(l.match(/ depth (\d+)/) || [0, 0])[1];
      res[mpv] = { move: pv[0], pv, cp: cp ? +cp[1] : null, mate: mate ? +mate[1] : null, depth: d };
    }
    return Object.keys(res).sort((a, b) => a - b).map(k => res[k]);
  }
  quit() { this.send('quit'); }
}
// score from side-to-move perspective, mate mapped big
function score(r) { if (!r) return -99999; if (r.mate !== null) return r.mate > 0 ? 100000 - r.mate * 100 : -100000 - r.mate * 100; return r.cp; }
module.exports = { Engine, score };
