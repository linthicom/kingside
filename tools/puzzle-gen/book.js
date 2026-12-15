const { Chess } = require('./chess.cjs');
const fs = require('fs');
const epd = f => f.split(' ').slice(0, 4).join(' ');
const names = []; const pos = {};
for (const f of 'abcde') for (const l of fs.readFileSync(f + '.tsv', 'utf8').split('\n').slice(1)) {
  const [eco, name, pgn] = l.split('\t'); if (!pgn) continue;
  const ch = new Chess();
  const ms = pgn.replace(/\d+\.\s*/g, '').trim().split(/\s+/);
  for (const m of ms) { ch.move(m); const k = epd(ch.fen()); if (!(k in pos)) pos[k] = -1; }
  const idx = names.push(eco + '|' + name) - 1;
  pos[epd(ch.fen())] = idx;
}
fs.writeFileSync('/home/user/kingside/data/openings.json', JSON.stringify({ names, pos }));
console.log(names.length, Object.keys(pos).length, fs.statSync('/home/user/kingside/data/openings.json').size);
