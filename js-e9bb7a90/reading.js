// Archive and article pages: theme, outline, cover, copy link and the list you can tick off.
import { $, $$ } from './kit.js';
import { theme } from './theme.js';
import { copier, TICK } from './copy.js';

theme();

const outline = $('.outline');
if (outline) {
  const links = $$('a', outline), marks = links.slice(1).map(a => document.getElementById(a.hash.slice(1)));
  const here = () => { let k = 0; marks.forEach((m, i) => { if (m && m.getBoundingClientRect().top <= innerHeight / 3) k = i + 1; }); links.forEach((a, i) => i === k ? a.setAttribute('aria-current', 'location') : a.removeAttribute('aria-current')); };
  here(); addEventListener('scroll', here, { passive: true }); addEventListener('resize', here);
}

const cover = $('.cover-view');
if (cover) {
  $('[data-cover]').addEventListener('click', () => cover.showModal());
  cover.addEventListener('click', e => { if (e.target === cover || e.target.closest('button')) cover.close(); });
}

const link = $('[data-copy-link]');
if (link) copier(link, { text: () => location.origin + location.pathname, done: `${TICK(14)} Copied`, wait: 2300, name: 'Select and copy the article address' });

const plan = $('.plan');
if (plan) {
  const boxes = $$('input', plan), bar = $('progress', plan), words = $('[role=status]', plan), reset = $('.plan-score button', plan), note = $('small', plan), key = plan.dataset.key;
  const show = () => { const n = boxes.filter(b => b.checked).length; words.textContent = `${n} of ${boxes.length} done`; bar.value = n; reset.disabled = !n; };
  const save = () => { show(); try { localStorage.setItem(key, JSON.stringify(boxes.filter(b => b.checked).map(b => b.value))); } catch { note.textContent = 'Progress lasts until you leave this page.'; } };
  try { const done = JSON.parse(localStorage.getItem(key) || '[]'); if (Array.isArray(done)) for (const b of boxes) b.checked = done.includes(b.value); } catch { note.textContent = 'Progress lasts until you leave this page.'; }
  show();
  plan.addEventListener('change', save);
  reset.addEventListener('click', () => { for (const b of boxes) b.checked = false; save(); });
}
