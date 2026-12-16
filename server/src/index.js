// Kingside API: accounts, cloud save, public profiles, profile pictures, friend games.
// Served at <site>/kingside/api/* by a Worker route; data lives in D1 (env.DB).
//
// Security notes
// - Passwords: PBKDF2-SHA256 with a random salt per user; the iteration count is stored with each hash.
// - Sessions: a random 256-bit token in an HttpOnly, Secure, SameSite=Lax cookie; only its SHA-256 is stored.
// - CSRF: SameSite=Lax, plus every write must be JSON (or a JPEG for pictures) and, when the browser sends
//   an Origin, it must be this site.
// - Rate limits on sign-up, log-in and uploads, counted per IP and per account in D1.
// - Every response is no-store JSON with nosniff; pictures are JPEG only, checked and capped at 100 KB.
import { Room } from './room.js';
export { Room };

const PREFIX = '/kingside/api';
const COOKIE = 'ks_session';
const DAY = 864e5;
const SESSION_DAYS = 60;
const PBKDF2_ITER = 100000;               // the most the Workers runtime allows
const SAVE_MAX = 1_500_000;               // bytes of JSON
const PIC_MAX = 100_000;                  // bytes of JPEG
const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{2,19}$/;
const RESERVED = new Set(['admin', 'administrator', 'kingside', 'mod', 'moderator', 'support', 'help', 'root', 'system', 'api', 'null', 'undefined', 'anonymous', 'guest', 'me', 'staff', 'official', 'wunderwerke', 'lichess', 'chesscom', 'stockfish']);
const CHAR_RE = /^[a-z]{2,20}$/;
const EXT_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{1,29}$/; // lichess / chess.com usernames
const COUNTRY_RE = /^[A-Z]{2}$/;

// ---------- small helpers ----------
const enc = new TextEncoder();
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const rand = n => crypto.getRandomValues(new Uint8Array(n));
const sha256 = async data => new Uint8Array(await crypto.subtle.digest('SHA-256', typeof data === 'string' ? enc.encode(data) : data));
const hex = a => [...a].map(b => b.toString(16).padStart(2, '0')).join('');
function sameBytes(a, b) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0; }
const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f‪-‮⁦-⁩]/g, '').trim().slice(0, max);
const num = (v, max = 1e9) => Number.isFinite(+v) ? Math.max(0, Math.min(max, Math.round(+v))) : 0;

const BASE_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  'Referrer-Policy': 'no-referrer',
};
function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), { status, headers: { ...BASE_HEADERS, 'Content-Type': 'application/json; charset=utf-8', ...extra } });
}
const err = (status, error, extra) => json({ error }, status, extra);

async function hashPassword(pw, salt = rand(16), iter = PBKDF2_ITER) {
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, key, 256);
  return `pbkdf2$${iter}$${b64u(salt)}$${b64u(bits)}`;
}
async function checkPassword(pw, stored) {
  const [kind, iter, salt, hash] = String(stored).split('$');
  if (kind !== 'pbkdf2') return false;
  const again = (await hashPassword(pw, unb64u(salt), +iter)).split('$')[3];
  return sameBytes(unb64u(again), unb64u(hash));
}
// a fixed hash to check against when the username doesn't exist, so both cases take the same time
let DUMMY;
const dummyHash = async () => DUMMY ||= await hashPassword('not a real password');

// ---------- rate limits ----------
async function tooMany(env, key, max, windowMs) {
  const since = Date.now() - windowMs;
  const r = await env.DB.prepare('SELECT COUNT(*) AS n FROM hits WHERE k = ? AND ts > ?').bind(key, since).first();
  return (r?.n || 0) >= max;
}
async function hit(env, key) {
  await env.DB.prepare('INSERT INTO hits (k, ts) VALUES (?, ?)').bind(key, Date.now()).run();
  if (Math.random() < 0.02) await env.DB.prepare('DELETE FROM hits WHERE ts < ?').bind(Date.now() - 2 * DAY).run();
}

// ---------- sessions ----------
function cookieOf(req, name) {
  const c = req.headers.get('Cookie') || '';
  for (const part of c.split(';')) { const i = part.indexOf('='); if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim(); }
  return '';
}
const sessionCookie = (token, maxAge) => `${COOKIE}=${token}; Path=${PREFIX}; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;

async function newSession(env, userId) {
  const token = b64u(rand(32)), now = Date.now();
  await env.DB.prepare('INSERT INTO sessions (hash, user_id, created, expires) VALUES (?, ?, ?, ?)').bind(hex(await sha256(token)), userId, now, now + SESSION_DAYS * DAY).run();
  if (Math.random() < 0.05) await env.DB.prepare('DELETE FROM sessions WHERE expires < ?').bind(now).run();
  return sessionCookie(token, SESSION_DAYS * 86400);
}
async function currentUser(env, req) {
  const token = cookieOf(req, COOKIE);
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const h = hex(await sha256(token)), now = Date.now();
  const u = await env.DB.prepare('SELECT u.*, s.expires AS s_exp, s.hash AS s_hash FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.hash = ? AND s.expires > ?').bind(h, now).first();
  if (!u) return null;
  // keep active sessions alive; note when the player was last around (to the hour)
  if (u.s_exp - now < (SESSION_DAYS - 7) * DAY) await env.DB.prepare('UPDATE sessions SET expires = ? WHERE hash = ?').bind(now + SESSION_DAYS * DAY, h).run();
  if (now - u.seen > 36e5) await env.DB.prepare('UPDATE users SET seen = ? WHERE id = ?').bind(now, u.id).run();
  return u;
}

// ---------- request checks ----------
function sameOrigin(req, url) {
  const o = req.headers.get('Origin');
  return !o || o === url.origin;
}
async function readJson(req, max = 20_000) {
  if (!(req.headers.get('Content-Type') || '').toLowerCase().startsWith('application/json')) throw new HttpError(415, 'Send JSON');
  const len = +req.headers.get('Content-Length') || 0;
  if (len > max) throw new HttpError(413, 'Too large');
  const text = await req.text();
  if (text.length > max) throw new HttpError(413, 'Too large');
  try { const v = JSON.parse(text); if (v && typeof v === 'object') return v; } catch {}
  throw new HttpError(400, 'Bad JSON');
}
class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

// ---------- public profile ----------
function picOf(u) {
  if (u.pic.startsWith('char:')) return { t: 'char', id: u.pic.slice(5) };
  if (u.pic.startsWith('img:')) return { t: 'img', url: `api/pic/${encodeURIComponent(u.name_key)}?v=${u.pic.slice(4)}` };
  return null;
}
function publicProfile(u) {
  let stats = {}; try { stats = JSON.parse(u.stats || '{}'); } catch {}
  return {
    name: u.name, joined: u.created, seen: Math.floor((u.seen || u.created) / 36e5) * 36e5,
    bio: u.bio, country: u.country, fav: u.fav, lichess: u.lichess, chesscom: u.chesscom, pic: picOf(u), stats,
  };
}
// the numbers shown on a profile, worked out from the player's save
const xpFor = l => 60 * (l - 1) * l;
function statsFrom(progress) {
  const p = progress && typeof progress === 'object' ? progress : {};
  const games = Array.isArray(p.games) ? p.games : [];
  const xp = num(p.xp); let lvl = 1; while (lvl < 999 && xp >= xpFor(lvl + 1)) lvl++;
  const beaten = p.botWins && typeof p.botWins === 'object' ? Object.keys(p.botWins).filter(k => CHAR_RE.test(k) && num(p.botWins[k]) > 0).slice(0, 100) : [];
  const pz = p.puzzle && typeof p.puzzle === 'object' ? p.puzzle : {};
  return {
    lvl, xp, games: games.length,
    w: games.filter(g => g?.out === 'win').length, l: games.filter(g => g?.out === 'loss').length, d: games.filter(g => g?.out === 'draw').length,
    beaten, pz: num(pz.rating, 4000), solved: num(pz.solved), rush: num(pz.rushBest, 999),
    streak: num(p.streak?.best, 9999), ach: p.ach && typeof p.ach === 'object' ? Object.keys(p.ach).length : 0,
    recent: games.slice(0, 10).map(g => ({
      white: clean(g?.white, 40), black: clean(g?.black, 40), out: ['win', 'loss', 'draw'].includes(g?.out) ? g.out : '',
      result: ['1-0', '0-1', '1/2-1/2'].includes(g?.result) ? g.result : '', opening: clean(g?.opening, 60),
      mode: clean(g?.mode, 12), bot: CHAR_RE.test(g?.botId || '') ? g.botId : '', ts: num(g?.ts, 4e12), moves: num(g?.moves, 2000),
    })),
  };
}

// ---------- outside sign-ins ----------
function providers(env) {
  const out = { google: null, lichess: null };
  if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) out.google = {
    auth: 'https://accounts.google.com/o/oauth2/v2/auth', clientId: env.GOOGLE_CLIENT_ID, scope: 'openid',
    async identify(code, verifier, redirect) {
      const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri: redirect, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET }) });
      if (!r.ok) throw new Error('google token ' + r.status + ' ' + (await r.text()).slice(0, 200));
      const { id_token } = await r.json();
      // straight from Google's token endpoint over TLS, so the claims can be read without a signature check (OIDC 3.1.3.7)
      const c = JSON.parse(new TextDecoder().decode(unb64u(String(id_token).split('.')[1] || '')));
      if (!['https://accounts.google.com', 'accounts.google.com'].includes(c.iss) || c.aud !== env.GOOGLE_CLIENT_ID || !(c.exp * 1000 > Date.now())) throw new Error('google claims');
      return { sub: c.sub, hint: '' };
    },
  };
  // Lichess needs no registration: any client id works, with PKCE and no secret
  const LICHESS_ID = 'kingside-wunderwerke';
  out.lichess = {
    auth: 'https://lichess.org/oauth', clientId: LICHESS_ID, scope: '',
    async identify(code, verifier, redirect) {
      const r = await fetch('https://lichess.org/api/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri: redirect, client_id: LICHESS_ID }) });
      if (!r.ok) throw new Error('lichess token ' + r.status);
      const { access_token } = await r.json();
      const a = await fetch('https://lichess.org/api/account', { headers: { Authorization: 'Bearer ' + access_token } });
      const acc = a.ok ? await a.json() : null;
      // only needed it to learn who they are: hand the token straight back
      await fetch('https://lichess.org/api/token', { method: 'DELETE', headers: { Authorization: 'Bearer ' + access_token } }).catch(() => {});
      if (!acc?.id) throw new Error('lichess account');
      return { sub: acc.id, hint: acc.username };
    },
  };
  return out;
}
const callbackUrl = (url, p) => `${url.origin}${PREFIX}/auth/${p}/callback`;
function redirectApp(url, hash, cookies = []) {
  return withCookies(new Response(null, { status: 302, headers: { ...BASE_HEADERS, Location: `${url.origin}/kingside/#${hash}` } }), cookies);
}
function withCookies(res, cookies) { for (const c of cookies) res.headers.append('Set-Cookie', c); return res; }
async function pendingOf(env, req) {
  const t = cookieOf(req, 'ks_pending');
  if (!/^[A-Za-z0-9_-]{43}$/.test(t)) return null;
  return await env.DB.prepare('SELECT * FROM pending WHERE hash = ? AND expires > ?').bind(hex(await sha256(t)), Date.now()).first();
}

// ---------- routes ----------
async function route(req, env, url) {
  const path = url.pathname.slice(PREFIX.length) || '/';
  const m = req.method;
  const ip = req.headers.get('CF-Connecting-IP') || 'local';
  if (m !== 'GET' && m !== 'HEAD' && !sameOrigin(req, url)) return err(403, 'Wrong origin');

  // friend games live in a Durable Object per game
  let g;
  if ((g = path.match(/^\/games\/([A-Za-z0-9]{10})(\/ws)?$/))) {
    if (m !== 'GET') return err(405, 'Method not allowed');
    if (g[2] && req.headers.get('Upgrade') !== 'websocket') return err(426, 'Expected a WebSocket');
    if (g[2] && !sameOrigin(req, url)) return err(403, 'Wrong origin');
    const user = await currentUser(env, req);
    const fwd = new Request(new URL(g[2] ? '/ws' : '/info', 'https://room').toString() + url.search, req);
    fwd.headers.set('X-User', user ? user.name : '');
    return env.ROOM.get(env.ROOM.idFromName(g[1])).fetch(fwd);
  }
  if (path === '/games' && m === 'POST') {
    if (await tooMany(env, 'game:' + ip, 40, 36e5)) return err(429, 'Too many new games. Try again later.');
    const body = await readJson(req, 2000);
    await hit(env, 'game:' + ip);
    const id = b64u(rand(12)).replace(/[-_]/g, '').slice(0, 10).padEnd(10, 'x');
    const user = await currentUser(env, req);
    const r = await env.ROOM.get(env.ROOM.idFromName(id)).fetch(new Request('https://room/create', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-User': user ? user.name : '' },
      body: JSON.stringify({ id, tc: body.tc, color: body.color, name: body.name }),
    }));
    return new Response(r.body, { status: r.status, headers: { ...BASE_HEADERS, 'Content-Type': 'application/json; charset=utf-8' } });
  }

  // ---- sign in with Google or Lichess (OAuth 2 code flow with PKCE and a state check) ----
  const prov = providers(env);
  if (path === '/auth/providers' && m === 'GET') return json(Object.fromEntries(Object.entries(prov).map(([k, v]) => [k, !!v])));
  let a;
  if ((a = path.match(/^\/auth\/(google|lichess)$/)) && m === 'GET') {
    const P = prov[a[1]]; if (!P) return redirectApp(url, 'signin?err=unavailable');
    const state = b64u(rand(16)), verifier = b64u(rand(32)), mode = url.searchParams.get('mode') === 'link' ? 'link' : 'login';
    const q = new URLSearchParams({ response_type: 'code', client_id: P.clientId, redirect_uri: callbackUrl(url, a[1]), state, code_challenge: b64u(await sha256(verifier)), code_challenge_method: 'S256' });
    if (P.scope) q.set('scope', P.scope);
    if (a[1] === 'google') q.set('prompt', 'select_account');
    return new Response(null, { status: 302, headers: { ...BASE_HEADERS, Location: `${P.auth}?${q}`, 'Set-Cookie': `ks_oauth=${a[1]}.${state}.${verifier}.${mode}; Path=${PREFIX}/auth; HttpOnly; Secure; SameSite=Lax; Max-Age=600` } });
  }
  if ((a = path.match(/^\/auth\/(google|lichess)\/callback$/)) && m === 'GET') {
    const clear = `ks_oauth=; Path=${PREFIX}/auth; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
    const fail = code => redirectApp(url, 'signin?err=' + code, [clear]);
    const P = prov[a[1]]; if (!P) return fail('unavailable');
    const [cp, cstate, verifier, mode] = cookieOf(req, 'ks_oauth').split('.');
    const code = url.searchParams.get('code') || '', state = url.searchParams.get('state') || '';
    if (url.searchParams.get('error')) return fail('cancelled');
    if (cp !== a[1] || !cstate || !sameBytes(enc.encode(cstate), enc.encode(state)) || !code || code.length > 2000) return fail('expired');
    if (await tooMany(env, 'oauth:' + ip, 30, 36e5)) return fail('busy');
    await hit(env, 'oauth:' + ip);
    let who; try { who = await P.identify(code, verifier, callbackUrl(url, a[1])); } catch (e) { console.error(e && e.message); who = null; }
    if (!who?.sub) return fail('failed');
    const sub = String(who.sub).slice(0, 200);
    const me = await currentUser(env, req);
    const linked = await env.DB.prepare('SELECT user_id FROM identities WHERE provider = ? AND sub = ?').bind(a[1], sub).first();
    // signed in already: a new outside account gets linked to this one rather than starting a second player
    if (me && (mode === 'link' || !linked)) {
      if (linked && linked.user_id !== me.id) return fail('taken');
      if (!linked) await env.DB.prepare('INSERT INTO identities (provider, sub, user_id, created) VALUES (?, ?, ?, ?)').bind(a[1], sub, me.id, Date.now()).run();
      return redirectApp(url, 'profile', [clear]);
    }
    if (linked) return redirectApp(url, 'profile', [clear, await newSession(env, linked.user_id)]);
    // new here: pick a username first (a short-lived HttpOnly cookie remembers who they are)
    const token = b64u(rand(32));
    await env.DB.prepare('INSERT INTO pending (hash, provider, sub, hint, expires) VALUES (?, ?, ?, ?, ?)').bind(hex(await sha256(token)), a[1], sub, NAME_RE.test(who.hint || '') ? who.hint : '', Date.now() + 9e5).run();
    return redirectApp(url, 'welcome', [clear, `ks_pending=${token}; Path=${PREFIX}; HttpOnly; Secure; SameSite=Lax; Max-Age=900`]);
  }
  if (path === '/pending' && m === 'GET') {
    const pd = await pendingOf(env, req);
    return json(pd ? { provider: pd.provider, hint: pd.hint } : { provider: null });
  }

  if (path === '/me' && m === 'GET') {
    const u = await currentUser(env, req);
    if (!u) return json({ user: null });
    const s = await env.DB.prepare('SELECT version, updated FROM saves WHERE user_id = ?').bind(u.id).first();
    const ids = await env.DB.prepare('SELECT provider FROM identities WHERE user_id = ?').bind(u.id).all();
    return json({ user: publicProfile(u), save: s ? { version: s.version, updated: s.updated } : null, linked: ids.results.map(x => x.provider), hasPassword: !!u.pw });
  }

  if (path === '/unlink' && m === 'POST') {
    const me = await currentUser(env, req); if (!me) return err(401, 'Sign in first.');
    const b = await readJson(req);
    const ids = (await env.DB.prepare('SELECT provider FROM identities WHERE user_id = ?').bind(me.id).all()).results.map(x => x.provider);
    if (!ids.includes(b.provider)) return err(400, 'That isn’t linked.');
    if (!me.pw && ids.length < 2) return err(400, 'Set a password first, or you’d have no way to sign in.');
    await env.DB.prepare('DELETE FROM identities WHERE user_id = ? AND provider = ?').bind(me.id, b.provider).run();
    return json({ ok: true });
  }

  if (path === '/signup' && m === 'POST') {
    const b = await readJson(req);
    const name = String(b.username || '').trim(), pw = String(b.password || '');
    // after "Continue with Google/Lichess" there's no password: the pending cookie says who they are
    const pd = b.via === 'pending' ? await pendingOf(env, req) : null;
    if (b.via === 'pending' && !pd) return err(400, 'That sign-in expired. Start again.');
    if (!NAME_RE.test(name)) return err(400, 'Usernames are 3 to 20 letters, numbers, - or _, starting with a letter or number.');
    if (RESERVED.has(name.toLowerCase())) return err(400, 'That username is reserved. Pick another.');
    if (!pd) {
      if (pw.length < 8 || pw.length > 128) return err(400, 'Passwords are 8 to 128 characters.');
      if (pw.toLowerCase().includes(name.toLowerCase())) return err(400, 'Your password can’t contain your username.');
    }
    if (await tooMany(env, 'signup:' + ip, 5, 36e5)) return err(429, 'Too many new accounts from here. Try again in an hour.');
    const now = Date.now();
    const res = await env.DB.prepare('INSERT INTO users (name, name_key, pw, created, seen) VALUES (?, ?, ?, ?, ?) ON CONFLICT(name_key) DO NOTHING RETURNING id')
      .bind(name, name.toLowerCase(), pd ? '' : await hashPassword(pw), now, now).first();
    if (!res) return err(409, 'That username is taken.');
    await hit(env, 'signup:' + ip);
    const cookies = [await newSession(env, res.id)];
    if (pd) {
      await env.DB.batch([
        env.DB.prepare('INSERT OR IGNORE INTO identities (provider, sub, user_id, created) VALUES (?, ?, ?, ?)').bind(pd.provider, pd.sub, res.id, now),
        env.DB.prepare('DELETE FROM pending WHERE hash = ?').bind(pd.hash),
      ]);
      cookies.push(`ks_pending=; Path=${PREFIX}; HttpOnly; Secure; SameSite=Lax; Max-Age=0`);
    }
    return withCookies(json({ ok: true }), cookies);
  }

  if (path === '/login' && m === 'POST') {
    const b = await readJson(req);
    const name = String(b.username || '').trim().toLowerCase(), pw = String(b.password || '');
    if (pw.length > 128 || name.length > 20) return err(401, 'Wrong username or password.');
    if (await tooMany(env, 'loginip:' + ip, 30, 9e5) || await tooMany(env, 'loginu:' + name, 10, 9e5)) return err(429, 'Too many tries. Wait 15 minutes and try again.');
    const u = NAME_RE.test(name) ? await env.DB.prepare('SELECT id, pw FROM users WHERE name_key = ?').bind(name).first() : null;
    const ok = await checkPassword(pw, u ? u.pw : await dummyHash());
    if (!u || !ok) { await hit(env, 'loginip:' + ip); await hit(env, 'loginu:' + name); return err(401, 'Wrong username or password.'); }
    return json({ ok: true }, 200, { 'Set-Cookie': await newSession(env, u.id) });
  }

  if (path === '/logout' && m === 'POST') {
    const token = cookieOf(req, COOKIE);
    if (token) await env.DB.prepare('DELETE FROM sessions WHERE hash = ?').bind(hex(await sha256(token))).run();
    return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie('', 0) });
  }

  // everything below needs a signed-in player, except public profiles and pictures
  let u = null;
  const needUser = async () => { u = await currentUser(env, req); if (!u) throw new HttpError(401, 'Sign in first.'); return u; };

  if (path === '/password' && m === 'POST') {
    await needUser(); const b = await readJson(req);
    const old = String(b.old || ''), pw = String(b.password || '');
    if (await tooMany(env, 'loginu:' + u.name_key, 10, 9e5)) return err(429, 'Too many tries. Wait 15 minutes and try again.');
    if (u.pw && (old.length > 128 || !(await checkPassword(old, u.pw)))) { await hit(env, 'loginu:' + u.name_key); return err(401, 'Your current password is wrong.'); }
    if (pw.length < 8 || pw.length > 128) return err(400, 'Passwords are 8 to 128 characters.');
    if (pw.toLowerCase().includes(u.name_key)) return err(400, 'Your password can’t contain your username.');
    await env.DB.batch([
      env.DB.prepare('UPDATE users SET pw = ? WHERE id = ?').bind(await hashPassword(pw), u.id),
      env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(u.id), // signs out every other device
    ]);
    return json({ ok: true }, 200, { 'Set-Cookie': await newSession(env, u.id) });
  }

  if (path === '/delete' && m === 'POST') {
    await needUser(); const b = await readJson(req);
    if (await tooMany(env, 'loginu:' + u.name_key, 10, 9e5)) return err(429, 'Too many tries. Wait 15 minutes and try again.');
    // accounts made with Google or Lichess have no password: typing the username confirms instead
    const ok = u.pw ? await checkPassword(String(b.password || '').slice(0, 128), u.pw) : String(b.confirm || '').toLowerCase() === u.name_key;
    if (!ok) { await hit(env, 'loginu:' + u.name_key); return err(401, u.pw ? 'Your password is wrong.' : 'Type your username to confirm.'); }
    await env.DB.batch(['sessions', 'saves', 'avatars', 'identities'].map(t => env.DB.prepare(`DELETE FROM ${t} WHERE user_id = ?`).bind(u.id))
      .concat(env.DB.prepare('DELETE FROM users WHERE id = ?').bind(u.id)));
    return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie('', 0) });
  }

  if (path === '/save' && m === 'GET') {
    await needUser();
    const s = await env.DB.prepare('SELECT data, version, updated FROM saves WHERE user_id = ?').bind(u.id).first();
    return json(s ? { data: JSON.parse(s.data), version: s.version, updated: s.updated } : { data: null, version: 0 });
  }
  if (path === '/save' && m === 'PUT') {
    await needUser();
    const b = await readJson(req, SAVE_MAX + 200);
    if (!b.data || typeof b.data !== 'object' || Array.isArray(b.data)) return err(400, 'Nothing to save.');
    const data = JSON.stringify(b.data);
    if (data.length > SAVE_MAX) return err(413, 'Your save is too large.');
    const base = num(b.version), now = Date.now();
    // only write over the version this device last saw, so two devices never silently undo each other
    const res = base === 0
      ? await env.DB.prepare('INSERT INTO saves (user_id, data, version, updated) VALUES (?, ?, 1, ?) ON CONFLICT(user_id) DO NOTHING RETURNING version').bind(u.id, data, now).first()
      : await env.DB.prepare('UPDATE saves SET data = ?, version = version + 1, updated = ? WHERE user_id = ? AND version = ? RETURNING version').bind(data, now, u.id, base).first();
    if (!res) {
      const s = await env.DB.prepare('SELECT data, version, updated FROM saves WHERE user_id = ?').bind(u.id).first();
      return json({ error: 'conflict', data: s ? JSON.parse(s.data) : null, version: s?.version || 0, updated: s?.updated || 0 }, 409);
    }
    await env.DB.prepare('UPDATE users SET stats = ? WHERE id = ?').bind(JSON.stringify(statsFrom(b.data.progress)), u.id).run();
    return json({ ok: true, version: res.version, updated: now });
  }

  if (path === '/profile' && m === 'PUT') {
    await needUser(); const b = await readJson(req);
    const bio = clean(b.bio, 400).replace(/\n{3,}/g, '\n\n');
    const country = COUNTRY_RE.test(b.country || '') ? b.country : '';
    const fav = CHAR_RE.test(b.fav || '') ? b.fav : '';
    const lichess = EXT_RE.test(b.lichess || '') ? b.lichess : '';
    const chesscom = EXT_RE.test(b.chesscom || '') ? b.chesscom : '';
    // pic: leave it out to keep the current one, 'none' to clear it, 'char:<id>' for a portrait (photos go to /avatar)
    let pic = u.pic;
    if (typeof b.pic === 'string' && b.pic.startsWith('char:') && CHAR_RE.test(b.pic.slice(5))) pic = b.pic;
    if (b.pic === 'none') pic = '';
    await env.DB.prepare('UPDATE users SET bio = ?, country = ?, fav = ?, lichess = ?, chesscom = ?, pic = ? WHERE id = ?').bind(bio, country, fav, lichess, chesscom, pic, u.id).run();
    if (b.pic === 'none' || pic.startsWith('char:')) await env.DB.prepare('DELETE FROM avatars WHERE user_id = ?').bind(u.id).run();
    return json({ ok: true, user: publicProfile({ ...u, bio, country, fav, lichess, chesscom, pic }) });
  }

  if (path === '/avatar' && m === 'PUT') {
    await needUser();
    if ((req.headers.get('Content-Type') || '').toLowerCase() !== 'image/jpeg') return err(415, 'Send a JPEG.');
    if (+req.headers.get('Content-Length') > PIC_MAX) return err(413, 'Pictures can be up to 100 KB.');
    if (await tooMany(env, 'pic:' + u.id, 20, 36e5)) return err(429, 'Too many picture changes. Try again later.');
    const buf = new Uint8Array(await req.arrayBuffer());
    if (buf.length > PIC_MAX) return err(413, 'Pictures can be up to 100 KB.');
    // a JPEG starts FF D8 FF and ends FF D9
    if (buf.length < 200 || buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff || buf[buf.length - 2] !== 0xff || buf[buf.length - 1] !== 0xd9) return err(400, 'That isn’t a JPEG.');
    await hit(env, 'pic:' + u.id);
    const h = hex(await sha256(buf)).slice(0, 12);
    await env.DB.batch([
      env.DB.prepare('INSERT INTO avatars (user_id, hash, data) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET hash = excluded.hash, data = excluded.data').bind(u.id, h, buf),
      env.DB.prepare('UPDATE users SET pic = ? WHERE id = ?').bind('img:' + h, u.id),
    ]);
    return json({ ok: true, user: publicProfile({ ...u, pic: 'img:' + h }) });
  }

  let p;
  if ((p = path.match(/^\/u\/([A-Za-z0-9_-]{1,20})$/)) && m === 'GET') {
    const v = await env.DB.prepare('SELECT * FROM users WHERE name_key = ?').bind(p[1].toLowerCase()).first();
    return v ? json({ user: publicProfile(v) }) : err(404, 'No player by that name.');
  }
  if ((p = path.match(/^\/pic\/([A-Za-z0-9_-]{1,20})$/)) && m === 'GET') {
    const r = await env.DB.prepare('SELECT a.data, a.hash FROM avatars a JOIN users u ON u.id = a.user_id WHERE u.name_key = ?').bind(p[1].toLowerCase()).first();
    if (!r) return new Response('Not found', { status: 404, headers: BASE_HEADERS });
    const fresh = url.searchParams.get('v') === r.hash;
    return new Response(new Uint8Array(r.data), { headers: {
      ...BASE_HEADERS, 'Content-Type': 'image/jpeg', 'Content-Disposition': 'inline',
      'Cache-Control': fresh ? 'public, max-age=31536000, immutable' : 'public, max-age=300',
      'Cross-Origin-Resource-Policy': 'same-origin',
    } });
  }
  if ((p = path.match(/^\/search$/)) && m === 'GET') {
    const q = String(url.searchParams.get('q') || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 20);
    if (q.length < 2) return json({ users: [] });
    const r = await env.DB.prepare("SELECT name FROM users WHERE name_key >= ? AND name_key < ? ORDER BY name_key LIMIT 10").bind(q, q + '￿').all();
    return json({ users: r.results.map(x => x.name) });
  }

  return err(404, 'Not found');
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith(PREFIX + '/') && url.pathname !== PREFIX) return err(404, 'Not found');
    try { return await route(req, env, url); }
    catch (e) {
      if (e instanceof HttpError) return err(e.status, e.message);
      console.error(e && e.stack || e);
      return err(500, 'Something went wrong. Try again.');
    }
  },
};
