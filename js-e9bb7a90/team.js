// The middle of the heading rolls through its other names, when it has any.
import { make, still } from './kit.js';

export function team(button) {
  if (!button) return { cover() {}, reveal() {} };
  const words = JSON.parse(button.dataset.words);
  let now = 0, before = 0, mode = null, timer = 0, covered = true;

  function draw() {
    const rolling = !covered && now !== before;
    button.replaceChildren();
    if (rolling) { const o = make('span', 'out'); o.setAttribute('aria-hidden', 'true'); o.textContent = words[before]; button.append(o); }
    const i = make('span', rolling ? 'in' : ''); i.textContent = words[now];
    if (rolling) i.addEventListener('animationend', () => { before = now; draw(); }, { once: true });
    button.append(i);
    button.setAttribute('aria-label', words[now]);
  }
  function to(k, keep) { clearTimeout(timer); if (!keep) mode = null; if (k === now) return; before = now; now = k; draw(); if (keep) play(); }
  function play() {
    clearTimeout(timer);
    if (!mode || covered || still()) return;
    timer = setTimeout(() => { const next = (now + 1) % words.length; if (!next) mode = null; to(next, !!next); }, now ? 1200 : mode === 'hover' ? 150 : 800);
  }
  button.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && !covered && !mode && !still()) { mode = 'hover'; play(); } });
  button.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && mode !== 'reveal') to(0); });
  button.addEventListener('focus', () => { if (button.matches(':focus-visible')) { mode = null; clearTimeout(timer); } });
  button.addEventListener('blur', () => to(0));
  button.addEventListener('click', () => to((now + 1) % words.length));
  button.addEventListener('keydown', e => {
    const step = { ArrowLeft: words.length - 1, ArrowRight: 1 }[e.key];
    if (step) { e.preventDefault(); to((now + step) % words.length); }
  });
  addEventListener('keydown', e => { if (e.key === 'Escape' && (mode || button.contains(document.activeElement))) to(0); });
  return {
    cover() { covered = true; mode = null; clearTimeout(timer); now = before = 0; draw(); },
    reveal() { covered = false; mode = still() ? null : 'reveal'; play(); },
  };
}
