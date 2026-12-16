// Profile: identity (name, code, share link), friends, stats, achievements, history, appearance, settings.
import { $, $$, esc, store, avatar, settings, saveSettings, modal, copyText, fmtDate, toast } from './util.js';
import { P, save, ACH, level, title, xpFor, streakNow, CODE_RE, ensureProfile, picHtml, myPic, CHAR_RE } from './progress.js';
import { ART } from './util.js';
import { BOTS } from './bots.js';
import { app, ACCENTS, applyAccent } from './app.js';

const THEMES = ['walnut', 'ocean', 'slate', 'rose', 'sand', 'ice', 'coral', 'ink'];
const cap = s => s[0].toUpperCase() + s.slice(1);
const DAY = 864e5;

/** game history rows; clicking one opens its review */
export function gameRows(container, games) {
  if (!games.length) { container.innerHTML = '<p class="mut small" style="margin:0">No games yet.</p>'; return; }
  container.innerHTML = games.map(g => {
    const res = g.out === 'win' ? ['win', 'W'] : g.out === 'loss' ? ['loss', 'L'] : g.out === 'draw' ? ['draw', '½'] : ['draw', g.result === '1-0' ? '1–0' : g.result === '0-1' ? '0–1' : '½'];
    const acc = g.acc != null ? `<span class="chip">${Math.round(g.acc)}%</span>` : '';
    return `<button class="gitem" data-id="${esc(g.id)}"><span class="res ${res[0]}">${res[1]}</span><span style="flex:1;min-width:0"><b>${esc(g.white)} vs ${esc(g.black)}</b><span class="mut small" style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(g.opening || (g.mode === 'online' ? 'Lichess' : g.mode === 'import' ? 'Imported' : ''))}${g.moves ? ` · ${Math.ceil(g.moves / 2)} moves` : ''} · ${fmtDate(g.ts)}</span></span>${acc}</button>`;
  }).join('');
  $$('.gitem', container).forEach(b => b.onclick = () => { app.reviewId = b.dataset.id; location.hash = 'review'; });
}

// ---------- public card: what a share link carries ----------
// v1 array: [1, name, code, level, xp, games, wins, losses, draws, puzzleRating, solved, rushBest, accentIdx, themeIdx, lichess, day]
const b64e = s => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64d = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
const LICHESS_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{1,29}$/;
const cleanName = s => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24);

export function myCard() {
  const g = P.games;
  return {
    name: cleanName(P.profile.name), code: P.profile.code, lvl: level(), xp: P.xp,
    games: g.length, w: g.filter(x => x.out === 'win').length, l: g.filter(x => x.out === 'loss').length, d: g.filter(x => x.out === 'draw').length,
    pz: Math.round(P.puzzle.rating), solved: P.puzzle.solved, rush: P.puzzle.rushBest,
    accent: settings.accent || 'green', theme: settings.theme, lichess: P.profile.lichess || '', ts: Date.now(),
    pic: P.profile.pic?.t === 'char' ? P.profile.pic.id : '', // photos stay on this device; a portrait travels with the card
  };
}
export function encodeCard(c) {
  const ai = Math.max(0, ACCENTS.findIndex(a => a.id === c.accent)), ti = Math.max(0, THEMES.indexOf(c.theme));
  return b64e(JSON.stringify([1, c.name, c.code, c.lvl, c.xp, c.games, c.w, c.l, c.d, c.pz, c.solved, c.rush, ai, ti, c.lichess || '', Math.floor(c.ts / DAY), c.pic || '']));
}
export function decodeCard(s) {
  try {
    s = String(s || '').trim(); const i = s.indexOf('#u/'); if (i >= 0) s = s.slice(i + 3);
    const a = JSON.parse(b64d(s));
    if (!Array.isArray(a) || a[0] !== 1 || !CODE_RE.test(a[2])) return null;
    const n = (v, max = 1e7) => Number.isFinite(+v) ? Math.max(0, Math.min(max, Math.round(+v))) : 0;
    return {
      name: cleanName(a[1]), code: a[2], lvl: Math.max(1, n(a[3], 999)), xp: n(a[4], 1e9),
      games: n(a[5]), w: n(a[6]), l: n(a[7]), d: n(a[8]), pz: n(a[9], 4000), solved: n(a[10]), rush: n(a[11], 999),
      accent: (ACCENTS[n(a[12], 99)] || ACCENTS[0]).id, theme: THEMES[n(a[13], 99)] || 'walnut',
      lichess: LICHESS_RE.test(a[14]) ? a[14] : '', ts: a[15] ? n(a[15], 1e6) * DAY + DAY / 2 : 0, // midday UTC so the date reads right in any timezone
      pic: CHAR_RE.test(a[16] || '') ? a[16] : '',
    };
  } catch { return null; }
}
const shareLink = c => `${location.origin}${location.pathname}#u/${encodeCard(c)}`;
const accentOf = id => ACCENTS.find(a => a.id === id) || ACCENTS[0];
const accentStyle = id => { const a = accentOf(id); return `--acc:${a.hex};--acc-rgb:${a.rgb}`; };
const displayName = c => c.name || 'Unnamed player';
const friendName = f => f.alias || displayName(f.card);
const wld = c => `${c.w} / ${c.l} / ${c.d}`;

function upsertFriend(c) {
  const f = P.friends.find(x => x.code === c.code), now = Date.now();
  if (f) { f.name = c.name; f.card = c; f.updated = now; }
  else P.friends.unshift({ code: c.code, name: c.name, alias: '', added: now, updated: now, card: c });
  save();
}

/** small 4x4 board in a theme, for pickers and cards */
const MB = { 1: 'bK', 4: 'bP', 6: 'bP', 9: 'wN', 11: 'wP', 14: 'wK' };
function miniBoard(theme) {
  let h = '';
  for (let i = 0; i < 16; i++) h += `<i class="${((i >> 2) + i) % 2 ? 'd' : 'l'}${MB[i] ? ` pi ${MB[i]}` : ''}"></i>`;
  return `<span class="pf-mb th-${theme}" aria-hidden="true">${h}</span>`;
}

// ---------- read-only card from a share link: #u/<encoded> ----------
export function mountCard(el, arg) {
  const c = decodeCard(arg);
  if (!c) {
    el.innerHTML = `<div class="pf-cardpage"><div class="note err"><b>This profile link doesn’t work.</b> It may have been cut off when it was copied. Ask them to send it again.</div><div class="row" style="margin-top:16px"><a class="btn" href="#profile">Go to your profile</a></div></div>`;
    return;
  }
  const draw = () => {
    const f = P.friends.find(x => x.code === c.code), self = c.code === P.profile.code;
    let act;
    if (self) act = `<span class="mut">This is your own card. Send the link to people you play with.</span><a class="btn sm" href="#profile">Back to your profile</a>`;
    else if (!f) act = `<button class="btn pri" id="add">Add to friends</button><span class="mut small">Saved in this browser only.</span>`;
    else if (c.ts > (f.card?.ts || 0)) act = `<span class="mut">Already a friend${f.alias ? ` (saved as <b style="color:var(--ink)">${esc(f.alias)}</b>)` : ''}. This link is newer.</span><button class="btn pri" id="add">Update their stats</button>`;
    else act = `<span class="mut">In your friends${f.alias ? ` as <b style="color:var(--ink)">${esc(f.alias)}</b>` : ''} · stats up to date</span><a class="btn sm" href="#profile">See friends</a>`;
    const pct = Math.max(0, Math.min(100, Math.round((c.xp - xpFor(c.lvl)) / (xpFor(c.lvl + 1) - xpFor(c.lvl)) * 100))) || 0;
    el.innerHTML = `
    <div class="pf-cardpage">
      <p class="eyebrow">Kingside player card</p>
      <section class="card pf-pc" style="${accentStyle(c.accent)}">
        <div class="pf-pc-top">
          ${picHtml({ t: 'char', id: c.pic }, 72) ? `<div class="pf-mypic">${picHtml({ t: 'char', id: c.pic }, 72)}</div>` : ''}<div class="pf-lvl"><span class="ring" style="--p:${pct}"><b>${c.lvl}</b></span></div>
          <div class="pf-pc-who">
            <h1 class="pf-pc-name">${esc(displayName(c))}</h1>
            <div class="mut">${esc(title(c.lvl))} · Level ${c.lvl}</div>
            <div class="row pf-pc-meta"><code class="pf-code">${esc(c.code)}</code>${c.lichess ? `<a class="chip" href="https://lichess.org/@/${encodeURIComponent(c.lichess)}" target="_blank" rel="noopener">Lichess: ${esc(c.lichess)}</a>` : ''}</div>
          </div>
          ${miniBoard(c.theme)}
        </div>
        <div class="pf-pc-stats">
          ${[[c.games, 'Games'], [wld(c), 'W / L / D'], [c.pz, 'Puzzle rating'], [c.solved, 'Puzzles solved'], [c.rush, 'Best rush']].map(([v, t]) => `<div><b>${v}</b><span>${t}</span></div>`).join('')}
        </div>
        <div class="pf-pc-act">${act}</div>
      </section>
      <p class="mut small pf-note">${c.ts ? `Stats as of ${fmtDate(c.ts)}. ` : ''}This card came entirely from the link; nothing was looked up or sent anywhere. Friends are remembered in this browser only, and their stats change when they send you a new link.</p>
    </div>`;
    const add = $('#add', el);
    if (add) add.onclick = () => { const had = !!f; upsertFriend(c); toast(had ? `Updated ${esc(friendName(P.friends.find(x => x.code === c.code)))}` : `Added <b>${esc(displayName(c))}</b> to your friends`); draw(); };
  };
  draw();
}

// ---------- the profile page ----------
export function mount(el) {
  ensureProfile();
  let unsubAcct = null;
  const render = () => {
    const l = level(), a = xpFor(l), b = xpFor(l + 1), pct = Math.round((P.xp - a) / (b - a) * 100);
    const g = P.games, wins = g.filter(x => x.out === 'win').length, losses = g.filter(x => x.out === 'loss').length, draws = g.filter(x => x.out === 'draw').length;
    const got = ACH.filter(x => P.ach[x.id]).length;
    const link = shareLink(myCard());
    el.innerHTML = `
    <div class="pf">
      <section class="card pf-acct" id="pf-acct"></section>
      <section class="card pf-hd">
        <a class="pf-mypic" href="#profile" title="Change your picture" id="pf-mypic">${myPic(72) || avatar({ name: P.profile.name || 'You', bg: '#4c9a52' }, 72)}</a>
        <div class="pf-lvl"><span class="ring" style="--p:${pct}"><b>${l}</b></span></div>
        <div class="pf-who">
          <input type="text" id="pf-name" class="pf-name" maxlength="24" value="${esc(P.profile.name)}" placeholder="Choose a display name" aria-label="Display name" autocomplete="off" spellcheck="false">
          <div class="mut small" style="margin:4px 0 10px">${esc(title(l))} · Level ${l} · ${P.xp - a} / ${b - a} XP to level ${l + 1}</div>
          <div class="xpbar"><i style="width:${pct}%"></i></div>
        </div>
        <div class="stats" style="margin:0">
          <div class="stat"><b>${streakNow()}</b><span>Day streak · best ${P.streak.best}</span></div>
          <div class="stat"><b>${got}<span style="font-size:18px;color:var(--dim)">/${ACH.length}</span></b><span>Achievements</span></div>
        </div>
      </section>

      <section class="card pf-share">
        <div class="pf-share-id">
          <div class="pf-k">Profile code</div>
          <div class="row nowrap"><code class="pf-code" id="pf-code">${esc(P.profile.code)}</code><button class="btn sm" id="cp-code">Copy</button></div>
          <label class="pf-k" for="pf-li" style="margin-top:14px">Lichess username <span class="dim">(optional)</span></label>
          <input type="text" id="pf-li" maxlength="30" value="${esc(P.profile.lichess)}" placeholder="Shown on your card" autocomplete="off" spellcheck="false">
        </div>
        <div class="pf-share-link">
          <div class="pf-k">Share your card</div>
          <div class="row nowrap"><input type="text" id="pf-link" readonly value="${esc(link)}" aria-label="Your share link"><button class="btn sm pri" id="cp-link">Copy link</button><a class="btn sm" id="pf-prev" href="${esc(link.slice(link.indexOf('#')))}">Preview</a></div>
          <p class="mut small" style="margin:10px 0 0">The link carries a snapshot of your name, code, level and stats. Nothing is uploaded: whoever opens it sees your card and can add you as a friend. Copy a new link after you’ve played more.</p>
        </div>
      </section>

      <nav class="pf-jump" aria-label="Profile sections">${[['pf-s-friends', 'Friends'], ['pf-s-ach', 'Achievements'], ['pf-s-games', 'Games'], ['pf-s-look', 'Appearance'], ['pf-s-set', 'Settings']].map(([id, t]) => `<button class="btn sm ghost" data-to="${id}">${t}</button>`).join('')}</nav>

      <section class="sec" style="margin-top:20px">
        <div class="tiles pf-stats">
          ${[[g.length, 'Games played'], [`${wins} / ${losses} / ${draws}`, 'Wins / losses / draws'], [Math.round(P.puzzle.rating), 'Puzzle rating'], [P.puzzle.solved, 'Puzzles solved'], [P.puzzle.rushBest, 'Best Puzzle Rush'], [P.reviews, 'Games reviewed']].map(([v, t]) => `<div class="tile"><b style="font-size:28px">${v}</b><span class="mut small">${t}</span></div>`).join('')}
        </div>
      </section>

      <section class="sec" id="pf-s-friends">
        <div class="hd"><h2>Friends</h2><button class="btn sm" id="fr-add">Add from a link</button></div>
        <p class="mut small pf-note" style="margin-top:0">Friends are saved in this browser only. Their stats are a snapshot from the last link they sent you; open a newer link to update them.</p>
        <div class="pf-friends" id="fr"></div>
      </section>

      <section class="sec" id="pf-s-ach">
        <div class="hd"><h2>Achievements</h2></div>
        <div class="ach">${ACH.map(x => `<div class="a ${P.ach[x.id] ? 'got' : ''}"><span class="ico">${esc(x.i)}</span><div><b>${esc(x.n)}</b><span>${esc(x.d)}</span></div></div>`).join('')}</div>
      </section>

      <section class="sec">
        <div class="hd"><h2>Characters beaten</h2><span class="mut">${Object.keys(P.botWins).length} of ${BOTS.length}</span></div>
        <div class="beaten">${BOTS.map(x => `<a href="#play" data-bot="${x.id}" class="${P.botWins[x.id] ? 'got' : ''}" title="${esc(x.name)} · ${x.rating}${P.botWins[x.id] ? ` · beaten ${P.botWins[x.id]}×` : ''}">${avatar(x.av, 56)}</a>`).join('')}</div>
      </section>

      <section class="sec" id="pf-s-games">
        <div class="hd"><h2>Game history</h2><span class="mut">${g.length} ${g.length === 1 ? 'game' : 'games'}</span></div>
        <div class="glist pf-hist" id="hist"></div>
      </section>

      <section class="sec" id="pf-s-look">
        <div class="hd"><h2>Appearance</h2></div>
        <div class="card">
          <div class="opt" style="margin-top:0" id="pf-pics"><span>Picture</span>
            <div class="pf-pics">
              <button class="pf-pic ${!P.profile.pic ? 'on' : ''}" data-pic="" title="Just your initial">${avatar({ name: P.profile.name || 'You', bg: '#4c9a52' }, 44)}</button>
              ${BOTS.filter(x => ART.has(x.id)).map(x => `<button class="pf-pic ${P.profile.pic?.t === 'char' && P.profile.pic.id === x.id ? 'on' : ''}" data-pic="${x.id}" title="${esc(x.name)}">${avatar(x.av, 44, 'happy')}</button>`).join('')}
              ${P.profile.pic?.t === 'img' ? `<button class="pf-pic on" data-pic="@photo" title="Your photo">${myPic(44)}</button>` : ''}
              <label class="btn sm pf-up">Upload a photo<input type="file" id="pf-up" accept="image/png,image/jpeg,image/webp,image/gif" hidden></label>
            </div>
            <p class="dim small" style="margin:6px 0 0">A photo stays on this device. A character portrait also shows on the player card you share.</p>
          </div>
          <div class="opt"><span>Board theme</span>
            <div class="pf-themes">${THEMES.map(t => `<button class="pf-th ${settings.theme === t ? 'on' : ''}" data-t="${t}" aria-pressed="${settings.theme === t}">${miniBoard(t)}<span>${cap(t)}</span></button>`).join('')}</div>
          </div>
          <div class="opt" style="margin-bottom:0"><span>Accent colour</span>
            <div class="pf-accs">${ACCENTS.map(x => `<button class="pf-acc ${(settings.accent || 'orange') === x.id ? 'on' : ''}" data-a="${x.id}" aria-pressed="${(settings.accent || 'orange') === x.id}" style="--sw:${x.hex}"><i></i>${x.name}</button>`).join('')}</div>
          </div>
        </div>
      </section>

      <section class="sec" id="pf-s-set">
        <div class="hd"><h2>Settings</h2></div>
        <div class="grid2">
          <div class="card">
            <h3>Board and moves</h3>
            ${[['coords', 'Board coordinates'], ['dots', 'Show legal moves'], ['autoQueen', 'Always promote to a queen'], ['evalBar', 'Evaluation bar in analysis']].map(([k, t]) => `<label class="toggle"><span>${t}</span><input type="checkbox" data-k="${k}" ${settings[k] ? 'checked' : ''}></label>`).join('')}
            <div class="opt" style="margin-bottom:0"><span>Piece speed</span><div class="seg" id="s-anim">${[[0, 'Instant'], [100, 'Fast'], [160, 'Normal'], [260, 'Slow']].map(([v, t]) => `<button data-v="${v}" class="${settings.anim === v ? 'on' : ''}">${t}</button>`).join('')}</div></div>
          </div>
          <div class="card">
            <h3>Sound</h3>
            <div id="pf-snd"><label class="toggle"><span>Sound</span><input type="checkbox" data-k="sound" ${settings.sound ? 'checked' : ''}></label></div>
          </div>
        </div>
        <div class="card" style="margin-top:16px">
          <div class="row" style="justify-content:space-between">
            <div><b>Your data</b><div class="mut small">Saved in this browser, and to your account when you’re signed in.</div></div>
            <div class="row"><button class="btn sm" id="exp">Copy backup</button><button class="btn sm" id="imp">Restore backup</button><button class="btn sm" id="reset" style="color:var(--bad)">Reset progress</button></div>
          </div>
        </div>
      </section>
    </div>`;

    gameRows($('#hist', el), P.games);
    friends();
    import('./player.js').then(m => { unsubAcct?.(); if ($('#pf-acct', el)) unsubAcct = m.mountAccountCard($('#pf-acct', el)); }).catch(() => { $('#pf-acct', el)?.remove(); });
    const snd = $('#pf-snd', el);
    import('./sound-settings.js').then(m => { if (!snd.isConnected || typeof m.mountSoundSettings !== 'function') return; snd.innerHTML = ''; m.mountSoundSettings(snd); }).catch(() => { });

    // identity
    const nameIn = $('#pf-name', el), liIn = $('#pf-li', el), linkIn = $('#pf-link', el), prev = $('#pf-prev', el);
    const relink = () => { const u = shareLink(myCard()); linkIn.value = u; prev.setAttribute('href', u.slice(u.indexOf('#'))); };
    let t = 0;
    nameIn.oninput = () => { P.profile.name = cleanName(nameIn.value); relink(); clearTimeout(t); t = setTimeout(save, 400); };
    nameIn.onchange = () => { P.profile.name = cleanName(nameIn.value); nameIn.value = P.profile.name; save(); relink(); };
    nameIn.onkeydown = e => { if (e.key === 'Enter') nameIn.blur(); };
    liIn.onchange = () => {
      const v = liIn.value.trim().replace(/^@/, '');
      if (v && !LICHESS_RE.test(v)) { toast('That isn’t a valid Lichess username'); liIn.value = P.profile.lichess; return; }
      P.profile.lichess = v; liIn.value = v; save(); relink();
    };
    $('#cp-code', el).onclick = () => copyText(P.profile.code);
    $('#cp-link', el).onclick = () => { relink(); linkIn.select(); copyText(linkIn.value); };
    linkIn.onfocus = () => linkIn.select();
    $$('.pf-jump button', el).forEach(x => x.onclick = () => document.getElementById(x.dataset.to)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));

    // friends
    $('#fr-add', el).onclick = () => modal(`<h2>Add a friend</h2><p class="mut small">Paste the Kingside link they sent you.</p><input type="text" id="fl" placeholder="…/#u/…" autocomplete="off" spellcheck="false"><p class="small" id="fe" style="color:var(--bad);min-height:1.4em;margin:8px 0 4px"></p><div class="row"><button class="btn pri" id="go">Open card</button><button class="btn ghost" id="no">Cancel</button></div>`, (d, close) => {
      const inp = $('#fl', d); inp.focus();
      $('#no', d).onclick = close;
      const go = () => {
        const c = decodeCard(inp.value);
        if (!c) { $('#fe', d).textContent = 'That doesn’t look like a complete Kingside profile link.'; return; }
        close(); location.hash = 'u/' + encodeCard(c);
      };
      $('#go', d).onclick = go; inp.onkeydown = e => { if (e.key === 'Enter') go(); };
    });

    // achievements, characters
    $$('[data-bot]', el).forEach(x => x.onclick = () => { const p = store.get('playPrefs', {}); p.bot = x.dataset.bot; store.set('playPrefs', p); });

    // picture: a portrait, or a photo squared and shrunk to a 128px JPEG through a canvas (nothing else survives that)
    const setPic = pic => { P.profile.pic = pic; save(); relink(); render(); $('#pf-pics', el)?.scrollIntoView({ block: 'nearest' }); };
    $$('.pf-pic', el).forEach(x => x.onclick = () => { const v = x.dataset.pic; if (v !== '@photo') setPic(v ? { t: 'char', id: v } : null); });
    $('#pf-mypic', el).onclick = e => { e.preventDefault(); $('#pf-pics', el)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
    $('#pf-up', el).onchange = async e => {
      const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
      if (!/^image\/(png|jpeg|webp|gif)$/.test(f.type) || f.size > 8e6) { toast('Pick a PNG, JPEG, WebP or GIF under 8 MB'); return; }
      try {
        const bmp = await createImageBitmap(f), s = Math.min(bmp.width, bmp.height), cv = document.createElement('canvas');
        cv.width = cv.height = 128;
        cv.getContext('2d').drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, 128, 128);
        setPic({ t: 'img', src: cv.toDataURL('image/jpeg', 0.85) }); toast('Picture updated');
      } catch { toast('That image couldn’t be read'); }
    };
    // appearance: update in place so nothing on the page moves
    $$('.pf-th', el).forEach(x => x.onclick = () => {
      settings.theme = x.dataset.t; saveSettings(); relink();
      $$('.pf-th', el).forEach(y => { const on = y === x; y.classList.toggle('on', on); y.setAttribute('aria-pressed', on); });
    });
    $$('.pf-acc', el).forEach(x => x.onclick = () => {
      settings.accent = x.dataset.a; saveSettings(); applyAccent(settings.accent); relink();
      $$('.pf-acc', el).forEach(y => { const on = y === x; y.classList.toggle('on', on); y.setAttribute('aria-pressed', on); });
    });

    // settings
    $$('#s-anim button', el).forEach(x => x.onclick = () => { settings.anim = +x.dataset.v; saveSettings(); $$('#s-anim button', el).forEach(y => y.classList.toggle('on', y === x)); });
    $$('.toggle input[data-k]', el).forEach(x => x.onchange = () => { settings[x.dataset.k] = x.checked; saveSettings(); });

    // data
    $('#exp', el).onclick = () => copyText(JSON.stringify({ kingside: 1, progress: P, settings }, null, 0));
    $('#imp', el).onclick = () => modal(`<h2>Restore a backup</h2><p class="mut small">Paste the text from “Copy backup”. This replaces your current progress.</p><textarea id="bk" placeholder='{"kingside":1,...}'></textarea><div class="row" style="margin-top:12px"><button class="btn pri" id="go">Restore</button><button class="btn ghost" id="no">Cancel</button></div>`, (d, close) => {
      $('#no', d).onclick = close;
      $('#go', d).onclick = () => {
        try {
          const j = JSON.parse($('#bk', d).value);
          if (!j.progress || !Array.isArray(j.progress.games)) throw new Error('not a Kingside backup');
          const keep = { profile: P.profile, friends: P.friends };
          for (const k of Object.keys(P)) delete P[k];
          Object.assign(P, j.progress);
          if (!j.progress.profile) P.profile = keep.profile;
          if (!j.progress.friends) P.friends = keep.friends;
          ensureProfile(); save();
          if (j.settings) { Object.assign(settings, j.settings); saveSettings(); applyAccent(settings.accent); }
          close(); toast('Backup restored'); render();
        } catch (e) { toast('That doesn’t look like a Kingside backup'); }
      };
    });
    $('#reset', el).onclick = () => modal(`<h2>Reset all progress?</h2><p class="mut">This deletes your level, XP, achievements, game history and puzzle rating from this browser. Your name, profile code and friends are kept. It can’t be undone unless you copied a backup first.</p><div class="row"><button class="btn pri" id="y" style="background:var(--bad)">Delete progress</button><button class="btn ghost" id="n">Keep it</button></div>`, (d, close) => {
      $('#n', d).onclick = close;
      $('#y', d).onclick = () => { store.set('progress', { profile: P.profile, friends: P.friends }); store.del('game'); location.hash = 'home'; location.reload(); };
    });
  };

  // friend list (re-drawn on its own so the rest of the page stays put)
  const friends = () => {
    const box = $('#fr', el); if (!box) return;
    if (!P.friends.length) { box.innerHTML = `<div class="pf-empty mut small">No friends yet. When someone sends you their Kingside link, open it and press <b style="color:var(--ink)">Add to friends</b>. To be added by others, copy your own link above and send it to them.</div>`; return; }
    box.innerHTML = P.friends.map((f, i) => {
      const c = f.card || {};
      return `<div class="pf-fr" style="${accentStyle(c.accent)}">
        <span class="pf-fr-lvl" title="Level ${c.lvl}">${c.lvl}</span>
        <div class="pf-fr-main">
          <div class="pf-fr-name"><b>${esc(friendName(f))}</b>${f.alias && c.name && f.alias !== c.name ? ` <span class="dim small">(${esc(c.name)})</span>` : ''}</div>
          <div class="mut small pf-fr-line">${esc(title(c.lvl || 1))} · ${c.games} games · ${wld(c)} · Puzzles ${c.pz}${c.lichess ? ` · <a href="https://lichess.org/@/${encodeURIComponent(c.lichess)}" target="_blank" rel="noopener">${esc(c.lichess)} on Lichess</a>` : ''}</div>
          <div class="dim small pf-fr-line"><code>${esc(f.code)}</code> · added ${fmtDate(f.added)}${c.ts ? ` · stats from ${fmtDate(c.ts)}` : ''}</div>
        </div>
        <div class="pf-fr-act"><a class="btn sm" href="#u/${encodeCard(c)}">Card</a><button class="btn sm" data-rn="${i}">Rename</button><button class="btn sm ghost" data-rm="${i}">Remove</button></div>
      </div>`;
    }).join('');
    $$('[data-rn]', box).forEach(x => x.onclick = () => {
      const f = P.friends[+x.dataset.rn];
      modal(`<h2>Rename friend</h2><p class="mut small">Only you see this name. Their own name is <b style="color:var(--ink)">${esc(displayName(f.card))}</b>. Leave it empty to use theirs.</p><input type="text" id="an" maxlength="24" value="${esc(f.alias)}" placeholder="${esc(displayName(f.card))}" autocomplete="off"><div class="row" style="margin-top:12px"><button class="btn pri" id="ok">Save</button><button class="btn ghost" id="no">Cancel</button></div>`, (d, close) => {
        const inp = $('#an', d); inp.focus(); inp.select();
        const ok = () => { f.alias = cleanName(inp.value); save(); close(); friends(); };
        $('#ok', d).onclick = ok; $('#no', d).onclick = close; inp.onkeydown = e => { if (e.key === 'Enter') ok(); };
      });
    });
    $$('[data-rm]', box).forEach(x => x.onclick = () => {
      const f = P.friends[+x.dataset.rm];
      modal(`<h2>Remove ${esc(friendName(f))}?</h2><p class="mut">They’ll be taken off your friends list in this browser. You can add them again from any link they send you.</p><div class="row"><button class="btn pri" id="y" style="background:var(--bad)">Remove</button><button class="btn ghost" id="n">Keep</button></div>`, (d, close) => {
        $('#n', d).onclick = close;
        $('#y', d).onclick = () => { P.friends = P.friends.filter(y => y !== f); save(); close(); friends(); };
      });
    });
  };
  render();
  return () => unsubAcct?.();
}
