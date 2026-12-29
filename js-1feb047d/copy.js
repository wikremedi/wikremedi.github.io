// Copy something, say so for a moment, and fall back to a field you can copy from yourself.
import { make } from './kit.js';

export function copier(button, { text, done, wait, field, name }) {
  const idle = button.innerHTML;
  let timer = 0;
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(text());
      button.innerHTML = done; clearTimeout(timer);
      timer = setTimeout(() => { button.innerHTML = idle; }, wait);
    } catch {
      const input = make('input', field || ''); input.readOnly = true; input.value = text(); input.setAttribute('aria-label', name);
      button.replaceWith(input); input.focus(); input.select();
      input.addEventListener('blur', () => { input.replaceWith(button); }, { once: true });
    }
  });
}
export const TICK = s => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>`;
