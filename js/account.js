// Accounts: sign in (password, Google or Lichess), cloud save across devices, profile editing.
// Talks to the API Worker at api/ (same site). The session is an HttpOnly cookie this code never sees.
import { $, $$, esc, store, toast, modal, settings, saveSettings, settingsHooks } from './util.js';
import { P, save, saveHooks } from './progress.js';
import { app } from './app.js';

export const acct = { user: null, linked: [], hasPassword: false, providers: { google: false, lichess: true }, ready: false };
const listeners = new Set();
export const onAccount = fn => { listeners.add(fn); return () => listeners.delete(fn); };
const changed = () => { for (const fn of listeners) try { fn(acct); } catch { } renderTop(); };

export async function api(path, { method = 'GET', body, raw, type } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (raw) headers['Content-Type'] = type;
  let r;
  try { r = await fetch('api/' + path, { method, headers, body: raw || (body !== undefined ? JSON.stringify(body) : undefined), credentials: 'same-origin', cache: 'no-store' }); }
  catch { throw Object.assign(new Error('Can’t reach the server. Check your connection.'), { status: 0 }); }
  let j = null; try { j = await r.json(); } catch { }
  if (!r.ok) throw Object.assign(new Error(j?.error && j.error !== 'conflict' ? j.error : `Server error ${r.status}`), { status: r.status, data: j });
  return j || {};
}

// ---------- boot ----------
export async function initAccount() {
  try { acct.providers = await api('auth/providers'); } catch { }
  await refreshMe();
  acct.ready = true; changed();
  if (acct.user) await syncNow();
}
async function refreshMe() {
  try {
    const j = await api('me');
    acct.user = j.user; acct.linked = j.linked || []; acct.hasPassword = !!j.hasPassword; acct.remote = j.save;
  } catch { acct.user = null; }
}

// ---------- cloud save ----------
// The device remembers which account its data belongs to and the last server version it saw.
const meta = () => store.get('syncMeta', { owner: null, version: 0 });
const setMeta = m => store.set('syncMeta', m);
let pushTimer = null, pushing = false, again = false;

function snapshot() { return { progress: P, settings: { ...settings } }; }
function apply(data, { settingsToo } = {}) {
  const prog = data?.progress && typeof data.progress === 'object' ? data.progress : null;
  if (prog) { for (const k of Object.keys(P)) if (!(k in prog)) delete P[k]; Object.assign(P, prog); store.set('progress', P); }
  if (settingsToo && data?.settings && typeof data.settings === 'object') { Object.assign(settings, data.settings); saveSettings(true); }
}

export async function syncNow() {
  if (!acct.user) return;
  const m = meta(), me = acct.user.name.toLowerCase();
  let remote;
  try { remote = await api('save'); } catch (e) { if (e.status === 401) { acct.user = null; changed(); } return; }
  if (m.owner && m.owner !== me) {
    // this device's data belongs to someone else: take this account's save as it is
    store.set('progress', remote.data?.progress || {}); if (remote.data?.settings) store.set('settings', remote.data.settings);
    setMeta({ owner: me, version: remote.version || 0 });
    location.reload(); return;
  }
  const first = m.owner !== me;
  if (remote.data && (first || remote.version !== m.version)) {
    apply({ progress: mergeProgress(remote.data.progress || {}, P), settings: remote.data.settings }, { settingsToo: first });
  }
  setMeta({ owner: me, version: remote.version || 0 });
  if (!remote.data || first || remote.version !== m.version) await push();
  rerender();
}
function schedulePush() {
  if (!acct.user) return;
  clearTimeout(pushTimer); pushTimer = setTimeout(push, 2500);
}
async function push() {
  if (!acct.user) return;
  if (pushing) { again = true; return; }
  pushing = true; clearTimeout(pushTimer);
  try {
    for (let tries = 0; tries < 3; tries++) {
      const m = meta();
      try {
        const r = await api('save', { method: 'PUT', body: { data: snapshot(), version: m.version } });
        setMeta({ owner: acct.user.name.toLowerCase(), version: r.version }); break;
      } catch (e) {
        if (e.status === 409 && e.data) { // another device saved first: fold its data in and try again
          apply({ progress: mergeProgress(e.data.data?.progress || {}, P) });
          setMeta({ owner: acct.user.name.toLowerCase(), version: e.data.version || 0 });
          continue;
        }
        if (e.status === 401) { acct.user = null; changed(); }
        break;
      }
    }
  } finally { pushing = false; if (again) { again = false; schedulePush(); } }
}
saveHooks.push(schedulePush);
settingsHooks.push(schedulePush);
addEventListener('pagehide', () => { if (pushTimer && acct.user) { clearTimeout(pushTimer); push(); } });

/** combine two saves without losing anything either side earned */
export function mergeProgress(a, b) {
  a = a || {}; b = b || {};
  const out = { ...a, ...b };
  const max = (x, y) => Math.max(+x || 0, +y || 0);
  out.xp = max(a.xp, b.xp);
  out.reviews = max(a.reviews, b.reviews);
  const sa = a.streak || {}, sb = b.streak || {};
  out.streak = { ...(String(sa.last || '') > String(sb.last || '') ? sa : sb), best: max(sa.best, sb.best) };
  out.ach = { ...(a.ach || {}) };
  for (const [k, v] of Object.entries(b.ach || {})) out.ach[k] = out.ach[k] ? Math.min(out.ach[k], v) : v;
  out.botWins = { ...(a.botWins || {}) };
  for (const [k, v] of Object.entries(b.botWins || {})) out.botWins[k] = max(out.botWins[k], v);
  const games = new Map();
  for (const g of [...(a.games || []), ...(b.games || [])]) {
    if (!g || !g.id) continue;
    const had = games.get(g.id);
    games.set(g.id, had ? (JSON.stringify(g).length >= JSON.stringify(had).length ? g : had) : g); // the reviewed copy carries more
  }
  out.games = [...games.values()].sort((x, y) => (y.ts || 0) - (x.ts || 0)).slice(0, 200);
  const pa = a.puzzle || {}, pb = b.puzzle || {};
  out.puzzle = { ...((pa.nb || 0) > (pb.nb || 0) ? pa : pb) };
  const union = (x, y, cap) => [...new Set([...(x || []), ...(y || [])])].slice(-cap);
  out.puzzle.seen = union(pa.seen, pb.seen, 5000);
  out.puzzle.won = union(pa.won, pb.won, 5000);
  for (const k of ['solved', 'bestStreak', 'rushBest']) out.puzzle[k] = max(pa[k], pb[k]);
  const mis = new Map(); for (const x of [...(a.mistakes || []), ...(b.mistakes || [])]) mis.set(JSON.stringify(x), x);
  out.mistakes = [...mis.values()].slice(-300);
  const fr = new Map(); for (const f of [...(a.friends || []), ...(b.friends || [])]) if (f?.code) fr.set(f.code, { ...(fr.get(f.code) || {}), ...f });
  out.friends = [...fr.values()];
  out.profile = { ...(a.profile || {}), ...(b.profile || {}) };
  return out;
}
function rerender() { if (/^#?(profile|home|player)/.test(location.hash || '#home')) app.route(); }

// ---------- sign in / out ----------
const ERRS = {
  cancelled: 'Sign-in was cancelled.', expired: 'That sign-in took too long or was opened in another browser. Try again.',
  failed: 'The sign-in didn’t go through. Try again.', taken: 'That account is already linked to a different Kingside player.',
  unavailable: 'That sign-in option isn’t set up yet.', busy: 'Too many sign-ins from here. Try again later.',
};
const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{2,19}$/;

export function signInDialog({ mode = 'in', error = '' } = {}) {
  const up = mode === 'up';
  modal(`
    <h2>${up ? 'Create your account' : 'Sign in'}</h2>
    <p class="mut small" style="margin-top:-4px">Keep your progress on every device and get a public profile.</p>
    ${error ? `<div class="note err" style="margin-bottom:12px">${esc(error)}</div>` : ''}
    <div class="oauth">
      ${acct.providers.google ? `<a class="btn oa-g" href="api/auth/google"><span class="oa-ic" aria-hidden="true">G</span>Continue with Google</a>` : ''}
      ${acct.providers.lichess ? `<a class="btn oa-l" href="api/auth/lichess"><span class="oa-ic" aria-hidden="true">♞</span>Continue with Lichess</a>` : ''}
    </div>
    <div class="or"><span>or with a username</span></div>
    <form id="af" class="af" novalidate>
      <label><span>Username</span><input name="username" autocomplete="username" autocapitalize="off" spellcheck="false" maxlength="20" required></label>
      <label><span>Password</span><input name="password" type="password" autocomplete="${up ? 'new-password' : 'current-password'}" maxlength="128" required></label>
      ${up ? '<p class="dim small" style="margin:0">3 to 20 letters, numbers, - or _. Passwords need 8 characters or more. There’s no email, so there’s no reset: keep your password safe, or link Google or Lichess later.</p>' : ''}
      <div class="af-err note err" hidden></div>
      <button class="btn pri big" type="submit">${up ? 'Create account' : 'Sign in'}</button>
    </form>
    <p class="small mut" style="margin:12px 0 0;text-align:center">${up ? 'Already have an account?' : 'New here?'} <button class="linkbtn" id="sw">${up ? 'Sign in' : 'Create an account'}</button></p>`, (d, close) => {
    $('#sw', d).onclick = () => signInDialog({ mode: up ? 'in' : 'up' });
    const f = $('#af', d), errEl = $('.af-err', d);
    f.onsubmit = async e => {
      e.preventDefault();
      const username = f.username.value.trim(), password = f.password.value;
      const fail = msg => { errEl.hidden = false; errEl.textContent = msg; };
      if (up && !NAME_RE.test(username)) return fail('Usernames are 3 to 20 letters, numbers, - or _, starting with a letter or number.');
      if (up && password.length < 8) return fail('Passwords need 8 characters or more.');
      const btn = $('button[type=submit]', f); btn.disabled = true;
      try {
        await api(up ? 'signup' : 'login', { method: 'POST', body: { username, password } });
        close(); await afterSignIn(up ? 'Account created. Your progress now saves to it.' : 'Signed in.');
      } catch (er) { fail(er.message); btn.disabled = false; }
    };
    setTimeout(() => f.username.focus(), 50);
  });
}
async function afterSignIn(msg) {
  await refreshMe(); changed();
  if (acct.user) { toast(esc(msg)); await syncNow(); }
}
export async function signOut() {
  await push().catch(() => { });
  try { await api('logout', { method: 'POST', body: {} }); } catch { }
  acct.user = null; acct.linked = []; changed(); toast('Signed out. Your progress stays on this device.');
  rerender();
}

/** #signin: show the sign-in box (with an error from a Google/Lichess round trip) over the profile page */
export function mountSignin(el, arg, query) {
  const err = ERRS[new URLSearchParams(query || '').get('err')] || '';
  history.replaceState(null, '', '#profile'); app.route();
  // wait until we know which sign-in options are on (Google, Lichess) before showing the box
  (async () => { for (let i = 0; i < 40 && !acct.ready; i++) await new Promise(r => setTimeout(r, 100)); if (!acct.user) signInDialog({ error: err }); })();
}
/** #welcome: first time with Google or Lichess, pick a username */
export async function mountWelcome(el) {
  let p = { provider: null };
  try { p = await api('pending'); } catch { }
  if (!p.provider) { el.innerHTML = `<div class="pf-cardpage"><div class="note err"><b>That sign-in has expired.</b> Start again from your profile.</div><div class="row" style="margin-top:16px"><a class="btn pri" href="#signin">Sign in</a></div></div>`; return; }
  const via = p.provider === 'google' ? 'Google' : 'Lichess';
  el.innerHTML = `
    <div class="pf-cardpage"><section class="card" style="max-width:460px;margin:0 auto">
      <h2 style="margin-top:0">Welcome to Kingside</h2>
      <p class="mut">You’re signed in with ${via}. Pick the username other players will see.</p>
      <form id="wf" class="af" novalidate>
        <label><span>Username</span><input name="username" autocomplete="username" autocapitalize="off" spellcheck="false" maxlength="20" value="${esc(p.hint || '')}" required></label>
        <p class="dim small" style="margin:0">3 to 20 letters, numbers, - or _. You can’t change it later.</p>
        <div class="af-err note err" hidden></div>
        <button class="btn pri big" type="submit">Create account</button>
      </form>
    </section></div>`;
  const f = $('#wf', el), errEl = $('.af-err', el);
  f.onsubmit = async e => {
    e.preventDefault();
    const username = f.username.value.trim();
    if (!NAME_RE.test(username)) { errEl.hidden = false; errEl.textContent = 'Usernames are 3 to 20 letters, numbers, - or _, starting with a letter or number.'; return; }
    try { await api('signup', { method: 'POST', body: { username, via: 'pending' } }); await afterSignIn('Account created.'); location.hash = 'profile'; }
    catch (er) { errEl.hidden = false; errEl.textContent = er.message; }
  };
  f.username.focus();
}

// ---------- profile picture: squared, shrunk and re-encoded as a JPEG in the browser, then uploaded ----------
export async function uploadPicture(file) {
  if (!file) return;
  if (!/^image\/(png|jpeg|webp|gif|avif|heic|heif)$/.test(file.type) || file.size > 15e6) throw new Error('Pick a photo (PNG, JPEG, WebP or GIF) under 15 MB.');
  let bmp; try { bmp = await createImageBitmap(file); } catch { throw new Error('That image couldn’t be read.'); }
  const s = Math.min(bmp.width, bmp.height);
  for (const [px, q] of [[256, 0.86], [256, 0.72], [224, 0.66], [192, 0.6]]) {
    const cv = document.createElement('canvas'); cv.width = cv.height = px;
    const g = cv.getContext('2d'); g.fillStyle = '#222'; g.fillRect(0, 0, px, px);
    g.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, px, px);
    const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', q));
    if (blob && blob.size <= 95_000) { const j = await api('avatar', { method: 'PUT', raw: blob, type: 'image/jpeg' }); acct.user = j.user; changed(); return; }
  }
  throw new Error('That picture is too detailed to shrink under 100 KB. Try another.');
}
export async function saveProfile(fields) {
  const j = await api('profile', { method: 'PUT', body: fields });
  acct.user = j.user; changed(); return j.user;
}

/** a player's picture as HTML: their photo, a character portrait, or their initial */
export function userPic(u, size = 40, avatarFn) {
  if (u?.pic?.t === 'img' && /^api\/pic\/[a-z0-9_-]{1,20}\?v=[0-9a-f]{12}$/.test(u.pic.url)) return `<img class="av upic" src="${esc(u.pic.url)}" width="${size}" height="${size}" alt="" loading="lazy">`;
  if (u?.pic?.t === 'char' && /^[a-z]{2,20}$/.test(u.pic.id) && avatarFn) return avatarFn({ id: u.pic.id, bg: '#2f3134' }, size, 'happy');
  return avatarFn ? avatarFn({ name: u?.name || '?', bg: '#4c9a52' }, size) : '';
}

// ---------- the top bar: "Sign in" or your picture ----------
let avatarFn = null;
export function setAvatarFn(fn) { avatarFn = fn; renderTop(); }
function renderTop() {
  const box = $('#acct'); if (!box || !acct.ready) return;
  box.innerHTML = acct.user
    ? `<a href="#player/${encodeURIComponent(acct.user.name)}" class="acct-me" title="Your public profile">${userPic(acct.user, 32, avatarFn)}</a>`
    : `<a href="#signin" class="btn sm acct-in">Sign in</a>`;
}
