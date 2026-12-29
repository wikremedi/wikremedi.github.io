import { $$, isDark } from './kit.js';

export function theme() {
  const switches = $$('[data-theme-switch]');
  const label = () => { const t = isDark() ? 'Light mode' : 'Dark mode'; for (const b of switches) { b.title = t; b.setAttribute('aria-label', t); } };
  label();
  for (const b of switches) b.addEventListener('click', () => {
    const next = isDark() ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    label();
    try { localStorage.setItem('alexwik-theme', next); } catch {}
  });
}
