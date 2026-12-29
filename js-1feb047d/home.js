import { $ } from './kit.js';
import { theme } from './theme.js';
import { card } from './card.js';
import { about } from './about.js';
import { days } from './days.js';
import { copier, TICK } from './copy.js';

theme();
const id = card($('.stage'));
const snow = $('.tool-snow');
snow.addEventListener('click', () => { const on = snow.getAttribute('aria-pressed') !== 'true'; snow.setAttribute('aria-pressed', on); snow.title = on ? 'Clear snow' : 'Let it snow'; id.snow(on); });
about($('#about'));
days($('#building'));
const handle = $('[data-copy]');
copier(handle, { text: () => handle.dataset.copy, done: `<span aria-live="polite">Copied</span>${TICK(15)}`, wait: 1700, name: 'Copy my handle' });

// The hanging receipt is heavy, so it only loads when you get near it.
const roll = $('.roll');
if (roll && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  new IntersectionObserver(([e], o) => { if (!e.isIntersecting) return; o.disconnect(); import('./receipt.js').then(m => m.hang(roll)).catch(() => {}); }, { rootMargin: '850px 0px' }).observe(roll);
}
