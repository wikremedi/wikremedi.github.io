// The ID card: tilts towards the pointer, flips, carries stickers, and frost you can brush off.
import { $, ARROW, clamp, make } from './kit.js';
import { play } from './sound.js';
import { stamps } from './stamps.js';
import { stickers } from './stickers.js';
import { flurry } from './flakes.js';
import { powder } from './powder.js';

export function card(stage) {
  const holder = $('.holder', stage), box = $('.card', stage), hit = $('.card-hit', stage), turn = $('.card-turn', stage), flip = $('.flip', stage), words = $('#card-words');
  const [front, back] = turn.children, name = holder.dataset.name, about = words.textContent;
  const marks = stamps(back), peel = stickers(stage, () => { label(); nudge(); });
  let open = false, down = null, pressed = false, frost = null, hint = null, sky = null;

  const label = () => hit.setAttribute('aria-label', peel.open ? 'Close sticker sheet' : open ? `Show front of ${name}’s ID` : `Show ${name}’s passport stamps`);
  function show(next) {
    open = next; lampOff();
    turn.dataset.back = open;
    front.setAttribute('aria-hidden', open); back.setAttribute('aria-hidden', !open);
    for (const b of [hit, flip]) b.setAttribute('aria-pressed', open);
    words.textContent = open ? 'Visas. Use the arrow keys to explore the passport stamps and Escape to close the enlargement.' : about;
    peel.turned(open); marks.enable(open);
    label(); nudge();
  }
  function turnOver() {
    play('flip', open ? .93 : 1);
    frost?.lift();
    if (open && location.hash === '#stamps') history.replaceState(history.state, '', '#id');
    show(!open);
  }

  /* tilt */
  const VARS = ['--rx', '--ry', '--lx', '--ly', '--band'];
  function lean(e) {
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 7) pressed = false;
    if (open || peel.open) return;
    const r = box.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    frost?.at(x, y);
    const v = [`${clamp((.5 - y) * 12, -6, 6)}deg`, `${clamp((x - .5) * 16, -8, 8)}deg`, `${135 * x - 15}%`, `${140 * y - 22}%`, `${(1 - x) * 100}%`];
    VARS.forEach((k, i) => box.style.setProperty(k, v[i]));
    box.style.setProperty('--ux', `${100 * x}%`); box.style.setProperty('--uy', `${100 * y}%`); box.dataset.lit = ''; // the lamp, see .uv
  }
  const lampOff = () => { delete box.dataset.lit; };
  function settle() { down = null; frost?.lift(); lampOff(); for (const k of VARS) box.style.removeProperty(k); }
  const shimmer = () => { if (!open && !peel.open) play('foil'); };
  hit.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && matchMedia('(any-hover: hover)').matches) shimmer(); });
  hit.addEventListener('focus', () => { if (hit.matches(':focus-visible')) shimmer(); });
  box.addEventListener('pointerdown', () => { pressed = false; }, true);
  hit.addEventListener('pointerdown', e => {
    if (e.isPrimary && e.pointerType !== 'mouse') shimmer();
    hit.setPointerCapture(e.pointerId); down = { x: e.clientX, y: e.clientY }; pressed = true;
  });
  box.addEventListener('pointerdown', lean);
  box.addEventListener('pointermove', lean);
  box.addEventListener('pointerleave', settle);
  box.addEventListener('pointercancel', settle);
  box.addEventListener('pointerup', e => { down = null; if (e.pointerType !== 'mouse') settle(); });
  hit.addEventListener('click', e => { if (e.detail && !pressed) return; pressed = false; if (peel.open) peel.show(false); else turnOver(); });
  flip.addEventListener('click', () => { if (peel.open) peel.show(false, false); turnOver(); });

  /* #stamps opens the back, #stickers the sheet */
  function fromHash() {
    if (location.hash === '#stickers') { if (open) show(false); peel.show(true); }
    else if (location.hash === '#stamps') { peel.show(false, false); if (!open) show(true); hit.focus({ preventScroll: true }); }
  }
  addEventListener('hashchange', fromHash); fromHash();

  /* snow */
  let brushed = false;
  function nudge() {
    const want = sky && !open && !brushed && !peel.open;
    if (want && !hint) { hint = make('span', 'hint', ARROW + 'Brush off the snow'); hint.setAttribute('aria-hidden', 'true'); holder.append(hint); }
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
      } else {
        sky.stop(); $('.flakes', stage).remove(); frost?.stop(); $('.powder-card', stage)?.remove(); frost = sky = null;
      }
      nudge();
    },
  };
}
