// Zero-dependency static server for Kingside. Usage: node serve.js [port]
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const PORT = +process.argv[2] || +process.env.PORT || 8080;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8',
};

function sendFile(res, file, st) {
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'no-cache' });
  fs.createReadStream(file).pipe(res);
}

http.createServer((req, res) => {
  let p;
  try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  const target = path.join(ROOT, p);
  if ((target + path.sep).indexOf(ROOT + path.sep) !== 0 || /[\\/]\.git([\\/]|$)/.test(target)) { res.writeHead(403).end('Forbidden'); return; }
  fs.stat(target, (err, st) => {
    if (err && p === '/img/chars/manifest.json') {
      // built live from the folders, like tools/export-web.js writes it for the hosted copy
      const dir = path.join(ROOT, 'img', 'chars'), out = {};
      for (const d of fs.readdirSync(dir, { withFileTypes: true })) if (d.isDirectory())
        out[d.name] = fs.readdirSync(path.join(dir, d.name)).filter(n => n.endsWith('.png')).map(n => n.slice(0, -4));
      res.writeHead(200, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-cache' }).end(JSON.stringify(out));
      return;
    }
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found'); return; }
    if (st.isFile()) return sendFile(res, target, st);
    const index = path.join(target, 'index.html');
    if (fs.existsSync(index)) return sendFile(res, index, fs.statSync(index));
    // directory listing: the app reads img/chars/ to find painted portraits
    const items = fs.readdirSync(target, { withFileTypes: true }).map(d => d.name + (d.isDirectory() ? '/' : ''));
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' })
      .end(items.map(n => `<a href="${encodeURI(n)}">${n}</a>`).join('\n'));
  });
}).listen(PORT, '127.0.0.1', () => console.log(`Kingside running at http://localhost:${PORT}  (Ctrl+C to stop)`));
