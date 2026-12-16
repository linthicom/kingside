// Builds data/puzzles.json from the Lichess puzzle database (CC0): https://database.lichess.org/#puzzles
// Download lichess_db_puzzle.csv.zst, then: node tools/puzzle-gen/from-db.mjs <path-to.csv.zst> [seed]
// Keeps well-tested puzzles only and samples each collection evenly across ratings 400-3000,
// so every theme and every mate length has puzzles at every level.
import fs from 'node:fs';
import zlib from 'node:zlib';
import readline from 'node:readline';

const [, , SRC, SEED = '7'] = process.argv;
if (!SRC) { console.error('usage: node from-db.mjs lichess_db_puzzle.csv.zst [seed]'); process.exit(1); }
const OUT = new URL('../../data/puzzles.json', import.meta.url);

// small seeded RNG so rebuilding gives the same set
let s = [...SEED].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 2166136261);
const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };

const MATE_PATTERNS = ['backRankMate', 'smotheredMate', 'anastasiaMate', 'arabianMate', 'hookMate', 'bodenMate', 'doubleBishopMate', 'dovetailMate'];
const TACTICS = ['fork', 'pin', 'skewer', 'discoveredAttack', 'doubleCheck', 'sacrifice', 'deflection', 'attraction', 'hangingPiece', 'trappedPiece', 'promotion', 'endgame', 'rookEndgame', 'quietMove', 'defensiveMove', 'zugzwang', 'xRayAttack', 'interference', 'intermezzo', 'clearance'];
const DROP = new Set(['short', 'long', 'veryLong', 'oneMove', 'master', 'masterVsMaster', 'superGM', 'crushing', 'advantage', 'equality', 'opening', 'middlegame', 'mate']);
const LO = 400, HI = 3000, STEP = 100;
// per collection: puzzles kept in each 100-point rating band
const QUOTA = { general: 160, mateIn1: 30, mateIn2: 30, mateIn3: 25, mateIn4: 18, mateIn5: 15, pattern: 14, tactic: 14 };

const res = new Map(); // "collection|band" -> { seen, items[] }  (reservoir sampling)
function offer(key, quota, item) {
  let r = res.get(key); if (!r) res.set(key, r = { seen: 0, items: [] });
  r.seen++;
  if (r.items.length < quota) r.items.push(item);
  else { const j = Math.floor(rnd() * r.seen); if (j < quota) r.items[j] = item; }
}

// Lichess writes the file as pzstd frames: each zstd frame follows a 12-byte skippable frame holding its size.
// Node's streaming decoder rejects skippable frames, so walk the frames and decompress each one.
async function* lines(file) {
  const fh = await fs.promises.open(file, 'r'), hd = Buffer.alloc(12);
  const first = (await fh.read(hd, 0, 12, 0)).bytesRead === 12 && hd.readUInt32LE(0) === 0x184D2A50;
  if (!first) { await fh.close(); yield* readline.createInterface({ input: fs.createReadStream(file).pipe(zlib.createZstdDecompress()), crlfDelay: Infinity }); return; }
  let pos = 0, rest = '';
  for (; ;) {
    const { bytesRead } = await fh.read(hd, 0, 12, pos); if (bytesRead < 12) break;
    if (hd.readUInt32LE(0) !== 0x184D2A50) throw new Error('unexpected frame at ' + pos);
    const len = hd.readUInt32LE(8), buf = Buffer.alloc(len);
    await fh.read(buf, 0, len, pos + 12); pos += 12 + len;
    const parts = (rest + zlib.zstdDecompressSync(buf).toString('utf8')).split('\n');
    rest = parts.pop();
    yield* parts;
  }
  if (rest) yield rest;
  await fh.close();
}

let n = 0, ok = 0, header = true;
for await (const line of lines(SRC)) {
  if (!line) continue;
  if (header) { header = false; continue; }
  n++;
  // PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl,OpeningTags
  const f = line.split(',');
  const rating = +f[3], dev = +f[4], pop = +f[5], plays = +f[6];
  if (rating < LO || rating >= HI + STEP || dev > 90 || pop < 80 || plays < 300) continue;
  ok++;
  const all = f[7].split(' '), mv = f[2].split(' ');
  const mt = all.find(t => /^mateIn\d$/.test(t));
  const item = { id: 'L' + f[0], fen: f[1], last: mv[0], moves: mv.slice(1), rating, themes: all.filter(t => !DROP.has(t)), mateIn: mt ? +mt.slice(6) : 0 };
  const band = Math.min(HI, Math.floor(rating / STEP) * STEP);
  offer('general|' + band, QUOTA.general, item);
  if (mt) { const k = 'mateIn' + Math.min(5, item.mateIn); offer(k + '|' + band, QUOTA[k], item); }
  for (const t of all) {
    if (MATE_PATTERNS.includes(t)) offer(t + '|' + band, QUOTA.pattern, item);
    else if (TACTICS.includes(t)) offer(t + '|' + band, QUOTA.tactic, item);
  }
  if (n % 500000 === 0) console.log(`${n} read, ${ok} passed quality`);
}

const byId = new Map();
for (const r of res.values()) for (const p of r.items) byId.set(p.id, p);
const out = [...byId.values()].sort((a, b) => a.rating - b.rating);
fs.writeFileSync(OUT, JSON.stringify(out));
const count = test => out.filter(test).length;
console.log(`read ${n}, quality ${ok}, kept ${out.length} (${(fs.statSync(OUT).size / 1e6).toFixed(1)} MB), ratings ${out[0].rating}-${out[out.length - 1].rating}`);
console.log('mates', [1, 2, 3, 4, 5].map(k => `in${k}:${count(p => (k === 5 ? p.mateIn >= 5 : p.mateIn === k))}`).join(' '));
console.log('patterns', MATE_PATTERNS.map(t => `${t}:${count(p => p.themes.includes(t))}`).join(' '));
console.log('tactics', TACTICS.map(t => `${t}:${count(p => p.themes.includes(t))}`).join(' '));
