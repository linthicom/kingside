// Profile: level, stats, achievements, characters beaten, game history, settings.
import { $, $$, esc, store, avatar, settings, saveSettings, modal, copyText, fmtDate, toast } from './util.js';
import { P, save, ACH, level, title, xpFor, streakNow } from './progress.js';
import { BOTS } from './bots.js';
import { app } from './app.js';

const THEMES = ['walnut', 'ocean', 'slate', 'rose', 'sand', 'ice', 'coral', 'ink'];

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

export function mount(el) {
  const render = () => {
    const l = level(), a = xpFor(l), b = xpFor(l + 1), pct = Math.round((P.xp - a) / (b - a) * 100);
    const g = P.games, wins = g.filter(x => x.out === 'win').length, losses = g.filter(x => x.out === 'loss').length, draws = g.filter(x => x.out === 'draw').length;
    const got = ACH.filter(x => P.ach[x.id]).length;
    el.innerHTML = `
    <div class="pf">
      <section class="card pf-hd">
        <div class="pf-lvl"><span class="ring" style="--p:${pct}"><b>${l}</b></span></div>
        <div style="flex:1;min-width:220px">
          <h1 style="margin:0;font-size:clamp(28px,3.4vw,40px)">${esc(title(l))}</h1>
          <div class="mut small" style="margin:4px 0 10px">Level ${l} · ${P.xp - a} / ${b - a} XP to level ${l + 1}</div>
          <div class="xpbar"><i style="width:${pct}%"></i></div>
        </div>
        <div class="stats" style="margin:0">
          <div class="stat"><b>${streakNow()}</b><span>Day streak · best ${P.streak.best}</span></div>
          <div class="stat"><b>${got}<span style="font-size:18px;color:var(--dim)">/${ACH.length}</span></b><span>Achievements</span></div>
        </div>
      </section>

      <section class="sec">
        <div class="tiles pf-stats">
          ${[[g.length, 'Games played'], [`${wins} / ${losses} / ${draws}`, 'Wins / losses / draws'], [Math.round(P.puzzle.rating), 'Puzzle rating'], [P.puzzle.solved, 'Puzzles solved'], [P.puzzle.rushBest, 'Best Puzzle Rush'], [P.reviews, 'Games reviewed']].map(([v, t]) => `<div class="tile"><b style="font-size:28px">${v}</b><span class="mut small">${t}</span></div>`).join('')}
        </div>
      </section>

      <section class="sec">
        <div class="hd"><h2>Achievements</h2></div>
        <div class="ach">${ACH.map(x => `<div class="a ${P.ach[x.id] ? 'got' : ''}"><span class="ico">${esc(x.i)}</span><div><b>${esc(x.n)}</b><span>${esc(x.d)}</span></div></div>`).join('')}</div>
      </section>

      <section class="sec">
        <div class="hd"><h2>Characters beaten</h2><span class="mut">${Object.keys(P.botWins).length} of ${BOTS.length}</span></div>
        <div class="beaten">${BOTS.map(x => `<a href="#play" data-bot="${x.id}" class="${P.botWins[x.id] ? 'got' : ''}" title="${esc(x.name)} · ${x.rating}${P.botWins[x.id] ? ` · beaten ${P.botWins[x.id]}×` : ''}">${avatar(x.av, 56)}</a>`).join('')}</div>
      </section>

      <section class="sec">
        <div class="hd"><h2>Game history</h2></div>
        <div class="glist" id="hist" style="max-height:none"></div>
      </section>

      <section class="sec">
        <div class="hd"><h2>Settings</h2></div>
        <div class="grid2">
          <div class="card">
            <div class="opt" style="margin-top:0"><span>Board</span>
              <div class="themes">${THEMES.map(t => `<button class="th th-${t} ${settings.theme === t ? 'on' : ''}" data-t="${t}" aria-label="${t} board" title="${t}"><i></i><i></i><i></i><i></i></button>`).join('')}</div>
            </div>
            <div class="opt"><span>Piece speed</span><div class="seg" id="s-anim">${[[0, 'Instant'], [100, 'Fast'], [160, 'Normal'], [260, 'Slow']].map(([v, t]) => `<button data-v="${v}" class="${settings.anim === v ? 'on' : ''}">${t}</button>`).join('')}</div></div>
          </div>
          <div class="card">
            ${[['sound', 'Sound'], ['coords', 'Board coordinates'], ['dots', 'Show legal moves'], ['autoQueen', 'Always promote to a queen']].map(([k, t]) => `<label class="toggle"><span>${t}</span><input type="checkbox" data-k="${k}" ${settings[k] ? 'checked' : ''}></label>`).join('')}
          </div>
        </div>
        <div class="card" style="margin-top:16px">
          <div class="row" style="justify-content:space-between">
            <div><b>Your data</b><div class="mut small">Everything is saved in this browser only.</div></div>
            <div class="row"><button class="btn sm" id="exp">Copy backup</button><button class="btn sm" id="imp">Restore backup</button><button class="btn sm" id="reset" style="color:var(--bad)">Reset progress</button></div>
          </div>
        </div>
      </section>
    </div>`;
    gameRows($('#hist', el), P.games);
    $$('[data-bot]', el).forEach(x => x.onclick = () => { const p = store.get('playPrefs', {}); p.bot = x.dataset.bot; store.set('playPrefs', p); });
    $$('.th', el).forEach(x => x.onclick = () => { settings.theme = x.dataset.t; saveSettings(); render(); });
    $$('#s-anim button', el).forEach(x => x.onclick = () => { settings.anim = +x.dataset.v; saveSettings(); render(); });
    $$('.toggle input', el).forEach(x => x.onchange = () => { settings[x.dataset.k] = x.checked; saveSettings(); });
    $('#exp', el).onclick = () => copyText(JSON.stringify({ kingside: 1, progress: P, settings }, null, 0));
    $('#imp', el).onclick = () => modal(`<h2>Restore a backup</h2><p class="mut small">Paste the text from “Copy backup”. This replaces your current progress.</p><textarea id="bk" placeholder='{"kingside":1,...}'></textarea><div class="row" style="margin-top:12px"><button class="btn pri" id="go">Restore</button><button class="btn ghost" id="no">Cancel</button></div>`, (d, close) => {
      $('#no', d).onclick = close;
      $('#go', d).onclick = () => {
        try {
          const j = JSON.parse($('#bk', d).value);
          if (!j.progress || !Array.isArray(j.progress.games)) throw new Error('not a Kingside backup');
          for (const k of Object.keys(P)) delete P[k];
          Object.assign(P, j.progress); save();
          if (j.settings) { Object.assign(settings, j.settings); saveSettings(); }
          close(); toast('Backup restored'); render();
        } catch (e) { toast('That doesn’t look like a Kingside backup'); }
      };
    });
    $('#reset', el).onclick = () => modal(`<h2>Reset all progress?</h2><p class="mut">This deletes your level, XP, achievements, game history and puzzle rating from this browser. It can’t be undone unless you copied a backup first.</p><div class="row"><button class="btn pri" id="y" style="background:var(--bad)">Delete everything</button><button class="btn ghost" id="n">Keep it</button></div>`, (d, close) => {
      $('#n', d).onclick = close;
      $('#y', d).onclick = () => { store.del('progress'); store.del('game'); location.hash = 'home'; location.reload(); };
    });
  };
  render();
}
