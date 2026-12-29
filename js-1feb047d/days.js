// The year of contributions. Some days have a receipt that prints out under the chart.
import { $, $$, clamp, make } from './kit.js';

const DAY = 864e5, name = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
const BUTTON = { prev: '<path d="m15 18-6-6 6-6"/>', close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>', next: '<path d="m9 18 6-6-6-6"/>' };
const glyph = (k, s) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${BUTTON[k]}</svg>`;

export function days(section) {
  const chart = $('.days', section), cells = $$('.day', chart), tally = $('.tally', section), label = tally.firstElementChild, total = label.textContent;
  const printer = $('.printer', section), pile = $('.printer-pile', section), status = $('[role=status]', section);
  const start = Date.parse(chart.dataset.start), counts = chart.dataset.counts.split(',').map(Number), last = counts.length - 1, weeks = Math.ceil(counts.length / 7);
  const slips = JSON.parse(chart.dataset.receipts).map(s => ({ ...s, day: Math.round((Date.parse(s.date) - start) / DAY) })).filter(s => s.day >= 0 && s.day <= last).sort((a, b) => a.day - b.day);
  const on = d => slips.filter(s => s.day === d);
  const say = d => `${counts[d]} contribution${counts[d] === 1 ? '' : 's'} on ${name.format(start + d * DAY)}`;
  let day = null, printed = null, tip = null, pager = null;

  /* the slips are only put in the page when the chart is near */
  function load() {
    if (pile.childElementCount) return;
    pile.append($('#slips', section).content.cloneNode(true));
    slips.sort((a, b) => a.day - b.day);
    const links = $$('.slip', pile);
    for (const s of slips) { s.el = links.find(l => !l.used && l.dataset.date === s.date && l.dataset.title === s.title) || links[0]; s.el.used = true; s.href = s.el.getAttribute('href'); s.el.removeAttribute('href'); s.el.setAttribute('aria-hidden', 'true'); }
  }
  new IntersectionObserver(([e], o) => { if (e.isIntersecting) { load(); o.disconnect(); } }, { rootMargin: '600px 0px' }).observe(printer);

  function draw() {
    const here = day === null ? [] : on(day), d = day ?? last;
    cells.forEach((c, i) => { c.toggleAttribute('data-on', i === day); c.toggleAttribute('data-printed', printed?.day === i); });
    chart.dataset.slip = here.length > 0;
    chart.setAttribute('aria-valuenow', d);
    chart.setAttribute('aria-valuetext', say(d) + (here.length ? `. ${here.map(s => s.title).join(', ')}. Enter toggles receipt.` : ''));
    if (day === null) { tip?.remove(); tip = null; }
    else {
      if (!tip) { tip = make('span', 'tip'); tip.setAttribute('aria-hidden', 'true'); chart.append(tip); }
      tip.style.left = `${(Math.floor(day / 7) + .5) / weeks * 100}%`; tip.style.top = `${(day % 7 + .5) / 7 * 100}%`;
      tip.textContent = say(day);
      if (here.length) { const more = make('span'); more.textContent = `${here[0].title}${here.length > 1 ? ` +${here.length - 1}` : ''} · ${here.includes(printed) ? 'Close' : 'Print'} receipt`; tip.append(more); }
    }
    label.textContent = day === null ? total : say(day);
    tally.dataset.busy = day !== null || !!printed;
    if (printed && !pager) {
      pager = make('div', 'pager', `${slips.length > 1 ? `<button type="button" data-go="-1" aria-label="Previous receipt" title="Previous receipt">${glyph('prev', 16)}</button>` : ''}<button type="button" data-go="0" aria-controls="receipts" aria-label="Close receipt" title="Close receipt">${glyph('close', 14)}</button>${slips.length > 1 ? `<button type="button" data-go="1" aria-label="Next receipt" title="Next receipt">${glyph('next', 16)}</button>` : ''}`);
      pager.setAttribute('role', 'group'); pager.setAttribute('aria-label', 'Receipts');
      label.after(pager);
    }
    if (!printed && pager) { pager.remove(); pager = null; }
  }
  function print(slip, keepDay) {
    load();
    if (!keepDay) day = null;
    printed = slip === printed ? null : slip;
    for (const s of slips) {
      const now = s === printed;
      s.el.toggleAttribute('data-current', now);
      if (now) { s.el.setAttribute('href', s.href); s.el.removeAttribute('aria-hidden'); } else { s.el.removeAttribute('href'); s.el.setAttribute('aria-hidden', 'true'); }
    }
    printer.dataset.open = !!printed;
    status.textContent = printed ? `${printed.title} receipt, ${name.format(Date.parse(printed.date))}.` : '';
    draw();
    if (printed) { // bring the whole slip into view, without pushing the chart off the top
      const r = pile.getBoundingClientRect(), over = r.bottom + 20 - innerHeight;
      if (over > 0 && r.top > 62) scrollBy({ top: Math.min(over, r.top - 62) });
    }
  }
  const step = n => print(slips[(slips.indexOf(printed) + n + slips.length) % slips.length]);
  const close = () => { print(null); printed = null; draw(); chart.focus({ preventScroll: true }); };

  const at = e => {
    const r = chart.getBoundingClientRect(), w = Math.floor((e.clientX - r.left) / r.width * weeks), d = Math.floor((e.clientY - r.top) / r.height * 7), k = 7 * w + d;
    return w < 0 || d < 0 || d > 6 || k > last ? null : k;
  };
  const point = k => { if (k !== day) { day = k; draw(); } };
  chart.addEventListener('pointermove', e => point(at(e)));
  chart.addEventListener('pointerdown', e => point(at(e)));
  chart.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') point(null); });
  chart.addEventListener('blur', () => point(null));
  chart.addEventListener('focus', () => point(day ?? last));
  chart.addEventListener('click', e => { const k = at(e), here = k === null ? [] : on(k); if (here.length) print(here.includes(printed) ? printed : here[0]); });
  chart.addEventListener('keydown', e => {
    const d = day ?? last, to = { ArrowLeft: d - 7, ArrowRight: d + 7, ArrowUp: d - 1, ArrowDown: d + 1, Home: 0, End: last }[e.key];
    if (e.key === 'Enter' || e.key === ' ') { const here = on(d); if (here.length) { e.preventDefault(); print(here.includes(printed) ? printed : here[0], true); } }
    else if (to !== undefined) { e.preventDefault(); point(clamp(to, 0, last)); }
  });
  tally.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (!b) return; if (b.dataset.go === '0') close(); else { step(+b.dataset.go); $(`[data-go="${b.dataset.go}"]`, tally)?.focus({ preventScroll: true }); } });
  tally.addEventListener('keydown', e => { const n = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (n && printed && slips.length > 1) { e.preventDefault(); step(n); } });
  section.addEventListener('keydown', e => { if (e.key === 'Escape') { if (printed) close(); else point(null); } });
}
