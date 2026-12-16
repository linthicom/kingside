// One friend game: a Durable Object that holds the board, the clocks and both players' sockets.
// The server checks every move with chess.js and keeps the only clock that counts.
// Seats are claimed with a random secret the browser keeps; anyone else who opens the link watches.
import { Chess } from '../../js/chess.js';

const TC_MIN = [1, 2, 3, 5, 10, 15, 30, 60];
const TC_INC = [0, 1, 2, 3, 5, 10, 20];
const KEEP_MS = 30 * 864e5;          // a finished or idle game is deleted after 30 days
const CHAT_MAX = 60;
const enc = new TextEncoder();
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const sha = async s => b64u(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const cleanName = s => String(s ?? '').replace(/[\u0000-\u001f\u007f<>‪-‮⁦-⁩]/g, '').replace(/\s+/g, ' ').trim().slice(0, 20);
const other = c => (c === 'w' ? 'b' : 'w');
const jsonRes = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });

export class Room {
  constructor(ctx, env) { this.ctx = ctx; this.env = env; this.g = null; }

  async load() { if (!this.g) this.g = (await this.ctx.storage.get('g')) || null; return this.g; }
  async persist() { await this.ctx.storage.put('g', this.g); await this.schedule(); }

  /** the next thing the alarm must do: flag the player whose time runs out, or clean up */
  async schedule() {
    const g = this.g; if (!g) return;
    let at = g.touched + KEEP_MS;
    if (!g.result && g.tc && g.moves.length >= 2) at = Math.min(at, g.turnStart + g.clock[this.turn()]);
    await this.ctx.storage.setAlarm(at);
  }
  async alarm() {
    await this.load(); if (!this.g) return;
    const g = this.g, now = Date.now();
    if (now >= g.touched + KEEP_MS) { await this.ctx.storage.deleteAll(); this.g = null; return; }
    if (!g.result && g.tc && g.moves.length >= 2 && now >= g.turnStart + g.clock[this.turn()]) { this.timeout(); await this.persist(); this.broadcast(); return; }
    await this.schedule();
  }

  turn() { return this.g.moves.length % 2 === 0 ? 'w' : 'b'; }
  chess() { const c = new Chess(); for (const m of this.g.moves) c.move(m); return c; }
  /** clocks as they stand right now */
  clocks(now = Date.now()) {
    const g = this.g, c = { ...g.clock };
    if (g.tc && !g.result && g.moves.length >= 2) c[this.turn()] = Math.max(0, c[this.turn()] - (now - g.turnStart));
    return c;
  }
  timeout() {
    const g = this.g, side = this.turn(), c = this.chess();
    g.clock[side] = 0;
    // the side with time left wins, unless they couldn't ever mate
    const pcs = c.board().flat().filter(p => p && p.color === other(side) && p.type !== 'k');
    const cantMate = pcs.length === 0 || (pcs.length === 1 && (pcs[0].type === 'n' || pcs[0].type === 'b'));
    this.end(cantMate ? 'draw' : other(side), 'time');
  }
  end(winner, reason) { const g = this.g; g.result = { winner, reason }; g.drawOffer = null; g.touched = Date.now(); }

  view(seat) {
    const g = this.g, open = tag => this.ctx.getWebSockets(tag).filter(w => w.readyState === 1), online = { w: open('w').length > 0, b: open('b').length > 0 }; // a closing socket still counts until it's gone
    return {
      t: 'state', id: g.id, you: seat, tc: g.tc, moves: g.moves, clock: this.clocks(), now: Date.now(), running: !!(g.tc && !g.result && g.moves.length >= 2),
      players: { w: g.seats.w ? { name: g.seats.w.name, user: g.seats.w.user, online: online.w } : null, b: g.seats.b ? { name: g.seats.b.name, user: g.seats.b.user, online: online.b } : null },
      result: g.result, drawOffer: g.drawOffer, rematch: g.rematch, next: g.next || null, chat: g.chat.slice(-30), watchers: open('watch').length,
    };
  }
  broadcast() {
    if (!this.g) return;
    for (const ws of this.ctx.getWebSockets()) { try { ws.send(JSON.stringify(this.view(ws.deserializeAttachment()?.seat || null))); } catch {} }
  }
  send(ws, msg) { try { ws.send(JSON.stringify(msg)); } catch {} }

  async fetch(req) {
    const url = new URL(req.url);
    await this.load();
    const user = cleanName(req.headers.get('X-User') || '');

    if (url.pathname === '/create' && req.method === 'POST') {
      if (this.g) return jsonRes({ error: 'Game exists' }, 409);
      const b = await req.json();
      const tc = Array.isArray(b.tc) && TC_MIN.includes(b.tc[0]) && TC_INC.includes(b.tc[1]) ? [b.tc[0], b.tc[1]] : null;
      let color = b.color === 'w' || b.color === 'b' ? b.color : (crypto.getRandomValues(new Uint8Array(1))[0] & 1 ? 'w' : 'b');
      const secret = b64u(crypto.getRandomValues(new Uint8Array(24)));
      const now = Date.now();
      this.g = {
        id: b.id, created: now, touched: now, tc, moves: [], clock: tc ? { w: tc[0] * 6e4, b: tc[0] * 6e4 } : { w: 0, b: 0 }, turnStart: now,
        seats: { w: null, b: null }, result: null, drawOffer: null, rematch: { w: false, b: false }, next: null, chat: [],
      };
      this.g.seats[color] = { hash: await sha(secret), name: user || cleanName(b.name) || 'Player 1', user: user || '' };
      if (b.seats) { // a rematch: both seats are already known
        this.g.seats = b.seats;
        color = null;
      }
      await this.persist();
      return jsonRes({ id: b.id, seat: color, secret });
    }
    if (!this.g) return jsonRes({ error: 'No such game. Ask your friend for a new link.' }, 404);

    if (url.pathname === '/info') { const v = this.view(null); return jsonRes({ id: v.id, tc: v.tc, players: v.players, result: v.result, moves: v.moves.length }); }

    if (url.pathname === '/ws') {
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
      if (this.ctx.getWebSockets().length >= 60) return new Response('Too many watchers', { status: 503 });
      const secret = String(url.searchParams.get('s') || '').slice(0, 64);
      const g = this.g;
      let seat = null, issued = null;
      if (secret) { const h = await sha(secret); for (const c of ['w', 'b']) if (g.seats[c]?.hash === h) seat = c; }
      if (!seat && !g.result && !url.searchParams.get('watch')) {
        const free = !g.seats.w ? 'w' : !g.seats.b ? 'b' : null;
        if (free) {
          issued = b64u(crypto.getRandomValues(new Uint8Array(24)));
          g.seats[free] = { hash: await sha(issued), name: user || cleanName(url.searchParams.get('n')) || 'Player 2', user: user || '' };
          if (g.seats.w.name === g.seats.b.name) g.seats[free].name = (g.seats[free].name + ' 2').slice(0, 20);
          seat = free; g.touched = Date.now(); await this.persist();
        }
      }
      const pair = new WebSocketPair();
      this.ctx.acceptWebSocket(pair[1], [seat || 'watch']);
      pair[1].serializeAttachment({ seat, chatAt: 0 });
      if (issued) this.send(pair[1], { t: 'seat', seat, secret: issued });
      this.send(pair[1], this.view(seat));
      this.broadcast(); // others see who's online
      return new Response(null, { status: 101, webSocket: pair[0] });
    }
    return jsonRes({ error: 'Not found' }, 404);
  }

  async webSocketMessage(ws, raw) {
    await this.load(); const g = this.g; if (!g) return;
    if (typeof raw !== 'string' || raw.length > 2000) return;
    let msg; try { msg = JSON.parse(raw); } catch { return; }
    const att = ws.deserializeAttachment() || {}, seat = att.seat;
    if (msg.t === 'ping') return this.send(ws, { t: 'pong', now: Date.now() });
    if (!seat) return; // watchers only watch
    const now = Date.now();

    if (msg.t === 'chat') {
      const text = String(msg.text ?? '').replace(/[\u0000-\u001f\u007f‪-‮⁦-⁩]/g, '').trim().slice(0, 140);
      if (!text || now - (att.chatAt || 0) < 700) return;
      att.chatAt = now; ws.serializeAttachment(att);
      g.chat.push({ c: seat, text, ts: now }); if (g.chat.length > CHAT_MAX) g.chat.splice(0, g.chat.length - CHAT_MAX);
      await this.persist(); return this.broadcast();
    }

    if (msg.t === 'rematch' && g.result) {
      if (g.next) return;
      g.rematch[seat] = true;
      if (g.rematch.w && g.rematch.b && g.seats.w && g.seats.b) {
        // same players, colours swapped, same clock; each keeps their secret
        const id = b64u(crypto.getRandomValues(new Uint8Array(12))).replace(/[-_]/g, '').slice(0, 10).padEnd(10, 'x');
        const r = await this.env.ROOM.get(this.env.ROOM.idFromName(id)).fetch(new Request('https://room/create', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, tc: g.tc, seats: { w: g.seats.b, b: g.seats.w } }),
        }));
        if (r.ok) g.next = id;
      }
      await this.persist(); return this.broadcast();
    }
    if (g.result) return;

    // time can run out between moves: settle that first
    if (g.tc && g.moves.length >= 2 && now >= g.turnStart + g.clock[this.turn()]) { this.timeout(); await this.persist(); return this.broadcast(); }

    if (msg.t === 'move') {
      if (this.turn() !== seat || msg.ply !== g.moves.length || typeof msg.uci !== 'string' || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(msg.uci)) return this.send(ws, this.view(seat));
      const c = this.chess();
      let mv; try { mv = c.move({ from: msg.uci.slice(0, 2), to: msg.uci.slice(2, 4), promotion: msg.uci[4] || 'q' }); } catch { mv = null; }
      if (!mv) return this.send(ws, this.view(seat));
      if (g.tc && g.moves.length >= 2) g.clock[seat] = g.clock[seat] - (now - g.turnStart) + g.tc[1] * 1000;
      g.moves.push(mv.san); g.turnStart = now; g.touched = now;
      if (g.drawOffer && g.drawOffer !== seat) g.drawOffer = null; // moving declines an offer
      if (c.isCheckmate()) this.end(seat, 'checkmate');
      else if (c.isStalemate()) this.end('draw', 'stalemate');
      else if (c.isInsufficientMaterial()) this.end('draw', 'insufficient material');
      else if (c.isThreefoldRepetition()) this.end('draw', 'repetition');
      else if (c.isDraw()) this.end('draw', '50-move rule');
    } else if (msg.t === 'resign') {
      if (g.moves.length < 2) this.end('draw', 'aborted'); else this.end(other(seat), 'resignation');
    } else if (msg.t === 'abort') {
      if (g.moves.length >= 2) return;
      this.end('draw', 'aborted');
    } else if (msg.t === 'draw') {
      if (g.moves.length < 2) return;
      if (g.drawOffer === other(seat)) this.end('draw', 'agreement'); else g.drawOffer = seat;
    } else if (msg.t === 'decline') {
      if (g.drawOffer === other(seat)) g.drawOffer = null;
    } else return;
    await this.persist(); this.broadcast();
  }

  async webSocketClose(ws, code) { try { ws.close(code === 1005 ? 1000 : code, 'bye'); } catch {} this.broadcast(); }
  async webSocketError() { this.broadcast(); }
}
