// The other side of the calendar. "Building software" rolls over to "Building muscle": the squares are pressed into twelve plates, one a month,
// drop to the floor as a barbell, and pump up to the size of the month. Then it can be lifted. bar.js draws it.
import { $, ARROW, clamp, ease, isDark, make, near, still } from './kit.js';
import { keySound, play, stock } from './sound.js';
import { barbell, place, steel, FLOOR, FROM, TALL, THICK } from './bar.js';

const PAINT = ['#ddd6d1', '#ffd8b5', '#ffb077', '#f67f3c', '#c9470f'], METAL = '#b9babf', SHAPE = .46, ABOVE = 18; // the picture is this much of its width high, and reaches a little over the heading's margin
// The way over, in ms: the squares turn orange week by week, are pressed together, fall, and grow one month after the other. The way back is the same film, faster.
const TURN = 130, WEEK = 4, PRESS = [230, 690], DROP = 730, DOWN = 990, NEXT = 36, GROW = 420, DONE = DOWN + 11 * NEXT + GROW, SWING = 720, BACK = 2.1;
const month = new Intl.DateTimeFormat('en-US', { month: 'long', timeZone: 'UTC' }), long = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
const many = (n, what) => `${n} ${what}${n === 1 ? '' : 's'}`, spent = min => min && min < 60 ? `${min} min` : many(Math.round(min / 60), 'hour');
const mix = (a, b, t) => a + (b - a) * t, over = (v, from, to) => clamp((v - from) / (to - from), 0, 1), both = v => v < .5 ? 4 * v * v * v : 1 - (2 - 2 * v) ** 3 / 2, spring = v => v >= 1 ? 1 : 1 + 2.4 * (v - 1) ** 3 + 1.4 * (v - 1) ** 2; // runs a little past the end and comes back
const rgb = c => { const h = c.trim(); return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); }, blend = (a, b, t) => t <= 0 ? a : t >= 1 ? b : a.map((v, i) => mix(v, b[i], t)), css = c => `rgb(${c.map(Math.round)})`;

// The last twelve months, the current one included. The one with the most hours has the biggest plate.
export function year({ through, workouts }) {
  const [y, m] = through.split('-').map(Number), days = new Map(), months = Array.from({ length: 12 }, (_, i) => { const first = Date.UTC(y, m - 12 + i, 1); return { key: new Date(first).toISOString().slice(0, 7), name: month.format(first), count: 0, min: 0 }; });
  for (const [day, , min] of workouts) { const now = months.find(x => day.startsWith(x.key)); if (now) { now.count++; now.min += min; } days.set(day, (days.get(day) || 0) + min); }
  const most = Math.max(...months.map(x => x.min)) || 1, sum = k => months.reduce((a, x) => a + x[k], 0);
  for (const x of months) { const share = x.min / most; x.size = x.min ? .40 + .58 * share : .27; x.color = PAINT[x.min ? 1 + Math.min(3, Math.floor(share * 3.99)) : 0]; x.say = `${x.count ? many(x.count, 'workout') : 'No workouts'} in ${x.name}`; }
  return { through, months, days, total: `${many(sum('count'), 'workout')} · ${spent(sum('min'))}`, lean: clamp(-.06 * months.reduce((a, x, i) => a + place(i) * x.min, 0) / (sum('min') || 1), -.03, .03) }; // in the air it leans to the heavier side
}

export function muscle(section, calendar, pressed) {
  const word = $('.craft', section), rolls = $('.rolls', word), words = JSON.parse(word.dataset.words), chart = $('.days', section), box = chart.parentElement, cells = chart.querySelectorAll('.day');
  const label = $('.tally', section).firstElementChild, time = $('.tally time', section), until = time.parentElement, status = $('[role=status]', section), log = year(JSON.parse(chart.dataset.workouts)), { months } = log, colors = months.map(x => x.color);
  const start = Date.parse(chart.dataset.start), before = { label: '', time: time.dateTime, title: until.title };
  const host = make('div', 'barbell'), paper = make('canvas'), glass = make('canvas'); let gl, raf = 0, last = 0, lag = 0;
  for (const [k, v] of Object.entries({ role: 'slider', tabindex: 0, 'aria-label': 'Monthly workouts', 'aria-valuemin': 0, 'aria-valuemax': 11 })) host.setAttribute(k, v);
  for (const c of [paper, glass]) { c.setAttribute('aria-hidden', 'true'); host.append(c); } host.hidden = glass.hidden = true; box.append(host);

  /* ---------- where everything is ---------- */
  let g; // sizes in CSS pixels; `unit` is one length of the barbell's world
  function measure() {
    const r = box.getBoundingClientRect(), c = chart.getBoundingClientRect(), k = Math.min(3, devicePixelRatio), high = r.width * SHAPE, unit = high / TALL;
    const X = v => Math.round(v * k) - Math.round(r.left * k), Y = v => Math.round(v * k) - Math.round((r.top - ABOVE) * k), edges = Array.from(cells, (e, i) => i < 7 || i % 7 === 0 ? e.getBoundingClientRect() : null); // whole pixels, where the browser has put the squares
    g = { k, wide: r.width, high, unit, flat: c.height, w: X(r.right), h: Y(r.top + high) };
    g.view = { half: r.width / 2 / unit, top: (high + ABOVE) / 2 / unit, down: ABOVE / 2 / unit };
    g.thin = c.height / 2 / unit; g.fall = (high - c.height) / 2 / unit - FLOOR - g.thin; // all plates start as high as the calendar, and fall from where it was
    const color = getComputedStyle(section), paints = name => [0, 1, 2, 3, 4].map(n => rgb(color.getPropertyValue(`--${name}${n}`))), cool = paints('d'), warm = paints('m');
    const level = min => min ? 1 + (min >= 30) + (min >= 50) + (min >= 75) : 0;
    g.columns = months.map((x, m) => ({ color: rgb(x.color), from: Infinity, to: 0, left: k * (g.wide / 2 + unit * (place(m) - THICK / 2)), wide: k * unit * THICK, days: [] })); g.others = [];
    cells.forEach((cell, i) => {
      const day = new Date(start + i * 864e5).toISOString().slice(0, 10), week = Math.floor(i / 7), across = edges[week * 7], down = edges[i % 7], x = X(across.left), y = Y(down.top), column = g.columns[months.findIndex(x => day.startsWith(x.key))];
      const d = { x, y, w: X(across.right) - x, h: Y(down.bottom) - y, week, cool: cool[cell.dataset.n], warm: warm[level(log.days.get(day))] };
      if (column) { column.days.push(d); column.from = Math.min(column.from, x); column.to = Math.max(column.to, x + d.w); } else g.others.push(d);
    });
    for (const m of g.columns) if (!m.days.length) { m.from = m.left + m.wide / 2; m.to = m.from + 1; }
    if (paper.width !== g.w || paper.height !== g.h) { paper.width = g.w; paper.height = g.h; }
  }

  const fit = () => { const { w, h } = g; measure(); return w !== g.w || h !== g.h; };

  /* ---------- the way over ---------- */
  let on = false, t = 0, swing = 0, heard = 0; // where the film is, and how far the view has swung into depth
  const cues = [...Array.from({ length: 6 }, (_, i) => [40 + 74 * i, 'tick', .9 + .05 * i]), [DOWN, 'thud', 1], ...months.map((x, m) => [DOWN + 60 + NEXT * m, 'plate', 1.32 - .42 * x.size])];
  function squares() { // the first part: flat, on paper
    const c = paper.getContext('2d'), p = both(over(t, ...PRESS)), { k, unit, h } = g, top = k * ABOVE, tall = k * g.flat, seen = ease(over(t, PRESS[0] + 190, PRESS[1])) * 2.5 * unit * k, shape = c.roundRect || c.rect;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, g.w, h);
    if (seen) { // the steel comes out of the gap in the middle
      c.save(); c.beginPath(); c.rect(g.w / 2 - seen, 0, 2 * seen, h); c.clip(); c.fillStyle = METAL; c.beginPath();
      for (const [x, half, r] of steel) shape.call(c, g.w / 2 + k * unit * (x - half), top + tall / 2 - k * unit * r, 2 * k * unit * half, 2 * k * unit * r, .012 * k * unit); c.fill(); c.restore();
    }
    const color = d => blend(d.cool, d.warm, over(t, d.week * WEEK, d.week * WEEK + TURN)), fade = 1 - ease(2 * p);
    if (fade > 0) { c.globalAlpha = fade; for (const d of g.others) { c.fillStyle = css(color(d)); c.beginPath(); shape.call(c, d.x, d.y, d.w, d.h, .23 * d.w); c.fill(); } c.globalAlpha = 1; }
    for (const m of g.columns) {
      const left = mix(m.from, m.left, p), wide = mix(m.to - m.from, m.wide, p), s = wide / (m.to - m.from), full = ease(over(p, .55, .97));
      if (p) { c.save(); c.beginPath(); shape.call(c, left, top, wide, tall, .034 * unit * k * p); c.clip(); }
      if (full < 1) for (const d of m.days) { c.fillStyle = css(blend(color(d), m.color, over(p, .1, .85))); c.beginPath(); shape.call(c, left + (d.x - m.from) * s, d.y, d.w * s, d.h, .23 * d.w * s); c.fill(); }
      if (full) { c.globalAlpha = full; c.fillStyle = css(m.color); c.fillRect(left, top, wide, tall); }
      if (p) c.restore(); c.globalAlpha = 1;
    }
  }
  const height = () => { // off the floor, before anybody has touched it
    if (t >= DOWN + 190) return 0; if (t < DOWN) return g.fall * (1 - over(t, DROP, DOWN) ** 2);
    const [s, high] = t < DOWN + 130 ? [(t - DOWN) / 130, .055] : [(t - DOWN - 130) / 60, .01]; return 4 * high * g.fall * s * (1 - s);
  };

  /* ---------- lifting ---------- */
  let lift = 0, speed = 0, goal = null, bow = 0, whip = 0, whipping = 0, picked = null; const swell = new Float32Array(12);
  const land = hit => { whipping -= .5 * Math.min(3, hit); };
  function forces(dt) { // in small steps, so it feels the same on every screen
    for (let left = Math.min(.09, dt); left > 1e-6; left -= 1 / 240) {
      const s = Math.min(left, 1 / 240); bow += ((goal === null ? 0 : clamp(.22 * lift, 0, .05)) - bow) * Math.min(1, 13 * s);
      if (goal !== null) { speed += ((goal - lift) * 430 - speed * 15) * s; lift = Math.max(0, lift + speed * s); }
      else if (lift > 0 || speed > 0) {
        speed -= 43 * s; lift += speed * s;
        if (lift <= 0) { const hit = -speed; lift = 0; speed = hit > .55 ? .27 * hit : 0; if (hit > .55) { land(hit); play('thud', clamp(1.22 - .08 * hit, .94, 1.2)); if (hit > 1.4) play('plate', 1.05); } }
      }
    }
    months.forEach((_, m) => { swell[m] += ((m === picked && goal === null) - swell[m]) * (1 - Math.exp(-16 * dt)); });
    return goal !== null ? Math.abs(speed) > .004 || Math.abs(goal - lift) > .0006 : lift > 0 || speed > 0 || bow > 2e-4;
  }
  function sing(dt) { for (let left = Math.min(.09, dt); left > 1e-6; left -= 1 / 240) { const s = Math.min(left, 1 / 240); whipping += (-3400 * whip - 26 * whipping) * s; whip += whipping * s; } } // the steel goes on swinging after the plates have landed
  const restless = () => Math.abs(whip) > 2e-4 || Math.abs(whipping) > .02 || swell.some((v, m) => Math.abs((m === picked && goal === null) - v) > .01);
  function pose() {
    const sizes = months.map((x, m) => mix(g.thin, x.size, t < DOWN ? 0 : spring(over(t, DOWN + NEXT * m, DOWN + NEXT * m + GROW))) * (1 + .035 * swell[m])), bend = bow + whip, up = height() + Math.max(0, lift - 3.74 * bow);
    let rest = -9, slope = 0; // it stands on the biggest plate of each side
    for (let a = 0; a < 6; a++) for (let b = 6; b < 12; b++) { const s = (sizes[b] - sizes[a]) / (place(b) - place(a)), h = sizes[a] - s * place(a); if (h > rest) { rest = h; slope = s; } }
    slope = mix(slope, log.lean, clamp(lift * 6, 0, 1));
    const sag = x => slope * x - bend * clamp(x, -FROM, FROM) * (2 * x - clamp(x, -FROM, FROM)), low = Math.min(...sizes.map((r, m) => sag(place(m)) - r));
    return { sizes, slope, bend, sag, height: FLOOR + up - low };
  }
  const eye = () => { const s = ease(swing); return { yaw: .27 * s, pitch: .15 * s, near: mix(1 / 400, 1 / 16, s), up: .02 * s, side: .03 * s, ...g.view }; };

  /* ---------- drawing ---------- */
  function flat(p) { // the barbell on paper: until WebGL is ready, or where there is none
    const c = paper.getContext('2d'), { k, unit } = g, shape = c.roundRect || c.rect, at = (x, y) => [g.w / 2 + k * unit * x, k * (ABOVE + g.high / 2 - unit * y)];
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, g.w, g.h); c.fillStyle = isDark() ? '#0005' : '#2b1f1a14';
    for (const s of [-1, 1]) { const [x, y] = at(s * 1.75, FLOOR); c.beginPath(); c.ellipse(x, y, .62 * unit * k, .045 * unit * k, 0, 0, 7); c.fill(); }
    const part = (x, half, r, color, round) => { const [cx, cy] = at(x, p.height + p.sag(x)); c.setTransform(1, 0, 0, 1, cx, cy); c.rotate(-Math.atan((p.sag(x + .01) - p.sag(x - .01)) / .02)); c.fillStyle = color; c.beginPath(); shape.call(c, -half * unit * k, -r * unit * k, 2 * half * unit * k, 2 * r * unit * k, round * unit * k); c.fill(); };
    for (let i = 0; i < 26; i++) part(-1.25 + .1 * i, .053, .042, METAL, 0);
    for (const [x, half, r] of steel.slice(1)) part(x, half, r, METAL, .012);
    months.forEach((x, m) => part(place(m), THICK / 2, p.sizes[m], x.color, .034));
  }
  let coarse = 1, behind = 0, stale = false, drawn = 0; // a graphics card that cannot keep up gets coarser pictures while things move, and the sharp one when they rest
  function draw(moving) {
    if (!t && !on) return;
    if (t < PRESS[1]) { squares(); paper.hidden = false; glass.hidden = true; return; }
    const p = pose(), solid = !!gl?.warm(); if (!solid) swing = 0;
    const w = Math.round(g.w / (moving ? coarse : 1)), h = Math.round(g.h / (moving ? coarse : 1)); if (solid && (glass.width !== w || glass.height !== h)) { glass.width = w; glass.height = h; }
    if (solid) { gl.draw({ ...p, solid: ease(2 * swing), colors, chosen: picked ?? -1, night: isDark(), view: eye() }); glass.hidden = false; } else { flat(p); glass.hidden = true; }
    paper.hidden = solid && t > DROP;
  }
  function frame(now) {
    raf = 0; const gap = now - last, dt = clamp(gap, 0, clamp(lag, 100, 350)); lag = gap; last = now; const was = t; // one long pause is a hiccup; on a device that is always slow the film skips pictures and still ends in time
    if (on) t = Math.min(DONE, t + dt); else t = Math.max(0, t - BACK * dt);
    if (on) { for (const [at, cue, rate] of cues) if (at > heard && at <= t) { play(cue, rate); if (cue === 'thud') land(2.6); } heard = Math.max(heard, t); }
    const reach = over(t, PRESS[1], PRESS[1] + SWING); swing = !gl?.warm() ? 0 : still() ? reach : Math.min(reach, swing + dt / SWING);
    const lifting = t === DONE ? forces(dt / 1000) : settle(dt / 1000); sing(dt / 1000);
    if (t !== DONE || was !== DONE) box.style.height = t < DONE ? `${mix(g.flat, g.high, both(over(t, 60, 620)))}px` : '';
    if (!t && !on) return shut();
    if (t === DONE && was < DONE) fit();
    const busy = !on || t < DONE || gl && swing < reach && !gl.failed() || lifting || restless();
    const open = glass.hidden ? 0 : gl.waiting(), late = open > 0 && gl.late(), fresh = !late && (busy || stale);
    behind = busy ? Math.max(0, behind + (late ? 1 : -1) * Math.min(gap, 100)) : 0; if (behind > 200) { coarse = Math.min(4, 2 * coarse); behind = 0; }
    if (fresh) { draw(busy); stale = busy; drawn = now; } else if (!busy && !stale && !open && now - drawn < 60) coarse = 1; // the sharp one was ready at once, so the next move can be sharp too
    tip(); if (t === DONE && on) hint();
    if (busy || stale || fresh && !glass.hidden || open && now - drawn < 5000) next(); else last = 0;
  }
  const settle = dt => { goal = null; lift *= Math.exp(-14 * dt); bow *= Math.exp(-14 * dt); speed = 0; picked = null; swell.fill(0); return false; }; // the way back begins from wherever it is
  // Setting up the graphics card takes a moment, so it is done while nobody is waiting: context, programs, and one small picture that is never seen.
  // Only when that picture is finished do the real ones begin. Whoever is faster sees the barbell on paper until then.
  function prepare() {
    if (gl !== undefined) return; let asked = false, tries = 0;
    const warm = () => {
      if (!gl || gl.failed()) return; if (++tries > 300) { gl = null; return; } // it never answers: then the barbell stays on paper
      if (gl.ready() && !asked) { asked = true; if (!g) measure(); const now = swing; swing = 1; gl.draw({ ...pose(), solid: 1, colors, view: eye(), unseen: true }); swing = now; }
      if (gl.warm()) host.dataset.warm = ''; else setTimeout(warm, 50);
    };
    gl = barbell(glass, () => { swing = 0; asked = false; tries = 0; warm(); if (t) go(); }); if (gl) warm();
  }
  const next = () => { if (!raf) { if (!last) { last = performance.now(); lag = 0; } raf = requestAnimationFrame(frame); } }, go = () => { stale = true; next(); };
  function shut() { host.hidden = true; section.dataset.side = 'software'; box.style.height = ''; last = 0; heard = 0; lift = speed = bow = whip = whipping = 0; }

  /* ---------- the switch ---------- */
  function roll(back) {
    const wide = rolls.offsetWidth, next = make('span', still() ? '' : 'in'), old = make('span', 'out'); old.setAttribute('aria-hidden', 'true');
    clearTimeout(peeking); delete rolls.dataset.peek; next.textContent = words[+on]; old.textContent = words[+!on]; rolls.style.setProperty('--way', back ? -1 : 1); rolls.style.width = ''; rolls.replaceChildren(next);
    if (still()) return;
    const to = rolls.offsetWidth; rolls.prepend(old); rolls.style.width = `${wide}px`; rolls.getBoundingClientRect(); rolls.style.width = `${to}px`; // the sign after the word glides along
    next.addEventListener('animationend', () => { if (next.parentElement !== rolls) return; old.remove(); next.className = ''; rolls.style.width = ''; }, { once: true });
  }
  function to(side) {
    if (side === on) return; used = true;
    if (side) { calendar.rest(); before.label = label.textContent; stock('thud', 'plate'); }
    on = side; roll(!on); word.setAttribute('aria-pressed', on); word.title = `Switch to ${words[+!on]}`; status.textContent = `Building ${words[+on]}. ${on ? log.total : before.label}.`;
    label.textContent = on ? log.total : before.label; time.dateTime = on ? log.through : before.time; time.textContent = long.format(Date.parse(time.dateTime)); until.title = on ? `${long.format(Date.parse(`${months[0].key}-01`))} – ${time.textContent}` : before.title;
    heard = t; prepare();
    const r = box.getBoundingClientRect(), seen = r.bottom > 0 && r.top < innerHeight; if (!t) measure();
    section.dataset.side = 'muscle'; host.hidden = false;
    if (on && seen) { const low = r.top + g.high + 60 - innerHeight; if (low > 0 && r.top > 62) scrollBy({ top: Math.min(low, r.top - 62) }); }
    if (still() || !seen) { t = on ? DONE : 0; swing = +on; heard = t; box.style.height = ''; } // no film
    if (!on) { nudge?.remove(); nudge = null; }
    if (!t) { box.style.height = `${g.flat}px`; draw(); } // at once, so nothing is ever missing
    go();
  }
  let used = false, peeking = 0, nudge = null, knows = false; const later = job => window.requestIdleCallback ? requestIdleCallback(job, { timeout: 1500 }) : setTimeout(job, 200);
  keySound(word, .96); word.addEventListener('click', () => to(!on)); for (const type of ['pointerenter', 'pointerdown', 'focus']) word.addEventListener(type, prepare, { once: true });
  const address = () => { if (location.hash === '#muscle') to(true); else if (location.hash === '#building') to(false); };
  addEventListener('hashchange', address); address(); if (pressed) to(true); // alexwik.com/#muscle opens on that side
  addEventListener('click', e => { if (e.target.closest?.('a[href="#building"]')) to(false); });
  // The first time it comes into view the word lets the other one peek out, so you see that it turns.
  near(word, -30, () => {
    if (still()) return later(prepare);
    peeking = setTimeout(() => { if (used) return; const peek = make('span', 'peek'); peek.setAttribute('aria-hidden', 'true'); peek.textContent = words[1]; rolls.append(peek); rolls.dataset.peek = ''; peek.addEventListener('animationend', () => { peek.remove(); delete rolls.dataset.peek; later(prepare); }, { once: true }); }, 700);
  });

  /* ---------- pointing at a month ---------- */
  let sign = null;
  function find(e) { // follows the line from the eye through the pointer to the first plate it meets
    const r = glass.hidden ? paper.getBoundingClientRect() : glass.getBoundingClientRect(), p = pose(), v = eye(), a = ((e.clientX - r.left) / r.width * 2 - 1) * v.half, b = (1 - (e.clientY - r.top) / r.height * 2) * v.top + v.down, [cy, sy, cp, sp] = [Math.cos(v.yaw), Math.sin(v.yaw), Math.cos(v.pitch), Math.sin(v.pitch)];
    const right = [cy, 0, sy], up = [sy * sp, cp, -cy * sp], ahead = [sy * cp, -sp, -cy * cp], from = right.map((x, i) => x * (a - v.side) + up[i] * (b - v.up)), way = ahead.map((x, i) => x + (right[i] * a + up[i] * b) * v.near); let best = 1e9, hit = null;
    p.sizes.forEach((size, m) => {
      const x = place(m), y = from[1] - p.height - p.sag(x), try_ = s => { if (s < best) { best = s; hit = m; } };
      if (way[0] > 1e-6) { const s = (x - THICK / 2 - from[0]) / way[0]; if (Math.hypot(y + way[1] * s, from[2] + way[2] * s) < size) try_(s); }
      const A = way[1] ** 2 + way[2] ** 2, B = y * way[1] + from[2] * way[2], C = y * y + from[2] ** 2 - size * size, D = B * B - A * C; if (D > 0) { const s = (-B - Math.sqrt(D)) / A; if (Math.abs(from[0] + way[0] * s - x) < THICK / 2 + .008) try_(s); }
    });
    return hit;
  }
  const tell = (x, gap) => x.say + (x.min ? gap + spent(x.min) : ''), read = m => { host.setAttribute('aria-valuenow', m); host.setAttribute('aria-valuetext', tell(months[m], ', ')); }; read(11);
  function point(m) {
    if (m === picked) return; picked = m; read(m ?? 11); if (m !== null) play('tick', 1.2 - .3 * months[m].size);
    label.textContent = m === null ? log.total : tell(months[m], ' · '); go();
  }
  function tip() { // over the plate, and inside the page
    if (picked === null || goal !== null || t < DONE) { sign?.remove(); sign = null; return; }
    if (!sign) { sign = make('span', 'tip'); sign.setAttribute('aria-hidden', 'true'); }
    const x = months[picked], words = [x.say, x.min ? spent(x.min) : '']; if (sign.dataset.for !== x.key) { sign.dataset.for = x.key; sign.textContent = words[0]; if (words[1]) { const line = make('span'); line.textContent = words[1]; sign.append(line); } } if (!sign.isConnected) host.append(sign);
    const p = pose(), v = eye(), at = place(picked), y = p.height + p.sag(at) + p.sizes[picked], s = [Math.cos(v.yaw), Math.sin(v.yaw), Math.cos(v.pitch), Math.sin(v.pitch)], far = 1 + (s[1] * s[2] * at - s[3] * y) * v.near;
    const left = g.wide / 2 + g.unit * (s[0] * at + v.side) / far, top = g.high / 2 - g.unit * ((s[1] * s[3] * at + s[2] * y) + v.up) / far, half = sign.offsetWidth / 2;
    sign.style.left = `${clamp(left, half - 14, g.wide - half + 14)}px`; sign.style.top = `${top}px`;
  }

  /* ---------- hands ---------- */
  let hand = null, hold = 0;
  function hint() { if (knows || nudge) return; nudge = make('span', 'nudge', 'Give it a lift' + ARROW); nudge.setAttribute('aria-hidden', 'true'); host.append(nudge); } // until the first lift
  function lifted() { knows = true; if (!nudge) return; const old = nudge; nudge = null; old.dataset.done = ''; setTimeout(() => old.remove(), 400); }
  const grab = high => { clearTimeout(hold); lifted(); hand.held = true; host.dataset.held = ''; goal = high; hand.from = high; hand.y = hand.now; if (still()) { lift = goal; speed = 0; } play('plate', 1.16); go(); };
  function release(hop) {
    clearTimeout(hold); if (!hand) return; const { held, moved } = hand; hand = null; delete host.dataset.held; goal = null;
    if (still()) lift = speed = 0; else if (hop && !moved && lift < .09) { speed = 3.3; lifted(); } // a tap or a click is a short, quick lift
    if (held || hop) go();
  }
  host.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button || t < DONE) return;
    hand = { id: e.pointerId, x: e.clientX, y: e.clientY, now: e.clientY, moved: false, held: false }; point(find(e));
    if (e.pointerType === 'mouse') { host.setPointerCapture(e.pointerId); grab(.03); } else hold = setTimeout(() => grab(.13), 190); // a finger may also want to scroll, so it has to rest a moment
  });
  host.addEventListener('pointermove', e => {
    if (t < DONE || !e.isPrimary) return;
    if (!hand) { if (e.pointerType === 'mouse') point(find(e)); return; }
    if (e.pointerId !== hand.id) return; hand.now = e.clientY;
    if (Math.hypot(e.clientX - hand.x, e.clientY - hand.y) > 5) hand.moved = true;
    if (hand.held) { goal = clamp(hand.from + (hand.y - e.clientY) / (2.4 * g.unit), 0, .36); if (still()) lift = goal; go(); } else { if (hand.moved) clearTimeout(hold); point(find(e)); }
  });
  host.addEventListener('pointerup', () => release(true)); host.addEventListener('pointercancel', () => release(false));
  host.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !hand) point(null); });
  host.addEventListener('touchmove', e => { if (hand?.held && e.cancelable) e.preventDefault(); }, { passive: false });
  host.addEventListener('contextmenu', e => { if (hand) e.preventDefault(); });
  host.addEventListener('focus', () => { if (host.matches(':focus-visible')) point(picked ?? 11); });
  host.addEventListener('blur', () => { goal = null; point(null); go(); });
  host.addEventListener('keydown', e => {
    if (t < DONE) return; const m = picked ?? 11, next = { ArrowLeft: m - 1, ArrowDown: m - 1, ArrowRight: m + 1, ArrowUp: m + 1, Home: 0, End: 11 }[e.key];
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat && goal === null) { goal = .2; lifted(); if (still()) lift = goal; play('plate', 1.16); go(); } }
    else if (next !== undefined) { e.preventDefault(); point(clamp(next, 0, 11)); } else if (e.key === 'Escape') { goal = null; point(null); go(); }
  });
  host.addEventListener('keyup', e => { if ((e.key === ' ' || e.key === 'Enter') && !hand) { goal = null; if (still()) lift = 0; go(); } });
  addEventListener('pointerdown', e => { if (picked !== null && !host.contains(e.target)) point(null); });

  new ResizeObserver(() => { if (t === DONE && fit()) go(); }).observe(box); addEventListener('resize', () => { if (t === DONE && fit()) go(); });
  new MutationObserver(() => { if (t === DONE) { measure(); go(); } }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
}
