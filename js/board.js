// Interactive chessboard: drag or click to move, legal-move dots, animations,
// right-click arrows/circles (with live preview), L-shaped knight arrows, engine arrows,
// move-classification badges, promotion picker, and a queue of premoves.
import { settings, CLS } from './util.js';

const FILES = 'abcdefgh';
const sqXY = (sq, o) => { const f = FILES.indexOf(sq[0]), r = +sq[1] - 1; return o === 'w' ? [f, 7 - r] : [7 - f, r]; };
const xySq = (x, y, o) => o === 'w' ? FILES[x] + (8 - y) : FILES[7 - x] + (y + 1);
const onBoard = (f, r) => f >= 0 && f < 8 && r >= 0 && r < 8;
const sqName = (f, r) => FILES[f] + (r + 1);
// arrow and right-click square colours (keys: g r b y o t); every arrow, preview included, uses one opacity
const SHAPE_COLS = { g: '#3f9e4a', o: '#f08c2a', r: '#e2392f', b: '#3b7ae0', y: '#e6b422', t: '#1bb5a6' };
const SHAPE_OP = 0.8;
const SQ_COLS = { r: '#eb6150', g: '#5fa84f', b: '#4b8fe0', y: '#f0c13a', o: '#f08c2a', t: '#1bb5a6' };
const SQ_OP = 0.8;

export function fenPieces(fen) {
  const map = {}; const rows = fen.split(' ')[0].split('/');
  rows.forEach((row, i) => { let f = 0; for (const ch of row) { if (/\d/.test(ch)) f += +ch; else { map[FILES[f] + (8 - i)] = (ch === ch.toUpperCase() ? 'w' : 'b') + ch.toUpperCase(); f++; } } });
  return map;
}

/** squares a piece could reach on an empty board: what premoves allow (legality is checked when it's played) */
export function premoveDests(sq, piece) {
  const f = FILES.indexOf(sq[0]), r = +sq[1] - 1, c = piece[0], t = piece[1], out = [];
  const add = (df, dr) => { if (onBoard(f + df, r + dr)) out.push(sqName(f + df, r + dr)); };
  const slide = dirs => { for (const [df, dr] of dirs) for (let k = 1; k < 8 && onBoard(f + df * k, r + dr * k); k++) out.push(sqName(f + df * k, r + dr * k)); };
  const ROOK = [[1, 0], [-1, 0], [0, 1], [0, -1]], BISHOP = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  if (t === 'N') for (const [df, dr] of [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]) add(df, dr);
  else if (t === 'B') slide(BISHOP);
  else if (t === 'R') slide(ROOK);
  else if (t === 'Q') slide([...ROOK, ...BISHOP]);
  else if (t === 'K') {
    for (const [df, dr] of [...ROOK, ...BISHOP]) add(df, dr);
    const home = c === 'w' ? 0 : 7; if (r === home && f === 4) { out.push(sqName(6, home), sqName(2, home)); }
  } else if (t === 'P') {
    const d = c === 'w' ? 1 : -1, start = c === 'w' ? 1 : 6;
    add(0, d); if (r === start) add(0, 2 * d); add(1, d); add(-1, d);
  }
  return out;
}

export class Board {
  constructor(el, opts = {}) {
    this.el = el; this.o = opts.orientation || 'w';
    this.onMove = opts.onMove || (() => { }); this.onShapes = opts.onShapes;
    this.movable = null; this.drag = null; this.dests = new Map(); this.pos = {}; this.pcs = {};
    this.last = null; this.check = null; this.sel = null; this.arrows = []; this.user = []; this.badge = null; this.marks = [];
    this.premovable = null; this.premoves = []; this.realFen = null; this.drawing = null;
    this.el.innerHTML = `<div class="board"><div class="sqs"></div><div class="pcs"></div><svg class="shapes" viewBox="0 0 800 800"></svg><div class="promo"></div></div>`;
    this.b = el.firstElementChild; this.sqEl = this.b.children[0]; this.pcEl = this.b.children[1]; this.svg = this.b.children[2]; this.promo = this.b.children[3];
    this._squares(); this._bind();
  }
  _squares() {
    let h = '';
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const sq = xySq(x, y, this.o); const light = (x + y) % 2 === 0;
      let co = '';
      if (y === 7) co += `<span class="co f">${sq[0]}</span>`;
      if (x === 0) co += `<span class="co r">${sq[1]}</span>`;
      h += `<div class="sq ${light ? 'l' : 'd'}" data-sq="${sq}">${co}</div>`;
    }
    this.sqEl.innerHTML = h;
    this.sqMap = {}; for (const d of this.sqEl.children) this.sqMap[d.dataset.sq] = d;
    this.b.classList.toggle('nocoord', !settings.coords);
  }
  flip() { this.setOrientation(this.o === 'w' ? 'b' : 'w'); }
  setOrientation(o) {
    if (o === this.o) return; this.o = o; this._squares();
    for (const [sq, p] of Object.entries(this.pcs)) this._place(p.el, sq, false);
    this._hl(); this._shapes();
  }
  _place(el, sq, anim) {
    const [x, y] = sqXY(sq, this.o);
    el.classList.toggle('anim', !!anim);
    el.style.transform = `translate(${x * 100}%,${y * 100}%)`;
  }
  /** the real position with queued premoves applied on top, so the board shows where your pieces are headed */
  _virtual(fen) {
    const m = fenPieces(fen);
    for (const p of this.premoves) {
      const pc = m[p.from]; if (!pc) break;
      delete m[p.from];
      m[p.to] = p.promotion ? pc[0] + p.promotion.toUpperCase() : pc;
      if (pc[1] === 'K' && Math.abs(FILES.indexOf(p.from[0]) - FILES.indexOf(p.to[0])) === 2) { // castling: bring the rook
        const rank = p.from[1], kingside = p.to[0] === 'g', rf = (kingside ? 'h' : 'a') + rank, rt = (kingside ? 'f' : 'd') + rank;
        if (m[rf]) { m[rt] = m[rf]; delete m[rf]; }
      }
    }
    return m;
  }
  /** set position from FEN; animates pieces that moved */
  setFen(fen, animate = true) {
    this.realFen = fen;
    const next = this.premoves.length ? this._virtual(fen) : fenPieces(fen); const prev = this.pcs; const keep = {}; const gone = []; const add = [];
    for (const [sq, p] of Object.entries(prev)) { if (next[sq] === p.t) keep[sq] = p; else gone.push([sq, p]); }
    for (const [sq, t] of Object.entries(next)) if (!keep[sq]) add.push([sq, t]);
    const used = new Set();
    for (const [sq, t] of add) {
      let bestI = -1, bd = 99; const [tx, ty] = sqXY(sq, 'w');
      gone.forEach(([gsq, gp], i) => { if (used.has(i) || gp.t !== t) return; const [gx, gy] = sqXY(gsq, 'w'); const d = Math.abs(gx - tx) + Math.abs(gy - ty); if (d < bd) { bd = d; bestI = i; } });
      if (bestI >= 0 && animate) { used.add(bestI); const p = gone[bestI][1]; keep[sq] = p; this._place(p.el, sq, true); }
      else { const el = document.createElement('div'); el.className = 'pc ' + t; this.pcEl.append(el); this._place(el, sq, false); keep[sq] = { t, el }; }
    }
    gone.forEach(([, p], i) => { if (used.has(i)) return; if (animate) { p.el.classList.add('fade'); setTimeout(() => p.el.remove(), 160); } else p.el.remove(); });
    this.pcs = keep; this.pos = next; this.fen = fen;
    if (this.drag && this.pcs[this.drag.from]?.el !== this.drag.el) this._dropDrag();
    this._shapes();
  }
  set(o) {
    const selPiece = this.sel ? this.pos[this.sel] : null;
    if ('premovable' in o) { this.premovable = o.premovable; if (!o.premovable && this.premoves.length) { this.premoves = []; if (!('fen' in o) && this.realFen) this.setFen(this.realFen, true); } }
    if ('fen' in o) this.setFen(o.fen, o.animate !== false);
    if ('last' in o) this.last = o.last;
    if ('check' in o) this.check = o.check;
    if ('movable' in o) this.movable = o.movable;
    if ('dests' in o) this.dests = o.dests || new Map();
    if ('arrows' in o) this.arrows = o.arrows || [];
    if ('badge' in o) this.badge = o.badge;
    if ('marks' in o) this.marks = o.marks || [];
    if (o.clearUser) this.user = [];
    if (this.sel && (this.pos[this.sel] !== selPiece || !this._mode(this.sel))) this.sel = null;
    if (this.drag && !this._mode(this.drag.from)) this._dropDrag();
    this._hl(); this._shapes();
    // your turn arrived: play the first queued premove if it's legal now, otherwise drop the whole queue
    if (this.premoves.length && this.movable && this.movable === this.premovable && 'dests' in o) {
      const p = this.premoves[0];
      if ((this.dests.get(p.from) || []).includes(p.to)) {
        this.premoves.shift();
        queueMicrotask(() => this.onMove(p.from, p.to, p.promotion));
      } else this.cancelPremoves();
    }
  }
  cancelPremoves() {
    if (!this.premoves.length) return;
    this.premoves = []; this.sel = null;
    if (this.realFen) this.setFen(this.realFen, true);
    this._hl();
  }
  /** 'move' when it's a real move, 'pre' when it would be queued as a premove */
  _mode(sq) {
    const p = this.pos[sq]; if (!p) return null;
    if (this.movable && (this.movable === 'both' || p[0] === this.movable) && !this.premoves.length) return 'move';
    if (this.premovable && p[0] === this.premovable && this.movable !== this.premovable) return 'pre';
    if (this.premovable && p[0] === this.premovable && this.premoves.length) return 'pre';
    return null;
  }
  _destsFor(sq) {
    if (!sq) return [];
    const mode = this._mode(sq);
    if (mode === 'move') return this.dests.get(sq) || [];
    if (mode === 'pre') return premoveDests(sq, this.pos[sq]);
    return [];
  }
  _hl() {
    for (const d of this.sqEl.children) { d.classList.remove('lm', 'sel', 'chk', 'dest', 'cap', 'mark', 'pre', 'presel'); d.classList.toggle('grab', !!this._mode(d.dataset.sq)); }
    if (this.drag?.over) this.sqMap[this.drag.over]?.classList.add('hov');
    if (this.last) for (const s of this.last) this.sqMap[s]?.classList.add('lm');
    if (this.check) this.sqMap[this.check]?.classList.add('chk');
    for (const s of this.marks) this.sqMap[s]?.classList.add('mark');
    for (const p of this.premoves) { this.sqMap[p.from]?.classList.add('pre'); this.sqMap[p.to]?.classList.add('pre'); }
    if (this.sel) {
      const pre = this._mode(this.sel) === 'pre';
      this.sqMap[this.sel]?.classList.add(pre ? 'presel' : 'sel');
      if (settings.dots) for (const t of this._destsFor(this.sel)) this.sqMap[t]?.classList.add('dest', ...(this.pos[t] || (!pre && this.pos[this.sel]?.[1] === 'P' && t[0] !== this.sel[0]) ? ['cap'] : []));
    }
  }
  /** outline of an arrow as polygon points, in the 800x800 shape space (a square is 100).
   * Square shaft ends, a crisp triangular head, and a mitred corner: no round caps or joins.
   * Only a knight's own move draws as an L; any other piece (or an empty square) gets a straight arrow. */
  _arrowPts(from, to, w = 18) {
    const c = s => { const [x, y] = sqXY(s, this.o); return [x * 100 + 50, y * 100 + 50]; };
    const P = (x, y) => `${Math.round(x * 10) / 10},${Math.round(y * 10) / 10}`;
    const START = 20, TIP = 12; // gap from the from-square's centre; the tip stops just short of the target's centre
    const [x1, y1] = c(from), [x2, y2] = c(to);
    const fdx = Math.abs(FILES.indexOf(from[0]) - FILES.indexOf(to[0])), fdy = Math.abs(+from[1] - +to[1]);
    const knight = this.pos[from]?.[1] === 'N' && ((fdx === 1 && fdy === 2) || (fdx === 2 && fdy === 1));
    // the L: the two-square leg first, then the one-square leg
    const [mx, my] = !knight ? [x1, y1] : Math.abs(y2 - y1) > Math.abs(x2 - x1) ? [x1, y2] : [x2, y1];
    const hw = w / 2, headHalf = w * 1.5, headL = w * 2.4;
    let ux = x2 - mx, uy = y2 - my; const L = Math.hypot(ux, uy); ux /= L; uy /= L;
    const nx = -uy, ny = ux;
    const tx = x2 - ux * TIP, ty = y2 - uy * TIP, bx = tx - ux * headL, by = ty - uy * headL;
    const head = [P(bx + nx * hw, by + ny * hw), P(bx + nx * headHalf, by + ny * headHalf), P(tx, ty), P(bx - nx * headHalf, by - ny * headHalf), P(bx - nx * hw, by - ny * hw)];
    if (!knight) { const sx = x1 + ux * START, sy = y1 + uy * START; return [P(sx + nx * hw, sy + ny * hw), ...head, P(sx - nx * hw, sy - ny * hw)].join(' '); }
    let vx = mx - x1, vy = my - y1; const L1 = Math.hypot(vx, vy); vx /= L1; vy /= L1;
    const px = -vy, py = vx, sx = x1 + vx * START, sy = y1 + vy * START;
    // the legs are perpendicular, so each edge's corner is the bend point pushed out along both normals
    return [P(sx + px * hw, sy + py * hw), P(mx + (px + nx) * hw, my + (py + ny) * hw), ...head, P(mx - (px + nx) * hw, my - (py + ny) * hw), P(sx - px * hw, sy - py * hw)].join(' ');
  }
  /** the arrow being right-dragged: one element whose geometry is updated in place, drawn exactly
   * like the finished arrow, so nothing fades or jumps when you let go */
  _preview() {
    const el = this.shPrev, d = this.drawing; if (!el) return;
    if (!d || !d.to || d.to === d.from || this.user.some(a => a.from === d.from && a.to === d.to)) { el.setAttribute('visibility', 'hidden'); return; }
    el.setAttribute('points', this._arrowPts(d.from, d.to));
    el.setAttribute('fill', SHAPE_COLS[d.c] || SHAPE_COLS.g);
    el.setAttribute('visibility', 'visible');
  }
  _shapes() {
    // Painted squares go under the pieces (above the move/selection highlights), like chess.com.
    // Arrows go on top of the pieces, semi-transparent, like Lichess and chess.com.
    if (!this.svgLo) {
      const NS = 'http://www.w3.org/2000/svg';
      this.svgLo = document.createElementNS(NS, 'svg');
      this.svgLo.setAttribute('class', 'shapes lo'); this.svgLo.setAttribute('viewBox', '0 0 800 800');
      this.sqG = this.svgLo.appendChild(document.createElementNS(NS, 'g'));
      this.shG = this.svg.appendChild(document.createElementNS(NS, 'g'));
      this.shPrev = this.svg.appendChild(document.createElementNS(NS, 'polygon'));
      this.shPrev.setAttribute('opacity', SHAPE_OP); this.shPrev.setAttribute('visibility', 'hidden');
      this.b.insertBefore(this.svgLo, this.pcEl);
    }
    const shape = (a, col, op, w) => {
      if (!a.to || a.from === a.to) { // a whole square, painted (chess.com style)
        const [x, y] = sqXY(a.from, this.o);
        return `<rect x="${x * 100}" y="${y * 100}" width="100" height="100" fill="${SQ_COLS[col] || SQ_COLS.r}" opacity="${SQ_OP}"/>`;
      }
      return `<polygon points="${this._arrowPts(a.from, a.to, w)}" fill="${SHAPE_COLS[col] || SHAPE_COLS.g}" opacity="${op}"/>`;
    };
    let q = '', h = '';
    for (const a of this.user) if (!a.to || a.to === a.from) q += shape(a, a.c || 'r');
    for (const a of this.arrows) h += shape(a, a.c || 'g', a.op ?? SHAPE_OP, a.w || 18);
    for (const a of this.user) if (a.to && a.to !== a.from) h += shape(a, a.c || 'g', SHAPE_OP);
    if (this._sqH !== q) this.sqG.innerHTML = this._sqH = q;
    if (this._shapesH !== h) this.shG.innerHTML = this._shapesH = h;
    this._preview();
    // badge: only rebuilt when it actually changes, so its pop animation doesn't replay on every redraw
    const bk = this.badge && CLS[this.badge.cls] ? `${this.badge.sq}|${this.badge.cls}|${this.o}` : '';
    let bd = this.b.querySelector('.badge');
    if (bd && bd.dataset.k !== bk) { bd.remove(); bd = null; }
    if (bk && !bd) {
      const m = CLS[this.badge.cls]; const [x, y] = sqXY(this.badge.sq, this.o);
      const d = document.createElement('div'); d.className = 'badge'; d.dataset.k = bk; d.style.background = m.color;
      d.style.left = `${(x + 1) * 12.5}%`; d.style.top = `${y * 12.5}%`; d.innerHTML = m.icon || m.sym; d.title = m.label;
      this.b.append(d);
    }
  }
  _sqAt(e) {
    const r = this.b.getBoundingClientRect(); const x = Math.floor((e.clientX - r.left) / r.width * 8), y = Math.floor((e.clientY - r.top) / r.height * 8);
    if (x < 0 || x > 7 || y < 0 || y > 7) return null; return xySq(x, y, this.o);
  }
  /** put the dragged piece under the pointer */
  _follow(e) {
    const d = this.drag, s = d.r.width / 8;
    d.el.style.transform = `translate(${e.clientX - d.r.left - s / 2}px,${e.clientY - d.r.top - s / 2}px) scale(1.1)`;
  }
  /** abandon a drag (piece goes home); used when the position changes under it */
  _dropDrag(animate = true) {
    const d = this.drag; if (!d) return; this.drag = null;
    d.over && this.sqMap[d.over]?.classList.remove('hov');
    d.el.classList.remove('drag'); this.b.classList.remove('dragging');
    if (this.pcs[d.from]?.el === d.el) this._place(d.el, d.from, animate);
  }
  /** stop holding a piece: it glides back to its square and nothing stays selected */
  _cancelDrag() { this._dropDrag(true); this.sel = null; this._hl(); }
  /** a move that isn't allowed: flash the king if you're in check, so it's clear why */
  _nope() {
    if (!this.check || !this.movable) return;
    const k = this.sqMap[this.check]; if (!k) return;
    k.classList.remove('nope'); void k.offsetWidth; k.classList.add('nope');
  }
  _bind() {
    let rs = null;
    const shapeColor = e => e.shiftKey ? 'r' : e.altKey ? 'b' : e.ctrlKey || e.metaKey ? 'y' : 'g';
    // a right-click on one square paints it: red, or green / blue / yellow with shift / alt / ctrl
    const squareColor = e => e.shiftKey ? 'g' : e.altKey ? 'b' : e.ctrlKey || e.metaKey ? 'y' : 'r';
    this.b.addEventListener('contextmenu', e => e.preventDefault());
    this.b.addEventListener('pointerdown', e => {
      if (this.promo.classList.contains('on')) return;
      const sq = this._sqAt(e); if (!sq) return;
      if (e.button === 2) {
        // right-click: drops a held piece back home, cancels premoves, otherwise starts an arrow (drag) or a square highlight (release in place)
        if (this.drag) { this._cancelDrag(); return; }
        if (this.premoves.length) { this.cancelPremoves(); return; }
        rs = sq; this.drawing = { from: sq, to: null, c: shapeColor(e) }; this._preview();
        this.b.setPointerCapture(e.pointerId);
        return;
      }
      if (e.button !== 0) return;
      if (this.user.length) { this.user = []; this._shapes(); this.onShapes && this.onShapes(this.user); }
      // click-to-move onto a destination
      if (this.sel && this.sel !== sq && this._destsFor(this.sel).includes(sq)) { this._try(this.sel, sq); return; }
      if (!this._mode(sq)) {
        if (this.sel && this._mode(this.sel) === 'move') this._nope();
        if (this.premoves.length && !this.pos[sq]) this.cancelPremoves();
        this.sel = null; this._hl(); return;
      }
      const wasSel = this.sel === sq; this.sel = sq;
      const p = this.pcs[sq]; if (!p) { this._hl(); return; }
      // pick the piece up straight away, centred under the pointer
      this.drag = { from: sq, el: p.el, r: this.b.getBoundingClientRect(), wasSel, moved: false, sx: e.clientX, sy: e.clientY, over: null };
      p.el.classList.remove('anim'); p.el.classList.add('drag'); this.b.classList.add('dragging');
      this._follow(e); this._hl();
      this.b.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    this.b.addEventListener('pointermove', e => {
      if (rs) {
        const to = this._sqAt(e) || rs;
        if (this.drawing && this.drawing.to !== (to === rs ? null : to)) { this.drawing.to = to === rs ? null : to; this._preview(); }
        return;
      }
      const d = this.drag; if (!d) return;
      // right button pressed while a piece is held (browsers report it as a move, not a new pointerdown): put it back, like chess.com
      if (e.buttons & 2) { this._cancelDrag(); return; }
      if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 3) d.moved = true;
      this._follow(e);
      const over = d.moved ? this._sqAt(e) : null;
      if (over !== d.over) { d.over && this.sqMap[d.over]?.classList.remove('hov'); over && over !== d.from && this.sqMap[over]?.classList.add('hov'); d.over = over; }
    });
    const end = e => {
      if (rs) {
        if (e.button === 2) {
          const to = this._sqAt(e);
          if (to) {
            const c = to === rs ? squareColor(e) : shapeColor(e), k = this.user.findIndex(a => a.from === rs && (a.to || rs) === to);
            // same shape again removes it; same shape in another colour recolours it
            const had = k >= 0 ? this.user.splice(k, 1)[0] : null;
            if (!had || had.c !== c) this.user.push({ from: rs, to: to === rs ? null : to, c });
            this.onShapes && this.onShapes(this.user);
          }
        }
        rs = null; this.drawing = null; this._shapes();
        return;
      }
      const d = this.drag; if (!d) return;
      const to = this._sqAt(e);
      if (d.moved && to && to !== d.from && this._destsFor(d.from).includes(to)) {
        this.drag = null; d.over && this.sqMap[d.over]?.classList.remove('hov');
        d.el.classList.remove('drag'); this.b.classList.remove('dragging');
        this._try(d.from, to, true); return;
      }
      const offBoard = !to || to === d.from;
      this._dropDrag(!offBoard && d.moved); // dropped on an illegal square: glide back home
      if (d.moved && !offBoard) this._nope();
      if (!d.moved && d.wasSel) this.sel = null; // second click on the same piece deselects
      this._hl();
    };
    this.b.addEventListener('pointerup', end);
    this.b.addEventListener('pointercancel', () => { rs = null; this.drawing = null; this._shapes(); this._dropDrag(false); });
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape' || !document.body.contains(this.b)) return;
      if (this.premoves.length) this.cancelPremoves();
      else if (this.drag) { this._dropDrag(); this.sel = null; this._hl(); }
      else if (this.sel) { this.sel = null; this._hl(); }
    });
  }
  _try(from, to, dragged) {
    const p = this.pos[from];
    const promo = p && p[1] === 'P' && (to[1] === '8' || to[1] === '1');
    if (this._mode(from) === 'pre') { // queue it; premoves always promote to a queen
      this.premoves.push({ from, to, promotion: promo ? 'q' : undefined });
      this.sel = null;
      if (dragged) { const pc = this.pcs[from]; if (pc) this._place(pc.el, from, false); }
      this.setFen(this.realFen, !dragged); this._hl();
      return;
    }
    if (promo && !settings.autoQueen) { this._promo(from, to, dragged); return; }
    this.sel = null; this._hl();
    this._preMove(from, to, dragged);
    this.onMove(from, to, promo ? 'q' : undefined);
  }
  // show the moving piece at its new square instantly so it doesn't bounce back before the controller updates
  _preMove(from, to, dragged) {
    const p = this.pcs[from]; if (!p) return;
    if (this.pcs[to] && this.pcs[to] !== p) { this.pcs[to].el.remove(); }
    delete this.pcs[from]; this.pcs[to] = p; this._place(p.el, to, !dragged);
    const pos = { ...this.pos }; pos[to] = pos[from]; delete pos[from]; this.pos = pos;
  }
  _promo(from, to, dragged) {
    const color = this.pos[from][0]; const [x, y] = sqXY(to, this.o); const down = y === 0;
    const kinds = ['Q', 'N', 'R', 'B'];
    this.promo.innerHTML = `<div class="col" style="left:${x * 12.5}%;${down ? 'top:0' : 'bottom:0'}">${(down ? kinds : kinds.slice().reverse()).map(k => `<button class="pi ${color}${k}" data-k="${k.toLowerCase()}" aria-label="Promote to ${k}" style="width:100%;height:auto"></button>`).join('')}</div>`;
    this.promo.classList.add('on');
    const pcEl = this.pcs[from]?.el; if (pcEl) this._place(pcEl, from, false);
    this.promo.onclick = e => {
      const b = e.target.closest('button'); this.promo.classList.remove('on'); this.promo.innerHTML = '';
      if (!b) { this.sel = null; this._hl(); return; }
      this.sel = null; this._preMove(from, to, true); this.onMove(from, to, b.dataset.k);
    };
  }
}

export function destsOf(chess) {
  const m = new Map();
  for (const mv of chess.moves({ verbose: true })) { if (!m.has(mv.from)) m.set(mv.from, []); m.get(mv.from).push(mv.to); }
  return m;
}
export function kingSq(chess) {
  if (!chess.inCheck()) return null;
  const t = chess.turn(); for (const row of chess.board()) for (const s of row) if (s && s.type === 'k' && s.color === t) return s.square;
  return null;
}
export function evalBar(el) {
  el.innerHTML = `<div class="w"></div><span class="b"></span><span class="t"></span>`;
  return {
    set(winW, label, flipped) {
      el.classList.toggle('flip', !!flipped);
      el.firstElementChild.style.height = `${winW}%`;
      const top = el.querySelector('.b'), bot = el.querySelector('.t');
      const whiteAhead = winW >= 50;
      // label sits on the side that's ahead
      top.textContent = ''; bot.textContent = '';
      if (flipped) { (whiteAhead ? top : bot).textContent = label; top.style.color = whiteAhead ? '#2b2621' : '#f3efe8'; bot.style.color = whiteAhead ? '#2b2621' : '#f3efe8'; }
      else { (whiteAhead ? bot : top).textContent = label; top.style.color = '#f3efe8'; bot.style.color = '#2b2621'; }
    },
  };
}
