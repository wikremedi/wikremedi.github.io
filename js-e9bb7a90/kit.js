// Small helpers shared by the scripts.
export const clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;
export const ease = v => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const isDark = () => document.documentElement.dataset.theme === 'dark';
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
// The looped arrow of the handwritten hints.
export const ARROW = '<svg width="47" height="39" viewBox="0 0 47 39" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><path d="M3 32c30-1 22-23 12-13-7 8 12 13 27-14M32 8l11-5 1 11"/></svg>';
export function make(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; }

// Runs a job once, when the element comes within `margin` pixels of the window. A busy page reports several changes at a time, so all of them count.
export function near(el, margin, job) { new IntersectionObserver((list, eye) => { if (list.some(e => e.isIntersecting)) { eye.disconnect(); job(); } }, { rootMargin: `${margin}px 0px` }).observe(el); }

// Repeatable random numbers, so the same snow falls every time.
export function dice(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
