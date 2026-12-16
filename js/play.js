// Play: pick a character, then the live game (clocks, chat, coach, hints, takebacks, results).
import { Chess } from './chess.js';
import { $, $$, showCurrentMove, esc, store, sleep, avatar, sound, toast, modal, closeModal, fmtClock, settings, clsIcon, CLS, pick, charCard } from './util.js';
import { Board, destsOf, kingSq, evalBar } from './board.js';
import { playerBars } from './player-bars.js';
import { engine } from './engine.js';
import { BOTS, TIERS, COACHES, botById, coachById, botMove, thinkTime, line } from './bots.js';
import { loadBook, openingOf, scoreW, winPct, evalLabel, classifyGame, explain } from './core.js';
import { P, addXP, recordGame, unlock, save } from './progress.js';
import { app } from './app.js';

// Saved prefs and the rematch button store an index into TCS, so only ever append to it.
const TCS = [[null, 'No clock'], [[3, 2], '3 | 2'], [[5, 0], '5 min'], [[10, 0], '10 min'], [[15, 10], '15 | 10'], [[30, 0], '30 min'],
  [[1, 0], '1 min'], [[1, 1], '1 | 1'], [[2, 1], '2 | 1'], [[3, 0], '3 min'], [[5, 3], '5 | 3'], [[10, 5], '10 | 5'], [[30, 20], '30 | 20']];
const TC_CATS = [['Bullet', [6, 7, 8]], ['Blitz', [9, 1, 2, 10]], ['Rapid', [3, 11, 4]], ['Classical', [5, 12]], ['Casual', [0]]];
const SIDES = [['w', 'White', '<i class="pi wK"></i>'], ['r', 'Random', '<i class="pi wK"></i><i class="pi bK"></i>'], ['b', 'Black', '<i class="pi bK"></i>']];
const FRIEND = { id: 'friend', name: 'A friend', rating: null, bio: 'Pass and play on this device. Great for teaching someone.', av: { bg: '#3d3328', skin: '#e8b48f', hair: '#5b3a22', shirt: '#ff5b35', style: 'curly', eyes: 'happy', mouth: 'grin' } };

// ---------------- setup screen ----------------
export function mountSetup(el) {
  const prefs = Object.assign({ bot: BOTS[0].id, color: 'w', tc: 0, coach: '', takebacks: true }, store.get('playPrefs', {}));
  if (!TCS[prefs.tc]) prefs.tc = 0;
  if (prefs.bot !== 'friend' && !BOTS.some(b => b.id === prefs.bot)) prefs.bot = BOTS[0].id; // a character that was retired
  // phones: the options live in a sheet that slides up over the list, with a bar at the bottom to open it or play
  const phone = matchMedia('(max-width:900px)');
  let sheet = !!app.openPick && phone.matches; app.openPick = false;
  const render = () => {
    const b = prefs.bot === 'friend' ? FRIEND : botById(prefs.bot);
    const won = P.botWins;
    const nextBot = BOTS.find(x => !won[x.id]);
    el.innerHTML = `
    <div class="setup">
      <div>
        ${TIERS.map(t => { const list = BOTS.filter(x => x.tier === t.name); return !list.length ? '' : `<div class="tier"><h3>${t.name} <span class="dim">· ${t.range}</span></h3><div class="bots">${list.map(x => card(x, won[x.id], x.id === prefs.bot)).join('')}</div></div>`; }).join('')}
        <div class="tier"><h3>Play a friend</h3><div class="bots">${card(FRIEND, false, prefs.bot === 'friend')}<button class="bot fr-online" id="fr-online" type="button" style="--c:#3d7fe0"><div class="art"><span class="fr-ic" aria-hidden="true">⇄</span></div><div class="meta"><b>Friend online</b><span class="rt">Send a link</span></div></button></div></div>
      </div>
      <div class="mbar" role="region" aria-label="Selected character">
        <button class="who" id="m-opts" aria-label="Options for ${esc(b.name)}">${avatar(b.av, 44, 'neutral')}<span><b>${esc(b.name)}</b><span class="mut small">${b.rating ? `${b.rating} · ${b.tier}` : 'Pass and play'}</span></span></button>
        <button class="btn pri" id="m-go">Play</button>
      </div>
      <div class="pick-bg" id="pick-bg"${sheet ? '' : ' hidden'}></div>
      <aside class="pick card${sheet ? ' open' : ''}" aria-label="Game options">
        <button class="shut" id="pick-shut" aria-label="Close options">✕</button>
        <div class="portrait" style="--c:${b.av.bg}"><div class="char idle">${avatar(b.av, 250, b.id === 'friend' ? 'happy' : 'neutral', true)}</div>
          <div class="nm"><h2>${esc(b.name)}</h2><div class="mut">${b.rating ? `${b.rating} · ${b.tier}` : 'Two players, one screen'}</div></div></div>
        <div class="body">
        <p class="quote">“${esc(b.say ? b.say.greet[0] : 'Grab a friend and take turns.')}”</p>
        <p class="small mut">${esc(b.bio)}</p>
        ${b.plays ? `<p class="small mut bot-style">${esc(b.plays)}</p>` : ''}
        ${b.id !== 'friend' ? `<div class="opt"><span>Play as</span><div class="sides" id="o-color" role="group" aria-label="Play as">${SIDES.map(([v, t, pcs]) => `<button data-v="${v}" class="side-${v}${prefs.color === v ? ' on' : ''}" aria-pressed="${prefs.color === v}"><span class="sw">${pcs}</span><em>${t}</em></button>`).join('')}</div></div>` : ''}
        <div class="opt"><span>Time control</span><div class="tcs" id="o-tc" role="group" aria-label="Time control">${TC_CATS.map(([cat, ids]) => `<div class="tc-cat"><h4>${cat}</h4>${ids.map(i => `<button data-v="${i}" class="${prefs.tc === i ? 'on' : ''}" aria-pressed="${prefs.tc === i}"${i === 0 ? ' style="grid-column:span 2"' : ''}>${TCS[i][1]}</button>`).join('')}</div>`).join('')}</div></div>
        ${b.id !== 'friend' ? `<div class="opt"><span>Coach</span><div class="seg" id="o-coach"><button data-v="" class="${!prefs.coach ? 'on' : ''}">Off</button>${COACHES.map(c => `<button data-v="${c.id}" class="${prefs.coach === c.id ? 'on' : ''}">${esc(c.name.replace('Coach ', ''))}</button>`).join('')}</div>
          ${prefs.coach ? `<div class="speech coachbox" style="margin-top:8px">${avatar(coachById(prefs.coach).av, 44)}<div class="bubble small">${esc(coachById(prefs.coach).bio)} I’ll comment on every move, warn you about blunders and give hints.</div></div>` : ''}</div>
        <label class="toggle"><span>Allow takebacks</span><input type="checkbox" id="o-tb" ${prefs.takebacks ? 'checked' : ''}></label>` : ''}
        <button class="btn pri big" id="go" style="width:100%;margin-top:10px">Play ${esc(b.id === 'friend' ? 'pass and play' : b.name)}</button>
        ${app.game && !app.game.result ? `<a class="btn" href="#game" style="width:100%;margin-top:10px">Resume your current game</a>` : ''}
        </div>
      </aside>
    </div>`;
    // picking a character never moves the page: on a phone the bar at the bottom updates instead
    $('#fr-online', el).onclick = async () => (await import('./friend.js')).newGameDialog();
    $$('.bot[data-id]', el).forEach(x => x.onclick = () => { prefs.bot = x.dataset.id; store.set('playPrefs', prefs); render(); });
    const setSheet = open => { sheet = open; $('.pick', el).classList.toggle('open', open); $('#pick-bg', el).hidden = !open; };
    $('#m-opts', el).onclick = () => setSheet(true);
    $('#pick-shut', el).onclick = $('#pick-bg', el).onclick = () => setSheet(false);
    $('#m-go', el).onclick = () => startGame(prefs);
    // colour and clock just move the highlight in place (no re-render, so nothing jumps); coach re-renders for its preview
    const seg = (id, key, num, rerender) => $$(`#${id} button`, el).forEach(x => x.onclick = () => {
      prefs[key] = num ? +x.dataset.v : x.dataset.v; store.set('playPrefs', prefs);
      if (rerender) return render();
      $$(`#${id} button`, el).forEach(y => { y.classList.toggle('on', y === x); y.setAttribute('aria-pressed', y === x); });
    });
    seg('o-color', 'color'); seg('o-tc', 'tc', true); seg('o-coach', 'coach', false, true);
    const tb = $('#o-tb', el); if (tb) tb.onchange = () => { prefs.takebacks = tb.checked; store.set('playPrefs', prefs); };
    $('#go', el).onclick = () => startGame(prefs);
  };
  render();
  // arriving from a character on the home page: show that character, not the top of the list
  const sel = $('.bot.on', el); if (sel && phone.matches) sel.scrollIntoView({ block: 'center' });
}
function card(b, won, on) {
  return charCard(b, { won, attrs: `data-id="${b.id}"${on ? ' aria-pressed="true"' : ''}`, sub: b.rating ?? 'Pass & play' }).replace('class="bot"', `class="bot${on ? ' on' : ''}"`);
}

export function startGame(prefs) {
  const friend = prefs.bot === 'friend';
  const userColor = friend ? 'both' : prefs.color === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : prefs.color;
  const tc = TCS[prefs.tc]?.[0];
  app.game = { id: 'g' + Date.now().toString(36), botId: friend ? null : prefs.bot, coachId: friend ? null : prefs.coach || null, userColor, tc, clock: tc ? { w: tc[0] * 60000, b: tc[0] * 60000 } : null, moves: [], result: null, reason: null, ts: Date.now(), takebacks: friend ? true : !!prefs.takebacks, said: {} };
  store.set('game', app.game);
  sound.start();
  location.hash = 'game';
  if (location.hash === '#game') app.route();
}

// ---------------- live game ----------------
let ctx = null;
export function unmountGame() { if (ctx) { clearInterval(ctx.timer); clearTimeout(ctx.idleT); ctx.dead = true; engine('play').stop(); engine('think').stop(); ctx = null; } }

export function mountGame(el) {
  const G = app.game;
  if (!G) { location.hash = 'play'; return; }
  loadBook();
  const bot = G.botId ? botById(G.botId) : null;
  const coach = G.coachId ? coachById(G.coachId) : null;
  const chess = new Chess(); for (const m of G.moves) chess.move(m);
  const userBottom = G.userColor === 'b' ? 'b' : 'w';
  // a flip is saved with the game, so the board doesn't jump back when the game screen is reopened
  const facing = G.flipped ? (userBottom === 'w' ? 'b' : 'w') : userBottom;
  const C = ctx = { chess, view: null, token: 0, timer: null, dead: false, lastTick: performance.now(), botThinking: false, pre: null, hintStep: 0, coachRows: {} };
  el.innerHTML = `
  <div class="game">
    <div class="bcol">
      <div class="pstrip" id="ps-top"></div>
      <div class="brow">${coach ? '<div class="evalbar" id="evb"></div>' : ''}<div id="board" style="flex:1"></div></div>
      <div class="pstrip" id="ps-bot"></div>
    </div>
    <aside class="side">
      ${bot ? `<div class="panel stage" style="--c:${bot.av.bg}"><div class="char idle" id="char">${avatar(bot.av, 150, 'neutral', true)}</div><div class="bubble" id="say">${esc(line(bot, 'greet'))}</div></div>` : ''}
      ${coach ? `<div class="panel coachbox"><div class="bd speech">${avatar(coach.av, 52)}<div class="bubble" id="coach">Hi, I’m ${esc(coach.name)}. Make your move — I’ll tell you what I think of it.</div></div><div class="row" style="padding:0 16px 14px"><button class="btn sm" id="hint">Hint</button><button class="btn sm" id="showbest" hidden>Show best move</button><button class="btn sm" id="retry" hidden>Take back and retry</button></div></div>` : ''}
      <div class="panel">
        <div class="opening" id="opening">Starting position</div>
        <div class="moves" id="moves"></div>
        <div class="navbtns"><button id="n-first" aria-label="First move">⏮</button><button id="n-prev" aria-label="Previous move">◀</button><button id="n-next" aria-label="Next move">▶</button><button id="n-last" aria-label="Latest move">⏭</button></div>
      </div>
      <div class="row" id="ctrls">
        <button class="btn sm" id="flip">Flip board</button>
        ${G.takebacks ? '<button class="btn sm" id="undo">Takeback</button>' : ''}
        ${bot ? '<button class="btn sm" id="draw">Offer draw</button>' : ''}
        <button class="btn sm" id="resign">${bot ? 'Resign' : 'End game'}</button>
      </div>
    </aside>
  </div>`;
  const board = C.board = new Board($('#board', el), { orientation: facing, onMove: userMove });
  function flipBoard() { board.flip(); G.flipped = !G.flipped; if (!G.result) store.set('game', G); sync(false); }
  const eb = coach ? evalBar($('#evb', el)) : null;
  const player = c => !bot ? { name: c === 'w' ? 'White' : 'Black', av: FRIEND.av }
    : c === G.userColor ? { self: true, name: 'You' } : { bot };
  const bars = playerBars(el, { w: player('w'), b: player('b') });

  function sayBot(key, vars, p = 1) { if (!bot || Math.random() > p) return; const t = line(bot, key, vars); if (t) say(t); }
  function say(t) {
    const s = $('#say', el); if (!s) return;
    s.textContent = t; s.style.animation = 'none'; s.offsetHeight; s.style.animation = '';
    const ch = $('#char', el); if (!ch) return;
    ch.classList.add('talking'); clearTimeout(C.talkT); C.talkT = setTimeout(() => ch.classList.remove('talking'), Math.min(3200, 500 + t.length * 45));
  }
  // moods follow the character's own evaluation of the game
  // draw a face without changing the stored (held) mood
  function face(m) {
    if (!bot) return;
    const ch = $('#char', el); if (ch && ch.dataset.mood !== m) { ch.innerHTML = avatar(bot.av, 150, m, true); ch.dataset.mood = m; }
    const sm = $('.player-face:has([data-think]) .av', el);
    if (sm) sm.outerHTML = avatar(bot.av, 40, m);
  }
  // held moods follow the eval; temporary ones (reactions) flash, then snap back to the held mood
  function setMood(m, temporary, ms = 1600) {
    if (!bot) return;
    clearTimeout(C.moodT);
    if (!temporary) G.mood = m;
    face(m);
    if (temporary) C.moodT = setTimeout(() => face(G.mood || 'neutral'), ms);
  }
  function react(kind) { const ch = $('#char', el); if (!ch) return; ch.classList.remove('hop', 'shake'); ch.offsetHeight; ch.classList.add(kind); setTimeout(() => ch.classList.remove(kind), 700); }
  function moodFor(mine) {
    if (mine >= 700) return 'happy'; if (mine >= 250) return 'smug';
    if (mine <= -700) return bot.temper === 'sad' ? 'sad' : 'angry'; if (mine <= -250) return 'worried';
    return 'neutral';
  }
  function coachSay(html) { const s = $('#coach', el); if (s) { s.innerHTML = html; s.style.animation = 'none'; s.offsetHeight; s.style.animation = ''; } }

  function isUserTurn() { return !G.result && (G.userColor === 'both' || chess.turn() === G.userColor); }
  function sync(animate = true) {
    const hist = chess.history({ verbose: true });
    const idx = C.view ?? hist.length;
    let fen = chess.fen(), last = hist.length ? [hist[hist.length - 1].from, hist[hist.length - 1].to] : null, check = kingSq(chess);
    if (idx < hist.length) { const c = new Chess(); for (let i = 0; i < idx; i++) c.move(hist[i].san); fen = c.fen(); last = idx ? [hist[idx - 1].from, hist[idx - 1].to] : null; check = kingSq(c); }
    const live = idx === hist.length && isUserTurn();
    const row = idx > 0 ? C.coachRows[idx - 1] : null;
    const canPre = idx === hist.length && !G.result && bot && G.userColor !== 'both' ? G.userColor : null;
    board.set({ fen, last, check, premovable: canPre, movable: live ? (G.userColor === 'both' ? chess.turn() : G.userColor) : null, dests: live ? destsOf(chess) : new Map(), badge: row ? { sq: hist[idx - 1].to, cls: row.cls } : null, animate });
    if (G.userColor === 'both' && G.autoFlip) board.setOrientation(chess.turn());
    // move list
    const mv = $('#moves', el); let h = '';
    hist.forEach((m, i) => { if (i % 2 === 0) h += `<div class="n">${i / 2 + 1}.</div>`; const r = C.coachRows[i]; h += `<div class="m ${i + 1 === idx ? 'cur' : ''}" data-i="${i + 1}">${r ? clsIcon(r.cls) : ''}${esc(m.san)}</div>`; });
    mv.innerHTML = h; showCurrentMove(mv);
    $$('.m', mv).forEach(x => x.onclick = () => { C.view = +x.dataset.i === hist.length ? null : +x.dataset.i; sync(); });
    bars(board.o, fen, hist, idx, G.clock);
    const op = openingOf(hist.map((_, i) => { const c = new Chess(); for (let k = 0; k <= i; k++) c.move(hist[k].san); return c.fen(); }).slice(0, 24));
    $('#opening', el).innerHTML = op ? `<b>${esc(op.eco)}</b> ${esc(op.name)}` : hist.length ? '&nbsp;' : 'Starting position';
    if (op && bot && !G.said.book && bot.say.book) { G.said.book = 1; sayBot('book', { opening: op.name }); }
    drawClocks();
    store.set('game', G);
  }
  function drawClocks() {
    if (!G.clock) return;
    for (const c of ['w', 'b']) { const e = $(`[data-clock="${c}"]`, el); if (!e) continue; e.textContent = fmtClock(G.clock[c]); e.classList.toggle('on', !G.result && chess.turn() === c && chess.history().length > 0); e.classList.toggle('low', G.clock[c] < 20000); }
  }
  C.timer = setInterval(() => {
    const now = performance.now(), dt = now - C.lastTick; C.lastTick = now;
    if (!G.clock || G.result || chess.history().length === 0) return;
    const t = chess.turn(); G.clock[t] -= dt;
    if (G.clock[t] <= 0) { G.clock[t] = 0; const opp = t === 'w' ? 'b' : 'w'; const ins = !hasMating(chess, opp); finish(ins ? 'draw' : opp, ins ? 'timeout vs insufficient material' : 'on time'); }
    drawClocks();
  }, 100);

  function applyMove(mv) {
    let m; try { m = chess.move(mv); } catch { return null; }
    G.moves.push(m.san);
    if (G.clock && G.tc) G.clock[m.color] += G.tc[1] * 1000;
    sound.forMove(m);
    return m;
  }
  async function userMove(from, to, promotion) {
    if (!isUserTurn()) return;
    const fenBefore = chess.fen();
    const m = applyMove({ from, to, promotion });
    if (!m) { sync(false); return; }
    C.view = null; C.hintStep = 0; board.set({ marks: [], arrows: [] });
    $('#showbest', el)?.setAttribute('hidden', ''); $('#retry', el)?.setAttribute('hidden', '');
    if (m.promotion) unlock('promo');
    if (m.captured && bot) { react('shake'); if (['q', 'r'].includes(m.captured)) { setMood('shock', true, 2000); sayBot('lostPiece'); } else { setMood('annoyed', true); sayBot('lostPiece', {}, 0.45); } }
    sync(true);
    if (checkEnd()) return;
    const tok = ++C.token;
    if (coach) coachMove(fenBefore, chess.fen(), m, tok);
    if (bot) botTurn(tok);
  }
  async function botTurn(tok) {
    if (G.result || isUserTurn()) return;
    const color = chess.turn();
    C.botThinking = true; $(`[data-think="${color}"]`, el).hidden = false;
    const t0 = performance.now();
    let delay = thinkTime(bot, chess);
    if (G.clock) delay = Math.min(delay, G.clock[color] / 30);
    // thinking face while calculating, once any reaction to your move has played out
    const thinkT = setTimeout(() => { if (!C.dead && tok === C.token && C.botThinking) { clearTimeout(C.moodT); face('thinking'); } }, 1500);
    const res = await botMove(engine('play'), chess, bot);
    const wait = delay - (performance.now() - t0); if (wait > 0) await sleep(wait);
    clearTimeout(thinkT);
    if (C.dead || tok !== C.token || G.result) return;
    C.botThinking = false; $(`[data-think="${color}"]`, el).hidden = true;
    if ($('#char', el)?.dataset.mood === 'thinking') face(G.mood || 'neutral');
    if (!res.uci) return;
    // personality reactions based on its own evaluation
    let talked = false;
    if (res.evalW != null) {
      const mine = color === 'w' ? res.evalW : -res.evalW;
      const prevMood = G.mood || 'neutral', mood = moodFor(mine);
      if (G.lastBotEval != null && mine - G.lastBotEval > 250) { sayBot(Math.random() < 0.5 ? 'insult' : 'userBlunder', {}, 0.85); talked = true; C.pounce = true; }
      // you just played something strong: it noticed
      else if (G.lastBotEval != null && mine - G.lastBotEval < -150 && bot.say.respect) { sayBot('respect', {}, 0.7); talked = true; }
      else if (mood !== prevMood) {
        const up = ['smug', 'happy'].includes(mood), down = ['worried', 'angry', 'sad'].includes(mood);
        if (up) sayBot(Math.random() < 0.5 ? 'insult' : 'winning'); else if (down) sayBot(Math.random() < 0.6 ? 'cope' : 'losing');
        talked = up || down;
      } else if (Math.random() < 0.12) { if (['smug', 'happy'].includes(mood)) { sayBot('insult'); talked = true; } else if (['worried', 'angry', 'sad'].includes(mood)) { sayBot('cope'); talked = true; } }
      if (mood !== prevMood) setMood(mood);
      G.lastBotEval = mine;
    }
    const m = applyMove({ from: res.uci.slice(0, 2), to: res.uci.slice(2, 4), promotion: res.uci[4] });
    if (!m) return;
    if (m.captured) react('hop');
    if (m.captured || /[+#]/.test(m.san) || C.pounce || res.fork) setMood('triumph', true);
    C.pounce = false;
    if (res.fork && !talked) { sayBot('fork', {}, 0.85); talked = !!bot.say.fork; }
    if (!talked) { if (/[+#]/.test(m.san)) sayBot('check', {}, 0.5); else if (m.captured) sayBot('capture', {}, 0.45); else if (chess.history().length > 8) sayBot('idle', {}, 0.12); }
    sync(true);
    if (checkEnd()) return;
    // a bit of chat if you take a long time over your move
    clearTimeout(C.idleT);
    C.idleT = setTimeout(() => { if (!C.dead && tok === C.token && !G.result && isUserTurn()) sayBot('idle', {}, 0.8); }, 25000 + Math.random() * 15000);
    if (coach) preAnalyse();
  }
  // ----- coach -----
  function preAnalyse() {
    if (!coach || G.result) return;
    const fen = chess.fen();
    C.pre = { fen, p: engine('think').analyse(fen, { depth: 13, multipv: 2 }) };
  }
  async function coachMove(fenBefore, fenAfter, m, tok) {
    const think = engine('think');
    const pre = C.pre && C.pre.fen === fenBefore ? C.pre.p : think.analyse(fenBefore, { depth: 13, multipv: 2 });
    const A = await pre; const B = await think.analyse(fenAfter, { depth: 13, multipv: 1 });
    if (C.dead || A.aborted || B.aborted) return;
    const mk = (fen, r) => { const c = new Chess(fen); let lines = r.lines; let win;
      if (!lines.length) { win = c.isCheckmate() ? (c.turn() === 'w' ? 0 : 100) : 50; } else win = winPct(scoreW(lines[0]));
      return { fen, lines, win }; };
    const Pp = mk(fenBefore, A), Qp = mk(fenAfter, B);
    const row = classifyGame([Pp, Qp], [m]).moves[0];
    const ply = G.moves.length - 1 - (G.moves.length - 1 - indexOfMove(fenAfter));
    C.coachRows[ply] = row;
    const ex = explain(Pp, Qp, m, row, bot ? bot.name : 'your opponent');
    const bad = ['mistake', 'blunder', 'megablunder', 'miss'].includes(row.cls);
    const tone = bad ? pick(coach.tone.bad) : row.cls === 'inaccuracy' ? pick(coach.tone.warn) : ['brilliant', 'great', 'best', 'excellent'].includes(row.cls) ? pick(coach.tone.praise) : pick(coach.tone.ok);
    coachSay(`<div class="explain"><div class="t">${clsIcon(row.cls)} ${esc(ex.title)}</div>${esc(tone)} ${esc(ex.text)}</div>`);
    if (eb) eb.set(Qp.win, evalLabel(B.lines[0] || null), board.o === 'b');
    if (bad || row.cls === 'inaccuracy') { const sb = $('#showbest', el); sb.hidden = false; sb.onclick = () => { C.view = ply; sync(); board.set({ arrows: [{ from: row.best.slice(0, 2), to: row.best.slice(2, 4), c: 'g' }] }); }; }
    if (bad) { const rt = $('#retry', el); rt.hidden = false; rt.onclick = () => takeback(true); if (row.cls !== 'miss') sound.bad(); }
    else if (['brilliant', 'great'].includes(row.cls)) sound.good();
    sync(false);
  }
  function indexOfMove(fen) { const c = new Chess(); let i = -1; for (let k = 0; k < G.moves.length; k++) { c.move(G.moves[k]); if (c.fen() === fen) i = k; } return i; }
  async function hint() {
    if (!isUserTurn()) return;
    const think = engine('think');
    if (C.hintStep === 0 || !C.hintMove) {
      coachSay('Let me look…');
      const r = await think.analyse(chess.fen(), { depth: 14 }); if (!r.best || C.dead) return;
      C.hintMove = r.best; C.hintStep = 1;
      const p = chess.get(r.best.slice(0, 2));
      board.set({ marks: [r.best.slice(0, 2)] });
      coachSay(`Look at your <b>${({ p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' })[p.type]}</b> on ${r.best.slice(0, 2)}. Press Hint again for the full move.`);
      G.hints = (G.hints || 0) + 1;
    } else {
      board.set({ marks: [], arrows: [{ from: C.hintMove.slice(0, 2), to: C.hintMove.slice(2, 4), c: 'g' }] });
      const c = new Chess(chess.fen()); const m = c.move({ from: C.hintMove.slice(0, 2), to: C.hintMove.slice(2, 4), promotion: C.hintMove[4] });
      coachSay(`Try <b>${esc(m.san)}</b>.`); C.hintStep = 0;
    }
  }
  function takeback(fromCoach) {
    if (G.result) return;
    engine('play').stop(); C.token++;
    C.botThinking = false; $$('[data-think]', el).forEach(x => x.hidden = true);
    if (!chess.history().length) return;
    if (G.userColor === 'both') { chess.undo(); G.moves.pop(); }
    else {
      if (chess.turn() === G.userColor) { chess.undo(); G.moves.pop(); }
      if (chess.history().length && chess.turn() !== G.userColor) { chess.undo(); G.moves.pop(); }
    }
    delete C.coachRows[G.moves.length];
    C.view = null; board.set({ arrows: [], marks: [] });
    G.takebacksUsed = (G.takebacksUsed || 0) + 1;
    $('#showbest', el)?.setAttribute('hidden', ''); $('#retry', el)?.setAttribute('hidden', '');
    if (fromCoach && coach) coachSay('Okay, your move again. Take your time.');
    sync(false);
    if (coach) preAnalyse();
    if (bot && !isUserTurn()) botTurn(++C.token);
  }

  function checkEnd() {
    if (chess.isCheckmate()) { const w = chess.turn() === 'w' ? 'b' : 'w'; finish(w, 'checkmate'); return true; }
    if (chess.isStalemate()) { finish('draw', 'stalemate'); return true; }
    if (chess.isInsufficientMaterial()) { finish('draw', 'insufficient material'); return true; }
    if (chess.isThreefoldRepetition()) { finish('draw', 'repetition'); return true; }
    if (chess.isDraw()) { finish('draw', '50-move rule'); return true; }
    return false;
  }
  function finish(winner, reason) {
    if (G.result) return;
    G.result = winner === 'draw' ? '1/2-1/2' : winner === 'w' ? '1-0' : '0-1'; G.reason = reason;
    engine('play').stop(); C.token++;
    sound.end(G.userColor === 'both' ? null : winner === 'draw' ? 'draw' : winner === G.userColor ? 'win' : 'loss');
    const hist = chess.history({ verbose: true });
    const pg = new Chess(); for (const m of G.moves) pg.move(m);
    const wn = G.userColor === 'both' ? 'White' : G.userColor === 'w' ? 'You' : bot.name, bn = G.userColor === 'both' ? 'Black' : G.userColor === 'b' ? 'You' : bot.name;
    pg.setHeader('Event', bot ? `Kingside vs ${bot.name}` : 'Kingside pass and play'); pg.setHeader('Site', 'Kingside'); pg.setHeader('Date', new Date().toISOString().slice(0, 10).replace(/-/g, '.'));
    pg.setHeader('White', wn); pg.setHeader('Black', bn); pg.setHeader('Result', G.result); pg.setHeader('Termination', reason);
    if (bot) { pg.setHeader(G.userColor === 'w' ? 'BlackElo' : 'WhiteElo', String(bot.rating)); }
    const out = G.userColor === 'both' ? null : winner === 'draw' ? 'draw' : winner === G.userColor ? 'win' : 'loss';
    const op = openingOf(hist.map((_, i) => { const c = new Chess(); for (let k = 0; k <= i; k++) c.move(hist[k].san); return c.fen(); }).slice(0, 24));
    recordGame({ id: G.id, ts: Date.now(), pgn: pg.pgn(), white: wn, black: bn, result: G.result, reason, mode: bot ? 'bot' : 'local', botId: G.botId, userColor: G.userColor, out, opening: op ? op.name : null, moves: G.moves.length });
    let xp = 0;
    if (out === 'win') {
      xp = 40 + Math.round(bot.rating / 50); P.botWins[bot.id] = (P.botWins[bot.id] || 0) + 1;
      unlock('first_win'); if (Object.keys(P.botWins).length >= 5) unlock('beat5'); if (bot.rating >= 2000) unlock('giant');
      if (BOTS.filter(b => b.id !== 'engine').every(b => P.botWins[b.id])) unlock('beatall');
      const lm = hist[hist.length - 1]; if (reason === 'checkmate' && lm.piece === 'n') unlock('knightmate');
      sayBot('lose'); setMood('defeat');
    } else if (out === 'draw') { xp = 20; sayBot('draw'); setMood('draw'); } else if (out === 'loss') { xp = 10; sayBot('win'); setMood('victory'); react('hop'); } else xp = 10;
    save(); sync(false);
    if (xp && hist.length >= 4) addXP(xp, out === 'win' ? `Beat ${bot.name}` : 'Game finished');
    const head = out === 'win' ? 'You won!' : out === 'loss' ? `${bot.name} won` : out === 'draw' ? 'Draw' : G.result === '1-0' ? 'White wins' : G.result === '0-1' ? 'Black wins' : 'Draw';
    setTimeout(() => modal(`
      <div class="res-hd">${avatar(bot ? bot.av : FRIEND.av, 84, out === 'win' ? 'defeat' : out === 'loss' ? 'victory' : out === 'draw' ? 'draw' : 'neutral')}<h2>${esc(head)}</h2><p class="mut" style="margin:0">by ${esc(reason)} · ${esc(G.result.replace('1/2-1/2', '½–½'))}</p>
      ${bot ? `<p class="quote" style="text-align:left">${esc($('#say', el)?.textContent || '')}</p>` : ''}
      ${xp && hist.length >= 4 ? `<div class="xpgain">+${xp} XP</div>` : ''}</div>
      <div style="display:grid;gap:10px;margin-top:16px">
        <button class="btn pri big" id="m-review">Game review</button>
        <div class="row" style="justify-content:center">${bot ? '<button class="btn" id="m-again">Rematch</button>' : ''}<button class="btn" id="m-new">New opponent</button><button class="btn ghost" id="m-close">Look at the board</button></div>
      </div>`, (d, close) => {
      $('#m-review', d).onclick = () => { close(); app.reviewId = G.id; location.hash = 'review'; };
      const again = $('#m-again', d); if (again) again.onclick = () => { close(); startGame({ bot: G.botId, color: G.userColor === 'w' ? 'b' : 'w', tc: TCS.findIndex(t => JSON.stringify(t[0]) === JSON.stringify(G.tc)), coach: G.coachId || '', takebacks: G.takebacks }); };
      $('#m-new', d).onclick = () => { close(); location.hash = 'play'; };
      $('#m-close', d).onclick = close;
    }), 700);
    renderCtrls();
  }
  function renderCtrls() {
    if (!G.result) return;
    $('#ctrls', el).innerHTML = `<button class="btn pri" id="c-review">Game review</button><button class="btn" id="c-new">New game</button><button class="btn sm" id="flip">Flip board</button>`;
    $('#c-review', el).onclick = () => { app.reviewId = G.id; location.hash = 'review'; };
    $('#c-new', el).onclick = () => { location.hash = 'play'; };
    $('#flip', el).onclick = flipBoard;
  }

  // controls
  $('#flip', el).onclick = flipBoard;
  $('#undo', el) && ($('#undo', el).onclick = () => takeback(false));
  $('#hint', el) && ($('#hint', el).onclick = hint);
  $('#resign', el).onclick = () => {
    if (G.result) return;
    if (chess.history().length < 2) { finish(G.userColor === 'b' ? 'w' : 'b', 'resignation'); return; }
    modal(`<h2>${bot ? 'Resign this game?' : 'End this game?'}</h2><p class="mut">${bot ? `${esc(bot.name)} will take the win.` : 'Pick who gets the point.'}</p><div class="row">${bot ? '<button class="btn pri" id="y">Resign</button>' : '<button class="btn" id="ww">White wins</button><button class="btn" id="dd">Draw</button><button class="btn" id="bb">Black wins</button>'}<button class="btn ghost" id="n">Keep playing</button></div>`, (d, close) => {
      $('#n', d).onclick = close;
      if (bot) $('#y', d).onclick = () => { close(); finish(G.userColor === 'w' ? 'b' : 'w', 'resignation'); };
      else { $('#ww', d).onclick = () => { close(); finish('w', 'agreement'); }; $('#bb', d).onclick = () => { close(); finish('b', 'agreement'); }; $('#dd', d).onclick = () => { close(); finish('draw', 'agreement'); }; }
    });
  };
  $('#draw', el) && ($('#draw', el).onclick = async () => {
    if (G.result) return;
    const r = await engine('think').analyse(chess.fen(), { depth: 10 });
    const ev = scoreW(r.lines[0]); const mine = G.userColor === 'w' ? -ev : ev; // bot's view
    if ((Math.abs(ev) < 60 && chess.history().length > 30) || mine < -300) { sayBot('draw'); finish('draw', 'agreement'); }
    else say(mine > 100 ? 'A draw? No thanks — I like my position.' : 'Let’s play on a bit.');
  });
  const nav = d => { const n = chess.history().length; let v = C.view ?? n; v = d === 'first' ? 0 : d === 'last' ? n : Math.max(0, Math.min(n, v + d)); C.view = v === n ? null : v; sync(); };
  $('#n-first', el).onclick = () => nav('first'); $('#n-prev', el).onclick = () => nav(-1); $('#n-next', el).onclick = () => nav(1); $('#n-last', el).onclick = () => nav('last');
  C.keys = e => { if (e.target.closest('input,textarea')) return; if (e.key === 'ArrowLeft') nav(-1); if (e.key === 'ArrowRight') nav(1); };
  document.addEventListener('keydown', C.keys);
  const oldUnmount = unmountGame;
  C.cleanup = () => document.removeEventListener('keydown', C.keys);

  sync(false);
  if (bot && G.mood) setMood(G.mood);
  if (bot && !G.moves.length) { const ch = $('#char', el); ch && say($('#say', el).textContent); }
  if (G.result) renderCtrls();
  else if (bot && !isUserTurn()) botTurn(++C.token);
  else if (coach) preAnalyse();
  if (bot && engine('play')) engine('play').ready.catch(err => { const s = $('#say', el); if (s) s.textContent = 'The chess engine could not start in this browser: ' + err.message; });
}
function hasMating(chess, color) {
  let n = 0, minor = 0;
  for (const r of chess.board()) for (const q of r) if (q && q.color === color && q.type !== 'k') { n++; if (q.type === 'n' || q.type === 'b') minor++; if (['p', 'r', 'q'].includes(q.type)) return true; }
  return minor >= 2 || (n > 1);
}
export function cleanupGame() { if (ctx?.cleanup) ctx.cleanup(); unmountGame(); }
