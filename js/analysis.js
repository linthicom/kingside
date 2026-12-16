// Free analysis board: move freely, live Stockfish with top 3 lines, eval bar, book moves, FEN/PGN in and out.
import { Chess } from './chess.js';
import { $, $$, showCurrentMove, esc, store, sound, toast, copyText } from './util.js';
import { Board, destsOf, kingSq, evalBar } from './board.js';
import { engine } from './engine.js';
import { loadBook, openingOf, bookMoves, scoreW, winPct, evalLabel, pvSan } from './core.js';
import { app } from './app.js';

const START = new Chess().fen();
const uciObj = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });

export function mount(el) {
  // no engine while one of your online games is still going (see online.js)
  if (store.get('onlineLive', null)) {
    el.innerHTML = `<div class="card" style="max-width:560px;margin:40px auto;text-align:center"><h2>Finish your game first</h2>
      <p class="mut">You have a Lichess game in progress. The analysis board unlocks as soon as it ends.</p>
      <div class="row" style="justify-content:center"><a class="btn pri" href="#online">Back to the game</a></div></div>`;
    import('./online.js').then(m => m.liveOnlineGame()).then(g => { if (!g && el.isConnected && location.hash.startsWith('#analysis')) app.route(); });
    return;
  }
  const saved = store.get('analysis', null);
  const S = { root: START, line: [], idx: 0, tok: 0, on: store.get('anEngine', true), lines: [], raf: 0, alive: true };
  if (app.analysisFen) { S.root = app.analysisFen; app.analysisFen = null; }
  else if (saved) { S.root = saved.root; S.line = saved.line; S.idx = Math.min(saved.idx, saved.line.length); }

  el.innerHTML = `
  <div class="game an">
    <div class="bcol">
      <div class="brow"><div class="evalbar" id="evb"></div><div id="board" style="flex:1"></div></div>
    </div>
    <aside class="side">
      <div class="panel">
        <div class="panel-hd"><label class="toggle" style="min-height:0;gap:10px"><input type="checkbox" id="eng" ${S.on ? 'checked' : ''}><span>Stockfish 18</span></label><span class="mut small" id="depth"></span></div>
        <div class="lines" id="lines"></div>
      </div>
      <div class="panel">
        <div class="opening" id="opening"></div>
        <div class="bookmoves" id="book" style="padding:10px 16px 0"></div>
        <div class="moves" id="moves"></div>
        <div class="navbtns"><button id="n-first" aria-label="Start">⏮</button><button id="n-prev" aria-label="Previous move">◀</button><button id="n-next" aria-label="Next move">▶</button><button id="n-last" aria-label="End">⏭</button></div>
      </div>
      <div class="row">
        <button class="btn sm" id="flip">Flip board</button>
        <button class="btn sm" id="cfen">Copy FEN</button>
        <button class="btn sm" id="cpgn">Copy PGN</button>
        <button class="btn sm" id="reset">New board</button>
      </div>
      <div class="panel"><div class="bd" style="display:grid;gap:10px">
        <label class="f">FEN<input type="text" id="fen" spellcheck="false" autocomplete="off"></label>
        <label class="f">PGN<textarea id="pgn" placeholder="Paste a PGN to load a game" style="min-height:80px"></textarea></label>
        <button class="btn sm" id="load" style="justify-self:start">Load</button>
      </div></div>
    </aside>
  </div>`;

  const board = new Board($('#board', el), { onMove });
  const eb = evalBar($('#evb', el));
  loadBook().then(() => S.alive && render(false));

  const pos = (k = S.idx) => { const c = new Chess(S.root); for (let i = 0; i < k; i++) c.move(S.line[i]); return c; };
  function play(san) {
    const c = pos(); let m; try { m = c.move(san); } catch { return false; }
    sound.forMove(m);
    if (S.line[S.idx] === m.san) S.idx++;
    else { S.line = S.line.slice(0, S.idx); S.line.push(m.san); S.idx++; }
    render(true); return true;
  }
  function onMove(from, to, promotion) { const c = pos(); let m; try { m = c.move({ from, to, promotion }); } catch { render(false); return; } play(m.san); }

  function render(animate) {
    const c = pos(), hist = c.history({ verbose: true });
    const last = S.idx ? (() => { const p = pos(S.idx - 1); const m = p.move(S.line[S.idx - 1]); return [m.from, m.to]; })() : null;
    board.set({ fen: c.fen(), last, check: kingSq(c), movable: c.isGameOver() ? null : c.turn(), dests: destsOf(c), arrows: [], animate });
    $('#fen', el).value = c.fen();
    // move list
    const first = +S.root.split(' ')[5] || 1, blackFirst = S.root.split(' ')[1] === 'b';
    let h = blackFirst && S.line.length ? `<div class="n">${first}.</div><div></div>` : '';
    S.line.forEach((san, i) => { const white = (i + (blackFirst ? 1 : 0)) % 2 === 0; if (white) h += `<div class="n">${first + Math.floor((i + (blackFirst ? 1 : 0)) / 2)}.</div>`; h += `<div class="m ${i + 1 === S.idx ? 'cur' : ''}" data-i="${i + 1}">${esc(san)}</div>`; });
    const mv = $('#moves', el); mv.innerHTML = h || '<p class="mut small" style="grid-column:1/-1;padding:10px 16px;margin:0">Make a move on the board.</p>';
    $$('.m', mv).forEach(x => x.onclick = () => { S.idx = +x.dataset.i; render(true); });
    showCurrentMove(mv);
    // opening and book moves
    const fens = []; { const p = new Chess(S.root); for (let i = 0; i < S.idx; i++) { p.move(S.line[i]); fens.push(p.fen()); } }
    const op = S.root === START ? openingOf(fens) : null;
    $('#opening', el).innerHTML = op ? `<b>${esc(op.eco)}</b> ${esc(op.name)}` : S.idx ? '&nbsp;' : 'Starting position';
    const bk = S.root === START ? bookMoves(c) : [];
    $('#book', el).innerHTML = bk.length ? bk.slice(0, 8).map(b => `<button class="chip" data-san="${esc(b.san)}" title="${esc(b.name ? b.name.name : 'Book move')}">${esc(b.san)}</button>`).join('') : '';
    $$('#book .chip', el).forEach(x => x.onclick = () => play(x.dataset.san));
    store.set('analysis', { root: S.root, line: S.line, idx: S.idx });
    think(c);
  }

  // ---------- engine ----------
  function think(c) {
    const tok = ++S.tok, eng = engine('think');
    eng.stop(); S.lines = [];
    if (c.isGameOver()) { eb.set(c.isCheckmate() ? (c.turn() === 'w' ? 0 : 100) : 50, c.isCheckmate() ? '#' : '½', board.o === 'b'); $('#lines', el).innerHTML = `<p class="mut small" style="padding:12px 16px;margin:0">${c.isCheckmate() ? 'Checkmate.' : 'Draw.'}</p>`; $('#depth', el).textContent = ''; return; }
    if (!S.on) { $('#lines', el).innerHTML = '<p class="mut small" style="padding:12px 16px;margin:0">Engine is off.</p>'; $('#depth', el).textContent = ''; return; }
    const fen = c.fen();
    const ls = $('#lines', el); if ($('.ln', ls)) ls.classList.add('stale'); else ls.innerHTML = '<p class="mut small" style="padding:12px 16px;margin:0">Thinking…</p>';
    eng.analyse(fen, { depth: 24, multipv: 3, onInfo: (lines, d) => { if (tok !== S.tok) return; S.lines = lines; S.depth = d; if (!S.raf) S.raf = requestAnimationFrame(() => { S.raf = 0; if (tok === S.tok && S.alive) drawLines(fen); }); } });
  }
  function drawLines(fen) {
    const L = S.lines.filter(Boolean).slice(0, 3); if (!L.length) return;
    $('#depth', el).textContent = `depth ${S.depth}`;
    eb.set(winPct(scoreW(L[0])), evalLabel(L[0]), board.o === 'b');
    $('#lines', el).classList.remove('stale');
    $('#lines', el).innerHTML = L.map((l, i) => {
      const sans = pvSan(fen, l.pv, 12); const neg = scoreW(l) < 0;
      return `<div class="ln" data-i="${i}"><span class="ev ${neg ? 'neg' : ''}">${esc(evalLabel(l))}</span><span class="pv"><b>${esc(sans[0] || '')}</b> ${esc(sans.slice(1).join(' '))}</span></div>`;
    }).join('');
    $$('#lines .ln', el).forEach(x => x.onclick = () => { const l = L[+x.dataset.i]; const s = pvSan(fen, [l.move], 1)[0]; if (s) play(s); });
    board.set({ arrows: L.slice(0, 2).map((l, i) => ({ from: l.move.slice(0, 2), to: l.move.slice(2, 4), c: i ? 'b' : 'g', op: i ? 0.45 : 0.8, w: i ? 12 : 18 })) });
  }

  // ---------- controls ----------
  const nav = k => { S.idx = Math.max(0, Math.min(S.line.length, k)); render(true); };
  $('#n-first', el).onclick = () => nav(0); $('#n-prev', el).onclick = () => nav(S.idx - 1); $('#n-next', el).onclick = () => nav(S.idx + 1); $('#n-last', el).onclick = () => nav(S.line.length);
  $('#flip', el).onclick = () => { board.flip(); render(false); };
  $('#eng', el).onchange = e => { S.on = e.target.checked; store.set('anEngine', S.on); render(false); };
  $('#cfen', el).onclick = () => copyText(pos().fen());
  $('#cpgn', el).onclick = () => {
    const c = new Chess(S.root); if (S.root !== START) { c.setHeader('SetUp', '1'); c.setHeader('FEN', S.root); }
    for (const s of S.line) c.move(s); copyText(c.pgn());
  };
  $('#reset', el).onclick = () => { S.root = START; S.line = []; S.idx = 0; render(false); };
  $('#load', el).onclick = () => {
    const pgn = $('#pgn', el).value.trim(), fen = $('#fen', el).value.trim();
    if (pgn) {
      const c = new Chess(); try { c.loadPgn(pgn); } catch { toast('That PGN couldn’t be read'); return; }
      S.root = c.getHeaders().FEN || START; S.line = c.history(); S.idx = S.line.length; $('#pgn', el).value = ''; render(false); return;
    }
    try { new Chess(fen); } catch { toast('That FEN isn’t valid'); return; }
    S.root = fen; S.line = []; S.idx = 0; render(false);
  };
  $('#fen', el).onkeydown = e => { if (e.key === 'Enter') $('#load', el).click(); };
  const keys = e => { if (e.target.closest('input,textarea')) return; if (e.key === 'ArrowLeft') nav(S.idx - 1); if (e.key === 'ArrowRight') nav(S.idx + 1); };
  document.addEventListener('keydown', keys);
  render(false);
  return () => { S.alive = false; S.tok++; engine('think').stop(); document.removeEventListener('keydown', keys); cancelAnimationFrame(S.raf); };
}
