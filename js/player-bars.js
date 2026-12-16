// Shared live player rows. Keep the same DOM nodes on each move, including board flips.
import { $, avatar, esc, store } from './util.js';
import { P, myPic } from './progress.js';

const categories = ['bullet', 'blitz', 'rapid', 'classical', 'puzzle'];
const profiles = new Map();
let queue = Promise.resolve(), retryAfter = 0;

// Serialize profile reads and share in-flight results across games. Only /account gets the token.
function readProfile(path, token) {
  queue = queue.then(async () => {
    if (Date.now() < retryAfter) return null;
    const headers = token ? { Authorization: 'Bearer ' + token } : {};
    const r = await fetch('https://lichess.org/api/' + path, { headers, signal: AbortSignal.timeout(7000) });
    if (r.status === 429) retryAfter = Date.now() + 60000;
    return r.ok ? await r.json() : null;
  }).catch(() => null);
  return queue;
}

function publicProfile(id) {
  const key = id.toLowerCase();
  for (const [k, entry] of profiles) if (entry.expires < Date.now()) profiles.delete(k);
  if (!profiles.has(key)) {
    const data = readProfile('user/' + encodeURIComponent(key));
    profiles.set(key, { data, expires: Date.now() + 300000 });
    data.then(user => { if (!user) profiles.delete(key); });
  }
  return profiles.get(key).data;
}

// Watch wraps the account in "user", the Board API puts it on the player itself.
export function lichessPlayer(player, speed, account) {
  const u = player?.user || player;
  const name = u?.name || u?.id || (player?.aiLevel ? `Lichess AI level ${player.aiLevel}` : 'Anonymous');
  return { name, speed, account, self: !!account, title: u?.title, rating: player?.rating,
    provisional: player?.provisional, id: u?.id || player?.user?.name };
}

function rating(perf) {
  return perf?.rating ? esc(perf.rating) + (perf.prov ? '?' : '') : '—';
}

function ratingCard(user, player, status) {
  const rows = categories.map(k => {
    const label = k === 'puzzle' ? 'Puzzles' : k[0].toUpperCase() + k.slice(1);
    const gameRating = k === player.speed ? { rating: player.rating, prov: player.provisional } : null;
    return `<dt>${label}</dt><dd>${rating(user?.perfs?.[k] || gameRating)}</dd>`;
  }).join('');
  const local = player.self ? `<dt>Kingside puzzles</dt><dd>${Math.round(P.puzzle.rating)}${P.puzzle.rd > 110 ? '?' : ''}</dd>` : '';
  return `<div class="pc-source">Lichess${status ? ' · ' + status : ''}</div><dl>${rows}${local}</dl>`;
}

function botCard(bot) {
  const games = P.games.filter(g => g.botId === bot.id);
  const count = result => games.filter(g => g.out === result).length;
  return `<div class="pc-source">${esc(bot.tier)} · ${esc(bot.rating)}</div>
    <p>${esc(bot.bio)}</p><div class="pc-record">Your saved games <b>${count('win')}W · ${count('draw')}D · ${count('loss')}L</b></div>`;
}

function playerRow(c, p) {
  const row = document.createElement('div');
  row.className = 'player-row';
  const { bot, self, id } = p;
  const card = bot || self || id;
  // On a touch screen your bar sits right under the board's first rank: as a link, a slightly low
  // tap on a piece left the game for the profile page. Only mouse users get the shortcut.
  const link = self && matchMedia('(hover: hover) and (pointer: fine)').matches;
  const tag = link ? 'a' : 'span';
  const attrs = link ? 'href="#profile"' : card ? 'tabindex="0"' : '';
  const look = bot?.av || p.av || { name: self ? P.profile.name || p.name : p.name, bg: self ? '#4c9a52' : '#4f8ff7' };
  row.innerHTML = `<${tag} class="player-id" ${attrs} ${card ? `aria-describedby="card-${c}"` : ''}>
    <span class="player-face">${(self && !bot && myPic(40)) || avatar(look, 40)}${bot ? `<span class="thinking" data-think="${c}" hidden><i></i><i></i><i></i></span>` : ''}</span>
    <span class="player-label"></span></${tag}>
    ${card ? `<div role="tooltip" id="card-${c}" class="player-card"></div>` : ''}
    <span class="caps" data-caps="${c}"></span><span class="player-accuracy" hidden></span>
    <div class="clock" data-clock="${c}" hidden></div>`;

  const identity = $('.player-id', row), tip = $('.player-card', row);
  function render(user, status) {
    const name = user?.username || bot?.name || p.name;
    const title = user?.title || p.title;
    const flag = user?.profile?.flag || user?.profile?.country;
    const badge = flag && /^[a-zA-Z0-9_-]+$/.test(flag) ? `<img class="player-flag" src="https://lichess1.org/assets/flags/${flag}.webp" alt="${flag}" referrerpolicy="no-referrer">` : '';
    const heading = `${title ? `<span class="ttl">${esc(title)}</span>` : ''}<span class="player-name"><b>${esc(name)}</b></span>${badge}`;
    const score = bot?.rating || p.rating;
    const rt = score ? esc(score) + (p.provisional ? '?' : '') : rating(user?.perfs?.[p.speed]);
    const label = self && !p.account ? '<b>You</b>' : heading;
    $('.player-label', row).innerHTML = label + (rt !== '—' ? `<span class="mut">(${rt})</span>` : '');
    if (tip) tip.innerHTML = `<div class="pc-heading">${heading}</div>` + (bot ? botCard(bot) : ratingCard(user, p, status));
  }
  render(p.account, p.account || bot ? '' : id ? 'Loading…' : 'Not connected');
  if (id && !self) publicProfile(id).then(user => render(user, user ? '' : 'Ratings unavailable'));
  if (tip) {
    let loaded = false;
    const open = () => {
      row.classList.remove('dismissed');
      if (bot) render(); // include results recorded since the board was mounted
      if (!self || p.account || loaded) return;
      const token = store.get('lichessToken');
      if (!token) return;
      loaded = true;
      render(null, 'Loading…');
      readProfile('account', token).then(user => render(user, user ? '' : 'Ratings unavailable'));
    };
    identity.onmouseenter = identity.onfocus = open;
    identity.onkeydown = e => { if (e.key === 'Escape') row.classList.add('dismissed'); };
  }
  return row;
}

const values = { q: 9, r: 5, b: 3, n: 3, p: 1 };
const names = { q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };
function material(fen) {
  let balance = 0;
  for (const ch of fen.split(' ')[0]) {
    const type = ch.toLowerCase();
    balance += (ch === type ? -1 : 1) * (values[type] || 0);
  }
  return balance;
}

// Use actual captures for the tray (a promotion isn't a capture) and the viewed FEN for the lead.
export function playerBars(el, players) {
  const rows = { w: playerRow('w', players.w), b: playerRow('b', players.b) };
  const top = $('#ps-top', el), bottom = $('#ps-bot', el);
  return (orientation, fen, moves, ply, timed, accuracy) => {
    const balance = material(fen);
    const taken = { w: [], b: [] };
    for (let i = 0; i < ply; i++) {
      const m = moves[i];
      if (m.captured) taken[m.color].push(m.captured);
    }
    for (const c of ['w', 'b']) {
      const strip = c === orientation ? bottom : top, row = rows[c];
      if (row.parentNode !== strip) strip.replaceChildren(row);
      const other = c === 'w' ? 'b' : 'w', lead = c === 'w' ? balance : -balance;
      const caps = $('.caps', row);
      const pieces = taken[c].sort((a, b) => values[b] - values[a]);
      const icons = pieces.map((t, i) => `<span${t === pieces[i - 1] ? ' class="repeat"' : ''}><i class="pi ${other}${t.toUpperCase()}"></i></span>`).join('');
      caps.innerHTML = (icons ? `<span class="captured" style="--count:${pieces.length}">${icons}</span>` : '') + (lead > 0 ? `<b class="adv">+${lead}</b>` : '');
      const summary = [...new Set(pieces)].map(t => {
        const n = pieces.filter(x => x === t).length;
        return n + ' ' + names[t] + (n > 1 ? 's' : '');
      });
      caps.title = [summary.length ? 'Captured ' + summary.join(', ') : '', lead > 0 ? 'Ahead by ' + lead : ''].filter(Boolean).join(' · ');
      caps.setAttribute('aria-label', caps.title);
      const acc = $('.player-accuracy', row);
      acc.hidden = accuracy?.[c] == null;
      acc.textContent = acc.hidden ? '' : Math.round(accuracy[c]) + '%';
      acc.title = acc.hidden ? '' : acc.textContent + ' accuracy';
      const tip = $('.player-card', row);
      if (tip) tip.dataset.accuracy = acc.title;
      $('.clock', row).hidden = !timed;
    }
  };
}
