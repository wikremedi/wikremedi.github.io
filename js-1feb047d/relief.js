// Fresh snow over the heading. The words are pressed up from below: every pixel gets a height, the light comes from
// the upper left, and the slope decides how bright it is. Runs in a worker; the numbers are in units of the type size.
import { clamp, dice, ease } from './kit.js';

function blur(src, W, H, radius, passes = 2) {
  const r = Math.max(1, Math.round(radius)), n = 2 * r + 1;
  let a = src, b = new Float32Array(src.length);
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < H; y++) { // across
      const o = y * W; let sum = 0;
      for (let x = -r; x < W; x++) { if (x + r < W) sum += a[o + x + r]; if (x - r - 1 >= 0) sum -= a[o + x - r - 1]; if (x >= 0) b[o + x] = sum / n; }
    }
    const col = new Float32Array(W), c = new Float32Array(src.length);
    for (let y = -r; y < H; y++) { // down
      if (y + r < H) { const o = (y + r) * W; for (let x = 0; x < W; x++) col[x] += b[o + x]; }
      if (y - r - 1 >= 0) { const o = (y - r - 1) * W; for (let x = 0; x < W; x++) col[x] -= b[o + x]; }
      if (y >= 0) { const o = y * W; for (let x = 0; x < W; x++) c[o + x] = col[x] / n; }
    }
    a = c;
  }
  return a;
}

// Smooth random bumps of a given size, between -1/2 and 1/2.
function bumps(W, H, size, rnd) {
  const cols = Math.ceil(W / size) + 2, rows = Math.ceil(H / size) + 2, grid = Float32Array.from({ length: cols * rows }, () => rnd() - .5);
  const cx = new Uint16Array(W), fx = new Float32Array(W), out = new Float32Array(W * H);
  for (let x = 0; x < W; x++) { cx[x] = x / size; fx[x] = ease(x / size % 1); }
  for (let y = 0; y < H; y++) {
    const top = Math.floor(y / size) * cols, low = top + cols, fy = ease(y / size % 1);
    for (let x = 0; x < W; x++) {
      const i = cx[x], f = fx[x], t = grid[top + i] + (grid[top + i + 1] - grid[top + i]) * f, l = grid[low + i] + (grid[low + i + 1] - grid[low + i]) * f;
      out[y * W + x] = t + (l - t) * fy;
    }
  }
  return out;
}

// Snow lies deeper around the lines of text: a long soft pillow per line, joined together.
function pillows(W, H, U, lines) {
  const depth = new Float32Array(W * H).fill(.64);
  for (const { left, right, y } of lines) {
    const inset = Math.min((right - left) / 2, 4.6 * U), fade = inset + 4.2 * U;
    const along = Float32Array.from({ length: W }, (_, x) => { const d = Math.max(0, left + inset - x, x - right + inset) / fade; return 1 - d * d; });
    const from = Math.max(0, Math.ceil(y - 2.2 * U)), to = Math.min(H - 1, Math.floor(y + 2.2 * U));
    for (let v = from; v <= to; v++) {
      const d = ((v - y) / (2.2 * U)) ** 2, o = v * W;
      for (let x = 0; x < W; x++) { const p = ease(along[x] - d); depth[o + x] += p * (1 - depth[o + x]); }
    }
  }
  return depth;
}

// Lumps: little balls of snow, more of them where it is deep, and a few caught on top of the letters.
function lumps(W, H, U, depth, ink, lines, rnd) {
  const out = new Float32Array(W * H);
  const ball = (cx, cy, r) => {
    const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(W - 1, Math.ceil(cx + r)), y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(H - 1, Math.ceil(cy + r));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const k = 1 - ((x - cx) ** 2 + (y - cy) ** 2) / (r * r);
      if (k > 0) { const h = r * Math.sqrt(k) * (.45 + .55 * k), i = y * W + x; if (h > out[i]) out[i] = h; }
    }
  };
  const clod = (x, y, r) => { ball(x, y, r); for (let i = 0; i < 9; i++) ball(x + (rnd() - .5) * r * 3.25, y + (rnd() - .5) * r * 1.7, r * (.15 + .62 * rnd())); };
  const deep = Math.round(.055 * U) * W;
  for (const { y } of lines) for (let v = Math.max(1, Math.round(y - .5 * U)); v < Math.min(H - 1, y); v++) for (let x = 0; x < W; x++) {
    const i = v * W + x; // the upper edge of a stroke
    if (ink[i] < .5 && ink[i + W] >= .5 && ink[i + deep] > .72 && rnd() < 9 / U) { const r = U * (.018 + .046 * rnd()); clod(x, v - .39 * r, r); }
  }
  for (let n = W * H * 79 / (U * U); n > 0; n--) {
    const x = rnd() * W | 0, y = rnd() * H | 0, d = depth[y * W + x];
    if (rnd() > .88 - .63 * ease((d - .64) / .36)) continue;
    const r = U * (.008 + (.027 + .031 * d) * rnd() ** 13), px = x + (rnd() - .5) * U * 2.25, py = y + (rnd() - .5) * U * 1.85;
    (r > .042 * U ? clod : ball)(px, py, r);
  }
  return out;
}

export function relief({ mask, width: W, height: H, unit: U, dark, lines }) {
  const N = W * H, rnd = dice(128), raw = new Float32Array(N);
  for (let i = 0; i < N; i++) raw[i] = mask[4 * i + 3] / 255;
  const ink = blur(raw, W, H, .017 * U), swell = blur(ink, W, H, .045 * U), depth = pillows(W, H, U, lines);
  const balls = lumps(W, H, U, depth, ink, lines, rnd);
  const big = bumps(W, H, .85 * U, rnd), mid = bumps(W, H, .22 * U, rnd), fine = bumps(W, H, Math.max(1.25, .032 * U), rnd);

  const at = (plane, i) => i >= 0 && i < N ? plane[i] : 0;
  const z = new Float32Array(N), under = Math.round(.046 * U) * W;
  for (let i = 0; i < N; i++) {
    const loose = .59 + .12 * big[i] + .18 * mid[i] + .11 * fine[i];
    balls[i] *= 1 + .29 * fine[i];
    z[i] = .56 * balls[i] + U * (.064 * ease(1.48 * (depth[i] + .21 * big[i] + .09 * mid[i] + .04 * fine[i])) + .016 * big[i] + .008 * mid[i] + .006 * fine[i]
      + .055 * ink[i] + .105 * swell[i] + .088 * loose * at(swell, i + under));
  }

  const out = new ImageData(W, H), px = out.data;
  const s = Math.max(1, Math.round(.019 * U)), slant = s * W + Math.max(1, Math.round(.65 * s));
  const cast = W * Math.round(.073 * U) + Math.round(.034 * U), near = W * Math.round(.037 * U) + Math.round(.017 * U);
  const above = Math.max(1, lines[0].y - .76 * U), below = Math.max(1, H - lines.at(-1).y - .55 * U);
  for (let y = 0; y < H; y++) {
    const edge = ease(y / above) * ease((H - 1 - y) / below), ragged = edge * (1 - edge);
    for (let x = 0; x < W; x++) {
      const i = y * W + x, o = 4 * i, speck = rnd() + rnd() - 1, dust = rnd();
      const ball = ease(balls[i] / (.028 * U)), face = (.5 * raw[i] + .5 * ink[i]) * (1 - ball), open = (1 - face) * (1 - ball);
      const slope = (at(z, i + slant) - at(z, i - slant)) / (2 * s);
      const shade = open * (74 * at(swell, i - cast) + 34 * at(ink, i - near) + 38 * swell[i]);
      const lee = Math.max(0, at(balls, i - near) - balls[i]) / (.118 * U);
      let light = 240 + clamp(slope, -1.45, .95) * (slope < 0 ? 29 : 44) + 2.6 * big[i] + 3 * mid[i] + 7 * fine[i] + speck * (30 - 13 * face)
        - (dark ? .54 : 1) * shade - 49 * lee + (dust > .95 ? 32 : 0) + 10 * face;
      if (dark) light -= (1 - face) * (1 - .35 * ball) * (177 - 22 * depth[i]);
      const cold = (dark ? 30 : 1.7) * (1 - .67 * face) * (1 - .63 * ball) + 11 * open * at(swell, i - cast);
      px[o] = light - cold; px[o + 1] = light - cold * (dark ? .81 : .55); px[o + 2] = light - cold * (dark ? .53 : .21);

      // How much of the page shows through: the icons (blue in the mask) are only dusted, the words are covered.
      const lit = at(ink, i - near) - at(ink, i + near), icon = mask[o + 2] > 0;
      const worn = icon ? .06 + .71 * ease(.31 + .39 * big[i] + .18 * mid[i] + .15 * fine[i] + .47 * speck + .436 * lit)
        : .036 * ease(.34 + .45 * mid[i] - .23 * big[i] + .31 * fine[i] + .42 * speck + .554 * lit);
      const cover = Math.max(raw[i], ball, .65 * lee, dust < .39 * depth[i] ? .85 : .08 * depth[i], ease(1.47 * (depth[i] + .17 * big[i] + .09 * mid[i] + .1 * fine[i] + .21 * speck + .08)));
      px[o + 3] = 255 * (edge + ragged * (.22 * big[i] + .14 * mid[i] + .42 * ball)) * cover * (1 - (1 - ball) * raw[i] * worn);
    }
  }
  return out;
}
