// Copy the playable app into a folder a static host can serve (e.g. Cloudflare Pages).
// Usage: node tools/export-web.js <outDir>
// Static hosts give no directory listings, which the app reads locally to find portraits,
// so this writes img/chars/manifest.json instead and shrinks the portraits for the web.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.resolve(process.argv[2] || '');
if (!process.argv[2]) { console.error('usage: node tools/export-web.js <outDir>'); process.exit(1); }
if (OUT === ROOT || OUT.startsWith(ROOT + path.sep)) { console.error('outDir must be outside the project'); process.exit(1); }

const INCLUDE = ['index.html', 'css', 'js', 'engine', 'data', 'img', 'sounds'];
const SKIP = /(^|[\\/])(README\.md|\.DS_Store|Thumbs\.db)$/;

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
let files = 0, bytes = 0;
function copy(rel) {
  const src = path.join(ROOT, rel), dst = path.join(OUT, rel), st = fs.statSync(src);
  if (st.isDirectory()) { fs.mkdirSync(dst, { recursive: true }); for (const n of fs.readdirSync(src)) copy(path.join(rel, n)); return; }
  if (SKIP.test(rel)) return;
  fs.copyFileSync(src, dst); files++; bytes += st.size;
}
for (const r of INCLUDE) copy(r);

// portrait manifest the app reads in one request: {id: [moods]}
const chars = path.join(OUT, 'img', 'chars');
const ids = fs.readdirSync(chars, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name);
const manifest = {};
for (const id of ids) manifest[id] = fs.readdirSync(path.join(chars, id)).filter(n => n.endsWith('.png')).map(n => n.slice(0, -4));
fs.writeFileSync(path.join(chars, 'manifest.json'), JSON.stringify(manifest));
// plus listings in the serve.js format, for any browser still running a cached build that reads those
const listing = names => names.map(n => `<a href="${encodeURI(n)}">${n}</a>`).join('\n') + '\n';
fs.writeFileSync(path.join(chars, 'index.html'), listing(ids.map(i => i + '/')));
for (const id of ids) fs.writeFileSync(path.join(chars, id, 'index.html'), listing(manifest[id].map(m => m + '.png')));

// portraits are painted at 1024px but shown at 250px at most: shrink the copy (needs Python + Pillow)
const shrink = require('child_process').spawnSync('python', [path.join(__dirname, 'shrink-portraits.py'), chars], { stdio: 'inherit' });
if (shrink.status !== 0) console.warn('portraits NOT shrunk (python/Pillow missing?) - the copy still works, just heavier');

// Version every code URL (?v=<hash of the code>). The host's zone makes browsers keep JS and CSS
// for hours whatever the headers say, so without this a friend could run new app.js against an
// old util.js after a deploy. Every import is rewritten, so each module still loads exactly once.
const crypto = require('crypto');
const codeFiles = ['js', 'css'].flatMap(d => fs.readdirSync(path.join(OUT, d)).map(n => path.join(OUT, d, n))).filter(f => /\.(js|css)$/.test(f));
const hash = crypto.createHash('sha256');
for (const f of codeFiles.sort()) hash.update(fs.readFileSync(f));
const V = hash.digest('hex').slice(0, 10);
const IMPORT = /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])(\.{1,2}\/[^'"?]+\.js)\2/g;
for (const f of codeFiles.filter(f => f.endsWith('.js'))) {
  const src = fs.readFileSync(f, 'utf8');
  fs.writeFileSync(f, src.replace(IMPORT, (_, pre, q, p) => `${pre}${q}${p}?v=${V}${q}`));
}

// keep the hosted copy out of search results; point it at the versioned code
const idx = path.join(OUT, 'index.html');
fs.writeFileSync(idx, fs.readFileSync(idx, 'utf8')
  .replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<meta name="robots" content="noindex, nofollow">')
  .replace(/((?:href|src)=")((?:css|js)\/[^"?]+\.(?:css|js))"/g, `$1$2?v=${V}"`));

console.log(`exported ${files} files, ${(bytes / 1048576).toFixed(1)} MB, ${ids.length} portrait folders -> ${OUT}`);
