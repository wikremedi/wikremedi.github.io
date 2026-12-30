// The passport stamps. Pointing at one brings it to full size and the others make room.
import { $, $$, clamp } from './kit.js';
import { play } from './sound.js';

const W = 518, FULL = { round: 168, square: 150, wide: 206 };
const FIELD = { left: 14, right: W - 14, top: 46, bottom: 292 };
const reach = s => s.w * ({ round: .5, wide: .58, square: .67 })[s.shape]; // how much room a small stamp takes

// Where everything goes when stamp `k` is open.
function makeRoom(all, k) {
  const me = all[k], full = FULL[me.shape], round = me.shape === 'round', pad = round ? 0 : 3;
  const half = { x: full / 2 + pad, y: full / (me.shape === 'wide' ? 2.9 : 2) + pad };
  // Keep a gap at the edges for the neighbours, unless the stamp already sits in the outer row or column.
  const gapY = round ? 28 : 40;
  const at = {
    x: clamp(me.x, FIELD.left + half.x + (me.x < 90 ? 0 : 43), FIELD.right - half.x - (me.x > 422 ? 0 : 43)),
    y: clamp(me.y, FIELD.top + half.y + (me.y < 110 ? 0 : gapY), FIELD.bottom - half.y - (me.y > 230 ? 0 : gapY)),
  };
  const placed = all.map((s, i) => {
    if (i === k) return { ...s, ...at, w: full, a: s.a * .14, lag: 0 };
    const dx = s.x - me.x, dy = s.y - me.y, d = Math.hypot(dx, dy) || 1, near = Math.exp(-Math.max(0, d - 60) / 125);
    return {
      ...s, lag: Math.round(85 * (1 - near)),
      x: s.x + near * (.56 * (at.x - me.x) + 38 * dx / d), y: s.y + near * (.56 * (at.y - me.y) + 31 * dy / d),
      w: s.w * (.78 - .34 * near), a: s.a + 7 * near * (dy - dx) / d,
    };
  });
  const small = placed.filter((_, i) => i !== k);
  const room = small.map(reach);
  const hold = (s, r) => { s.x = clamp(s.x, FIELD.left + r, FIELD.right - r); s.y = clamp(s.y, FIELD.top + r, FIELD.bottom - r); };
  // The nearer way out of the open stamp on one axis, if there is room for it inside the card.
  const exit = (v, lo, hi, min, max) => lo < min ? (hi <= max ? hi : null) : hi > max || v - lo <= hi - v ? lo : hi;

  for (let round48 = 0; round48 < 48; round48++) {
    let moved = 0;
    small.forEach((s, i) => {
      const r = room[i], from = { x: s.x, y: s.y };
      for (let j = 0; j < i; j++) {
        const o = small[j], dx = o.x - s.x, dy = o.y - s.y, need = r + room[j] + 5, d = Math.hypot(dx, dy);
        if (d >= need) continue;
        const push = (need / (d || 1) - 1) / 2;
        s.x -= dx * push; s.y -= dy * push; o.x += dx * push; o.y += dy * push;
      }
      hold(s, r);
      const dx = s.x - at.x, dy = s.y - at.y, gap = r + 4;
      if (round) {
        const d = Math.hypot(dx, dy), need = half.x + gap;
        if (d < need) { s.x = at.x + dx * need / (d || 1); s.y = at.y + dy * need / (d || 1); hold(s, r); }
      } else if (Math.abs(dx) < half.x + gap && Math.abs(dy) < half.y + gap) {
        const x = exit(s.x, at.x - half.x - gap, at.x + half.x + gap, FIELD.left + r, FIELD.right - r);
        const y = exit(s.y, at.y - half.y - gap, at.y + half.y + gap, FIELD.top + r, FIELD.bottom - r);
        if (x !== null && (y === null || Math.abs(x - s.x) < Math.abs(y - s.y))) s.x = x; else if (y !== null) s.y = y;
      }
      moved = Math.max(moved, Math.abs(from.x - s.x), Math.abs(from.y - s.y));
    });
    if (moved < .02) break;
  }
  return placed;
}

export function stamps(side) {
  const bar = $('.stamps', side), buttons = $$('.stamp', bar), title = $('.visas', side).lastElementChild;
  const rest = buttons.map(b => {
    const v = n => parseFloat(b.style.getPropertyValue(n)), shape = b.dataset.shape;
    return { shape, x: v('--x') * W / 100, y: v('--y') * W / 100, w: v('--s') * FULL[shape], a: v('--a'), lag: 0 };
  });
  // Rows, for the up and down keys.
  const row = []; let r = 0; rest.forEach((s, i) => { if (i && s.x < rest[i - 1].x) r++; row[i] = r; });
  const memo = new Map([[null, rest]]);
  let on = false, open = null, wait = null, pointer = '';

  function set(k) {
    if (k === open) return;
    open = k;
    if (!memo.has(k)) memo.set(k, makeRoom(rest, k));
    memo.get(k).forEach((s, i) => {
      const b = buttons[i], css = b.style;
      css.setProperty('--x', `${100 * s.x / W}cqw`); css.setProperty('--y', `${100 * s.y / W}cqw`);
      css.setProperty('--s', s.w / FULL[s.shape]); css.setProperty('--a', `${s.a}deg`); css.setProperty('--lag', `${s.lag}ms`);
      b.setAttribute('aria-pressed', i === k);
    });
    title.textContent = k === null ? '' : buttons[k].getAttribute('aria-label');
    if (on && k !== null) play('stamp', .95 + (k % 5) * .025);
  }
  const forget = () => { clearTimeout(wait?.timer); wait = null; };
  // Hovering opens after a moment, and leaving closes a bit later, so crossing the card doesn't flicker.
  function soon(k, x, y) {
    if (wait && wait.k === k && (k === null || Math.hypot(wait.x - x, wait.y - y) < 10)) return;
    forget();
    if (k === open) return;
    wait = { k, x, y, timer: setTimeout(() => { wait = null; set(k); }, k === null ? 175 : 48) };
  }
  const tabStop = k => buttons.forEach((b, i) => { b.tabIndex = i === k ? 0 : -1; });
  const nextRow = (k, step) => rest.reduce((best, s, i) => row[i] !== row[k] + step ? best : best === null || Math.abs(s.x - rest[k].x) < Math.abs(rest[best].x - rest[k].x) ? i : best, null) ?? k;

  bar.addEventListener('focusout', e => { forget(); if (!bar.contains(e.relatedTarget)) set(null); });
  bar.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { forget(); set(null); } });
  bar.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && e.target === bar) soon(null, e.clientX, e.clientY); });
  bar.addEventListener('pointerdown', e => { if (e.target === bar) set(null); });
  buttons.forEach((b, k) => {
    b.addEventListener('pointerdown', e => { pointer = e.pointerType; });
    b.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') soon(k, e.clientX, e.clientY); });
    b.addEventListener('focus', () => { forget(); tabStop(k); if (b.matches(':focus-visible')) set(k); });
    b.addEventListener('click', e => { tabStop(k); set(e.detail && pointer === 'mouse' ? k : open === k ? null : k); });
    b.addEventListener('keydown', e => {
      const to = { ArrowRight: k + 1, ArrowLeft: k - 1, ArrowDown: nextRow(k, 1), ArrowUp: nextRow(k, -1), Home: 0, End: buttons.length - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      const n = clamp(to, 0, buttons.length - 1);
      buttons[n].focus({ preventScroll: true }); set(n);
    });
  });
  document.addEventListener('pointerdown', e => { if (!on) return; forget(); if (!bar.contains(e.target)) set(null); });
  document.addEventListener('keydown', e => { if (on && e.key === 'Escape') { forget(); set(null); } });
  return { enable(yes) { on = yes; for (const b of buttons) b.disabled = !yes; if (!yes) { forget(); set(null); } } };
}
