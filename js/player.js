// Public player profiles (#player/<name>), finding players, and the account card on your own profile.
import { $, $$, esc, avatar, toast, modal, fmtDate } from './util.js';
import { BOTS } from './bots.js';
import { acct, api, onAccount, signInDialog, signOut, uploadPicture, saveProfile, userPic } from './account.js';

// ISO 3166 country codes; names come from the browser in the reader's language
const CC = 'AD AE AF AG AI AL AM AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IM IN IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW'.split(' ');
let regionNames; try { regionNames = new Intl.DisplayNames(undefined, { type: 'region' }); } catch { }
const countryName = c => { try { return regionNames?.of(c) || c; } catch { return c; } };
// flag pictures from Lichess (emoji flags don't draw on Windows)
const flag = c => /^[A-Z]{2}$/.test(c) ? `<img class="pl-flag" src="https://lichess1.org/assets/flags/${c}.webp" alt="" referrerpolicy="no-referrer" loading="lazy">` : '';
const pic = (u, size) => userPic(u, size, avatar);
function ago(ts) {
  const s = (Date.now() - ts) / 1000;
  if (s < 3600 * 2) return 'recently'; if (s < 86400) return `${Math.round(s / 3600)} hours ago`;
  if (s < 86400 * 2) return 'yesterday'; if (s < 86400 * 30) return `${Math.round(s / 86400)} days ago`;
  return fmtDate(ts);
}
const monthYear = ts => new Date(ts).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

// ---------- #player/<name> ----------
export async function mount(el, arg) {
  const name = decodeURIComponent(arg || '').trim();
  if (!name) return finder(el);
  el.innerHTML = '<div class="pf-cardpage"><p class="mut">Loading…</p></div>';
  let u;
  try { u = (await api('u/' + encodeURIComponent(name))).user; }
  catch (e) {
    el.innerHTML = `<div class="pf-cardpage"><div class="note err"><b>${e.status === 404 ? 'No player by that name.' : esc(e.message)}</b></div><div class="row" style="margin-top:16px"><a class="btn" href="#player">Find a player</a></div></div>`;
    return;
  }
  const s = u.stats || {}, mine = acct.user && acct.user.name.toLowerCase() === u.name.toLowerCase();
  const fav = BOTS.find(b => b.id === u.fav), beaten = new Set(s.beaten || []);
  const res = g => g.out === 'win' ? ['win', 'W'] : g.out === 'loss' ? ['loss', 'L'] : ['draw', '½'];
  el.innerHTML = `
  <div class="pl">
    <section class="card pl-hd">
      <div class="pl-pic">${pic(u, 112)}</div>
      <div class="pl-who">
        <h1>${esc(u.name)} ${u.country ? `<span title="${esc(countryName(u.country))}">${flag(u.country)}</span>` : ''}</h1>
        <div class="mut small">Level ${s.lvl || 1}${u.country ? ` · ${esc(countryName(u.country))}` : ''} · Joined ${monthYear(u.joined)} · Active ${ago(u.seen)}</div>
        ${u.bio ? `<p class="pl-bio">${esc(u.bio)}</p>` : mine ? '<p class="dim small">No bio yet.</p>' : ''}
        <div class="row pl-links">
          ${u.lichess ? `<a class="btn sm" href="https://lichess.org/@/${encodeURIComponent(u.lichess)}" target="_blank" rel="noopener noreferrer nofollow">Lichess · ${esc(u.lichess)}</a>` : ''}
          ${u.chesscom ? `<a class="btn sm" href="https://www.chess.com/member/${encodeURIComponent(u.chesscom)}" target="_blank" rel="noopener noreferrer nofollow">Chess.com · ${esc(u.chesscom)}</a>` : ''}
          ${mine ? '<a class="btn sm" href="#profile">Edit profile</a>' : '<button class="btn sm pri" id="pl-play">Play a game</button>'}
          <button class="btn sm ghost" id="pl-share">Share</button>
        </div>
      </div>
      ${fav ? `<a class="pl-fav" href="#play" data-bot="${fav.id}" title="Favourite character"><span class="k">Favourite character</span>${avatar(fav.av, 64, 'smug')}<b>${esc(fav.name)}</b><span class="mut small">${fav.rating}</span></a>` : ''}
    </section>

    <section class="sec">
      <div class="tiles pf-stats">
        ${[[s.games || 0, 'Games played'], [`${s.w || 0} / ${s.l || 0} / ${s.d || 0}`, 'Wins / losses / draws'], [s.pz || 1000, 'Puzzle rating'], [s.solved || 0, 'Puzzles solved'], [s.rush || 0, 'Best Puzzle Rush'], [s.streak || 0, 'Best day streak']].map(([v, t]) => `<div class="tile"><b style="font-size:28px">${esc(v)}</b><span class="mut small">${t}</span></div>`).join('')}
      </div>
    </section>

    <section class="sec">
      <div class="hd"><h2>Characters beaten</h2><span class="mut">${BOTS.filter(b => beaten.has(b.id)).length} of ${BOTS.length}</span></div>
      <div class="beaten">${BOTS.map(x => `<span class="${beaten.has(x.id) ? 'got' : ''}" title="${esc(x.name)} · ${x.rating}">${avatar(x.av, 56)}</span>`).join('')}</div>
    </section>

    <section class="sec">
      <div class="hd"><h2>Recent games</h2></div>
      ${(s.recent || []).length ? `<div class="glist">${s.recent.map(g => `<div class="gitem"><span class="res ${res(g)[0]}">${res(g)[1]}</span><span style="flex:1;min-width:0"><b>${esc(g.white)} vs ${esc(g.black)}</b><span class="mut small" style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(g.opening || (g.mode === 'online' ? 'Lichess' : g.mode === 'friend' ? 'Friend game' : ''))}${g.moves ? ` · ${Math.ceil(g.moves / 2)} moves` : ''}${g.ts > 1e12 ? ` · ${fmtDate(g.ts)}` : ''}</span></span></div>`).join('')}</div>` : '<p class="mut small">No games yet.</p>'}
    </section>
  </div>`;
  $$('[data-bot]', el).forEach(a => a.addEventListener('click', () => { const p = JSON.parse(localStorage.getItem('kingside:v1:playPrefs') || '{}'); p.bot = a.dataset.bot; localStorage.setItem('kingside:v1:playPrefs', JSON.stringify(p)); }));
  $('#pl-share', el).onclick = async () => {
    const link = `${location.origin}${location.pathname}#player/${encodeURIComponent(u.name)}`;
    if (navigator.share) { try { await navigator.share({ title: `${u.name} on Kingside`, url: link }); return; } catch { } }
    try { await navigator.clipboard.writeText(link); toast('Profile link copied'); } catch { toast(esc(link)); }
  };
  const play = $('#pl-play', el);
  if (play) play.onclick = async () => (await import('./friend.js')).newGameDialog(`Play ${u.name}`);
}

/** #player with no name: look someone up */
function finder(el) {
  el.innerHTML = `
  <div class="pf-cardpage"><section class="card" style="max-width:520px;margin:0 auto">
    <h2 style="margin-top:0">Find a player</h2>
    <input type="search" id="q" placeholder="Username" autocomplete="off" spellcheck="false" maxlength="20" aria-label="Username">
    <div class="glist" id="res" style="margin-top:12px"></div>
  </section></div>`;
  const q = $('#q', el), res = $('#res', el); let t = 0, n = 0;
  q.oninput = () => {
    clearTimeout(t); const v = q.value.trim(), my = ++n;
    if (v.length < 2) { res.innerHTML = ''; return; }
    t = setTimeout(async () => {
      try {
        const j = await api('search?q=' + encodeURIComponent(v)); if (my !== n) return;
        res.innerHTML = j.users.length ? j.users.map(x => `<a class="gitem" href="#player/${encodeURIComponent(x)}"><b>${esc(x)}</b></a>`).join('') : '<p class="mut small">Nobody by that name yet.</p>';
      } catch (e) { res.innerHTML = `<p class="mut small">${esc(e.message)}</p>`; }
    }, 250);
  };
  q.onkeydown = e => { if (e.key === 'Enter' && q.value.trim()) location.hash = 'player/' + encodeURIComponent(q.value.trim()); };
  q.focus();
}

// ---------- the account card on your own profile page ----------
export function mountAccountCard(box) {
  const render = () => {
    if (!box.isConnected) return;
    if (!acct.ready) { box.innerHTML = '<p class="mut small" style="margin:0">Checking your account…</p>'; return; }
    const u = acct.user;
    if (!u) {
      box.innerHTML = `
        <div class="pa-out">
          <div><h3 style="margin:0 0 4px">Save your progress everywhere</h3><p class="mut small" style="margin:0">Make an account to keep your level, games and unlocks on every device, and get a public profile with a bio and picture.</p></div>
          <div class="row"><button class="btn pri" id="pa-up">Create account</button><button class="btn" id="pa-in">Sign in</button></div>
        </div>`;
      $('#pa-up', box).onclick = () => signInDialog({ mode: 'up' });
      $('#pa-in', box).onclick = () => signInDialog();
      return;
    }
    const has = p => acct.linked.includes(p);
    box.innerHTML = `
      <div class="pa-hd">
        <div class="pa-pic">${pic(u, 72)}</div>
        <div style="flex:1;min-width:0"><div class="mut small">Signed in as</div><h3 style="margin:0">${esc(u.name)}</h3><div class="small"><a href="#player/${encodeURIComponent(u.name)}">View your public profile</a></div></div>
        <button class="btn sm ghost" id="pa-out">Sign out</button>
      </div>
      <form id="pa-f" class="pa-f" novalidate>
        <div class="pa-row"><span class="pf-k">Picture</span>
          <div class="row">
            <label class="btn sm">Upload a photo<input type="file" id="pa-up" accept="image/*" hidden></label>
            <select id="pa-char" aria-label="Use a character portrait"><option value="">Use a character…</option>${BOTS.filter(b => b.id !== 'engine').map(b => `<option value="${b.id}"${u.pic?.t === 'char' && u.pic.id === b.id ? ' selected' : ''}>${esc(b.name)}</option>`).join('')}</select>
            ${u.pic ? '<button type="button" class="btn sm ghost" id="pa-nopic">Remove</button>' : ''}
          </div>
          <span class="dim small">Photos are cropped square and shrunk to 256 pixels before they’re uploaded.</span>
        </div>
        <label class="pa-row"><span class="pf-k">Bio</span><textarea id="pa-bio" maxlength="400" rows="3" placeholder="A line or two about you and your chess">${esc(u.bio)}</textarea><span class="dim small" id="pa-bion">${u.bio.length} / 400</span></label>
        <div class="pa-grid">
          <label class="pa-row"><span class="pf-k">Country</span><select id="pa-cc"><option value="">Not shown</option>${CC.map(c => [c, countryName(c)]).sort((a, b) => a[1].localeCompare(b[1])).map(([c, n]) => `<option value="${c}"${u.country === c ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
          <label class="pa-row"><span class="pf-k">Favourite character</span><select id="pa-fav"><option value="">None</option>${BOTS.filter(b => b.id !== 'engine').map(b => `<option value="${b.id}"${u.fav === b.id ? ' selected' : ''}>${esc(b.name)} · ${b.rating}</option>`).join('')}</select></label>
          <label class="pa-row"><span class="pf-k">Lichess username</span><input id="pa-li" maxlength="30" value="${esc(u.lichess)}" autocomplete="off" spellcheck="false"></label>
          <label class="pa-row"><span class="pf-k">Chess.com username</span><input id="pa-cc2" maxlength="30" value="${esc(u.chesscom)}" autocomplete="off" spellcheck="false"></label>
        </div>
        <div class="row"><button class="btn pri" type="submit">Save profile</button><span class="mut small" id="pa-msg"></span></div>
      </form>
      <details class="pa-sec"><summary>Sign-in and security</summary>
        <div class="pa-methods">
          <div class="pa-m"><b>Password</b><span class="mut small">${acct.hasPassword ? 'Set' : 'Not set'}</span><button class="btn sm" id="pa-pw">${acct.hasPassword ? 'Change' : 'Set a password'}</button></div>
          ${acct.providers.google ? `<div class="pa-m"><b>Google</b><span class="mut small">${has('google') ? 'Linked' : 'Not linked'}</span>${has('google') ? '<button class="btn sm ghost" data-unlink="google">Unlink</button>' : '<a class="btn sm" href="api/auth/google?mode=link">Link</a>'}</div>` : ''}
          <div class="pa-m"><b>Lichess</b><span class="mut small">${has('lichess') ? 'Linked' : 'Not linked'}</span>${has('lichess') ? '<button class="btn sm ghost" data-unlink="lichess">Unlink</button>' : '<a class="btn sm" href="api/auth/lichess?mode=link">Link</a>'}</div>
        </div>
        <p class="dim small">Your progress syncs to this account automatically. Signing out keeps a copy on this device.</p>
        <button class="btn sm" id="pa-del" style="color:var(--bad)">Delete account</button>
      </details>`;

    const f = $('#pa-f', box), msg = $('#pa-msg', box), bio = $('#pa-bio', box);
    bio.oninput = () => { $('#pa-bion', box).textContent = `${bio.value.length} / 400`; };
    f.onsubmit = async e => {
      e.preventDefault(); msg.textContent = 'Saving…';
      const li = $('#pa-li', box).value.trim().replace(/^@/, ''), cc = $('#pa-cc2', box).value.trim().replace(/^@/, '');
      const ok = v => !v || /^[A-Za-z0-9][A-Za-z0-9_-]{1,29}$/.test(v);
      if (!ok(li) || !ok(cc)) { msg.textContent = 'That username doesn’t look right.'; return; }
      try { await saveProfile({ bio: bio.value, country: $('#pa-cc', box).value, fav: $('#pa-fav', box).value, lichess: li, chesscom: cc }); toast('Profile saved'); }
      catch (er) { msg.textContent = er.message; }
    };
    $('#pa-out', box).onclick = () => signOut();
    $('#pa-up', box).onchange = async e => {
      const file = e.target.files?.[0]; e.target.value = ''; if (!file) return;
      msg.textContent = 'Uploading…';
      try { await uploadPicture(file); toast('Picture updated'); render(); } catch (er) { msg.textContent = ''; toast(esc(er.message)); }
    };
    $('#pa-char', box).onchange = async e => { if (!e.target.value) return; try { await saveProfile({ pic: 'char:' + e.target.value }); render(); } catch (er) { toast(esc(er.message)); } };
    const np = $('#pa-nopic', box); if (np) np.onclick = async () => { try { await saveProfile({ pic: 'none' }); render(); } catch (er) { toast(esc(er.message)); } };
    $$('[data-unlink]', box).forEach(b => b.onclick = async () => {
      try { await api('unlink', { method: 'POST', body: { provider: b.dataset.unlink } }); acct.linked = acct.linked.filter(x => x !== b.dataset.unlink); render(); }
      catch (er) { toast(esc(er.message)); }
    });
    $('#pa-pw', box).onclick = () => modal(`<h2>${acct.hasPassword ? 'Change your password' : 'Set a password'}</h2>
      <form id="pw" class="af" novalidate>
        <input name="username" autocomplete="username" value="${esc(u.name)}" hidden>
        ${acct.hasPassword ? '<label><span>Current password</span><input name="old" type="password" autocomplete="current-password" maxlength="128"></label>' : ''}
        <label><span>New password</span><input name="pw" type="password" autocomplete="new-password" maxlength="128"></label>
        <p class="dim small" style="margin:0">8 characters or more. Other devices get signed out.</p>
        <div class="af-err note err" hidden></div>
        <div class="row"><button class="btn pri" type="submit">Save</button><button class="btn ghost" type="button" id="no">Cancel</button></div>
      </form>`, (d, close) => {
      $('#no', d).onclick = close;
      const pf = $('#pw', d);
      pf.onsubmit = async e => {
        e.preventDefault();
        try { await api('password', { method: 'POST', body: { old: pf.old?.value || '', password: pf.pw.value } }); acct.hasPassword = true; close(); toast('Password saved'); render(); }
        catch (er) { const x = $('.af-err', d); x.hidden = false; x.textContent = er.message; }
      };
    });
    $('#pa-del', box).onclick = () => modal(`<h2>Delete your account?</h2>
      <p class="mut small">This removes your account, public profile, picture and cloud save for good. The copy of your progress in this browser stays.</p>
      <form id="dl" class="af" novalidate>
        ${acct.hasPassword ? '<label><span>Password</span><input name="pw" type="password" autocomplete="current-password" maxlength="128"></label>' : `<label><span>Type your username, ${esc(u.name)}, to confirm</span><input name="pw" autocomplete="off" maxlength="20"></label>`}
        <div class="af-err note err" hidden></div>
        <div class="row"><button class="btn pri" type="submit" style="background:var(--bad)">Delete for good</button><button class="btn ghost" type="button" id="no">Cancel</button></div>
      </form>`, (d, close) => {
      $('#no', d).onclick = close;
      const df = $('#dl', d);
      df.onsubmit = async e => {
        e.preventDefault();
        try {
          await api('delete', { method: 'POST', body: acct.hasPassword ? { password: df.pw.value } : { confirm: df.pw.value } });
          localStorage.removeItem('kingside:v1:syncMeta'); close(); acct.user = null; toast('Account deleted'); location.reload();
        } catch (er) { const x = $('.af-err', d); x.hidden = false; x.textContent = er.message; }
      };
    });
  };
  render();
  return onAccount(render);
}
