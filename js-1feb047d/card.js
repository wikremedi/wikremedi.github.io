// The ID card: tilts towards the pointer, flips, and carries frost you can brush off.
import { $, clamp, make } from './kit.js';
import { stamps } from './stamps.js';
import { flurry } from './flakes.js';
import { powder } from './powder.js';

const ARROW = '<svg width="47" height="39" viewBox="0 0 47 39" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><path d="M3 32c30-1 22-23 12-13-7 8 12 13 27-14M32 8l11-5 1 11"/></svg>';

export function card(stage) {
  const box = $('.card', stage), hit = $('.card-hit', stage), turn = $('.card-turn', stage), flip = $('.flip', stage), words = $('#card-words');
  const [front, back] = turn.children, name = $('.fields', stage).firstElementChild.lastChild.textContent;
  const about = words.textContent, marks = stamps(back);
  let open = false, down = null, dragged = false, frost = null, hint = null, sky = null;

  function show(next) {
    open = next;
    turn.dataset.back = open;
    front.setAttribute('aria-hidden', open); back.setAttribute('aria-hidden', !open);
    for (const b of [hit, flip]) b.setAttribute('aria-pressed', open);
    hit.setAttribute('aria-label', open ? `Show front of ${name}’s ID` : `Show ${name}’s passport stamps`);
    words.textContent = open ? 'Visas. Use the arrow keys to explore the passport stamps and Escape to close the enlargement.' : about;
    marks.enable(open);
    nudge();
  }
  function turnOver() {
    frost?.lift();
    if (open && location.hash === '#stamps') history.replaceState(history.state, '', '#id');
    show(!open);
  }

  /* tilt */
  const VARS = ['--rx', '--ry', '--lx', '--ly', '--band'];
  function lean(e) {
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 7) dragged = true;
    if (open) return;
    const r = box.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    frost?.at(x, y);
    const v = [`${clamp((.5 - y) * 12, -6, 6)}deg`, `${clamp((x - .5) * 16, -8, 8)}deg`, `${135 * x - 15}%`, `${140 * y - 22}%`, `${(1 - x) * 100}%`];
    VARS.forEach((k, i) => box.style.setProperty(k, v[i]));
  }
  function settle() { down = null; frost?.lift(); for (const k of VARS) box.style.removeProperty(k); }
  hit.addEventListener('pointerdown', e => { hit.setPointerCapture(e.pointerId); down = { x: e.clientX, y: e.clientY }; dragged = false; });
  box.addEventListener('pointerdown', lean);
  box.addEventListener('pointermove', lean);
  box.addEventListener('pointerleave', settle);
  box.addEventListener('pointercancel', settle);
  box.addEventListener('pointerup', e => { down = null; if (e.pointerType !== 'mouse') settle(); });
  hit.addEventListener('click', e => { if (!(e.detail && dragged)) turnOver(); });
  flip.addEventListener('click', e => { if (!e.detail && !open) hit.focus({ preventScroll: true }); turnOver(); });

  /* a link to #stamps opens the back */
  const fromHash = () => { if (location.hash === '#stamps') { if (!open) show(true); hit.focus({ preventScroll: true }); } };
  addEventListener('hashchange', fromHash); fromHash();

  /* snow */
  let brushed = false;
  function nudge() {
    const want = sky && !open && !brushed;
    if (want && !hint) { hint = make('span', 'hint', ARROW + 'Brush off the snow'); hint.setAttribute('aria-hidden', 'true'); $('.holder', stage).append(hint); }
    if (!want && hint) { hint.remove(); hint = null; }
  }
  return {
    snow(on) {
      if (on === !!sky) return;
      if (on) {
        brushed = false;
        const flakes = make('canvas', 'flakes'); flakes.setAttribute('aria-hidden', 'true'); stage.prepend(flakes);
        const layer = make('span', 'powder powder-card', '<canvas class="cover" width="1080" height="636"></canvas><canvas class="spray" width="1260" height="816"></canvas>');
        layer.setAttribute('aria-hidden', 'true'); front.append(layer);
        sky = flurry(flakes);
        frost = powder({ cover: layer.firstChild, spray: layer.lastChild, done() { brushed = true; nudge(); setTimeout(() => layer.remove(), 700); frost = null; } });
        frost.layer = layer;
      } else {
        sky.stop(); $('.flakes', stage).remove(); frost?.stop(); $('.powder-card', stage)?.remove(); frost = sky = null;
      }
      nudge();
    },
  };
}
