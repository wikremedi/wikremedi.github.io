// Small helpers shared by the scripts.
export const clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;
export const ease = v => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const isDark = () => document.documentElement.dataset.theme === 'dark';
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export function make(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; }

// Repeatable random numbers, so the same snow falls every time.
export function dice(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
