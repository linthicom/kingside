// Watch: live Lichess games (TV channels, any game by link, any player's current game) with
// Stockfish running locally: eval bar, top lines, a grade on every move, and a one-click full review.
// Everything here is public Lichess data, so no account or token is needed.
import { Chess } from './chess.js';
import { $, $$, esc, store, sound, toast, fmtClock, clsIcon } from './util.js';
import { Board, kingSq, evalBar } from './board.js';
import { engine } from './engine.js';
import { loadBook, openingOf, scoreW, winPct, evalLabel, pvSan, classifyGame, MATE } from './core.js';
import { app } from './app.js';

const API = 'https://lichess.org';
const START = new Chess().fen();
const CHANNELS = [['best', 'Top rated'], ['blitz', 'Blitz'], ['rapid', 'Rapid'], ['classical', 'Classical'], ['bullet', 'Bullet'], ['ultraBullet', 'UltraBullet'], ['bot', 'Bots'], ['computer', 'Lichess AI']];
const GRADE_DEPTH = 12, DEEP_DEPTH = 20;
const statusName = s => (s && typeof s === 'object' ? s.name : s) || null;
const isOver = s => !!s && !['created', 'started'].includes(s);
const aborted = e => e?.name === 'AbortError';
const epd4 = fen => fen.split(' ').slice(0, 4).join(' ');
const REASONS = { mate: 'checkmate', resign: 'resignation', stalemate: 'stalemate', timeout: 'timeout', outoftime: 'time', draw: 'agreement', aborted: 'aborted', noStart: 'no start', cheat: 'cheat detection', insufficientMaterialClaim: 'insufficient material', unknownFinish: 'finished' };

/** read an ndjson stream; resolves when it ends */
async function ndjson(url, onMsg, signal) {
  const r = await fetch(url, { signal, headers: { Accept: 'application/x-ndjson' } });
  if (!r.ok) throw new Error(r.status === 404 ? 'Game not found' : `Lichess said ${r.status}`);
  const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '';
  for (; ;) {
    const { done, value } = await rd.read(); if (done) break;
    buf += dec.decode(value, { stream: true });
    let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (line) { let m; try { m = JSON.parse(line); } catch { continue; } onMsg(m); } }
  }
}
async function getJson(path) {
  const r = await fetch(API + path, { headers: { Accept: 'application/json' } });
  if (!r.ok) throw new Error(r.status === 404 ? 'not found' : `Lichess said ${r.status}`);
  return r.json();
}
/** accepts a lichess.org link or a bare 8 (or 12) character game id */
export function gameIdFrom(s) {
  s = String(s || '').trim();
  const m = s.match(/lichess\.org\/([A-Za-z0-9]{8})(?:[A-Za-z0-9]{4})?(?:[/?#]|$)/) || s.match(/^([A-Za-z0-9]{8})(?:[A-Za-z0-9]{4})?$/);
  return m ? m[1] : null;
}
const pname = p => p?.user?.name || (p?.aiLevel ? `Lichess AI level ${p.aiLevel}` : 'Anonymous');

export function mount(el) {
  loadBook();
  const S = { alive: true, tok: 0, tv: null, gs: null, keys: null, timer: null, next: null, G: null };
  const stopTV = () => { try { S.tv?.abort(); } catch { } S.tv = null; clearTimeout(S.next); };
  const stopGame = () => { try { S.gs?.abort(); } catch { } S.gs = null; clearInterval(S.timer); clearTimeout(S.regradeT); S.tok++; engine('think').stop(); if (S.keys) { document.removeEventListener('keydown', S.keys); S.keys = null; } };
  if (/claudeusercontent|claude\.ai/.test(location.host)) {
    el.innerHTML = `<h1>Watch live games</h1><div class="note">Watching talks to Lichess, which this hosted copy can’t reach. Run Kingside from your own computer (start.bat) to watch games.</div>`;
    return () => { };
  }
  const start = app.watch; app.watch = null;
  if (start?.channel) openTV(start.channel); else if (start?.id) show(start.id, start.orient || 'w'); else lobby();
  return () => { S.alive = false; stopTV(); stopGame(); };

  // ---------- lobby ----------
  async function lobby() {
    stopTV(); stopGame(); S.G = null;
    el.innerHTML = `
    <div class="wt-wrap">
      <div class="wt-ch" id="ch"><p class="mut">Loading channels…</p></div>
      <div class="grid2" style="margin-top:20px">
        <div class="card"><h3>Watch a game</h3><div class="row" style="flex-wrap:nowrap"><input type="text" id="gid" placeholder="Lichess game link or ID" autocomplete="off" spellcheck="false"><button class="btn" id="gwatch">Watch</button></div></div>
        <div class="card"><h3>Watch a player</h3><div class="row" style="flex-wrap:nowrap"><input type="text" id="pname" placeholder="Lichess username" value="${esc(store.get('watchUser', ''))}" autocomplete="off" spellcheck="false"><button class="btn" id="pwatch">Watch</button></div><p class="mut small" style="margin:10px 0 0">Shows the game they’re playing now, or their last one.</p></div>
      </div>
    </div>`;
    const go = () => { const id = gameIdFrom($('#gid', el).value); if (!id) { toast('Paste a Lichess game link, like lichess.org/abcd1234'); return; } show(id, 'w'); };
    $('#gwatch', el).onclick = go; $('#gid', el).onkeydown = e => { if (e.key === 'Enter') go(); };
    const goP = async () => {
      const u = $('#pname', el).value.trim(); if (!u) return; store.set('watchUser', u);
      try {
        const g = await getJson(`/api/user/${encodeURIComponent(u)}/current-game`);
        const black = g.players?.black?.user?.id === u.toLowerCase();
        if (S.alive) show(g.id, black ? 'b' : 'w');
      } catch (e) { toast(e.message === 'not found' ? `Couldn’t find a game for ${esc(u)}` : esc(e.message)); }
    };
    $('#pwatch', el).onclick = goP; $('#pname', el).onkeydown = e => { if (e.key === 'Enter') goP(); };
    try {
      const ch = await getJson('/api/tv/channels'); if (!S.alive || S.G) return;
      const box = $('#ch', el); if (!box) return;
      box.innerHTML = CHANNELS.filter(([k]) => ch[k]).map(([k, label]) => {
        const c = ch[k];
        return `<button class="wt-card" data-ch="${k}"><span class="k">${esc(label)}<i class="live">LIVE</i></span><b>${c.user?.title ? `<span class="ttl">${esc(c.user.title)}</span> ` : ''}${esc(c.user?.name || 'Anonymous')}</b><span class="mut small">${c.rating ? esc(c.rating) : ''}</span></button>`;
      }).join('');
      $$('.wt-card', box).forEach(b => b.onclick = () => openTV(b.dataset.ch));
    } catch (e) { const box = $('#ch', el); if (box) box.innerHTML = `<div class="note err"><b>Couldn’t reach Lichess.</b> ${esc(e.message)}</div>`; }
  }

  // ---------- TV: follow a channel's featured game ----------
  function openTV(ch) {
    stopTV();
    const ctrl = S.tv = new AbortController();
    ndjson(`${API}/api/tv/${ch}/feed`, msg => {
      if (S.tv !== ctrl || msg.t !== 'featured') return;
      const d = msg.d; if (S.G?.id === d.id) return;
      const orient = d.orientation === 'black' ? 'b' : 'w';
      if (!S.G) { show(d.id, orient, ch); return; }
      // the channel moved on: give the finished game a moment, then switch
      clearTimeout(S.next);
      S.banner?.(`Next game: ${esc(d.players?.map(p => pname(p)).join(' vs ') || '')}`, true);
      S.next = setTimeout(() => { if (S.tv === ctrl && S.alive) show(d.id, orient, ch); }, S.G.ended ? 5000 : 1500);
    }, ctrl.signal).then(() => { if (S.tv === ctrl && S.alive) setTimeout(() => { if (S.tv === ctrl && S.alive) { S.tv = null; openTV(ch); } }, 2000); })
      .catch(e => { if (!aborted(e) && S.alive && S.tv === ctrl) toast('Lost the TV feed: ' + esc(e.message)); });
    S.channel = ch;
  }

  // ---------- a game ----------
  function show(id, orient, ch = null) {
    stopGame(); clearTimeout(S.next);
    if (!ch) stopTV();
    const tok = S.tok;
    const G = S.G = { id, ch, chess: null, root: START, moves: [], fens: [], cache: new Map(), grades: [], acc: null, view: null, wc: null, bc: null, at: 0, info: null, status: 'started', winner: null, ended: false, busy: false, job: null, lastMsg: 0, raf: 0 };
    const label = ch ? CHANNELS.find(c => c[0] === ch)?.[1] : null;
    // the engine is off by default while watching: you came to see how they play, not Stockfish
    const engOn = () => !!store.get('watchEngine', false);
    el.innerHTML = `
    <div class="game wt">
      <div class="bcol">
        <div class="pstrip" id="ps-top"></div>
        <div class="brow"><div class="evalbar" id="evb"></div><div id="board" style="flex:1"></div></div>
        <div class="pstrip" id="ps-bot"></div>
      </div>
      <aside class="side">
        <div class="panel"><div class="bd">
          <div class="row" style="justify-content:space-between;align-items:center"><b id="g-title">${label ? `${esc(label)} TV` : 'Lichess game'}</b><span class="wt-dot" id="g-live">LIVE</span></div>
          <div class="mut small" id="g-sub">Connecting…</div>
          <div id="g-banner" class="pz-msg go" style="margin-top:10px" hidden></div>
        </div></div>
        <div class="panel">
          <div class="panel-hd wt-eng"><label class="toggle"><input type="checkbox" id="eng" ${engOn() ? 'checked' : ''}><span>Engine</span></label><label class="toggle sub"><input type="checkbox" id="arrow" ${store.get('watchArrow', true) ? 'checked' : ''}><span>Arrows</span></label><span class="mut small" id="depth"></span></div>
          <div class="lines" id="lines"><p class="mut small" style="padding:12px 16px;margin:0">Waiting for the first position…</p></div>
        </div>
        <div class="panel">
          <div class="opening" id="opening">&nbsp;</div>
          <div class="moves" id="moves"></div>
          <div class="navbtns"><button id="n-first" aria-label="First move">⏮</button><button id="n-prev" aria-label="Previous move">◀</button><button id="n-next" aria-label="Next move">▶</button><button id="n-last" aria-label="Back to live">⏭</button></div>
          <div class="mut small" id="grading" style="padding:0 16px 10px"></div>
        </div>
        <div class="row" id="ctrls">
          <button class="btn sm pri" id="review">Full review</button>
          <button class="btn sm" id="flip">Flip board</button>
          <a class="btn sm ghost" href="${API}/${esc(id)}" target="_blank" rel="noopener">Open on Lichess</a>
          <button class="btn sm ghost" id="back">All channels</button>
        </div>
        ${ch ? `<label class="toggle"><span>Follow ${esc(label)} TV to the next game</span><input type="checkbox" id="follow" checked></label>` : ''}
      </aside>
    </div>`;
    const board = new Board($('#board', el), { orientation: orient });
    const eb = evalBar($('#evb', el));
    const n = () => G.fens.length - 1, vi = () => G.view ?? n();
    const posAt = i => G.cache.get(G.fens[i]);

    // ----- incoming positions -----
    function onFen(m) {
      if (m.wc != null) { G.wc = m.wc; G.bc = m.bc; G.at = performance.now(); }
      const burst = performance.now() - G.lastMsg < 120; G.lastMsg = performance.now();
      if (!G.chess) { reset(m.fen); return; }
      if (epd4(m.fen) === epd4(G.chess.fen())) { clocks(); return; }
      let mv = null;
      if (m.lm) { try { mv = G.chess.move({ from: m.lm.slice(0, 2), to: m.lm.slice(2, 4), promotion: m.lm[4] }); } catch { mv = null; } }
      if (!mv || epd4(G.chess.fen()) !== epd4(m.fen)) { reset(m.fen); return; }
      G.moves.push(mv); G.fens.push(G.chess.fen());
      terminal(n());
      if (!burst && G.view == null) sound.forMove(mv);
      if (G.busy && G.view == null && G.job?.i !== n()) engine('think').stop(); // jump to the newest move
      redraw(); pump();
    }
    function reset(fen) {
      G.chess = new Chess(fen); G.root = fen; G.moves = []; G.fens = [G.chess.fen()]; G.view = null; G.grades = []; G.acc = null;
      terminal(0); redraw(); pump();
    }
    // checkmate / draw positions need no engine
    function terminal(i) {
      const c = i === n() ? G.chess : new Chess(G.fens[i]);
      if (!c.isGameOver() || G.cache.has(G.fens[i])) return;
      const mate = c.isCheckmate(), whiteLost = c.turn() === 'w';
      G.cache.set(G.fens[i], { fen: G.fens[i], lines: [], win: mate ? (whiteLost ? 0 : 100) : 50, final: { cp: mate ? (whiteLost ? -MATE : MATE) : 0 } });
    }

    // ----- engine: newest/viewed position first, then backfill the rest for grades, then go deeper on the viewed one -----
    function pump() {
      if (!engOn()) return;
      if (G.busy || S.G !== G || !S.alive || !G.fens.length) return;
      const v = vi(), last = n();
      let i = null, deep = false;
      if (!posAt(v)) i = v;
      else if (!posAt(last)) i = last;
      else {
        const k = G.fens.findIndex((_, j) => !posAt(j));
        if (k >= 0) i = k; else if (!posAt(v).final && !posAt(v).deep) { i = v; deep = true; }
      }
      if (i == null) return;
      const fen = G.fens[i], t = S.tok;
      G.busy = true; G.job = { i, deep };
      engine('think').analyse(fen, {
        depth: deep ? DEEP_DEPTH : GRADE_DEPTH, multipv: 2,
        onInfo: (lines, d) => { if (t === S.tok && G.fens[vi()] === fen && (deep || !posAt(i))) showLines(fen, lines, d); },
      }).then(r => {
        G.busy = false; G.job = null;
        if (t !== S.tok || S.G !== G) return;
        if (!r.aborted && r.lines.length) {
          const p = G.cache.get(fen);
          if (deep && p) { p.deep = r.lines; p.deepD = r.depth; }
          else if (!p) { G.cache.set(fen, { fen, lines: r.lines, win: winPct(scoreW(r.lines[0])), depth: r.depth }); regradeSoon(); }
        }
        redraw(); pump();
      });
    }
    function regradeSoon() { if (S.regradeT) return; S.regradeT = setTimeout(() => { S.regradeT = null; if (S.G === G) { regrade(); redraw(); } }, 400); }
    function regrade() {
      let k = 0; while (k < G.fens.length && posAt(k)) k++;
      if (k < 2) return;
      try {
        const res = classifyGame(G.fens.slice(0, k).map(f => G.cache.get(f)), G.moves.slice(0, k - 1));
        G.grades = res.moves.map(r => r.cls); G.acc = res.accuracy;
      } catch (e) { console.warn('grading failed', e); }
    }

    // ----- drawing -----
    function redraw() { if (!G.raf) G.raf = requestAnimationFrame(() => { G.raf = 0; if (S.G === G && S.alive) draw(); }); }
    function draw() {
      if (!G.fens.length) return;
      const idx = vi(), fen = G.fens[idx], c = new Chess(fen), last = idx ? G.moves[idx - 1] : null;
      const on = engOn(), cls = on && idx ? G.grades[idx - 1] : null, p = on ? posAt(idx) : null;
      const lines = p ? (p.deep || p.lines) : [];
      board.set({ fen, last: last ? [last.from, last.to] : null, check: kingSq(c), movable: null, dests: new Map(), badge: cls ? { sq: last.to, cls } : null, arrows: arrowsFor(lines) });
      engineUI();
      if (p) showLines(fen, lines, p.deep ? p.deepD : p.depth, p);
      // moves
      const first = +G.root.split(' ')[5] || 1, blackFirst = G.root.split(' ')[1] === 'b';
      let h = blackFirst && G.moves.length ? `<div class="n">${first}.</div><div></div>` : '';
      G.moves.forEach((m, i) => { const k = i + (blackFirst ? 1 : 0); if (k % 2 === 0) h += `<div class="n">${first + Math.floor(k / 2)}.</div>`; h += `<div class="m ${i + 1 === idx ? 'cur' : ''}" data-i="${i + 1}">${on && G.grades[i] ? clsIcon(G.grades[i]) : ''}${esc(m.san)}</div>`; });
      const mv = $('#moves', el); mv.innerHTML = h;
      $$('.m', mv).forEach(x => x.onclick = () => nav(+x.dataset.i));
      if (G.view == null) mv.scrollTop = mv.scrollHeight; else $('.m.cur', mv)?.scrollIntoView({ block: 'nearest' });
      // opening
      const op = G.root === START ? openingOf(G.fens.slice(1, idx + 1)) : null;
      $('#opening', el).innerHTML = op ? `<b>${esc(op.eco)}</b> ${esc(op.name)}` : idx ? '&nbsp;' : 'Starting position';
      // grading progress
      let done = 0; for (let i = 0; i < G.fens.length; i++) if (posAt(i)) done++;
      $('#grading', el).textContent = !on ? '' : done < G.fens.length ? `Stockfish is grading moves… ${done}/${G.fens.length} positions` : G.moves.length ? 'Every move graded.' : '';
      $('#g-live', el).hidden = G.ended;
      strips(); clocks();
    }
    /** engine off: neutral, dimmed eval bar and no lines; on: the arrows switch comes back */
    function engineUI() {
      const on = engOn();
      $('#evb', el)?.classList.toggle('off', !on);
      const ar = $('#arrow', el); if (ar) ar.disabled = !on;
      if (on) return;
      eb.set(50, '', board.o === 'b');
      $('#depth', el).textContent = '';
      const box = $('#lines', el);
      if (box && !box.querySelector('.wt-off')) box.innerHTML = `<p class="mut small wt-off">Engine is off, so it’s just the game. Turn it on for the eval bar, best lines and move grades.</p>`;
    }
    function arrowsFor(lines) {
      if (!engOn() || !store.get('watchArrow', true) || !lines?.length) return [];
      return lines.slice(0, 2).map((l, i) => ({ from: l.move.slice(0, 2), to: l.move.slice(2, 4), c: i ? 'b' : 'g', op: i ? 0.4 : 0.8, w: i ? 12 : 18 }));
    }
    function showLines(fen, lines, d, p) {
      const box = $('#lines', el); if (!box || !engOn()) return;
      if (p?.final) {
        eb.set(p.win, p.win === 50 ? '½' : '#', board.o === 'b');
        box.innerHTML = `<p class="mut small" style="padding:12px 16px;margin:0">${p.win === 50 ? 'Draw.' : 'Checkmate.'}</p>`; $('#depth', el).textContent = ''; return;
      }
      const L = (lines || []).filter(Boolean).slice(0, 2); if (!L.length) return;
      $('#depth', el).textContent = d ? `depth ${d}` : '';
      eb.set(winPct(scoreW(L[0])), evalLabel(L[0]), board.o === 'b');
      box.innerHTML = L.map(l => { const s = pvSan(fen, l.pv, 10); return `<div class="ln"><span class="ev ${scoreW(l) < 0 ? 'neg' : ''}">${esc(evalLabel(l))}</span><span class="pv"><b>${esc(s[0] || '')}</b> ${esc(s.slice(1).join(' '))}</span></div>`; }).join('');
      if (!p) board.set({ arrows: arrowsFor(L) });
    }
    function strips() {
      const pl = G.info?.players; if (!pl) return;
      const top = board.o === 'w' ? 'b' : 'w';
      for (const [sel, c] of [['#ps-top', top], ['#ps-bot', board.o]]) {
        const p = c === 'w' ? pl.white : pl.black, acc = engOn() ? G.acc?.[c] : null;
        $(sel, el).innerHTML = `<div class="who"><span class="wt-side ${c}"></span><div><b>${p?.user?.title ? `<span class="ttl">${esc(p.user.title)}</span> ` : ''}${esc(pname(p))}</b> <span class="mut">${p?.rating ? `(${p.rating})` : ''}</span><span class="mut small" style="display:block">${acc != null ? `${Math.round(acc)}% accuracy so far` : '&nbsp;'}</span></div></div>${G.wc != null ? `<div class="clock" data-clock="${c}"></div>` : ''}`;
      }
    }
    function clocks() {
      if (G.wc == null || !G.chess) return;
      const running = !G.ended && G.moves.length >= 2, t = G.chess.turn(), dt = performance.now() - G.at;
      for (const c of ['w', 'b']) {
        const e = $(`[data-clock="${c}"]`, el); if (!e) continue;
        let ms = (c === 'w' ? G.wc : G.bc) * 1000; if (running && c === t) ms -= dt;
        e.textContent = fmtClock(ms); e.classList.toggle('on', running && c === t); e.classList.toggle('low', ms < 20000);
      }
    }
    function banner(html, info) { const b = $('#g-banner', el); if (!b) return; b.hidden = false; b.className = 'pz-msg ' + (info ? 'go' : 'ok'); b.innerHTML = html; }
    S.banner = banner;

    // ----- end of game -----
    async function finish(status, winner) {
      if (G.ended) return; G.ended = true; G.status = status; G.winner = winner;
      const who = winner === 'white' ? `${pname(G.info?.players?.white)} won` : winner === 'black' ? `${pname(G.info?.players?.black)} won` : status === 'aborted' ? 'Game aborted' : 'Draw';
      banner(`<b>${esc(who)}</b>${REASONS[status] ? ` · ${esc(REASONS[status])}` : ''}${G.moves.length ? '<div class="row" style="margin-top:8px"><button class="btn sm pri" id="rv2">Full review</button></div>' : ''}`);
      $('#rv2', el)?.addEventListener('click', review);
      $('#g-sub', el).textContent = subtitle();
      sound.end(); redraw();
    }
    async function checkEnd() {
      try { const j = await getJson(`/game/export/${id}?moves=false&clocks=false&evals=false&opening=false`); if (S.G !== G) return; if (isOver(statusName(j.status))) finish(statusName(j.status), j.winner); else if (S.alive && !G.ended) connect(); }
      catch { if (S.G === G && S.alive && !G.ended) setTimeout(() => S.G === G && connect(), 3000); }
    }
    const subtitle = () => { const i = G.info; if (!i) return ''; const tc = i.clock ? ` · ${i.clock.initial / 60}+${i.clock.increment}` : ''; return `${i.rated ? 'Rated' : 'Casual'} ${i.speed || ''}${tc}${G.ended ? ' · finished' : ''}`; };
    function connect() {
      try { S.gs?.abort(); } catch { }
      const ctrl = S.gs = new AbortController();
      G.chess = null; // the stream replays every position from the start; analysis is kept in the cache
      ndjson(`${API}/api/stream/game/${id}`, msg => {
        if (S.gs !== ctrl || S.G !== G) return;
        if (msg.fen) { onFen(msg); return; }
        if (msg.players || msg.id) {
          G.info = { ...G.info, ...msg };
          const v = msg.variant?.key;
          if (v && v !== 'standard' && v !== 'fromPosition') { banner(`Kingside can only follow standard chess. This game is ${esc(msg.variant.name || v)}.`, true); ctrl.abort(); return; }
          $('#g-sub', el).textContent = subtitle(); strips();
          const st = statusName(msg.status); if (isOver(st)) finish(st, msg.winner);
        }
      }, ctrl.signal).then(() => { if (S.gs === ctrl && S.G === G && !G.ended) checkEnd(); })
        .catch(e => { if (!aborted(e) && S.gs === ctrl && S.alive) { banner(`<b>Couldn’t load this game.</b> ${esc(e.message)}`, true); $('#g-sub', el).textContent = ''; } });
    }

    // ----- controls -----
    function nav(k) { const v = Math.max(0, Math.min(n(), k)); G.view = v === n() ? null : v; if (G.busy && G.job?.i !== vi()) engine('think').stop(); draw(); pump(); }
    function review() {
      if (!G.moves.length) { toast('No moves to review yet'); return; }
      const pg = new Chess(G.root);
      for (const m of G.moves) pg.move(m.san);
      const w = pname(G.info?.players?.white), b = pname(G.info?.players?.black);
      const result = G.ended ? (G.winner === 'white' ? '1-0' : G.winner === 'black' ? '0-1' : '1/2-1/2') : '*';
      pg.setHeader('Event', `Lichess ${G.info?.speed || ''} game`.replace('  ', ' ')); pg.setHeader('Site', `${API}/${id}`);
      pg.setHeader('White', w); pg.setHeader('Black', b); pg.setHeader('Result', result);
      if (G.info?.players?.white?.rating) pg.setHeader('WhiteElo', String(G.info.players.white.rating));
      if (G.info?.players?.black?.rating) pg.setHeader('BlackElo', String(G.info.players.black.rating));
      if (G.root !== START) { pg.setHeader('SetUp', '1'); pg.setHeader('FEN', G.root); }
      app.reviewPgn = { pgn: pg.pgn(), white: w, black: b, result };
      location.hash = 'review';
    }
    $('#n-first', el).onclick = () => nav(0); $('#n-prev', el).onclick = () => nav(vi() - 1); $('#n-next', el).onclick = () => nav(vi() + 1); $('#n-last', el).onclick = () => nav(n());
    $('#flip', el).onclick = () => { board.flip(); draw(); };
    $('#arrow', el).onchange = e => { store.set('watchArrow', e.target.checked); draw(); };
    $('#eng', el).onchange = e => {
      store.set('watchEngine', e.target.checked);
      if (e.target.checked) { const box = $('#lines', el); if (box) box.innerHTML = `<p class="mut small" style="padding:12px 16px;margin:0">Stockfish is thinking…</p>`; }
      else if (G.busy) engine('think').stop();
      draw(); pump();
    };
    engineUI();
    $('#review', el).onclick = review;
    $('#back', el).onclick = () => lobby();
    const fol = $('#follow', el); if (fol) fol.onchange = e => { if (e.target.checked) openTV(ch); else { stopTV(); $('#g-banner', el).hidden = true; } };
    S.keys = e => { if (e.target.closest('input,textarea')) return; if (e.key === 'ArrowLeft') nav(vi() - 1); if (e.key === 'ArrowRight') nav(vi() + 1); };
    document.addEventListener('keydown', S.keys);
    S.timer = setInterval(clocks, 200);
    if (tok === S.tok) connect();
  }
}
