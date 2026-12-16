// Online: play real people through the official Lichess Board API with the user's personal token.
// Fair play: no engine, hints or eval while a live game is on. Review afterwards is fine.
import { Chess } from './chess.js';
import { $, $$, showCurrentMove, esc, store, sound, toast, modal, fmtClock } from './util.js';
import { playerBars, lichessPlayer } from './player-bars.js';
import { Board, destsOf, kingSq } from './board.js';
import { P, save, addXP, unlock } from './progress.js';
import { app } from './app.js';

const API = 'https://lichess.org';
const TOKEN_URL = `${API}/account/oauth/token/create?scopes[]=board:play&scopes[]=challenge:write&description=Kingside`;
const SEEKS = [[10, 0, 'Rapid'], [10, 5, 'Rapid'], [15, 10, 'Rapid'], [30, 0, 'Classical'], [30, 20, 'Classical']];
const CHALLENGE_TC = [[1, 0], [3, 0], [3, 2], [5, 0], [5, 3], [10, 0], [15, 10], [30, 0]];
const ONGOING = ['created', 'started'];

// ---------- Lichess helpers ----------
function api(token, path, { method = 'GET', form, signal } = {}) {
  const headers = { Authorization: 'Bearer ' + token };
  let body;
  if (form) { body = new URLSearchParams(form); headers['Content-Type'] = 'application/x-www-form-urlencoded'; }
  return fetch(API + path, { method, headers, body, signal });
}
async function json(token, path, opts) {
  const r = await api(token, path, opts);
  let j = null; try { j = await r.json(); } catch { }
  if (!r.ok) throw new Error(j?.error ? (typeof j.error === 'string' ? j.error : JSON.stringify(j.error)) : `Lichess said ${r.status}`);
  return j;
}
// Fair play beyond this page: while one of your Lichess games is running, the Analysis board stays locked,
// even if you leave this page and come back. The flag clears when the game ends, or when Lichess says it's over.
export async function liveOnlineGame() {
  const f = store.get('onlineLive', null); if (!f) return null;
  if (Date.now() - f.t > 6 * 3600e3) { store.del('onlineLive'); return null; }
  const token = store.get('lichessToken', '');
  if (token) {
    try { const j = await json(token, '/api/account/playing?nb=20'); if (!(j?.nowPlaying || []).some(g => g.gameId === f.id)) { store.del('onlineLive'); return null; } } catch { }
  }
  return f;
}
/** read an ndjson stream line by line until it ends or is aborted */
async function stream(token, path, onMsg, { method = 'GET', form, signal } = {}) {
  const r = await api(token, path, { method, form, signal });
  if (!r.ok) { let m = `Lichess said ${r.status}`; try { const j = await r.json(); if (j.error) m = typeof j.error === 'string' ? j.error : JSON.stringify(j.error); } catch { } throw new Error(m); }
  const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '';
  for (; ;) {
    const { done, value } = await rd.read(); if (done) break;
    buf += dec.decode(value, { stream: true });
    let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (line) { try { onMsg(JSON.parse(line)); } catch { } } }
  }
}
const aborted = e => e?.name === 'AbortError';

export function mount(el) {
  const S = { alive: true, token: store.get('lichessToken', ''), me: null, events: null, seek: null, game: null, challengeId: null, timer: null };
  const stopAll = () => { for (const k of ['events', 'seek', 'game']) { try { S[k]?.abort(); } catch { } S[k] = null; } clearInterval(S.timer); if (S.keys) document.removeEventListener('keydown', S.keys); };
  if (/claudeusercontent|claude\.ai/.test(location.host)) {
    el.innerHTML = `<h1>Play online</h1><div class="note">Online play talks to Lichess, which this hosted copy can’t reach. Run Kingside from your own computer (start.bat) to play real people.</div>`;
    return stopAll;
  }
  S.token ? lobby() : tokenScreen();
  return () => { S.alive = false; stopAll(); };

  // ---------- connect ----------
  function tokenScreen(err) {
    el.innerHTML = `
    <div class="on-wrap">
      <h1>Play real people</h1>
      <p class="mut" style="margin:0 0 20px"><a href="#watch">Watch live games</a>, no account needed.</p>
      <div class="card" style="max-width:620px">
        <ol class="steps">
          <li><a href="${TOKEN_URL}" target="_blank" rel="noopener">Create a Lichess token</a>. The permissions are already ticked: <b>play games with the board API</b> and <b>create challenges</b>. Press <b>Create</b>.</li>
          <li>Copy the token and paste it here.</li>
        </ol>
        <div class="row" style="flex-wrap:nowrap;margin-top:14px"><input type="password" id="tok" placeholder="lip_…" autocomplete="off" spellcheck="false"><button class="btn pri" id="save">Connect</button></div>
        ${err ? `<div class="note err" style="margin-top:12px">${esc(err)}</div>` : ''}
        <p class="mut small" style="margin:12px 0 0">The token stays in this browser and is only ever sent to lichess.org. You can revoke it any time in your Lichess settings.</p>
      </div>
    </div>`;
    const go = async () => {
      const t = $('#tok', el).value.trim(); if (!t) return;
      try { S.me = await json(t, '/api/account'); } catch (e) { tokenScreen('That token didn’t work: ' + e.message); return; }
      S.token = t; store.set('lichessToken', t); lobby();
    };
    $('#save', el).onclick = go;
    $('#tok', el).onkeydown = e => { if (e.key === 'Enter') go(); };
  }

  // ---------- lobby ----------
  async function lobby() {
    stopAll();
    el.innerHTML = '<p class="boot">Connecting to Lichess…</p>';
    try { S.me = S.me || await json(S.token, '/api/account'); }
    catch (e) { if (!S.alive) return; if (/401|No such token|token/i.test(e.message)) { store.del('lichessToken'); S.token = ''; tokenScreen('Your saved token no longer works. Make a new one.'); } else el.innerHTML = `<div class="note err"><b>Couldn’t reach Lichess.</b> ${esc(e.message)}</div>`; return; }
    if (!S.alive) return;
    const pr = S.me.perfs || {}, r = k => pr[k]?.rating ? `${pr[k].rating}${pr[k].prov ? '?' : ''}` : '—';
    const pref = { rated: false, seek: 0, ctc: 3, color: 'random', ai: 1, ...store.get('onlinePrefs', {}) };
    el.innerHTML = `
    <div class="on-wrap">
      <div class="row" style="justify-content:space-between;align-items:flex-end;margin-bottom:8px">
        <div><div class="mut">Signed in to Lichess as <b style="color:var(--ink)">${esc(S.me.username)}</b> · Rapid ${r('rapid')} · Classical ${r('classical')} · Blitz ${r('blitz')}</div></div>
        <button class="btn sm ghost" id="logout">Disconnect</button>
      </div>
      <p class="mut small" style="margin:0 0 8px"><a href="#watch">Watch live games</a>, no account needed.</p>
      <div id="incoming"></div>
      <div id="playing"></div>
      <div class="grid2" style="margin-top:20px">
        <div class="card">
          <h3>Find an opponent</h3>
          <div class="seg" id="seek">${SEEKS.map(([t, i, k], n) => `<button data-n="${n}" class="${pref.seek === n ? 'on' : ''}">${t}+${i}<span class="mut small" style="margin-left:6px">${k}</span></button>`).join('')}</div>
          <label class="toggle"><span>Rated</span><input type="checkbox" id="rated" ${pref.rated ? 'checked' : ''}></label>
          <button class="btn pri big" id="go" style="width:100%">Play</button>
          <p class="mut small" style="margin:10px 0 0">Lichess only lets apps seek rapid and classical games. For blitz, challenge someone directly.</p>
        </div>
        <div class="card">
          <h3>Challenge a player</h3>
          <input type="text" id="opp" placeholder="Lichess username" autocomplete="off" spellcheck="false">
          <div class="opt"><span>Time</span><div class="seg" id="ctc">${CHALLENGE_TC.map(([t, i], n) => `<button data-n="${n}" class="${pref.ctc === n ? 'on' : ''}">${t}+${i}</button>`).join('')}</div></div>
          <div class="opt"><span>Your colour</span><div class="seg" id="ccol">${[['random', 'Random'], ['white', 'White'], ['black', 'Black']].map(([v, t]) => `<button data-v="${v}" class="${pref.color === v ? 'on' : ''}">${t}</button>`).join('')}</div></div>
          <button class="btn" id="chal" style="width:100%">Send challenge</button>
        </div>
        <div class="card">
          <h3>Play the Lichess computer</h3>
          <div class="opt"><span>Level</span><div class="seg" id="ailvl">${[1, 2, 3, 4, 5, 6, 7, 8].map(n => `<button data-n="${n}" class="${pref.ai === n ? 'on' : ''}">${n}</button>`).join('')}</div></div>
          <p class="mut small" style="margin:0 0 12px">Uses the time and colour from “Challenge a player”. Always casual.</p>
          <button class="btn" id="ai" style="width:100%">Play the computer</button>
        </div>
      </div>
      <div class="note" style="margin-top:20px"><b>Fair play.</b> The engine, hints and evaluation are switched off during online games. Review the game afterwards as much as you like.</div>
    </div>`;
    const savePref = () => store.set('onlinePrefs', pref);
    $$('#seek button', el).forEach(b => b.onclick = () => { pref.seek = +b.dataset.n; savePref(); $$('#seek button', el).forEach(x => x.classList.toggle('on', x === b)); });
    $$('#ctc button', el).forEach(b => b.onclick = () => { pref.ctc = +b.dataset.n; savePref(); $$('#ctc button', el).forEach(x => x.classList.toggle('on', x === b)); });
    $$('#ccol button', el).forEach(b => b.onclick = () => { pref.color = b.dataset.v; savePref(); $$('#ccol button', el).forEach(x => x.classList.toggle('on', x === b)); });
    $$('#ailvl button', el).forEach(b => b.onclick = () => { pref.ai = +b.dataset.n; savePref(); $$('#ailvl button', el).forEach(x => x.classList.toggle('on', x === b)); });
    $('#ai', el).onclick = () => playAI(pref.ai, CHALLENGE_TC[pref.ctc], pref.color);
    $('#rated', el).onchange = e => { pref.rated = e.target.checked; savePref(); };
    $('#logout', el).onclick = () => { stopAll(); store.del('lichessToken'); S.token = ''; S.me = null; tokenScreen(); };
    $('#go', el).onclick = () => seek(SEEKS[pref.seek], pref.rated);
    $('#chal', el).onclick = () => challenge($('#opp', el).value.trim(), CHALLENGE_TC[pref.ctc], pref.color, pref.rated);
    listen();
    // games already in progress (e.g. after a page reload)
    try {
      const j = await json(S.token, '/api/account/playing');
      const now = (j.nowPlaying || []).filter(g => g.variant?.key === 'standard' || !g.variant);
      if (S.alive && now.length && $('#playing', el)) $('#playing', el).innerHTML = `<div class="card" style="margin-top:16px"><h3>Your games in progress</h3><div class="glist">${now.map(g => `<button class="gitem" data-id="${esc(g.gameId)}"><span class="res draw">${g.isMyTurn ? '!' : '…'}</span><span style="flex:1"><b>vs ${esc(g.opponent?.username || 'Opponent')}</b><span class="mut small" style="display:block">${g.isMyTurn ? 'Your move' : 'Their move'}</span></span></button>`).join('')}</div></div>`;
      $$('#playing .gitem', el).forEach(b => b.onclick = () => playGame(b.dataset.id));
    } catch { }
  }

  // incoming events: games starting, challenges to you
  function listen() {
    if (S.events) return;
    const ctrl = S.events = new AbortController();
    stream(S.token, '/api/stream/event', ev => {
      if (!S.alive) return;
      if (ev.type === 'gameStart') { const id = ev.game?.gameId || ev.game?.id; if (id && (!S.game || S.gameId !== id)) playGame(id); }
      else if (ev.type === 'challenge' && ev.challenge?.destUser?.id === S.me.id) incoming(ev.challenge);
      else if (ev.type === 'challengeDeclined' && ev.challenge?.id === S.challengeId) { toast(`${esc(ev.challenge.destUser?.name || 'They')} declined your challenge`); waiting(null); }
      else if (ev.type === 'challengeCanceled') $(`#incoming [data-c="${ev.challenge?.id}"]`, el)?.remove();
    }, { signal: ctrl.signal }).catch(e => { if (!aborted(e) && S.alive) toast('Lost the connection to Lichess: ' + esc(e.message)); }).finally(() => { if (S.events === ctrl) S.events = null; });
  }
  function incoming(c) {
    const box = $('#incoming', el); if (!box || c.variant?.key !== 'standard') return;
    const tc = c.timeControl?.type === 'clock' ? `${c.timeControl.limit / 60}+${c.timeControl.increment}` : 'Correspondence';
    box.insertAdjacentHTML('beforeend', `<div class="card on-chal" data-c="${esc(c.id)}"><b>${esc(c.challenger?.name || 'Someone')}</b> <span class="mut">(${c.challenger?.rating ?? '?'})</span> challenges you · ${esc(tc)} · ${c.rated ? 'rated' : 'casual'}<div class="row"><button class="btn sm pri" data-a="accept">Accept</button><button class="btn sm ghost" data-a="decline">Decline</button></div></div>`);
    const card = box.lastElementChild;
    $$('button', card).forEach(b => b.onclick = async () => { card.remove(); try { await json(S.token, `/api/challenge/${c.id}/${b.dataset.a}`, { method: 'POST' }); } catch (e) { toast(esc(e.message)); } });
  }

  // seeking keeps an HTTP request open until someone is paired with you
  async function seek([time, inc], rated) {
    if (S.seek) return;
    const ctrl = S.seek = new AbortController();
    waiting(`Looking for an opponent · ${time}+${inc}${rated ? ' rated' : ''}`, () => ctrl.abort());
    try { await stream(S.token, '/api/board/seek', () => { }, { method: 'POST', form: { time, increment: inc, rated: !!rated, variant: 'standard' }, signal: ctrl.signal }); }
    catch (e) { if (!aborted(e) && S.alive) toast('Couldn’t start a search: ' + esc(e.message)); }
    if (S.seek === ctrl) { S.seek = null; if (!S.game && S.alive) waiting(null); }
  }
  async function challenge(user, [min, inc], color, rated) {
    if (!user) { toast('Type a Lichess username to challenge'); return; }
    try {
      const j = await json(S.token, `/api/challenge/${encodeURIComponent(user)}`, { method: 'POST', form: { 'clock.limit': min * 60, 'clock.increment': inc, rated: !!rated, color, variant: 'standard' } });
      S.challengeId = j.challenge?.id || j.id;
      waiting(`Waiting for ${user} to accept · ${min}+${inc}`, async () => { try { await json(S.token, `/api/challenge/${S.challengeId}/cancel`, { method: 'POST' }); } catch { } S.challengeId = null; });
    } catch (e) { toast('Challenge failed: ' + esc(e.message)); }
  }
  async function playAI(level, [min, inc], color) {
    try {
      const j = await json(S.token, '/api/challenge/ai', { method: 'POST', form: { level, 'clock.limit': min * 60, 'clock.increment': inc, color, variant: 'standard' } });
      const id = j.id || j.game?.id;
      if (id && S.gameId !== id) playGame(id);
    } catch (e) { toast('Couldn’t start a game with the computer: ' + esc(e.message)); }
  }
  function waiting(text, cancel) {
    $('#waiting', el)?.remove();
    if (!text) return;
    const d = document.createElement('div'); d.id = 'waiting'; d.className = 'on-wait';
    d.innerHTML = `<span class="thinking"><i></i><i></i><i></i></span><span>${esc(text)}</span><button class="btn sm ghost">Cancel</button>`;
    $('button', d).onclick = () => { cancel?.(); d.remove(); };
    el.prepend(d);
  }

  // ---------- a live game ----------
  function playGame(id) {
    try { S.seek?.abort(); } catch { } S.seek = null; S.challengeId = null;
    try { S.game?.abort(); } catch { }
    clearInterval(S.timer);
    const ctrl = S.game = new AbortController();
    S.gameId = id; store.set('onlineLive', { id, t: Date.now() });
    const G = { id, color: 'w', white: null, black: null, moves: [], wtime: null, btime: null, at: 0, status: 'started', winner: null, clock: null, rated: false, speed: '', drawOffer: null, ended: false, view: null };
    let chess = new Chess(), board = null, bars;
    el.innerHTML = `
    <div class="game">
      <div class="bcol">
        <div class="pstrip" id="ps-top"></div>
        <div class="brow"><div id="board" style="flex:1"></div></div>
        <div class="pstrip" id="ps-bot"></div>
      </div>
      <aside class="side">
        <div class="panel"><div class="bd"><b id="g-title">Lichess game</b><div class="mut small" id="g-sub"></div><div id="g-status" class="pz-msg go" style="margin-top:10px" hidden></div></div></div>
        <div class="panel"><div class="moves" id="moves"></div><div class="navbtns"><button id="n-first" aria-label="First move">⏮</button><button id="n-prev" aria-label="Previous move">◀</button><button id="n-next" aria-label="Next move">▶</button><button id="n-last" aria-label="Latest move">⏭</button></div></div>
        <div class="row" id="ctrls">
          <button class="btn sm" id="flip">Flip board</button>
          <button class="btn sm" id="draw">Offer draw</button>
          <button class="btn sm" id="resign">Resign</button>
          <a class="btn sm ghost" href="${API}/${esc(id)}" target="_blank" rel="noopener">Open on Lichess</a>
        </div>
      </aside>
    </div>`;
    board = new Board($('#board', el), { onMove });

    const send = async (path, what) => { try { await json(S.token, `/api/board/game/${id}/${path}`, { method: 'POST' }); return true; } catch (e) { toast(`${what} failed: ${esc(e.message)}`); return false; } };
    function applyState(st) {
      const uci = (st.moves || '').split(' ').filter(Boolean);
      chess = new Chess(G.initialFen && G.initialFen !== 'startpos' ? G.initialFen : undefined);
      const sans = []; for (const u of uci) { try { const m = chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); sans.push(m); } catch { break; } }
      const newMove = sans.length > G.moves.length; const lastMove = sans[sans.length - 1];
      G.moves = sans; G.wtime = st.wtime; G.btime = st.btime; G.at = performance.now(); G.status = st.status; G.winner = st.winner;
      G.drawOffer = (G.color === 'w' ? st.bdraw : st.wdraw) ? 'them' : (G.color === 'w' ? st.wdraw : st.bdraw) ? 'me' : null;
      if (newMove && lastMove) sound.forMove(lastMove);
      G.view = null; draw(newMove);
      if (!ONGOING.includes(G.status)) finish();
    }
    function draw(animate = true) {
      const idx = G.view ?? G.moves.length;
      let c = chess;
      if (idx < G.moves.length) { c = new Chess(G.initialFen && G.initialFen !== 'startpos' ? G.initialFen : undefined); for (let i = 0; i < idx; i++) c.move(G.moves[i].san); }
      const last = idx ? G.moves[idx - 1] : null;
      const live = idx === G.moves.length && !G.ended && ONGOING.includes(G.status) && chess.turn() === G.color;
      const canPre = idx === G.moves.length && !G.ended && ONGOING.includes(G.status) ? G.color : null;
      board.set({ fen: c.fen(), last: last ? [last.from, last.to] : null, check: kingSq(c), premovable: canPre, movable: live ? G.color : null, dests: live ? destsOf(chess) : new Map(), animate });
      const mv = $('#moves', el); let h = '';
      G.moves.forEach((m, i) => { if (i % 2 === 0) h += `<div class="n">${i / 2 + 1}.</div>`; h += `<div class="m ${i + 1 === idx ? 'cur' : ''}" data-i="${i + 1}">${esc(m.san)}</div>`; });
      mv.innerHTML = h; showCurrentMove(mv);
      $$('.m', mv).forEach(x => x.onclick = () => { const k = +x.dataset.i; G.view = k === G.moves.length ? null : k; draw(); });
      const stEl = $('#g-status', el);
      if (G.drawOffer === 'them' && !G.ended) { stEl.hidden = false; stEl.innerHTML = 'Your opponent offers a draw. <button class="btn sm" id="dy">Accept</button><button class="btn sm ghost" id="dn">Decline</button>'; $('#dy', el).onclick = () => send('draw/yes', 'Accepting'); $('#dn', el).onclick = () => send('draw/no', 'Declining'); }
      else if (!G.ended) { stEl.hidden = !(G.drawOffer === 'me' || G.moves.length < 2); stEl.textContent = G.drawOffer === 'me' ? 'Draw offered.' : chess.turn() === G.color ? 'Your move. The game aborts if nobody moves.' : 'Waiting for the first moves…'; }
      $('#resign', el) && ($('#resign', el).textContent = G.moves.length < 2 ? 'Abort' : 'Resign');
      bars?.(board.o, c.fen(), G.moves, idx, G.clock);
      clocks();
    }
    function clocks() {
      if (!G.clock) return;
      const running = !G.ended && ONGOING.includes(G.status) && G.moves.length >= 2, t = chess.turn(), dt = performance.now() - G.at;
      for (const c of ['w', 'b']) {
        const e = $(`[data-clock="${c}"]`, el); if (!e) continue;
        let ms = c === 'w' ? G.wtime : G.btime; if (running && c === t) ms -= dt;
        e.textContent = fmtClock(ms); e.classList.toggle('on', running && c === t); e.classList.toggle('low', ms < 20000);
      }
    }
    async function onMove(from, to, promotion) {
      if (G.ended || chess.turn() !== G.color) return;
      let m; try { m = chess.move({ from, to, promotion }); } catch { draw(false); return; }
      G.moves.push(m); sound.forMove(m); draw(false);
      const ok = await send(`move/${m.from}${m.to}${m.promotion || ''}`, 'Move');
      if (!ok && S.gameId === id) { chess.undo(); G.moves.pop(); draw(false); }
    }
    function finish() {
      if (G.ended) return; G.ended = true; clearInterval(S.timer); clocks(); store.del('onlineLive');
      const reasons = { mate: 'checkmate', resign: 'resignation', stalemate: 'stalemate', timeout: 'timeout', outoftime: 'time', draw: 'agreement', aborted: 'aborted', noStart: 'no start', cheat: 'cheat detection', variantEnd: 'variant end' };
      const reason = reasons[G.status] || G.status;
      const result = G.winner === 'white' ? '1-0' : G.winner === 'black' ? '0-1' : '1/2-1/2';
      const out = G.status === 'aborted' || G.status === 'noStart' ? null : !G.winner ? 'draw' : (G.winner === 'white') === (G.color === 'w') ? 'win' : 'loss';
      sound.end(out);
      const nm = (p, d) => p?.name || (p?.aiLevel ? `Lichess AI level ${p.aiLevel}` : d);
      const wn = nm(G.white, 'White'), bn = nm(G.black, 'Black');
      if (out) {
        const pg = new Chess(); for (const m of G.moves) pg.move(m.san);
        pg.setHeader('Event', `Lichess ${G.rated ? 'rated' : 'casual'} ${G.speed}`); pg.setHeader('Site', `${API}/${id}`); pg.setHeader('White', wn); pg.setHeader('Black', bn); pg.setHeader('Result', result); pg.setHeader('Termination', reason);
        if (G.white?.rating) pg.setHeader('WhiteElo', String(G.white.rating)); if (G.black?.rating) pg.setHeader('BlackElo', String(G.black.rating));
        if (!P.games.some(g => g.id === 'li' + id)) {
          P.games.unshift({ id: 'li' + id, ts: Date.now(), pgn: pg.pgn(), white: wn, black: bn, result, reason, mode: 'online', site: 'lichess', userColor: G.color, out, opening: null, moves: G.moves.length });
          if (P.games.length > 200) P.games.length = 200;
          unlock('online'); save();
          if (G.moves.length >= 4) addXP(out === 'win' ? 40 : out === 'draw' ? 25 : 15, out === 'win' ? 'Won online' : 'Online game finished');
        }
      }
      const head = !out ? 'Game aborted' : out === 'win' ? 'You won!' : out === 'loss' ? 'You lost' : 'Draw';
      const stEl = $('#g-status', el); stEl.hidden = false; stEl.className = 'pz-msg ' + (out === 'win' ? 'ok' : out === 'loss' ? 'no' : 'go'); stEl.textContent = `${head}${out ? ` · ${reason}` : ''}`;
      $('#ctrls', el).innerHTML = `${out ? '<button class="btn pri" id="rv">Review game</button>' : ''}<button class="btn" id="lob">Back to lobby</button><button class="btn sm" id="flip">Flip board</button>`;
      if (out) $('#rv', el).onclick = () => { app.reviewId = 'li' + id; location.hash = 'review'; };
      $('#lob', el).onclick = () => { S.game = null; S.gameId = null; lobby(); };
      $('#flip', el).onclick = () => { board.flip(); draw(false); };
      draw(false);
    }

    $('#flip', el).onclick = () => { board.flip(); draw(false); };
    $('#draw', el).onclick = () => send('draw/yes', 'Draw offer').then(ok => ok && toast('Draw offered'));
    $('#resign', el).onclick = () => {
      if (G.moves.length < 2) { send('abort', 'Abort'); return; }
      modal('<h2>Resign this game?</h2><div class="row"><button class="btn pri" id="y">Resign</button><button class="btn ghost" id="n">Keep playing</button></div>', (d, close) => { $('#n', d).onclick = close; $('#y', d).onclick = () => { close(); send('resign', 'Resign'); }; });
    };
    const nav = k => { const n = G.moves.length; const v = Math.max(0, Math.min(n, k)); G.view = v === n ? null : v; draw(); };
    $('#n-first', el).onclick = () => nav(0); $('#n-prev', el).onclick = () => nav((G.view ?? G.moves.length) - 1); $('#n-next', el).onclick = () => nav((G.view ?? G.moves.length) + 1); $('#n-last', el).onclick = () => nav(G.moves.length);
    if (S.keys) document.removeEventListener('keydown', S.keys);
    S.keys = e => { if (e.target.closest('input,textarea')) return; if (e.key === 'ArrowLeft') nav((G.view ?? G.moves.length) - 1); if (e.key === 'ArrowRight') nav((G.view ?? G.moves.length) + 1); };
    document.addEventListener('keydown', S.keys);
    S.timer = setInterval(clocks, 200);
    listen();

    stream(S.token, `/api/board/game/stream/${id}`, msg => {
      if (!S.alive || S.gameId !== id) return;
      if (msg.type === 'gameFull') {
        G.white = msg.white; G.black = msg.black; G.clock = msg.clock || null; G.rated = msg.rated; G.speed = msg.speed || ''; G.initialFen = msg.initialFen;
        G.color = (msg.white?.id && msg.white.id === S.me?.id) ? 'w' : (msg.black?.id === S.me?.id ? 'b' : 'w');
        board.setOrientation(G.color);
        $('#g-title', el).textContent = `${msg.rated ? 'Rated' : 'Casual'} ${msg.speed || ''} game`;
        $('#g-sub', el).textContent = G.clock ? `${G.clock.initial / 60000}+${G.clock.increment / 1000} · on Lichess` : 'On Lichess';
        bars = playerBars(el, {
          w: lichessPlayer(G.white, G.speed, G.color === 'w' ? S.me : null),
          b: lichessPlayer(G.black, G.speed, G.color === 'b' ? S.me : null),
        });
        applyState(msg.state);
      } else if (msg.type === 'gameState') applyState(msg);
      else if (msg.type === 'opponentGone' && msg.gone && !G.ended) { const s = $('#g-status', el); s.hidden = false; s.className = 'pz-msg no'; s.textContent = msg.claimWinInSeconds ? `Your opponent left. You can claim the win in ${msg.claimWinInSeconds}s on Lichess.` : 'Your opponent left the game.'; }
    }, { signal: ctrl.signal }).catch(e => { if (!aborted(e) && S.alive && S.gameId === id) toast('Lost the game connection: ' + esc(e.message)); });
  }
}
