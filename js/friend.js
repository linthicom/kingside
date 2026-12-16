// Play a friend by link: #friend/<id>. The API's game room checks every move and keeps the clock.
// Your seat is a secret this browser keeps; anyone else who opens the link can watch.
import { Chess } from './chess.js';
import { $, $$, showCurrentMove, esc, store, sound, toast, modal, fmtClock } from './util.js';
import { playerBars } from './player-bars.js';
import { Board, destsOf, kingSq } from './board.js';
import { P, save, addXP } from './progress.js';
import { app, setCleanup } from './app.js';
import { acct, api } from './account.js';

const TCS = [[[1, 0], '1 min'], [[3, 0], '3 min'], [[3, 2], '3 | 2'], [[5, 0], '5 min'], [[10, 0], '10 min'], [[10, 5], '10 | 5'], [[15, 10], '15 | 10'], [[30, 0], '30 min'], [null, 'No clock']];
const ID_RE = /^[A-Za-z0-9]{10}$/;
const seats = () => store.get('friendSeats', {});
function keepSeat(id, secret) {
  const s = seats(); s[id] = { secret, t: Date.now() };
  const ids = Object.keys(s).sort((a, b) => s[b].t - s[a].t); for (const k of ids.slice(40)) delete s[k];
  store.set('friendSeats', s);
}
const cleanName = v => String(v || '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 20);
const myName = () => acct.user?.name || store.get('guestName', '');

/** pick a clock and colour, make the game, go to it */
export function newGameDialog(heading = 'Play a friend') {
  const pref = store.get('friendPrefs', { tc: 3, color: 'r' });
  modal(`<h2>${esc(heading)}</h2>
    <p class="mut small" style="margin-top:-4px">You’ll get a link to send. Whoever opens it first plays you; anyone after that can watch.</p>
    ${acct.user ? '' : `<label class="pa-row"><span class="pf-k">Your name</span><input id="fn" maxlength="20" value="${esc(myName())}" placeholder="Guest" autocomplete="nickname"></label>`}
    <div class="opt"><span>Time control</span><div class="seg wrap" id="ftc">${TCS.map(([, t], i) => `<button data-v="${i}" class="${pref.tc === i ? 'on' : ''}">${t}</button>`).join('')}</div></div>
    <div class="opt"><span>Play as</span><div class="seg" id="fcol">${[['w', 'White'], ['r', 'Random'], ['b', 'Black']].map(([v, t]) => `<button data-v="${v}" class="${pref.color === v ? 'on' : ''}">${t}</button>`).join('')}</div></div>
    <div class="row" style="margin-top:14px"><button class="btn pri" id="fr-go">Create game</button><button class="btn ghost" id="fr-no">Cancel</button></div>`, (d, close) => {
    const segs = (id, key, num) => $$(`#${id} button`, d).forEach(b => b.onclick = () => { pref[key] = num ? +b.dataset.v : b.dataset.v; $$(`#${id} button`, d).forEach(x => x.classList.toggle('on', x === b)); });
    segs('ftc', 'tc', true); segs('fcol', 'color');
    $('#fr-no', d).onclick = close;
    $('#fr-go', d).onclick = async () => {
      const name = acct.user ? acct.user.name : cleanName($('#fn', d).value) || 'Guest';
      if (!acct.user) store.set('guestName', name);
      store.set('friendPrefs', pref);
      $('#fr-go', d).disabled = true;
      try {
        const j = await api('games', { method: 'POST', body: { tc: TCS[pref.tc]?.[0] || null, color: pref.color === 'r' ? '' : pref.color, name } });
        keepSeat(j.id, j.secret); close(); location.hash = 'friend/' + j.id;
      } catch (e) { toast(esc(e.message)); $('#fr-go', d).disabled = false; }
    };
  });
}

export async function mount(el, id) {
  if (!ID_RE.test(id || '')) { el.innerHTML = '<div class="pf-cardpage"><div class="note err"><b>That game link isn’t complete.</b> Ask your friend to send it again.</div></div>'; return; }
  const mine = seats()[id]?.secret;
  if (!mine) {
    // not one of the players yet: say what this is, and only take the seat when they choose to
    let info; try { info = await api(`games/${id}`); } catch (e) { el.innerHTML = `<div class="pf-cardpage"><div class="note err"><b>${esc(e.message)}</b></div><div class="row" style="margin-top:16px"><a class="btn" href="#play">Play a character instead</a></div></div>`; return; }
    const host = info.players.w || info.players.b, open = !info.result && (!info.players.w || !info.players.b);
    if (open) {
      el.innerHTML = `<div class="pf-cardpage"><section class="card" style="max-width:460px;margin:0 auto;text-align:center">
        <h2 style="margin-top:0">${esc(host?.name || 'Someone')} invited you to a game</h2>
        <p class="mut">${info.tc ? `${info.tc[0]} min${info.tc[1] ? ` + ${info.tc[1]} s a move` : ''}` : 'No clock'} · you play ${info.players.w ? 'Black' : 'White'}</p>
        ${acct.user ? `<p class="small">Playing as <b>${esc(acct.user.name)}</b></p>` : `<label class="pa-row" style="text-align:left"><span class="pf-k">Your name</span><input id="jn" maxlength="20" value="${esc(myName())}" placeholder="Guest" autocomplete="nickname"></label>`}
        <div class="row" style="justify-content:center;margin-top:12px"><button class="btn pri big" id="join">Join game</button><button class="btn ghost" id="watch">Just watch</button></div>
      </section></div>`;
      $('#join', el).onclick = () => { if (!acct.user) store.set('guestName', cleanName($('#jn', el).value) || 'Guest'); setCleanup(live(el, id, true)); };
      $('#watch', el).onclick = () => setCleanup(live(el, id, false));
      return () => { };
    }
  }
  return live(el, id, !!mine);
}

function live(el, id, join) {
  const S = { alive: true, ws: null, retry: 0, st: null, at: 0, view: null, chess: new Chess(), moves: [], ended: false, recorded: false, seenChat: 0, timer: 0 };
  el.innerHTML = `
  <div class="game">
    <div class="bcol">
      <div class="pstrip" id="ps-top"></div>
      <div class="brow"><div id="board" style="flex:1"></div></div>
      <div class="pstrip" id="ps-bot"></div>
    </div>
    <aside class="side">
      <div class="panel"><div class="bd"><b id="g-title">Friend game</b><div class="mut small" id="g-sub">Connecting…</div><div id="g-status" class="pz-msg go" style="margin-top:10px" hidden></div></div></div>
      <div class="panel" id="invite" hidden><div class="bd">
        <b>Send this link to your friend</b>
        <div class="row nowrap" style="margin-top:8px"><input type="text" id="inv" readonly aria-label="Game link"><button class="btn sm pri" id="inv-cp">Copy</button></div>
        <div class="row" style="margin-top:8px"><button class="btn sm" id="inv-sh" hidden>Share…</button><span class="mut small">The game starts when they open it.</span></div>
      </div></div>
      <div class="panel"><div class="moves" id="moves"></div><div class="navbtns"><button id="n-first" aria-label="First move">⏮</button><button id="n-prev" aria-label="Previous move">◀</button><button id="n-next" aria-label="Next move">▶</button><button id="n-last" aria-label="Latest move">⏭</button></div></div>
      <div class="row" id="ctrls"></div>
      <div class="panel fchat"><div class="bd"><div class="fchat-log" id="chat" aria-live="polite"></div><form id="chat-f" class="row nowrap" hidden><input id="chat-in" maxlength="140" placeholder="Say something" autocomplete="off" aria-label="Chat message"><button class="btn sm">Send</button></form></div></div>
    </aside>
  </div>`;
  const board = new Board($('#board', el), { onMove });
  let bars = null, barsKey = '';
  const link = `${location.origin}${location.pathname}#friend/${id}`;
  $('#inv', el).value = link;
  $('#inv', el).onfocus = e => e.target.select();
  $('#inv-cp', el).onclick = async () => { try { await navigator.clipboard.writeText(link); toast('Link copied'); } catch { $('#inv', el).select(); } };
  if (navigator.share) { const b = $('#inv-sh', el); b.hidden = false; b.onclick = () => navigator.share({ title: 'Play me on Kingside', url: link }).catch(() => { }); }

  function connect() {
    if (!S.alive) return;
    const base = location.pathname.replace(/[^/]*$/, '');
    const q = new URLSearchParams(); const sec = seats()[id]?.secret;
    if (sec) q.set('s', sec); else if (join && !acct.user) q.set('n', store.get('guestName', 'Guest'));
    if (!sec && !join) q.set('watch', '1');
    const ws = S.ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${base}api/games/${id}/ws?${q}`);
    ws.onmessage = e => {
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.t === 'seat' && m.secret) keepSeat(id, m.secret);
      if (m.t === 'state') { S.retry = 0; onState(m); }
    };
    ws.onclose = () => {
      if (!S.alive) return;
      $('#g-sub', el).textContent = 'Reconnecting…';
      setTimeout(connect, Math.min(8000, 800 * 2 ** S.retry++));
    };
  }
  const send = m => { if (S.ws?.readyState === 1) S.ws.send(JSON.stringify(m)); else toast('Not connected. Trying again…'); };

  function onState(st) {
    const prev = S.st; S.st = st; S.at = performance.now();
    if (st.you === null && join && !st.result && prev == null && (st.players.w && st.players.b)) toast('Both seats are taken: you’re watching.');
    S.chess = new Chess(); S.moves = [];
    for (const san of st.moves) { try { S.moves.push(S.chess.move(san)); } catch { break; } }
    const fresh = prev && st.moves.length > prev.moves.length;
    if (fresh && st.moves.length && (st.moves.length % 2 === 1) !== (st.you === 'w')) sound.forMove(S.moves[S.moves.length - 1]);
    if (!prev || prev.you !== st.you) board.setOrientation(st.you === 'b' ? 'b' : 'w');
    if (st.next && st.next !== prev?.next) {
      const sec = seats()[id]?.secret; if (sec) keepSeat(st.next, sec);
      location.hash = 'friend/' + st.next; return;
    }
    const key = JSON.stringify([st.players.w?.name, st.players.b?.name, st.you]);
    if (key !== barsKey) {
      barsKey = key;
      const pl = c => st.players[c] ? { name: st.players[c].name + (st.players[c].online ? '' : ' (away)'), self: st.you === c, account: st.you === c ? { username: st.players[c].name } : null } : { name: 'Waiting for a friend…' };
      bars = playerBars(el, { w: pl('w'), b: pl('b') });
    }
    S.view = null; draw(fresh);
    $('#g-title', el).textContent = st.you ? 'Friend game' : 'Watching a friend game';
    $('#g-sub', el).textContent = `${st.tc ? `${st.tc[0]}+${st.tc[1]}` : 'No clock'}${st.watchers ? ` · ${st.watchers} watching` : ''}`;
    $('#invite', el).hidden = !(st.you && (!st.players.w || !st.players.b) && !st.result);
    chat(st);
    if (st.result) finish(st); else controls();
    status();
  }
  function status() {
    const st = S.st, e = $('#g-status', el); if (!st) return;
    if (st.result) return;
    if (st.drawOffer && st.you && st.drawOffer !== st.you) {
      e.hidden = false; e.className = 'pz-msg go';
      e.innerHTML = 'Your opponent offers a draw. <button class="btn sm" id="dy">Accept</button><button class="btn sm ghost" id="dn">Decline</button>';
      $('#dy', el).onclick = () => send({ t: 'draw' }); $('#dn', el).onclick = () => send({ t: 'decline' });
      return;
    }
    const opp = st.you && st.players[st.you === 'w' ? 'b' : 'w'];
    const msg = !st.you ? '' : !opp ? 'Waiting for your friend to open the link.' : st.drawOffer === st.you ? 'Draw offered.' : !opp.online ? `${opp.name} left the page. Their clock keeps running.` : st.moves.length < 2 ? (turn() === st.you ? 'Your move. The clock starts after both sides move.' : `Waiting for ${opp.name}’s first move.`) : '';
    e.hidden = !msg; e.className = 'pz-msg go'; e.textContent = msg;
  }
  const turn = () => (S.moves.length % 2 === 0 ? 'w' : 'b');
  function draw(animate = true) {
    const st = S.st; if (!st) return;
    const idx = S.view ?? S.moves.length;
    let c = S.chess;
    if (idx < S.moves.length) { c = new Chess(); for (let i = 0; i < idx; i++) c.move(S.moves[i].san); }
    const last = idx ? S.moves[idx - 1] : null;
    const playing = !!st.you && !st.result && st.players.w && st.players.b;
    const live = playing && idx === S.moves.length && turn() === st.you;
    board.set({ fen: c.fen(), last: last ? [last.from, last.to] : null, check: kingSq(c), premovable: playing && idx === S.moves.length ? st.you : null, movable: live ? st.you : null, dests: live ? destsOf(S.chess) : new Map(), animate });
    const mv = $('#moves', el); let h = '';
    S.moves.forEach((m, i) => { if (i % 2 === 0) h += `<div class="n">${i / 2 + 1}.</div>`; h += `<div class="m ${i + 1 === idx ? 'cur' : ''}" data-i="${i + 1}">${esc(m.san)}</div>`; });
    mv.innerHTML = h; showCurrentMove(mv);
    $$('.m', mv).forEach(x => x.onclick = () => { const k = +x.dataset.i; S.view = k === S.moves.length ? null : k; draw(); });
    bars?.(board.o, c.fen(), S.moves, idx, !!st.tc);
    clocks();
  }
  function clocks() {
    const st = S.st; if (!st?.tc) return;
    const dt = performance.now() - S.at, t = turn();
    for (const c of ['w', 'b']) {
      const e = $(`[data-clock="${c}"]`, el); if (!e) continue;
      let ms = st.clock[c]; if (st.running && c === t) ms = Math.max(0, ms - dt);
      e.textContent = fmtClock(ms); e.classList.toggle('on', st.running && c === t); e.classList.toggle('low', ms < 20000);
    }
  }
  function onMove(from, to, promotion) {
    const st = S.st; if (!st?.you || st.result || turn() !== st.you) return;
    let m; try { m = S.chess.move({ from, to, promotion }); } catch { draw(false); return; }
    const ply = S.moves.length; S.moves.push(m); sound.forMove(m); draw(false);
    send({ t: 'move', uci: m.from + m.to + (m.promotion || ''), ply });
  }
  function controls() {
    const st = S.st, c = $('#ctrls', el);
    if (!st.you) { c.innerHTML = '<button class="btn sm" id="flip">Flip board</button>'; }
    else c.innerHTML = `<button class="btn sm" id="flip">Flip board</button>${st.moves.length >= 2 ? '<button class="btn sm" id="draw">Offer draw</button><button class="btn sm" id="resign">Resign</button>' : '<button class="btn sm" id="abort">Cancel game</button>'}`;
    $('#flip', el).onclick = () => { board.flip(); draw(false); };
    const d = $('#draw', el); if (d) d.onclick = () => send({ t: 'draw' });
    const a = $('#abort', el); if (a) a.onclick = () => send({ t: 'abort' });
    const r = $('#resign', el); if (r) r.onclick = () => modal('<h2>Resign this game?</h2><div class="row"><button class="btn pri" id="y">Resign</button><button class="btn ghost" id="n">Keep playing</button></div>', (dd, close) => { $('#n', dd).onclick = close; $('#y', dd).onclick = () => { close(); send({ t: 'resign' }); }; });
  }
  function finish(st) {
    const { winner, reason } = st.result, me = st.you;
    const out = reason === 'aborted' ? null : winner === 'draw' ? 'draw' : !me ? null : winner === me ? 'win' : 'loss';
    if (!S.ended) { S.ended = true; if (me && out) sound.end(out); }
    const wn = st.players.w?.name || 'White', bn = st.players.b?.name || 'Black';
    const result = winner === 'w' ? '1-0' : winner === 'b' ? '0-1' : '1/2-1/2';
    if (me && out && !S.recorded && !P.games.some(g => g.id === 'fr' + id)) {
      S.recorded = true;
      const pg = new Chess(); for (const m of S.moves) pg.move(m.san);
      pg.setHeader('Event', 'Kingside friend game'); pg.setHeader('White', wn); pg.setHeader('Black', bn); pg.setHeader('Result', result); pg.setHeader('Termination', reason);
      P.games.unshift({ id: 'fr' + id, ts: Date.now(), pgn: pg.pgn(), white: wn, black: bn, result, reason, mode: 'friend', userColor: me, out, opening: null, moves: S.moves.length });
      if (P.games.length > 200) P.games.length = 200;
      save();
      if (S.moves.length >= 4) addXP(out === 'win' ? 40 : out === 'draw' ? 25 : 15, out === 'win' ? 'Beat a friend' : 'Friend game finished');
    }
    const head = reason === 'aborted' ? 'Game cancelled' : winner === 'draw' ? 'Draw' : !me ? `${winner === 'w' ? wn : bn} won` : out === 'win' ? 'You won!' : 'You lost';
    const e = $('#g-status', el); e.hidden = false; e.className = 'pz-msg ' + (out === 'win' ? 'ok' : out === 'loss' ? 'no' : 'go'); e.textContent = `${head}${reason !== 'aborted' ? ` · ${reason}` : ''}`;
    const asked = me && st.rematch[me], they = me && st.rematch[me === 'w' ? 'b' : 'w'];
    $('#ctrls', el).innerHTML = `${me && reason !== 'aborted' && st.players.w && st.players.b ? `<button class="btn pri" id="rm"${asked ? ' disabled' : ''}>${asked ? 'Rematch asked…' : they ? 'Accept rematch' : 'Rematch'}</button>` : ''}${me && out ? '<button class="btn" id="rv">Review game</button>' : ''}<button class="btn" id="nw">New game</button><button class="btn sm" id="flip">Flip board</button>`;
    const rm = $('#rm', el); if (rm) rm.onclick = () => send({ t: 'rematch' });
    const rv = $('#rv', el); if (rv) rv.onclick = () => { app.reviewId = 'fr' + id; location.hash = 'review'; };
    $('#nw', el).onclick = () => newGameDialog();
    $('#flip', el).onclick = () => { board.flip(); draw(false); };
    if (they && !asked) toast('Your friend wants a rematch');
    draw(false);
  }
  function chat(st) {
    const log = $('#chat', el), f = $('#chat-f', el);
    f.hidden = !st.you;
    log.innerHTML = st.chat.length ? st.chat.map(m => `<div class="fc ${m.c === st.you ? 'me' : ''}"><b>${esc(st.players[m.c]?.name || '')}</b> ${esc(m.text)}</div>`).join('') : `<div class="dim small">${st.you ? 'Chat with your opponent here.' : 'No messages.'}</div>`;
    log.scrollTop = log.scrollHeight;
    if (st.chat.length > S.seenChat && S.seenChat && st.chat[st.chat.length - 1].c !== st.you) sound.notify?.();
    S.seenChat = st.chat.length;
  }
  $('#chat-f', el).onsubmit = e => { e.preventDefault(); const i = $('#chat-in', el), v = i.value.trim(); if (!v) return; send({ t: 'chat', text: v }); i.value = ''; };
  const nav = k => { const n = S.moves.length, v = Math.max(0, Math.min(n, k)); S.view = v === n ? null : v; draw(); };
  $('#n-first', el).onclick = () => nav(0); $('#n-prev', el).onclick = () => nav((S.view ?? S.moves.length) - 1); $('#n-next', el).onclick = () => nav((S.view ?? S.moves.length) + 1); $('#n-last', el).onclick = () => nav(S.moves.length);
  const keys = e => { if (e.target.closest('input,textarea')) return; if (e.key === 'ArrowLeft') nav((S.view ?? S.moves.length) - 1); if (e.key === 'ArrowRight') nav((S.view ?? S.moves.length) + 1); };
  document.addEventListener('keydown', keys);
  S.timer = setInterval(clocks, 200);
  // keep the connection warm and notice a dead one quickly on phones
  const ping = setInterval(() => { if (S.ws?.readyState === 1) S.ws.send('{"t":"ping"}'); }, 25000);
  connect();
  return () => { S.alive = false; clearInterval(S.timer); clearInterval(ping); document.removeEventListener('keydown', keys); try { S.ws?.close(); } catch { } };
}
