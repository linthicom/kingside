// Copy the playable app into a folder a static host can serve (e.g. Cloudflare Pages).
// Usage: node tools/export-web.js <outDir>
// Writes img/chars/manifest.json (static hosts give no directory listings), shrinks the portraits,
// and bundles the code into one versioned js/app.js and css/app.css. Needs Node, npx and Python+Pillow.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.resolve(process.argv[2] || '');
if (!process.argv[2]) { console.error('usage: node tools/export-web.js <outDir>'); process.exit(1); }
if (OUT === ROOT || OUT.startsWith(ROOT + path.sep)) { console.error('outDir must be outside the project'); process.exit(1); }

const INCLUDE = ['index.html', 'privacy.html', 'css', 'js', 'engine', 'data', 'img', 'sounds'];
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
// a short content hash per portrait: the app adds it to the image URL, so a redrawn portrait is fetched
// at once instead of waiting out the browser cache (images are cached for up to a week)
const crypto = require('crypto');
manifest._v = {};
for (const id of ids) for (const m of manifest[id])
  manifest._v[id + '/' + m] = crypto.createHash('sha1').update(fs.readFileSync(path.join(ROOT, 'img', 'chars', id, m + '.png'))).digest('hex').slice(0, 8);
fs.writeFileSync(path.join(chars, 'manifest.json'), JSON.stringify(manifest));
// plus listings in the serve.js format, for any browser still running a cached build that reads those
const listing = names => names.map(n => `<a href="${encodeURI(n)}">${n}</a>`).join('\n') + '\n';
fs.writeFileSync(path.join(chars, 'index.html'), listing(ids.map(i => i + '/')));
for (const id of ids) fs.writeFileSync(path.join(chars, id, 'index.html'), listing(manifest[id].map(m => m + '.png')));

// portraits are painted at 1024px but shown at 250px at most: shrink the copy (needs Python + Pillow)
const shrink = require('child_process').spawnSync('python', [path.join(__dirname, 'shrink-portraits.py'), chars], { stdio: 'inherit' });
if (shrink.status !== 0) console.warn('portraits NOT shrunk (python/Pillow missing?) - the copy still works, just heavier');

// One JS file and one CSS file. Unbundled, the app loads ~15 modules in a chain five deep before
// the first screen (a round trip each on a phone), and the host now and then stalls a cold request
// ~20s: the fewer requests on that path, the fewer chances to hit one. Bundled with esbuild (npx).
const idx = path.join(OUT, 'index.html');
let html = fs.readFileSync(idx, 'utf8');
const sheets = [...html.matchAll(/<link rel="stylesheet" href="(css\/[^"]+\.css)">\n?/g)];
const css = sheets.map(m => fs.readFileSync(path.join(ROOT, m[1]), 'utf8')).join('\n');
const built = require('child_process').spawnSync('npx', ['--yes', 'esbuild@0.25', path.join(ROOT, 'js', 'app.js'), '--bundle', '--format=esm', '--minify', '--target=es2022', '--outfile=' + path.join(OUT, 'app.bundle.js')], { stdio: 'inherit', shell: true });
if (built.status !== 0) { console.error('esbuild failed'); process.exit(1); }
fs.rmSync(path.join(OUT, 'js'), { recursive: true }); fs.rmSync(path.join(OUT, 'css'), { recursive: true });
fs.mkdirSync(path.join(OUT, 'js')); fs.mkdirSync(path.join(OUT, 'css'));
// stays in js/ so the code's own new URL('../data/...', import.meta.url) paths still resolve
fs.renameSync(path.join(OUT, 'app.bundle.js'), path.join(OUT, 'js', 'app.js'));
fs.writeFileSync(path.join(OUT, 'css', 'app.css'), css);

// Version the two code URLs (?v=<hash>). The host's zone makes browsers keep JS and CSS for hours
// whatever the headers say, so without this a friend could keep running the old code after a deploy.
const V = require('crypto').createHash('sha256').update(fs.readFileSync(path.join(OUT, 'js', 'app.js'))).update(css).digest('hex').slice(0, 10);
sheets.forEach((m, i) => { html = html.replace(m[0], i ? '' : `<link rel="stylesheet" href="css/app.css?v=${V}">\n`); });
html = html.replace('src="js/app.js"', `src="js/app.js?v=${V}"`)
  // keep the hosted copy out of search results
  .replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<meta name="robots" content="noindex, nofollow">');
fs.writeFileSync(idx, html);

console.log(`exported ${files} files, ${(bytes / 1048576).toFixed(1)} MB, ${ids.length} portrait folders -> ${OUT}`);
