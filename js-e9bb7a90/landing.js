// The snow lands on the heading: lumps fall from above, burst against the words from the top down, and leave the snow behind them.
import { clamp, dice, ease, isDark, still } from './kit.js';
import { drop } from './shortcuts.js';

const TILE = 96, FIRST = 530, SWEEP = 310, END = 1340;
const picture = src => Object.assign(new Image(), { src });
const mask = (el, name, value) => { for (const p of ['-webkit-mask-', 'mask-']) value ? el.style.setProperty(p + name, value) : el.style.removeProperty(p + name); };

// Ask for the pictures early, start when the words come into view. `ball` stands in until they have loaded.
export function landing(layer, heading, ball) {
  const sheet = picture('/img/snow/lumps.webp?v=da104cc3'), edge = picture('/img/snow/edge.webp?v=c63591a9');
  const section = heading.closest('section'); if (!still()) section.dataset.drop = 'waiting'; // the buttons stay up there until it starts
  let lumps = null, buttons = null, from = 0, L, h, dim, has;
  const clean = () => { lumps = null; buttons?.end(); buttons = null; delete section.dataset.drop; for (const n of ['image', 'size', 'repeat', 'position']) mask(layer, n); };
  return {
    get falling() { return !!lumps; },
    start(tall) {
      const rnd = dice(228), rows = [], walk = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT), range = new Range();
      L = layer.getBoundingClientRect(); h = heading.getBoundingClientRect(); dim = isDark() ? .76 : 1; has = sheet.complete && sheet.naturalWidth > 0;
      while (walk.nextNode()) { range.selectNodeContents(walk.currentNode); rows.push(...[...range.getClientRects()].filter(r => r.width)); }
      const k = Math.min(1, h.height / 160), wide = clamp(.16 * h.width, 40, 120);
      lumps = rows.flatMap(r => Array.from({ length: Math.ceil(.92 * (r.width + 24)) }, () => {
        const side = 2 * rnd() - 1, x = r.left + r.width * rnd() + side * wide * rnd() ** 2, y = r.top - h.top + r.height * (.12 + .83 * rnd() ** 2), size = k * (1.9 + 4.2 * rnd() + 24 * rnd() ** 4);
        return {
          x, y, size, tile: TILE * (1 + Math.floor(7 * rnd())), top: -size - rnd() * Math.min(150, .17 * tall), fall: 448 + 175 * rnd(), sway: 140 * (rnd() - .5),
          hit: FIRST + SWEEP * (y - 14 * Math.sin(21.5 * x / L.width)) / h.height + 185 * (rnd() - .5), after: 140 + 280 * rnd(), kick: side * k * (15 + 92 * rnd()),
        };
      }));
      mask(layer, 'image', edge.complete && edge.naturalWidth ? 'url(/img/snow/edge.webp?v=c63591a9)' : 'linear-gradient(#000 46%, transparent 54%)');
      mask(layer, 'size', '100% 200%'); mask(layer, 'repeat', 'no-repeat');
      buttons = drop(section, h, FIRST, SWEEP); buttons.at(0, h.top); section.dataset.drop = 'falling'; from = performance.now();
    },
    // One picture of it; `top` is where the heading is now. True when the last lump is gone.
    draw(g, now, top) {
      const t = Math.max(0, now - from), front = h.top - L.top + (t - FIRST) * h.height / SWEEP;
      mask(layer, 'position', `center ${100 * clamp(1 - front / L.height, 0, 1)}%`); layer.style.opacity = ease((t - 120) / 290);
      buttons.at(t, top); g.save();
      for (const l of lumps) {
        const since = t - l.hit; if (since < -l.fall || since > l.after) continue;
        const down = Math.min(1, 1 + since / l.fall), burst = Math.max(0, since / l.after), fell = down * (.18 + .82 * down);
        const x = l.x + l.sway * (1 - down) + l.kick * burst * (1.6 - .6 * burst), y = l.top + (top + l.y - l.top) * fell - .0011 * l.after ** 2 * burst * (1 - burst);
        const r = l.size * (1 - .84 * Math.sqrt(burst)), seen = dim * ease(5 * down) * (1 - ease(burst));
        if (has && l.size > 15) { const p = l.size * (1.7 + 1.8 * burst); g.globalAlpha = seen * (.34 + .66 * ease(6 * burst)); g.drawImage(sheet, 0, 0, TILE, TILE, x - p, y - p * (1.7 - burst), 2 * p, 2 * p); }
        g.globalAlpha = seen; const smear = burst ? 0 : 2.5 * down;
        if (has && r > 4) g.drawImage(sheet, l.tile, 0, TILE, TILE, x - r, y - r - smear, 2 * r, 2 * r + smear); else g.drawImage(ball, x - r, y - r, 2 * r, 2 * r);
      }
      g.restore();
      return t >= END;
    },
    end() { clean(); layer.style.opacity = 1; },
    reset() { clean(); layer.style.opacity = ''; },
  };
}
