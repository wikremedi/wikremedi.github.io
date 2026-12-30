import { $$, isDark } from './kit.js';

// Pages with a sound switch hand over `play`; the articles stay silent.
export function theme(play) {
  const switches = $$('[data-theme-switch]');
  const label = () => { const t = isDark() ? 'Light mode' : 'Dark mode'; for (const b of switches) { b.title = t; b.setAttribute('aria-label', t); } };
  label();
  for (const b of switches) b.addEventListener('click', () => {
    const next = isDark() ? 'light' : 'dark';
    document.documentElement.dataset.theme = next; play?.('lamp', next === 'dark' ? .92 : 1.06);
    label();
    try { localStorage.setItem('alexwik-theme', next); } catch {}
  });
}
