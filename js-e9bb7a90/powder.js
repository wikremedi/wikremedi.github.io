// Snow you can brush off with a finger or the mouse. `cover` is the snow, `spray` the loose flakes above it.
// Without a picture the snow is frost that creeps in from the edges of the card.
import { clamp, dice, ease, isDark, still } from './kit.js';
import { play, run as hum } from './sound.js';

let puff; // one soft snowball, used for all loose snow
export function snowball(faint) {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d');
  if (faint) {
    const f = g.createRadialGradient(14, 13, 0, 16, 16, 16);
    for (const [o, col] of [[0, '#d5e1ede0'], [.28, '#cbd9e7ac'], [.58, '#bed0e05a'], [1, '#b9cce000']]) f.addColorStop(o, col);
    g.fillStyle = f; g.fillRect(0, 0, 32, 32);
    return c;
  }
  const f = g.createLinearGradient(9, 9, 17, 25);
  for (const [o, col] of [[0, '#fff'], [.48, '#f8fbff'], [1, '#bfcedf']]) f.addColorStop(o, col);
  Object.assign(g, { fillStyle: f, shadowColor: '#6483a6a8', shadowOffsetY: 2, shadowBlur: 5 });
  g.beginPath(); for (const [x, y, r] of [[10, 14, 7], [17, 11, 8], [21, 16, 7], [14, 19, 6]]) { g.moveTo(x + r, y); g.arc(x, y, r, 0, 7); }
  g.fill();
  return c;
}

// Frost: thick along the edges, thin in the middle, with loose crystals.
function frost(g) {
  const { width: W, height: H } = g.canvas, img = g.createImageData(W, H), px = img.data, rnd = dice(42);
  for (let x = 0; x < W; x++) {
    const u = x / W, wave = .019 * Math.cos(17 * u) + .009 * Math.sin(60 * u) + .004 * Math.cos(162 * u);
    const top = .062 + .305 * u ** 4 + wave + .021 * Math.cos(8 * u), foot = .08 + .24 * (1 - u) ** 5 + .08 * u ** 5 - wave - .023 * Math.sin(9 * u);
    for (let y = 0; y < H; y++) {
      const v = y / H, side = .014 * Math.cos(y / 24) + .005 * Math.sin(y / 5), depth = Math.max(top - v, v - 1 + foot, .016 + side - u, u - .976 - side);
      const jitter = rnd() + rnd() - 1, d = depth + .061 * jitter, crystal = rnd() < .36 * Math.exp(Math.min(0, 20 * depth)) + .004;
      if (d < -.02 && !crystal) continue;
      const o = 4 * (y * W + x), l = 242 + 22 * jitter + 8 * rnd();
      px[o] = l - 2; px[o + 1] = l + 1; px[o + 2] = l + 6; px[o + 3] = crystal ? 230 : Math.min(252, 4100 * (d + .02));
    }
  }
  g.putImageData(img, 0, 0);
  for (let i = 0; i < 920; i++) { g.fillStyle = `rgba(255,255,255,${.42 + .55 * rnd()})`; g.beginPath(); g.arc(rnd() * W, rnd() * H, .5 + 2.65 * rnd() ** 4, 0, 7); g.fill(); }
}

// The brush for deep snow: a hole with a crumbly rim, and a raised lip around it.
function broom(R) {
  const n = Math.ceil(2 * R), rnd = dice(303), dark = isDark(), hole = document.createElement('canvas'), lip = document.createElement('canvas');
  hole.width = hole.height = lip.width = lip.height = n;
  const hg = hole.getContext('2d'), lg = lip.getContext('2d'), h = hg.createImageData(n, n), l = lg.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = x / R - 1, dy = y / R - 1, d = Math.hypot(dx, dy), o = 4 * (y * n + x);
    if (d < .54) { h.data[o + 3] = 255; continue; }
    if (d > 1.02) continue;
    const t = Math.atan2(dy, dx), speck = rnd() + rnd() - 1, rim = .016 * Math.sin(7 * t) + .009 * Math.sin(19 * t) + .006 * Math.cos(36 * t), e = d + rim + .043 * speck;
    h.data[o + 3] = 255 * ease(8 * (.778 - e));
    const ridge = ease(6.5 * (e - .67)) * ease(7 * (.99 - e)), sun = 7 * (dy + .46 * dx) * (.838 - e);
    const v = (dark ? 156 : 255) + 49 * speck - clamp(.53 - .6 * (ridge - sun), -.38, 1) * (dark ? 124 : 72);
    l.data[o] = v - (dark ? 24 : 5); l.data[o + 1] = v - (dark ? 11 : 2); l.data[o + 2] = v + 3;
    l.data[o + 3] = 220 * ease(7 * (.987 - e + rim)) * ease(11 * (e - .64));
  }
  hg.putImageData(h, 0, 0); lg.putImageData(l, 0, 0);
  return { hole, lip };
}

// The rest of the snow blows away from left to right.
function gust(g, picture, U, crumble) {
  const { width: W, height: H } = picture, w = Math.min(256, Math.ceil(W / 6)), h = Math.min(192, Math.ceil(H / 6)), n = w * h;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const cg = c.getContext('2d'), img = cg.createImageData(w, h), when = new Float32Array(n), left = new Float32Array(n).fill(1), rnd = dice(42);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = (x + .5) / w, v = (y + .5) / h, wisp = .058 * Math.sin(10 * v + 4 * u) + .028 * Math.cos(29 * v - 11 * u) + .014 * Math.sin(52 * v + 24 * u) + .028 * (rnd() - .5);
    when[y * w + x] = clamp(.04 + .38 * u + .14 * (1 - v) + wisp, 0, .56);
  }
  const chance = Math.min(2400, 7 * W * H / (U * U)) / n;
  return t => {
    for (let i = 0; i < n; i++) {
      if (t <= when[i] || !left[i]) continue;
      const now = 1 - ease((t - when[i]) / .33);
      if (left[i] > .65 && now <= .65 && rnd() < chance) {
        const x = Math.floor((i % w + rnd()) * W / w), y = Math.floor((Math.floor(i / w) + rnd()) * H / h);
        if (picture.data[4 * (y * W + x) + 3] > 255 * rnd()) crumble(x, y);
      }
      img.data[4 * i + 3] = 255 * (1 - now / left[i]); left[i] = now;
    }
    cg.putImageData(img, 0, 0);
    g.drawImage(c, 0, 0, W, H); // in destination-out mode
  };
}

export function powder({ cover, spray, snow, done }) {
  const g = cover.getContext('2d'), s = spray.getContext('2d'), deep = !!snow;
  const { width: W, height: H } = cover, R = deep ? 1.3 * snow.unit : 74, calm = still();
  const padX = deep ? 0 : (spray.width - W) / 2, padY = deep ? 0 : (spray.height - H) / 2;
  const tool = deep ? broom(R) : null, cell = Math.max(1, Math.round(R / 7)), knocked = new Set();
  let bits = [], raf = 0, clock = 0, last = null, travel = 0, wind = null, finished = false, quiet = false, marks = deep ? snow.points : [];
  puff ||= snowball();
  if (deep) { s.setTransform(spray.width / W, 0, 0, spray.height / H, 0, 0); g.putImageData(snow.image, 0, 0); } else frost(g);
  cover.style.opacity = 1;
  g.globalCompositeOperation = 'destination-out';

  function finish() { finished = true; cover.style.opacity = 0; done?.(); }
  function frame(now) {
    const dt = clamp((now - clock) / 16.67, 0, 2); clock = now;
    let fade = 1;
    if (wind) {
      const t = Math.max(0, (now - wind.from) / 860);
      if (t >= 1) return finish();
      wind.blow(t); fade = 1 - ease((t - .68) / .32);
    }
    s.clearRect(0, 0, W + 2 * padX, H + 2 * padY);
    bits = bits.filter(b => {
      b.x += b.vx * dt; b.y += b.vy * dt; b.vy += .38 * dt; b.vx *= .96 ** dt; b.life -= dt;
      if (b.life <= 0) return false;
      s.globalAlpha = fade * Math.min(1, b.life / 10); s.drawImage(puff, b.x - b.r, b.y - b.r, 2 * b.r, 2 * b.r);
      return true;
    });
    raf = bits.length || wind ? requestAnimationFrame(frame) : 0;
  }
  const run = () => { if (!raf) { clock = performance.now(); raf = requestAnimationFrame(frame); } };
  const bit = (x, y, vx, vy, life, r) => bits.push({ x, y, vx, vy, life, r });

  function blow() {
    if (finished || wind) return;
    if (calm || !deep) return finish();
    wind = { from: performance.now(), blow: gust(g, snow.image, snow.unit, (x, y) => {
      if (bits.length < 650 && !knocked.has((Math.round(y / cell) * W + Math.round(x / cell)) * cell)) bit(x, y, R * (.05 + .22 * Math.random()), -R * (.08 + .15 * Math.random()), 10 + 13 * Math.random(), R * (.014 + .062 * Math.random() ** 3));
    }) };
    cover.parentElement.setAttribute('data-blowing', ''); play('gust');
    run();
  }
  function sweep(x, y, mx, my) {
    if (!deep) { // frost: a soft round wipe with a dusty edge
      const f = g.createRadialGradient(x, y, .58 * R, x, y, R);
      f.addColorStop(0, '#000'); f.addColorStop(.7, 'rgba(0,0,0,.78)'); f.addColorStop(1, 'transparent');
      g.fillStyle = f; g.fillRect(x - R, y - R, 2 * R, 2 * R);
      g.fillStyle = 'rgba(0,0,0,.52)'; g.beginPath();
      for (let i = 0; i < 32; i++) { const t = Math.random() * 6.283, d = R * (.75 + .22 * Math.random()), r = 1 + 3.6 * Math.random(), a = x + Math.cos(t) * d, b = y + Math.sin(t) * d; g.moveTo(a + r, b); g.arc(a, b, r, 0, 7); }
      g.fill();
      return;
    }
    const r = R * (.97 + .065 * Math.random()), box = [Math.round(x - r), Math.round(y - r), Math.round(2 * r), Math.round(2 * r)];
    g.globalCompositeOperation = 'source-atop'; g.drawImage(tool.lip, ...box);
    g.globalCompositeOperation = 'destination-out'; g.drawImage(tool.hole, ...box);
    if (!calm) { // knock the snow loose in front of the brush
      const k = Math.min(.25, 9 / Math.max(1, Math.hypot(mx, my)));
      for (let v = Math.max(0, Math.ceil((y - R) / cell) * cell); v < Math.min(y + R, H); v += cell) for (let u = Math.max(0, Math.ceil((x - R) / cell) * cell); u < Math.min(x + R, W); u += cell) {
        const i = v * W + u, dx = (u - x) / R, dy = (v - y) / R;
        if (knocked.has(i) || snow.image.data[4 * i + 3] < 145 || dx * dx + dy * dy > .58) continue;
        knocked.add(i);
        if (quiet || bits.length >= 510 || Math.random() > .72) continue;
        bit(u + (Math.random() - .5) * cell, v + (Math.random() - .5) * cell, mx * k + 12 * dx + (Math.random() - .5) * 5, my * k * .55 + 9 * dy - 3 - 7 * Math.random(), 16 + 22 * Math.random(), R * (.015 + .071 * Math.random() ** 4));
      }
      if (bits.length) run();
    }
    marks = marks.filter(p => (p.x - x) ** 2 + (p.y - y) ** 2 > (.74 * R) ** 2);
  }
  // u and v run from 0 to 1 over the snow.
  function at(u, v) {
    if (finished || wind || u < 0 || u > 1 || v < 0 || v > 1) return;
    const x = u * W, y = v * H, mx = last ? x - last.x : 0, my = last ? y - last.y : 0, d = Math.hypot(mx, my);
    if (last && d < .7) return;
    if (!quiet && d) { const now = performance.now(), dt = Math.max(8, now - (last?.at ?? now - 16)); hum('brush', Math.min(1, d / W * 620 / dt), 2 * u - 1); }
    const steps = Math.max(1, Math.ceil(d / (R * (deep ? .17 : .38))));
    for (let i = 1; i <= steps; i++) sweep(x - mx + mx * i / steps, y - my + my * i / steps, mx, my);
    travel += d; last = { x, y, at: performance.now() };
    if (!deep && !calm && d > .7) {
      const k = Math.min(10, .25 * d) / d;
      for (let i = 0; i < Math.min(18, d / 2) && bits.length < 230; i++) bit(x + padX + (Math.random() - .5) * R, y + padY + (Math.random() - .5) * R, mx * k + (Math.random() - .5) * 10, my * k * .7 - 5 - 5 * Math.random(), 12 + 19 * Math.random(), .7 + 2.8 * Math.random());
      run();
    }
    if (deep ? marks.length < .08 * snow.points.length : travel > 2.3 * W) blow();
  }
  return {
    at, blow, lift() { last = null; }, get busy() { return finished || !!wind; },
    replay(path) { quiet = true; for (const p of path) p ? at(p.x, p.y) : last = null; quiet = false; },
    stop() { cancelAnimationFrame(raf); raf = 0; cover.parentElement?.removeAttribute('data-blowing'); },
  };
}
