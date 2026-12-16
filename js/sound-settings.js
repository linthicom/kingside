// Sound settings block: on/off, pack picker with previews, volume. Mounted by the profile settings page.
import { esc, settings, saveSettings, sound, SOUND_PACKS } from './util.js';

const CSS = `
.snd{display:grid;gap:10px}
.snd-packs{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:6px}
.snd-pack{display:flex;align-items:center;gap:10px;padding:8px 8px 8px 12px;border-radius:10px;background:var(--s1);border:1px solid var(--line);cursor:pointer;text-align:left;color:var(--ink);font:inherit;transition:background .15s,border-color .15s}
.snd-pack:hover{background:var(--s2)}
.snd-pack.on{border-color:var(--acc);background:var(--s2)}
.snd-pack .nm{flex:1;min-width:0;display:grid;gap:2px}
.snd-pack .nm b{font-weight:600;font-size:14px}
.snd-pack .nm span{font-size:12px;line-height:1.3;color:var(--mut)}
.snd-pack .btn.sm{min-height:32px;min-width:32px;padding:0 10px;flex:none}
.snd-vol{display:flex;align-items:center;gap:12px;min-height:44px;font-weight:600}
.snd-vol input{flex:1;accent-color:var(--acc);min-width:0}
.snd-vol output{min-width:3.2em;text-align:right;font-variant-numeric:tabular-nums;color:var(--mut);font-weight:500}
.snd.off .snd-packs,.snd.off .snd-vol{opacity:.5}
`;
function injectCss() {
  if (document.getElementById('snd-css')) return;
  const s = document.createElement('style'); s.id = 'snd-css'; s.textContent = CSS;
  document.head.appendChild(s);
}

/** Renders the sound settings into `container` (replacing its contents). Changes save immediately. */
export function mountSoundSettings(container) {
  injectCss();
  const pct = v => Math.round(v * 100) + '%';
  const vol = +settings.volume >= 0 ? +settings.volume : 0.6;
  container.innerHTML = `<div class="snd${settings.sound ? '' : ' off'}">
    <label class="toggle"><span>Sound</span><input type="checkbox" data-snd="on" ${settings.sound ? 'checked' : ''}></label>
    <div class="snd-packs" role="radiogroup" aria-label="Sound pack">${SOUND_PACKS.map(p => `
      <div class="snd-pack${p.id === settings.soundPack ? ' on' : ''}" role="radio" tabindex="0" aria-checked="${p.id === settings.soundPack}" data-pack="${p.id}">
        <span class="nm"><b>${esc(p.name)}</b><span>${esc(p.desc)}</span></span>
        <button type="button" class="btn sm" data-preview="${p.id}" title="Preview ${esc(p.name)}" aria-label="Preview ${esc(p.name)}">&#9654;</button>
      </div>`).join('')}</div>
    <label class="snd-vol"><span>Volume</span><input type="range" min="0" max="1" step="0.05" value="${vol}" data-snd="vol"><output>${pct(vol)}</output></label>
  </div>`;
  const root = container.firstElementChild;
  const onBox = root.querySelector('[data-snd=on]'), volIn = root.querySelector('[data-snd=vol]'), out = root.querySelector('output');

  onBox.onchange = () => {
    settings.sound = onBox.checked; saveSettings();
    root.classList.toggle('off', !settings.sound);
    if (settings.sound) sound.test('move');
  };
  const choose = id => {
    settings.soundPack = id; saveSettings();
    root.querySelectorAll('.snd-pack').forEach(el => { const on = el.dataset.pack === id; el.classList.toggle('on', on); el.setAttribute('aria-checked', on); });
  };
  root.querySelector('.snd-packs').addEventListener('click', e => {
    const pv = e.target.closest('[data-preview]');
    if (pv) { e.stopPropagation(); sound.preview(pv.dataset.preview); return; }
    const card = e.target.closest('[data-pack]');
    if (card) { choose(card.dataset.pack); sound.preview(card.dataset.pack); }
  });
  root.querySelector('.snd-packs').addEventListener('keydown', e => {
    const card = e.target.closest('[data-pack]');
    if (card && e.target === card && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); choose(card.dataset.pack); sound.preview(card.dataset.pack); }
  });
  volIn.oninput = () => { settings.volume = +volIn.value; out.textContent = pct(settings.volume); };
  // save and play a sample once the slider is let go, so dragging doesn't fire a burst of clicks
  volIn.onchange = () => { settings.volume = +volIn.value; saveSettings(); sound.test('move'); };
  return root;
}
