// The receipt at the bottom of the page: a worn till receipt that is printed out of a slot as you scroll, sways, bends and can be pulled.
// The page prints it on a canvas, bends it as a mesh and lights it with WebGL. Without WebGL 2 the same sheet is drawn in strips; if that fails too, the flat one stays.
import { $, $$, clamp, isDark } from './kit.js';
import { play, run } from './sound.js';
import { ticket, code128 } from './ticket.js';

// The paper is 400 units wide and 706 long. The mesh counts in paper widths: x from the middle, y down from the slot, z towards you.
const PAPER = { w: 400, h: 706 }, RATIO = 1.765, OUT = .981; // the last bit stays in the slot
const COLS = 32, ROWS = 112, SIZE = 7, LINE = (COLS + 1) * SIZE; // a point: x, y, z, across and along the picture, slope across and along
const LIST = { top: 267, height: 108 }; // where the articles are
const VIEW = { w: 1.8, h: RATIO * 1.15 }; // the canvas is wider and longer than the paper, so it can swing

/* ---------- what is printed on it ---------- */
async function print(roll) {
  const paper = $('.paper', roll), face = getComputedStyle(roll).fontFamily, words = JSON.parse(roll.dataset.words);
  paper.loading = 'eager';
  await Promise.all([paper.decode(), document.fonts.load(`19px ${face.split(',')[0]}`).catch(() => {})]);
  const rows = $$('.roll-list a', roll).map(a => $$('span', a).map(s => s.textContent)), now = ticket(rows.map(r => +r[2]), words);
  const c = document.createElement('canvas'), k = 3; c.width = PAPER.w * k; c.height = PAPER.h * k;
  const g = c.getContext('2d'); g.scale(k, k); g.imageSmoothingQuality = 'high';
  g.drawImage(paper, 20, 8, 923, 1620, 0, 0, PAPER.w, PAPER.h);

  const [left, right, middle, day] = [39, 361, 200, 283];
  g.fillStyle = g.strokeStyle = '#202022'; g.lineWidth = 1.15; g.setLineDash([6, 2.2]);
  for (const y of [158, 220, 262, 382, 448, 567]) { g.beginPath(); g.moveTo(left, y); g.lineTo(right, y); g.stroke(); }
  // y is the middle of the capitals. Every letter gets the same room, whatever face is there. Returns the width.
  const type = (s, x, y, align = 'left', size = 18.8, pitch = 9.5) => {
    g.save(); g.font = `400 ${size}px ${face}`; g.textAlign = align;
    g.translate(x, y + g.measureText('H').actualBoundingBoxAscent / 2); g.scale(pitch / g.measureText('M').width, 1);
    g.fillText(s, 0, 0); g.restore(); return s.length * pitch;
  };
  const big = s => s.toUpperCase();
  const lines = [[179, `${words.number}   #${now.number}`], [199, now.stamp], [241, words.columns[0]], [403, words.totals[0]], [426, words.totals[1]], [470, words.address[0]], [491, words.address[1]], [525, words.thanks[0]], [546, words.thanks[1]]];
  for (const [y, s] of lines) type(big(s), left, y);
  type(big(words.columns[1]), day, 241, 'center'); type(big(words.columns[2]), right, 241, 'right');
  type(`${rows.length}`, right, 403, 'right'); type(big(`${now.total} ${words.unit}`), right, 426, 'right');
  const widths = rows.map(([name, date, minutes], i) => {
    const y = LIST.top + (i + .5) * LIST.height / rows.length;
    type(date, day, y, 'center'); type(minutes, right, y, 'right'); return type(big(name), left, y) / PAPER.w;
  });
  type(words.site, middle, 587, 'center', 18.5); type(now.serial, middle, 651, 'center', 15.8, 8.2);
  // The bars start and end on whole pixels, so they stay sharp enough to scan.
  const { bars, wide } = code128(now.serial), px = v => Math.round(v * 208 * k / wide) / k;
  g.fillStyle = '#171717'; for (const [x, w] of bars) g.fillRect(96 + px(x), 602, px(x + w) - px(x), 34);
  return { canvas: c, widths };
}

/* ---------- how it is lit ---------- */
const VERTEX = `#version 300 es
layout(location=0) in vec3 at; layout(location=1) in vec2 st; layout(location=2) in vec2 lean;
out vec2 uv; out vec2 slope; out float drop;
void main() {
  vec2 p = at.xy; uv = st; slope = lean; drop = p.y;
  p += (p - vec2(0., .8)) * at.z * .14; // nearer parts look a little bigger
  gl_Position = vec4(p.x / ${VIEW.w / 2}, 1. - 2. * p.y / ${VIEW.h}, 0., 1.);
}`;
const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D sheet; uniform bool night;
in vec2 uv; in vec2 slope; in float drop; out vec4 color;
float dust(vec2 p) { vec3 q = fract(p.xyx * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec4 ink = texture(sheet, uv, -.1); // a touch sharper, for the small type
  float lit = dot(normalize(vec3(-slope, 1.)), normalize(vec3(-.5, -.76, 1.)));
  float shade = (1. + .36 * (lit - .74)) * (1. - .28 * exp(-106. * drop) - .05 * exp(-23. * drop)); // the slot throws a shadow
  // Thermal paper: fibres, and tiny gaps in the print that stay with the sheet.
  vec2 grid = uv * vec2(1., ${RATIO}) * 780.;
  float fibre = dust(floor(grid)) - .5, weave = dust(floor(grid * vec2(.35, .72))) - .5, feed = dust(vec2(0., floor(grid.y))) - .5;
  float grey = dot(ink.rgb, vec3(.24, .59, .17));
  vec3 c = mix(ink.rgb, vec3(grey), .03) + fibre * .032 + weave * .019 + (.82 * max(0., fibre - .36) + .095 * feed) * (1. - grey);
  color = vec4(c * shade * (night ? .94 : 1.) * ink.a, ink.a);
}`;
function light(canvas, picture) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, preserveDrawingBuffer: true, powerPreference: 'low-power' });
  if (!gl) return strips(canvas, picture);
  const program = gl.createProgram(), shaders = [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]].map(([type, code]) => { const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(program, s); return s; });
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { if (!gl.isContextLost()) console.warn('The receipt stays flat:', gl.getProgramInfoLog(program), ...shaders.map(s => gl.getShaderInfoLog(s))); return null; }
  gl.useProgram(program); const night = gl.getUniformLocation(program, 'night');
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture); gl.generateMipmap(gl.TEXTURE_2D);
  const faces = new Uint16Array(COLS * ROWS * 6); let n = 0;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const a = r * (COLS + 1) + c, b = a + COLS + 1; for (const v of [a, a + 1, b, b, a + 1, b + 1]) faces[n++] = v; }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, faces, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  for (const [i, count, from] of [[0, 3, 0], [1, 2, 3], [2, 2, 5]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, count, gl.FLOAT, false, 4 * SIZE, 4 * from); }
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  return mesh => {
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform1i(night, +isDark());
    gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.DYNAMIC_DRAW); gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_SHORT, 0);
  };
}
// Without WebGL 2: one strip of the print for each row of the mesh, then the shade over all of it.
function strips(canvas, picture) {
  const g = canvas.getContext('2d'); if (!g) return null;
  return mesh => {
    const { width, height } = canvas, unit = width / VIEW.w, half = COLS / 2 * SIZE;
    const spot = i => { const z = 1 + .14 * mesh[i + 2]; return { x: (VIEW.w / 2 + mesh[i] * z) * unit, y: (.8 + (mesh[i + 1] - .8) * z) * unit }; };
    const shade = g.createLinearGradient(0, 0, 0, height); shade.addColorStop(0, '#120c0955');
    g.resetTransform(); g.clearRect(0, 0, width, height);
    for (let i = 0; i < ROWS * LINE; i += LINE) {
      const a = spot(i), b = spot(i + LINE - SIZE), top = spot(i + half), low = spot(i + half + LINE);
      const from = mesh[i + 4] * picture.height, tall = mesh[i + LINE + 4] * picture.height - from, step = (low.y - top.y) / tall;
      const cut = Math.min(picture.height - from, tall + 1.6 / Math.max(.1, step)); // a little over the next one, so no gap shows
      g.setTransform((b.x - a.x) / picture.width, (b.y - a.y) / picture.width, (low.x - top.x) / tall, step, a.x, a.y);
      g.drawImage(picture, 0, from, picture.width, cut, 0, 0, picture.width, cut);
      shade.addColorStop(clamp(low.y / height, 0, 1), `rgba(24,19,15,${clamp((isDark() ? .06 : .005) - .3 * mesh[i + half + 6], 0, .36)})`);
    }
    g.resetTransform(); g.globalCompositeOperation = 'source-atop'; g.fillStyle = shade; g.fillRect(0, 0, width, height); g.globalCompositeOperation = 'source-over';
  };
}

/* ---------- how it bends ---------- */
const bell = v => Math.exp(-v * v);
// Bumps that belong to the sheet. Two of them start at an edge and run out.
const BUMPS = [{ y: .37, slant: .17, bow: 0, wide: .135, high: .007 }, { y: .82, slant: -.085, bow: -.014, wide: .12, high: .008 }, { y: .82, slant: -.085, bow: -.014, wide: .025, high: .003 }, { y: 1.495, slant: .23, bow: 0, wide: .13, high: .012 }];
const RUNS = [{ y: .58, slant: .41, wide: .025, high: .009, edge: 0, far: .22 }, { y: 1.235, slant: .39, wide: .027, high: .007, edge: 1, far: .29 }];
function bend(m, { feed, sway, lift, twist, flutter }) {
  const length = RATIO * feed, ds = length / ROWS, end = Math.min(.225, .45 * length), curl = clamp(.37 + .53 * lift + .25 * flutter, .12, .95);
  const free = feed * feed, lean = (sway - .009) * free, turn = 1.6 * lean / length;
  for (let r = 0, i = 0; r <= ROWS; r++) {
    const t = r / ROWS, out = length * t, rest = length - out, along = RATIO - rest;  // out: from the slot. along: on the sheet itself
    const loose = 1 - Math.exp(-19 * out), wave = .022 * Math.sin(9 * out + 2 * flutter) * flutter * t, tip = Math.max(0, 1 - rest / end);
    const tilt = turn * t, middle = lean * t * t + .005 * Math.sin(4.2 * t) * feed;
    for (let c = 0; c <= COLS; c++, i += SIZE) {
      const u = c / COLS, f = u - .5, k = curl * (1 + 1.24 * f) * (1 + .7 * twist * f), hook = end * (1 - Math.cos(tip * k)) / k;
      let rise = .009 + .016 * bell((out - .09) / .092) + .008 * Math.sin(5 * f + 3.1 * along) * Math.sin(6.5 * along);
      for (const b of BUMPS) rise += b.high * bell((along - b.y - b.slant * f - b.bow * f * f) / b.wide);
      for (const b of RUNS) rise += b.high * bell((along - b.y - b.slant * u) / b.wide) * bell((u - b.edge) / b.far);
      const z = loose * Math.max(.004, rise + free * ((.013 + .18 * lift) * t * t + .19 * f * twist * t + wave) + hook);
      const x = middle + f * Math.sqrt(Math.max(.78, 1 - tilt * tilt));
      // Paper doesn't stretch: what goes into depth or sideways is taken from the length.
      let y = 0, deep = z;
      if (r) {
        const dx = x - m[i - LINE], left = Math.max(.2 * ds * ds, ds * ds - dx * dx), most = .92 * Math.sqrt(left), dz = clamp(z - m[i - LINE + 2], -most, most);
        deep = m[i - LINE + 2] + dz; y = m[i - LINE + 1] + Math.max(.08 * ds, Math.sqrt(left - dz * dz) - f * turn / ROWS);
      }
      m[i] = x; m[i + 1] = y; m[i + 2] = deep; m[i + 3] = u; m[i + 4] = 1 - feed * (1 - t);
    }
  }
  for (let r = 0, i = 0; r <= ROWS; r++) for (let c = 0; c <= COLS; c++, i += SIZE) {
    const l = c ? i - SIZE : i, q = c < COLS ? i + SIZE : i, a = r ? i - LINE : i, b = r < ROWS ? i + LINE : i;
    const down = (m[b + 2] - m[a + 2]) / Math.max(.001, m[b + 1] - m[a + 1]);
    m[i + 5] = (m[q + 2] - m[l + 2] - down * (m[q + 1] - m[l + 1])) / (m[q] - m[l]); m[i + 6] = down;
  }
}
function spring(stiff, damp) {
  let x = 0, v = 0;
  return {
    get at() { return x; }, get speed() { return v; }, jump(to) { x = to; v = 0; },
    step(to, dt) {
      const n = Math.ceil(150 * dt), h = dt / n;
      for (let i = 0; i < n; i++) { v += ((to - x) * stiff - 2 * damp * v) * stiff * h; x += v * h; }
      if (Math.abs(to - x) + Math.abs(v) < .001) { x = to; v = 0; return false; }
      return true;
    },
  };
}

/* ---------- hanging it up ---------- */
export async function hang(roll) {
  const canvas = $('.roll-sheet', roll), links = $$('.roll-list a', roll), made = await print(roll);
  if (!roll.isConnected) return;
  const draw = light(canvas, made.canvas); if (!draw) return;
  const mesh = new Float32Array((ROWS + 1) * LINE), calm = matchMedia('(prefers-reduced-motion: reduce)'), row = LIST.height / links.length / PAPER.h;
  const feed = spring(23, 1), sway = spring(14, .76), lift = spring(17, .72), twist = spring(13, .72), flutter = spring(14, .68), loose = [sway, lift, twist, flutter];
  const stop = new AbortController(), on = (el, type, fn, more) => el.addEventListener(type, fn, { signal: stop.signal, ...more });
  let raf = 0, before = 0, width = 0, target = 0, seen = false, moved = true, sized = true, reading = !!$('a:focus-visible', roll);
  let hand = null, dragging = false, hover = 0, pullX = 0, pullY = 0;

  // How far out the paper should be: a first bit at the bottom of the window, all of it a little before the page ends.
  function measure() {
    const { top, height } = roll.getBoundingClientRect(); moved = false;
    if (top > innerHeight + 120) { if (seen) { seen = false; drop(); feed.jump(.12); before = 0; } return false; }
    const high = Math.max(10, innerHeight - 24 - height), way = Math.min(height, Math.max(1, innerHeight - high) / .88);
    seen = true; target = reading || calm.matches ? 1 : clamp(1 - (top - high) / way, .12, 1);
    if (!roll.hasAttribute('data-live')) feed.jump(target);
    return true;
  }
  function frame(now) {
    raf = 0; if (document.hidden || (moved && !measure())) return;
    if (sized) {
      width = roll.offsetWidth; const dpr = Math.min(3, devicePixelRatio, 1150 / width), w = Math.round(canvas.offsetWidth * dpr), h = Math.round(canvas.offsetHeight * dpr);
      if (canvas.width !== w) canvas.width = w; if (canvas.height !== h) canvas.height = h; sized = false;
    }
    const dt = before ? Math.min(.056, (now - before) / 1000) : 1 / 60; before = now;
    if (calm.matches || reading) feed.jump(1);
    const was = feed.at, side = hand?.side || 0; let busy = feed.step(target, dt); const rush = clamp(feed.speed / 3, -1, 1);
    if (rush > .018) run('print', rush);
    if (target === 1 && was < .994 && feed.at >= .994) play('cut');
    busy = flutter.step(.44 * rush, dt) || busy;
    busy = sway.step(pullX + .004 * hover - .013 * rush, dt) || busy;
    busy = lift.step(clamp(1.6 * Math.abs(pullX) - 1.32 * pullY + .16 * Math.abs(rush), -.86, .86), dt) || busy;
    busy = twist.step(clamp(2.25 * pullX + .028 * hover - pullY * side, -1, 1), dt) || busy;
    const out = OUT * feed.at;
    bend(mesh, { feed: out, sway: sway.at, lift: lift.at, twist: twist.at, flutter: flutter.at });
    draw(mesh);
    // The links ride on the paper.
    links.forEach((a, i) => {
      const t = 1 - (1 - (LIST.top / PAPER.h + row * (i + .5))) / out, v = ROWS * clamp(t, 0, 1), r = Math.min(ROWS - 1, Math.floor(v)), f = v - r;
      const p = (c, n) => { const j = r * LINE + c * SIZE + n; return mesh[j] * (1 - f) + mesh[j + LINE] * f; }, mid = COLS / 2, z = 1 + .14 * p(mid, 2);
      const x = p(mid, 0) * z + .0975, y = (p(mid, 1) - .8) * z + .8 - RATIO / 2 * row, turn = Math.atan2(p(COLS, 1) - p(0, 1), p(COLS, 0) - p(0, 0));
      a.style.transform = `translate3d(${x * width}px,${y * width}px,0) rotate(${turn}rad)`; a.style.pointerEvents = t < 0 ? 'none' : '';
    });
    if (!roll.hasAttribute('data-live')) { links.forEach((a, i) => { a.style.height = `${100 * row}%`; a.style.width = '80.5%'; a.style.setProperty('--line', `${100 * made.widths[i]}cqw`); }); roll.dataset.live = ''; }
    if (busy) go(); else before = 0;
  }
  const go = () => { if (!raf && (seen || moved) && !document.hidden) raf = requestAnimationFrame(frame); };
  const look = () => { moved = true; go(); }, resize = () => { sized = true; look(); };
  function drop() { hand = null; hover = pullX = pullY = 0; delete roll.dataset.held; go(); }
  function motion() { roll.toggleAttribute('data-still', calm.matches); if (calm.matches) { drop(); for (const s of loose) s.jump(0); } look(); }

  on(document, 'visibilitychange', look); on(window, 'scroll', look, { passive: true }); on(window, 'resize', resize); on(calm, 'change', motion);
  on(roll, 'pointerdown', e => {
    if (!e.isPrimary || e.button || calm.matches) return;
    const r = roll.getBoundingClientRect(); hand = { x: e.clientX, y: e.clientY, id: e.pointerId, side: clamp((e.clientX - r.left) / r.width * 2 - 1, -1, 1) }; dragging = false;
  });
  on(roll, 'pointermove', e => {
    if (calm.matches || !e.isPrimary) return;
    if (hand) {
      if (hand.id !== e.pointerId) return;
      const dx = e.clientX - hand.x, dy = e.clientY - hand.y; if (!dragging && Math.hypot(dx, dy) < 6) return;
      if (!dragging) { dragging = true; roll.setPointerCapture(e.pointerId); roll.dataset.held = ''; }
      pullX = .23 * Math.tanh(3.4 * dx / width); pullY = .35 * Math.tanh(3.4 * dy / width);
    } else if (e.pointerType === 'mouse') { const r = roll.getBoundingClientRect(); hover = clamp((e.clientX - r.left) / r.width * 2 - 1, -1, 1); }
    go();
  });
  on(roll, 'pointerleave', () => { if (!dragging) drop(); }); on(roll, 'pointerup', drop); on(roll, 'pointercancel', drop);
  on(roll, 'lostpointercapture', e => { if (e.target === roll) drop(); });
  on(roll, 'click', e => { if (dragging && e.detail) e.preventDefault(); dragging = false; }, { capture: true });
  on(roll, 'focusin', e => { if (e.target.matches(':focus-visible')) { reading = true; look(); } });
  on(roll, 'focusout', () => { reading = false; look(); });
  const size = new ResizeObserver(resize), mode = new MutationObserver(go);
  // If the graphics card gives up, the flat receipt comes back.
  on(canvas, 'webglcontextlost', () => { stop.abort(); size.disconnect(); mode.disconnect(); cancelAnimationFrame(raf); for (const k of ['live', 'held', 'still']) delete roll.dataset[k]; for (const a of links) a.removeAttribute('style'); }, { once: true });
  size.observe(roll); mode.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  motion(); resize();
}
