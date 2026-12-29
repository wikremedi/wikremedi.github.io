// The heading under the snow: lays the snow, brushes it, blows it away and lets it snow again.
import { $, $$, isDark, make } from './kit.js';
import { powder } from './powder.js';
import { relief } from './relief.js';
import { storm } from './flakes.js';
import { team } from './team.js';

// Draw the words and icons where they stand. Icons are blue, the button red, everything else black.
function trace(layer, heading, icons, W, H) {
  const box = layer.getBoundingClientRect(), k = W / box.width, c = make('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true }), spots = [], points = [], lines = [];
  g.scale(k, k); g.lineJoin = 'round';
  for (const a of icons) {
    const img = $('img', a), r = a.getBoundingClientRect(), x = r.x - box.x + r.width / 2, y = r.y - box.y + r.height / 2;
    spots.push({ x: x * k, y: y * k });
    if (img.naturalWidth) { g.save(); g.translate(x, y); g.rotate(+a.dataset.charm * Math.PI / 180); g.drawImage(img, -r.width / 2, -r.height / 2, r.width, r.height); g.restore(); }
  }
  if (spots.length) {
    lines.push({ left: spots[0].x, right: spots.at(-1).x, y: spots[0].y });
    g.globalCompositeOperation = 'source-in'; g.fillStyle = '#00f'; g.fillRect(0, 0, box.width, box.height); g.globalCompositeOperation = 'source-over';
  }
  const walk = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT), range = new Range();
  while (walk.nextNode()) {
    const node = walk.currentNode, host = node.parentElement; if (host.closest('[aria-hidden=true]')) continue;
    const css = getComputedStyle(host), size = parseFloat(css.fontSize);
    g.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
    const m = g.measureText('M'), base = (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 || .36 * size;
    g.fillStyle = g.strokeStyle = host.closest('button') ? '#f00' : '#000'; g.lineWidth = .022 * size;
    for (let i = 0; i < node.data.length; i++) {
      if (/\s/.test(node.data[i])) continue;
      range.setStart(node, i); range.setEnd(node, i + 1);
      const r = range.getBoundingClientRect(), x = r.left - box.left, y = r.top - box.top + r.height / 2, line = lines.at(-1);
      if (line && Math.abs(y * k - line.y) < size * k / 2) { line.left = Math.min(line.left, x * k); line.right = Math.max(line.right, (x + r.width) * k); }
      else lines.push({ left: x * k, right: (x + r.width) * k, y: y * k });
      g.strokeText(node.data[i], x, y + base); g.fillText(node.data[i], x, y + base);
      for (const off of [-.19, .19]) points.push({ x: (x + r.width / 2) * k, y: (y + size * off) * k });
    }
  }
  return { mask: g.getImageData(0, 0, W, H).data, points, spots, lines };
}

export function about(section) {
  const field = $('.about-field', section), heading = $('h1', section), icons = $$('[data-charm]', section), words = team($('.team', section));
  const button = $('.blow', section), layer = $('.powder-text', section), sky = $('.flakes-page', section);
  let covered = true, snow = null, falling = null, path = [], hand = null, press = null, made = null, worker = null, look = null, laid = '';

  /* laying the snow: a coarse version at once, the fine one from the worker */
  function lay() {
    const cover = $('.cover', layer), r = cover?.getBoundingClientRect();
    if (!covered || !r?.width || !r.height) return;
    const key = [r.width, r.height, isDark()].join('/'); if (key === laid) return; laid = key;
    quit(); path ||= [];
    const W = Math.min(2100, Math.round(2 * r.width)), H = Math.round(W * r.height / r.width), unit = parseFloat(getComputedStyle(heading).fontSize) * W / r.width;
    const full = [W, H, isDark(), unit, heading.clientWidth, heading.textContent].join('/');
    const use = (image, t, u, last) => {
      if (!covered || snow?.busy || !path) return;
      snow?.stop();
      cover.width = image.width; cover.height = image.height;
      const spray = $('.spray', layer); spray.width = Math.min(image.width, Math.round(r.width * devicePixelRatio)); spray.height = Math.min(image.height, Math.round(r.height * devicePixelRatio));
      for (const a of icons) a.removeAttribute('data-swept');
      snow = powder({ cover, spray, snow: { image, unit: u, points: t.points }, icons: t.spots.map((s, i) => ({ ...s, link: icons[i] })), done: uncover });
      snow.replay(path); if (last) path = null;
    };
    if (made?.key === full) return use(made.image, made.t, unit, true);
    const t = trace(cover, heading, icons, W, H); if (!t.points.length) return uncover();
    const job = { mask: t.mask, width: W, height: H, unit, dark: isDark(), lines: t.lines };
    const ready = image => { if (laid !== key) return; quit(); made = { key: full, image, t }; use(image, t, unit, true); };
    look = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      look.disconnect(); look = null;
      const n = W < 1000 ? 3 : 4, w = Math.round(W / n), h = Math.round(H / n), small = trace(cover, heading, icons, w, h), u = unit * w / W;
      use(relief({ ...small, width: w, height: h, unit: u, dark: isDark() }), small, u, false);
    }, { rootMargin: '120px' });
    try {
      worker = new Worker(new URL('./relief-worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = e => ready(e.data);
      worker.onerror = worker.onmessageerror = e => { e.preventDefault?.(); ready(relief(job)); };
      worker.postMessage(job); look.observe(heading);
    } catch { ready(relief(job)); }
  }
  function quit() { worker?.terminate(); worker = null; look?.disconnect(); look = null; }
  let raf = 0; const again = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(lay); };
  const size = new ResizeObserver(again), mode = new MutationObserver(again);

  /* covered or not */
  function uncover() {
    if (!covered) return;
    covered = false; hand = null;
    if (button.matches(':focus-visible')) $('.team', section).focus({ preventScroll: true });
    field.dataset.covered = false; button.remove(); size.disconnect(); mode.disconnect(); quit(); snow?.stop(); snow = null; falling?.stop(); falling = null;
    layer.remove(); sky.remove(); laid = '';
    words.reveal(); watch.observe(section);
  }
  function snowIn(fresh) {
    if (covered && !fresh) return;
    if (covered) { size.disconnect(); mode.disconnect(); quit(); snow?.stop(); falling?.stop(); laid = ''; }
    covered = true; path = []; snow = null; watch.unobserve(section);
    field.dataset.covered = true; words.cover();
    layer.removeAttribute('data-blowing'); layer.replaceChildren(make('canvas', 'cover'), make('canvas', 'spray'));
    Object.assign(layer.firstChild, { width: 1080, height: 300 }); Object.assign(layer.lastChild, { width: 1260, height: 480 });
    section.prepend(button); field.append(layer, sky);
    start();
  }
  function start() {
    falling = storm(sky, field);
    Promise.allSettled([document.fonts.ready, ...icons.map(a => $('img', a).decode())]).then(() => { if (!covered) return; lay(); size.observe($('.cover', layer)); mode.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); });
  }
  // It snows again once the heading has left through the bottom of the window.
  const watch = new IntersectionObserver(([e]) => { if (!e.isIntersecting && e.boundingClientRect.top > 0) snowIn(); }, { rootMargin: '0px 0px -60px 0px' });

  /* brushing */
  const brush = (x, y) => { const r = field.getBoundingClientRect(), u = (x - r.left) / r.width, v = (y - r.top) / r.height; snow?.at(u, v); if (path) { if (path.length < 320) path.push({ x: u, y: v }); else if (snow) path = null; } };
  const lift = () => { snow?.lift(); if (path?.at(-1)) path.push(null); };
  function move(e) {
    if (!covered || !e.isPrimary) return;
    const { clientX: x, clientY: y } = e, was = hand;
    if (e.type === 'pointerdown' && e.pointerType === 'touch') { hand = { x, y, scroll: scrollY, waiting: true }; return; } // wait and see: a swipe down should scroll
    if (e.type === 'pointermove') {
      if (!was) { hand = { x, y, scroll: scrollY }; return; }
      if (was.x === x && was.y === y) return;
      if (was.waiting && Math.abs(x - was.x) < Math.max(5, Math.abs(y - was.y))) return;
    }
    if (was && was.scroll !== scrollY) lift();
    hand = { x, y, scroll: scrollY };
    if (was?.waiting && e.type === 'pointermove') brush(was.x, was.y);
    brush(x, y);
  }
  const away = () => { hand = null; if (covered) lift(); };
  field.addEventListener('pointerdown', e => { const a = e.target.closest('[data-charm][data-swept]'); press = a ? { a, x: e.clientX, y: e.clientY } : null; move(e); });
  field.addEventListener('pointermove', move);
  field.addEventListener('pointerup', e => { if (hand?.waiting) move(e); away(); });
  field.addEventListener('pointerleave', away); field.addEventListener('pointercancel', away);
  let finger = null;
  field.addEventListener('touchstart', e => { finger = e.touches.length === 1 ? e.touches[0] : null; }, { passive: true });
  field.addEventListener('touchmove', e => {
    if (!covered || !finger || !e.cancelable || e.touches.length !== 1) return;
    const t = e.touches[0]; if (Math.abs(t.clientX - finger.clientX) > Math.abs(t.clientY - finger.clientY)) e.preventDefault();
  }, { passive: false });
  for (const a of icons) a.addEventListener('click', e => { if (covered && e.detail && (press?.a !== a || Math.hypot(e.clientX - press.x, e.clientY - press.y) > 9)) e.preventDefault(); });
  button.addEventListener('click', () => snow ? snow.blow() : uncover());
  for (const part of [heading, $('.charms', section)]) part?.addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) uncover(); });

  const fromHash = () => { if (location.hash === '#snow') { snowIn(true); history.replaceState(history.state, '', '#about'); } };
  addEventListener('hashchange', fromHash);
  words.cover(); start(); if (location.hash === '#snow') history.replaceState(history.state, '', '#about');
}
