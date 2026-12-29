// The receipt at the bottom of the page: a sheet of paper that feeds out as you scroll and can be pulled and swung.
// The page draws the receipt on a canvas, bends it as a mesh and lights it with WebGL. Without WebGL 2 the flat one stays.
import { $, $$, clamp, isDark } from './kit.js';

const RATIO = 1.3, PAPER = { w: 360, h: 360 * RATIO }, COLS = 32, ROWS = 112, SIZE = 7, LINE = (COLS + 1) * SIZE;
const LIST = { top: 128, height: 162 };

/* ---------- what is printed on it ---------- */
async function print(roll) {
  const paper = $('.paper', roll), thanks = $('.thanks', roll), face = getComputedStyle(roll).fontFamily;
  for (const i of [paper, thanks]) i.loading = 'eager';
  await Promise.all([paper.decode(), thanks.decode(), document.fonts.load(`500 18px ${face.split(',')[0]}`).catch(() => {})]);
  const c = document.createElement('canvas'), k = 3; c.width = PAPER.w * k; c.height = PAPER.h * k;
  const g = c.getContext('2d'); g.scale(k, k);
  // The lower edge was torn against a serrated blade.
  g.beginPath(); g.moveTo(PAPER.w, 0); g.lineTo(0, 0);
  for (let x = 0; x <= PAPER.w; x += 4) { const y = PAPER.h - 9 + .009 * x - .65 * Math.sin(.14 * x); g.lineTo(x, y); g.lineTo(x + 1.7, y - 1.65 + .65 * Math.sin(2.3 * x)); }
  g.clip();
  const { naturalWidth: w, naturalHeight: h } = paper;
  g.drawImage(paper, .053 * w, .055 * h, .894 * w, .915 * h, 0, 0, PAPER.w, PAPER.h);
  Object.assign(g, { globalCompositeOperation: 'multiply', fillStyle: '#302e2b', strokeStyle: '#302e2b', textBaseline: 'middle' });
  const type = (s, x, y, size, weight, align = 'left') => { g.textAlign = align; g.font = `${weight} ${size}px ${face}`; g.fillText(s, x, y); return g.measureText(s).width; };
  const rule = y => { g.save(); g.setLineDash([6, 3.5]); g.lineWidth = 1.15; g.globalAlpha = .77; g.beginPath(); g.moveTo(27, y); g.lineTo(333, y); g.stroke(); g.restore(); };
  const [head, total] = $$('.roll-flat div', roll).map(d => [d.firstChild.data.trim(), d.lastElementChild.textContent.trim()].map(s => s.toUpperCase()));
  type($('strong', roll).textContent, 180, 41, 23, 680, 'center');
  type($('.roll-flat > span', roll).textContent.toUpperCase(), 180, 67, 14, 470, 'center');
  rule(86); type(head[0], 27, 106, 15, 550); type(head[1], 333, 106, 15, 490, 'right'); rule(126);
  const links = $$('.roll-list a', roll);
  const widths = links.map((a, i) => {
    const y = LIST.top + (i + .5) * LIST.height / links.length, left = type(a.firstElementChild.textContent, 27, y, 18, 535), right = type(a.lastElementChild.textContent, 333, y, 18, 510, 'right');
    g.globalAlpha = .55; for (let x = 324 - right; x > 32 + left; x -= 6) g.fillRect(x, y + 4, 1.7, 1.7); g.globalAlpha = 1;
    return left / PAPER.w;
  });
  rule(290); type(total[0], 27, 314, 17.5, 660); type(total[1], 333, 314, 17.5, 660, 'right');
  g.drawImage(thanks, 61, 338, 238, 57.12);
  return { canvas: c, widths };
}

/* ---------- how it is lit ---------- */
const VERTEX = `#version 300 es
layout(location=0) in vec3 at; layout(location=1) in vec2 st; layout(location=2) in vec2 lean;
uniform bool under; out vec2 uv; out vec2 slope; out float height; out float drop;
void main() {
  vec2 p = at.xy; uv = st; slope = lean; height = at.z; drop = p.y;
  if (under) { // the shadow is the same sheet, pushed down and right by its height, with a margin for the soft edge
    vec2 rim = vec2(st.x == 0. ? -.35 : st.x == 1. ? .35 : 0., st.y == 1. ? .34 : 0.);
    uv += rim / vec2(1., ${RATIO}); p += rim + at.z * vec2(.32, .52);
  } else p += (p - vec2(0., .8)) * at.z * .14; // nearer parts look a little bigger
  gl_Position = vec4(p.x / .9, 1. - 2. * p.y / (${RATIO} * 1.15), 0., 1.);
}`;
const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D sheet; uniform bool under; uniform bool night; uniform vec2 size;
in vec2 uv; in vec2 slope; in float height; in float drop; out vec4 color;
float dust(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float soft(vec2 inside, float blur) { vec2 c = smoothstep(vec2(-blur), vec2(blur), inside); return c.x * c.y; }
void main() {
  if (under) {
    vec2 inside = vec2(min(uv.x, 1. - uv.x), (1. - uv.y) * ${RATIO});
    float blur = .006 + .86 * height;
    float a = .27 * soft(inside, min(.31, blur)) / (1. + 9. * height) + .12 * soft(inside, min(.32, 3. * blur)) / (1. + 3. * height);
    a *= smoothstep(0., .035, drop) * smoothstep(0., .13, min(1. - abs(2. * gl_FragCoord.x / size.x - 1.), gl_FragCoord.y / size.y));
    color = night ? vec4(0., 0., 0., 1.6 * a) : vec4(vec3(.16, .13, .10) * a, a);
    return;
  }
  vec4 ink = texture(sheet, uv, -.42); // a touch sharper, for the small type
  float lit = dot(normalize(vec3(-slope, 1.)), normalize(vec3(-.5, -.76, 1.)));
  float shade = (.972 + .62 * (lit - .74)) * (1. - .43 * exp(-72. * drop) - .07 * exp(-12. * drop));
  // Thermal paper: fibres, and tiny gaps in the print that stay with the sheet.
  vec2 grid = floor(uv * vec2(1., ${RATIO}) * 780.);
  float fibre = dust(grid) - .5, weave = dust(floor(uv * vec2(1., ${RATIO}) * 780. * vec2(.35, .72))) - .5, feed = dust(vec2(0., grid.y)) - .5;
  float grey = dot(ink.rgb, vec3(.24, .59, .17));
  vec3 c = mix(ink.rgb, vec3(grey), .31) + fibre * .026 + weave * .021 + (.82 * max(0., fibre - .36) + .095 * feed) * (1. - grey);
  color = vec4(c * shade * (night ? .82 : 1.) * ink.a, ink.a);
}`;
function light(canvas, picture) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(program, s); }
  gl.linkProgram(program); if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { console.warn('The receipt stays flat:', gl.getProgramInfoLog(program), ...gl.getAttachedShaders(program).map(s => gl.getShaderInfoLog(s))); return null; }
  gl.useProgram(program);
  const at = Object.fromEntries(['under', 'night', 'size'].map(n => [n, gl.getUniformLocation(program, n)]));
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
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(at.size, canvas.width, canvas.height); gl.uniform1i(at.night, +isDark());
    gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.DYNAMIC_DRAW);
    for (const under of [1, 0]) { gl.uniform1i(at.under, under); gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_SHORT, 0); }
  };
}

/* ---------- how it bends ---------- */
const bell = v => Math.exp(-v * v);
// Creases that belong to the sheet: [where along it, how slanted, how wide, how high, where across, how far across]
const CREASES = [[.37, .17, .135, .016], [.815, -.085, .12, .014], [.815, -.085, .025, .003], [.58, .41, .025, .009, 0, .22], [1.03, .23, .13, .012], [.77, .39, .027, .007, 1, .29]];
function bend(m, { feed, sway, lift, twist, flutter }) {
  const length = RATIO * feed, ds = length / ROWS, end = Math.min(.225, .45 * length), curl = clamp(.51 + .41 * lift + .25 * flutter, .12, .95);
  const free = feed * feed, lean = (sway - .024) * free, turn = 1.6 * lean / length;
  for (let r = 0, i = 0; r <= ROWS; r++) {
    const t = r / ROWS, out = length * t, rest = length - out, along = RATIO - rest;  // out: from the slot. along: on the sheet itself
    const loose = 1 - Math.exp(-19 * out), wave = .022 * Math.sin(9 * out + 2 * flutter) * flutter * t, tip = Math.max(0, 1 - rest / end);
    const tilt = turn * t, middle = lean * t * t + .005 * Math.sin(4.2 * t) * feed;
    for (let c = 0; c <= COLS; c++, i += SIZE) {
      const u = c / COLS, f = u - .5, k = curl * (1 + 1.24 * f) * (1 + .7 * twist * f), hook = end * (1 - Math.cos(tip * k)) / k;
      let rise = .009 + .016 * bell((out - .09) / .092) + .008 * Math.sin(5 * f + 3.1 * along) * Math.sin(6.5 * along);
      for (const [y, slant, width, high, side, reach] of CREASES) rise += high * bell((along - y - slant * (side === undefined ? f : u)) / width) * (side === undefined ? 1 : bell((u - side) / reach));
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
  let raf = 0, before = 0, width = 0, target = 0, warm = 0, seen = false, moved = true, sized = true, reading = !!$('a:focus-visible', roll);
  let hand = null, dragging = false, hover = 0, pullX = 0, pullY = 0;

  function measure() {
    const { top, height } = roll.getBoundingClientRect(); moved = false;
    if (top > innerHeight + 120) { if (seen) { seen = false; drop(); feed.jump(.075); before = 0; } return false; }
    seen = true;
    target = reading || calm.matches ? 1 : clamp((innerHeight - top - 26) / Math.min(height, .86 * innerHeight), .075, 1);
    if (!roll.hasAttribute('data-live')) feed.jump(target);
    return true;
  }
  function frame(now) {
    raf = 0; if (document.hidden || (moved && !measure())) return;
    if (sized) { width = roll.offsetWidth; const dpr = Math.min(3, devicePixelRatio, 1150 / width); canvas.width = Math.round(canvas.offsetWidth * dpr); canvas.height = Math.round(canvas.offsetHeight * dpr); sized = false; }
    const dt = before ? Math.min(.056, (now - before) / 1000) : 1 / 60; before = now;
    if (calm.matches || reading) feed.jump(1);
    let busy = feed.step(target, dt); const rush = clamp(feed.speed / 3, -1, 1), side = hand?.side || 0;
    busy = flutter.step(.44 * rush, dt) || busy;
    busy = sway.step(pullX + .004 * hover - .013 * rush, dt) || busy;
    busy = lift.step(clamp(1.6 * Math.abs(pullX) - 1.32 * pullY + .16 * Math.abs(rush), -.86, .86), dt) || busy;
    busy = twist.step(clamp(2.25 * pullX + .028 * hover - pullY * side, -1, 1), dt) || busy;
    bend(mesh, { feed: feed.at, sway: sway.at, lift: lift.at, twist: twist.at, flutter: flutter.at });
    draw(mesh);
    // A browser may not show the very first frame, so the flat receipt stays until the third.
    if (warm < 5) { warm++; busy = true; if (warm < 3) { go(); return; } }
    // The links ride on the paper.
    links.forEach((a, k) => {
      const t = 1 - (1 - (LIST.top / PAPER.h + row * (k + .5))) / feed.at, v = ROWS * clamp(t, 0, 1), r = Math.min(ROWS - 1, Math.floor(v)), f = v - r;
      const p = (c, n) => { const i = r * LINE + c * SIZE + n; return mesh[i] * (1 - f) + mesh[i + LINE] * f; }, mid = COLS / 2, z = 1 + .14 * p(mid, 2);
      const x = p(mid, 0) * z + .075, y = (p(mid, 1) - .8) * z + .8 - .65 * row, turn = Math.atan2(p(COLS, 1) - p(0, 1), p(COLS, 0) - p(0, 0));
      a.style.transform = `translate3d(${x * width}px,${y * width}px,0) rotate(${turn}rad)`; a.style.pointerEvents = t < 0 ? 'none' : '';
    });
    if (!roll.hasAttribute('data-live')) { links.forEach((a, k) => { a.style.height = `${100 * row}%`; a.style.width = '85%'; a.style.setProperty('--line', `${100 * made.widths[k]}cqw`); }); roll.dataset.live = ''; }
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
