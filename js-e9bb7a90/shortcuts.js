// Now and then a few glossy buttons come down with the snow: short cuts to the rest of the page.
import { $, $$, clamp } from './kit.js';
import { keySound } from './sound.js';

const any = n => Math.floor(Math.random() * n), about = n => Math.round((2 * Math.random() - 1) * n);

// One draw each time the page is opened: one visit in four gets one to three of them. They stay when it snows again.
// `alexwik-buttons` in the storage fixes the number, for tests and photographs.
export function shortcuts(section, blow) {
  let count = any(4) ? 0 : 1 + any(3); try { count = +(localStorage.getItem('alexwik-buttons') ?? count); } catch {}
  if (!count) return;
  const nav = $('#buttons', section).content.firstElementChild.cloneNode(true), all = $$('a', nav), spots = ['upper-left', 'top', 'upper-right', 'lower-left', 'lower-right'], take = list => list.splice(any(list.length), 1)[0];
  for (let i = 1; i <= count && spots.length; i++) {
    const a = take(all); a.dataset.spot = take(spots); a.style.cssText = `--dx:${about(4)}%;--dy:${about(9)}px;--tilt:${about(13)}deg`;
    keySound(a, .94 + .045 * i); if (a.hash === '#about' && !a.target) a.addEventListener('click', blow);
  }
  for (const a of all) a.remove();
  section.append(nav);
}

// The fall. Each button lands when the snow around it does, hops once and lies still. `h` is the heading; `top` where it is now.
export function drop(section, h, first, sweep) {
  const all = $$('.drops a', section).map((a, i) => { const r = a.getBoundingClientRect(); return { a, low: r.bottom - h.top, side: r.left + r.width / 2 < h.left + h.width / 2 ? -1 : 1, lands: first + sweep * clamp((r.top + r.height / 2 - h.top) / h.height, 0, 1) + 44 * i, takes: 490 + 24 * i }; });
  for (const { a } of all) a.dataset.air = '';
  return {
    at(t, top) {
      for (const { a, low, side, lands, takes } of all) {
        const since = t - lands; if (since >= 220) { rest(a); continue; }
        const down = clamp(1 + since / takes, 0, 1), up = 1 - down * (.18 + .82 * down), b = Math.max(0, since / 220), hop = 4 * b * (1 - b);
        a.style.setProperty('--fall', `translate3d(${side * (24 * up + 3 * hop)}px, ${-(top + low + 12) * up - 12 * hop}px, 0) rotate(${side * (24 * up - 5 * hop)}deg)`);
      }
    },
    end() { for (const { a } of all) rest(a); },
  };
}
const rest = a => { if (a.dataset.air === undefined) return; delete a.dataset.air; a.style.removeProperty('--fall'); };
