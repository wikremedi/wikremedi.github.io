// Falling snow. `flurry` is the light snow around the card, `storm` the heavy snow over the heading, driven by scrolling.
import { clamp, dice, ease, isDark } from './kit.js';
import { snowball } from './powder.js';
import { skier, JUMP } from './skier.js';
import { landing } from './landing.js';
import { play, run } from './sound.js';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)');
const scatter = n => Array.from({ length: n }, () => ({ x: Math.random(), y: Math.random(), z: Math.random(), t: Math.random() * 6.283 }));
const drawFlake = (g, x, y, r, t, dark) => {
  g.save(); g.translate(x, y); g.rotate(t); g.beginPath();
  for (let i = 0; i < 6; i++) { g.moveTo(0, 0); g.lineTo(0, r); g.moveTo(-.25 * r, .79 * r); g.lineTo(0, .55 * r); g.lineTo(.25 * r, .79 * r); g.rotate(Math.PI / 3); }
  g.lineCap = 'round'; g.lineWidth = .8; g.strokeStyle = dark ? 'rgba(236,246,255,.64)' : 'rgba(124,151,184,.59)'; g.stroke(); g.restore();
};

export function flurry(canvas) {
  const g = canvas.getContext('2d'), ball = snowball(), all = scatter(290), quiet = calm();
  let W = 0, H = 0, n = 0, raf = 0, before = 0, time = 0, seen = false;
  function frame(now) {
    const dt = Math.min(48, before ? now - before : 0); before = now; time += dt * 6e-4;
    g.clearRect(0, 0, W, H); g.globalAlpha = isDark() ? .72 : 1;
    for (let i = 0; i < n; i++) {
      const f = all[i]; f.y = (1 + f.y + dt * (23e-6 + 46e-6 * f.z)) % 1;
      const r = 1 + 3.1 * f.z ** 4, x = f.x * W + 18 * Math.sin(f.t + time);
      g.drawImage(ball, x - r, f.y * H - r, 2 * r, 2 * r);
    }
    raf = requestAnimationFrame(frame);
  }
  const go = () => { const want = seen && !quiet.matches && H; if (want && !raf) { before = 0; raf = requestAnimationFrame(frame); } if (!want && raf) { cancelAnimationFrame(raf); raf = 0; } };
  const size = new ResizeObserver(() => { W = canvas.clientWidth; H = canvas.clientHeight; n = Math.min(all.length, Math.ceil(W / 5)); canvas.width = W; canvas.height = H; go(); });
  const eye = new IntersectionObserver(list => { seen = list.at(-1).isIntersecting; go(); });
  size.observe(canvas); eye.observe(canvas); quiet.addEventListener('change', go);
  return { stop() { cancelAnimationFrame(raf); size.disconnect(); eye.disconnect(); quiet.removeEventListener('change', go); } };
}

// `layer` is the snow on the heading, `button` sits on the skier.
export function storm(canvas, field, layer, button) {
  const g = canvas.getContext('2d'), ball = snowball(), haze = snowball(true), all = scatter(1450), quiet = calm();
  const section = field.closest('section'), heading = field.querySelector('h1');
  let W = 0, H = 0, n = 0, raf = 0, before = 0, time = 0;
  let top = 0, slopeTop = 0, end = 0, fade = 0, scroll = scrollY, drift = 0, thick = 0, want = 0, near = false;
  let words = 0, line = 0, land = landing(layer, heading, ball), at = null, leapt = -1e9;
  const settled = () => { land?.end(); land = null; };
  function jump() { const now = performance.now(); if (now - leapt < JUMP) return; leapt = now; play('jump'); }
  const hovered = e => { if (e.pointerType === 'mouse') jump(); };
  button.addEventListener('pointerenter', hovered); button.addEventListener('click', jump);
  function follow(s, gone) { // the button and the sound of the skis
    if (!s || s.x < 0 || s.x > W || s.y >= H) { at = null; if (!button.hidden) button.hidden = true; return; }
    const speed = at === null || !gone || s.high ? 0 : Math.abs(s.x - at) / gone; at = s.x;
    if (speed > .018) run('glide', speed, 2 * s.x / W - 1);
    button.style.transform = `translate3d(${s.x}px, ${s.y}px, 0)`; if (button.hidden) button.hidden = false;
  }
  function frame(now) {
    const gone = before ? now - before : 0, dt = Math.min(48, gone); before = now; time += dt * .001;
    const dark = isDark(), y0 = scrollY; g.clearRect(0, 0, W, H);
    // The snow lags a little behind the page, so scrolling feels like moving through it.
    const lag = clamp(y0 - scroll, -145, 145), catchUp = 1 - Math.exp(-gone / 92), pull = lag * (1 - Math.exp(-dt / 92));
    scroll = y0 - lag * (1 - catchUp); drift = drift * Math.exp(-dt / 280) + .075 * pull;
    thick += (want - thick) * catchUp;
    const share = .12 + .66 * thick + .35 * thick ** 3, count = Math.min(n, Math.ceil(n * share)), alpha = dark ? .72 : 1;
    if (land) {
      if (layer.hasAttribute('data-blowing') || slopeTop < y0) settled();
      else if (!land.falling && words - y0 + line <= Math.min(H, innerHeight) && layer.firstChild?.style.opacity === '1') { land.start(H); play('snow'); }
      if (land?.falling && land.draw(g, now, words - y0)) settled();
    }
    follow(skier(g, W, H, slopeTop - y0, slopeTop - scroll, dark, now - leapt), gone);
    for (let i = 0; i < count; i++) {
      const f = all[i]; f.y = (1 + f.y + (dt * (.019 + .056 * f.z) + pull * (.025 + .07 * f.z)) / H) % 1;
      const y = f.y * H, edge = Math.min(f.y / .09, (1 - f.y) / .09, (end - y0 - y) / fade);
      if (edge <= 0) continue;
      g.globalAlpha = alpha * ease(edge) * ease((share - i / n) / .13);
      const sway = Math.sin(f.t + time * (.55 + .5 * f.z)), x = f.x * W + 8 * Math.sin(.63 * time - 3.4 * f.y) + (7 + (10 + drift) * f.z) * sway;
      if (i % 112 === 54) { drawFlake(g, x, y, 3.3 + 2.8 * f.z, f.t + .3 * time * Math.cos(f.t), dark); continue; }
      const r = (dark ? 1 : 1.25) + (1.9 + thick) * f.z ** 3;
      g.drawImage(f.z > .91 ? haze : ball, x - r, y - r, 2 * r, 2 * r);
    }
    g.globalAlpha = 1;
    raf = requestAnimationFrame(frame);
  }
  function go() {
    const y = Math.max(0, scrollY); near = y > 0 && y < end;
    const out = ease((end - y) / Math.max(1, Math.min(650, .78 * H)));
    want = Math.min(1, y / Math.max(1, .82 * top)) * out;
    field.style.setProperty('--storm', ease(y / 36) * out);
    if (land && H && (quiet.matches || y > slopeTop || (land.falling && !near))) settled(); // not before the page has been measured
    if (near && !quiet.matches && H) { if (!raf) { before = 0; scroll = scrollY; drift = 0; raf = requestAnimationFrame(frame); } }
    else { if (raf) { cancelAnimationFrame(raf); raf = 0; g.clearRect(0, 0, W, H); } thick = want; follow(null); }
  }
  const size = new ResizeObserver(() => {
    W = canvas.clientWidth; H = canvas.clientHeight;
    const h = heading.getBoundingClientRect(); words = h.top + scrollY; line = parseFloat(getComputedStyle(heading).lineHeight) || h.height / 3; if (land?.falling) settled();
    top = section.getBoundingClientRect().top + scrollY; slopeTop = h.bottom + scrollY;
    const tail = Math.min(160, .36 * H); end = field.getBoundingClientRect().bottom + scrollY + tail; fade = 1.6 * tail;
    const area = Math.max(1, W * H), dpr = Math.min(2, devicePixelRatio, Math.sqrt(24e5 / area));
    n = Math.min(all.length, Math.ceil(area / 645));
    canvas.width = W * dpr; canvas.height = H * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
    go();
  });
  for (const e of [canvas, field, heading]) size.observe(e);
  addEventListener('scroll', go, { passive: true }); quiet.addEventListener('change', go);
  return { stop() { cancelAnimationFrame(raf); removeEventListener('scroll', go); quiet.removeEventListener('change', go); size.disconnect(); land?.reset(); button.hidden = true; button.removeEventListener('pointerenter', hovered); button.removeEventListener('click', jump); field.style.removeProperty('--storm'); } };
}
