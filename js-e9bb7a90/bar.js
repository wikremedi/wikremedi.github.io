// A barbell with twelve plates, drawn with WebGL 2. Every part is turned on a lathe: an outline that goes once around the bar.
// Lengths count in units: the bar is 4.8 long. x runs along it, y up, z towards you. What it does and when is in muscle.js.

export const FROM = 1.30, THICK = .128, STEP = .142, FLOOR = -.985, TALL = 2.42; // where the plates begin, how thick they are, how far apart, the floor, and how much of the world fits in the height of the picture
export const place = m => m < 6 ? -(FROM + (5.5 - m) * STEP) : FROM + (m - 5.5) * STEP; // the middle of plate m, 0 on the far left
const END = FROM + 6 * STEP, ROUND = .034, STEEL = [[0, 1.3, .042], [-1.75, .66, .072], [1.75, .66, .072], [-1.245, .04, .115], [1.245, .04, .115], [-END - .045, .04, .125], [END + .045, .04, .125]]; // middle, half length, radius: the bar, its sleeves, the collars and the clips
export const steel = STEEL;

/* ---------- the shapes ---------- */
// An outline is a list of points [share of the half length, plus, share of the radius, plus, slope along, slope away].
const quarter = (round, side, n = 4) => Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI / 2 * (side < 0 ? i : n - i) / n, c = Math.cos(a), s = Math.sin(a); return [side, -side * round * (1 - c), 1, -round * (1 - s), side * c, s]; });
function plate() {
  const face = side => { // from the middle outwards: a hub, a hollow, and a rim
    const step = (at, down) => Array.from({ length: 5 }, (_, i) => { const t = i / 4, e = t * t * (3 - 2 * t), lean = 1.5 * 6 * t * (1 - t) * .016 / .03 * (down ? 1 : -1), l = Math.hypot(1, lean); return [side, -side * .016 * (down ? e : 1 - e), at, .03 * (t - .5), side / l, lean / l]; });
    return [[side, 0, 0, 0, side, 0], ...step(.32, true), ...step(.80, false)];
  };
  return [...face(-1), ...quarter(ROUND, -1), ...quarter(ROUND, 1), ...face(1).reverse()];
}
const tube = () => [[-1, 0, 0, 0, -1, 0], ...quarter(.012, -1, 3), ...Array.from({ length: 13 }, (_, i) => [(i + 1) / 7 - 1, 0, 1, 0, 0, 1]), ...quarter(.012, 1, 3), [1, 0, 0, 0, 1, 0]];
function lathe(line, around) {
  const points = [], faces = [], row = around + 1;
  line.forEach((p, i) => { for (let k = 0; k <= around; k++) points.push(...p, 2 * Math.PI * k / around); if (i) for (let k = 0; k < around; k++) { const a = (i - 1) * row + k, b = i * row + k; faces.push(a, b, a + 1, a + 1, b, b + 1); } });
  return { points: new Float32Array(points), faces: new Uint16Array(faces) };
}

/* ---------- the light ---------- */
const SHARED = `#version 300 es
precision highp float; precision highp int;
uniform vec4 pose; // height of the middle, slope, bend, and how solid it looks: 0 is a flat drawing
uniform float size[12];
const float FROM = ${FROM.toFixed(3)}, THICK = ${THICK.toFixed(3)}, STEP = ${STEP.toFixed(3)}, FLOOR = ${FLOOR.toFixed(3)};
float bar(float x) { float e = clamp(x, -FROM, FROM); return pose.x + pose.y * x - pose.z * e * (2. * x - e); } // the bar bends between the hands, the sleeves stay straight
float lean(float x) { return pose.y - 2. * pose.z * clamp(x, -FROM, FROM); }
float drop(float from, float to, float x) { return 1. - smoothstep(from, to, x); }
float place(int m) { return m < 6 ? -(FROM + (5.5 - float(m)) * STEP) : FROM + (float(m) - 5.5) * STEP; }
`;
const VIEW = `uniform vec4 eye, frame; // eye: turned, tipped, 1 / distance, units it is moved up. frame: units from the middle to the side and to the top, how far the middle is moved down, and to the side
vec4 seen(vec3 p) {
  vec2 c = cos(eye.xy), s = sin(eye.xy); vec3 ahead = vec3(s.x * c.y, -s.y, -c.x * c.y), right = vec3(c.x, 0., s.x), up = vec3(s.x * s.y, c.y, -c.x * s.y);
  float far = 1. + dot(p, ahead) * eye.z; return vec4((dot(p, right) + frame.w) / frame.x, (dot(p, up) + eye.w - frame.z * far) / frame.y, dot(p, ahead) * .25 * far, far);
}
`;
const VERTEX = `${SHARED}${VIEW}
layout(location=0) in vec4 line; layout(location=1) in vec2 slope; layout(location=2) in float turn; layout(location=3) in vec4 part;
out vec3 at, normal; out float reach; flat out int which;
void main() {
  float r = part.w < 12. ? size[int(part.w)] : part.z, x = line.x * part.y + line.y, away = max(0., line.z * r + line.w), c = cos(turn), s = sin(turn);
  float mid = part.w == 12. ? x : part.x, k = lean(mid), l = inversesqrt(1. + k * k), dx = part.w == 12. ? 0. : x; // the bar itself follows the bend, all the rest is stiff
  vec2 along = vec2(l, k * l), up = vec2(-k * l, l);
  at = vec3(vec2(mid, bar(mid)) + along * dx + up * away * c, away * s); normal = vec3(along * slope.x + up * slope.y * c, slope.y * s);
  reach = part.x + x; which = int(part.w); gl_Position = seen(at);
}`;
const LIGHT = `
uniform vec3 paint[12];
const vec3 SUN = normalize(vec3(-.42, .86, .48));
float box(vec2 p, vec2 h, float r) { vec2 d = abs(p) - h + r; return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - r; }
float near(vec3 p) { // how far it is to the closest part, roughly
  float a = length(vec2(p.y - bar(p.x), p.z)), x = abs(p.x), d = min(box(vec2(x, a), vec2(1.3, .042), 0.), box(vec2(x - 1.75, a), vec2(.66, .072), .01)); d = min(d, box(vec2(x - 1.245, a), vec2(.04, .115), .01)); d = min(d, box(vec2(x - ${(END + .045).toFixed(3)}, a), vec2(.04, .125), .01));
  for (int k = 0; k < 6; k++) d = min(d, box(vec2(x - FROM - (float(k) + .5) * STEP, a), vec2(THICK * .5, size[p.x < 0. ? 5 - k : 6 + k]), ${ROUND}));
  return d;
}
float sun(vec3 p, int self, float soft) { // what the plates let through on the way to the sun
  float s = 1., way = .5 * THICK / abs(SUN.x); vec2 v = SUN.yz; int first = p.x < 0. ? 0 : 6; // the plates of the other side are too far away
  for (int m = first; m < first + 6; m++) {
    if (m == self) continue; float x = place(m), t = (x - p.x) / SUN.x; if (t + way < .01) continue;
    vec2 q = vec2(p.y - bar(x), p.z); t = clamp(-dot(q, v) / dot(v, v), max(t - way, .01), t + way);
    float w = soft * t + .006; s = min(s, smoothstep(-w, w, length(q + v * t) - size[m]));
  }
  return s;
}
`;
const FRAGMENT = `${SHARED}${LIGHT}
uniform int chosen;
in vec3 at, normal; in float reach; flat in int which; out vec4 color; uniform vec3 stand; // where the eye is
vec3 room(vec3 d, float rough) { // a studio: a big window above, a strip of light on the left, a light floor
  float s = mix(.03, .5, rough); vec3 c = mix(vec3(.30, .29, .30), vec3(.80, .81, .84), smoothstep(-.6, .9, d.y)); c = mix(c, vec3(.92, .90, .87), drop(-.9, .1, d.y) * .75);
  c += 2.3 * smoothstep(.62 - s, .62 + s, d.y) * smoothstep(-.75 - s, -.75 + s, d.x) * drop(.75 - s, .75 + s, d.x) * vec3(1., .99, .97);
  c += 1.1 * drop(.55 - s, .55 + s, abs(d.y - .1)) * drop(-.72 - s, -.72 + s, d.x) * vec3(1., .98, .94);
  return c * (1. - .55 * drop(.22 - s, .22 + s, abs(d.y - .05)) * smoothstep(-.4 - s, -.4 + s, d.x) * (1. - rough));
}
void main() {
  bool plate = which < 12; vec3 plain = plate ? paint[which] : vec3(.49, .50, .53), c = plain;
  if (pose.w > 0.) {
    vec3 n = normalize(normal), look = normalize(at - stand), r = reflect(look, n); float gleam = pow(1. - clamp(dot(n, -look), 0., 1.), 5.), a = 0., w = 1.;
    for (float i = 1.; i < 6.; i++) { float h = .01925 * i * i; a += w * (h - near(at + n * h)); w *= .62; }
    float open = clamp(1. - 1.9 * a, 0., 1.), lit = .3 + .7 * sun(at, plate ? which : -1, .12);
    if (plate) {
      if (which == chosen) plain = min(plain * 1.12 + .02, 1.);
      c = plain * (1.55 * max(dot(n, SUN), 0.) * lit + .62 * open * mix(vec3(.80, .76, .74), vec3(1.02, 1.04, 1.1), .5 + .5 * n.y) + .16 * open) + room(r, .16) * (.045 + .75 * gleam) * (.3 + .7 * open);
    } else {
      bool grip = which == 12 && abs(reach) > .18 && abs(reach) < .95;
      c = mix(room(r, grip ? .45 : .12) * vec3(.80, .81, .83), vec3(.66, .67, .69), min(1., 3. * gleam)) * (.35 + .65 * open) * mix(.65, 1., lit);
    }
    c = mix(plain, c / (1. + .22 * c), pose.w);
  }
  color = vec4(pow(c, vec3(1. / 2.2)), 1.);
}`;
const GROUND = `${SHARED}${VIEW}
out vec3 at; out vec2 rim; const vec2 AREA[4] = vec2[](vec2(-3.6, -2.6), vec2(3.6, -2.6), vec2(-3.6, 2.4), vec2(3.6, 2.4));
void main() { vec2 p = AREA[gl_VertexID]; at = vec3(p.x, FLOOR, p.y); gl_Position = seen(at); rim = gl_Position.xy / gl_Position.w; }`;
const SHADOW = `${SHARED}${LIGHT}
in vec3 at; in vec2 rim; out vec4 color; uniform vec4 frame; uniform float night;
void main() {
  float under = 0.; for (float i = 1.; i < 5.; i++) under += max(0., .16 * i - near(at + vec3(0., .16 * i, 0.)));
  float far = drop(2.2, 3.4, abs(at.x)) * drop(1.2, 3., abs(at.z)), a = clamp((.07 * (1. - sun(at, -1, .31)) + .24 * under) * far, 0., .30);
  a *= smoothstep(0., .22, frame.x * (1. - abs(rim.x))) * smoothstep(0., .34, frame.y * (1. + rim.y)) * pose.w; color = vec4(vec3(.17, .12, .10) * (1. - night) * a, a);
}`;

const linear = h => [1, 3, 5].map(i => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2);
// Returns null without WebGL 2. The programs are made in the background; ready() says when, and false if they cannot be made.
// `changed` is called when the graphics card has given up, and again when it is back.
export function barbell(canvas, changed) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, depth: true, powerPreference: 'low-power' }); if (!gl) return null;
  const programs = {}, orders = []; let slow, shapes = [], state, warm = false;
  function start() {
    slow = gl.getExtension('KHR_parallel_shader_compile'); // has to be asked for again when the card has come back
    for (const [name, v, f] of [['turned', VERTEX, FRAGMENT], ['ground', GROUND, SHADOW]]) {
      const program = gl.createProgram(); for (const [type, code] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(program, s); }
      gl.linkProgram(program); programs[name] = { program };
    }
    state = undefined;
  }
  function ready() {
    if (state !== undefined) return state;
    const all = Object.values(programs); if (gl.isContextLost() || slow && !all.every(p => gl.getProgramParameter(p.program, slow.COMPLETION_STATUS_KHR))) return undefined;
    const bad = all.find(p => !gl.getProgramParameter(p.program, gl.LINK_STATUS));
    if (bad) { console.warn('The barbell stays flat:', gl.getProgramInfoLog(bad.program), ...gl.getAttachedShaders(bad.program).map(s => gl.getShaderInfoLog(s))); return state = false; }
    for (const p of all) { const at = new Map(); p.at = n => { if (!at.has(n)) at.set(n, gl.getUniformLocation(p.program, n)); return at.get(n); }; }
    shapes = [solid(lathe(tube(), 28), STEEL.map((s, i) => [...s, 12 + i])), solid(lathe(plate(), 72), Array.from({ length: 12 }, (_, m) => [place(m), THICK / 2, 0, m]))];
    return state = true;
  }
  function solid({ points, faces }, list) { // the same outline for every part in the list
    const vao = gl.createVertexArray(), float = (n, count, step, from, each) => { gl.enableVertexAttribArray(n); gl.vertexAttribPointer(n, count, gl.FLOAT, false, step, from); gl.vertexAttribDivisor(n, each); };
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW); float(0, 4, 28, 0, 0); float(1, 2, 28, 16, 0); float(2, 1, 28, 24, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list.flat()), gl.STATIC_DRAW); float(3, 4, 16, 0, 1);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, faces, gl.STATIC_DRAW); gl.bindVertexArray(null);
    return { vao, count: faces.length, times: list.length };
  }
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); state = undefined; warm = false; orders.length = 0; changed?.(); });
  canvas.addEventListener('webglcontextrestored', () => { start(); changed?.(); });
  start();
  const api = {
    ready, failed: () => state === false || gl.isContextLost(),
    warm: () => { api.waiting(); return warm; }, // the first picture is finished: only then is everything set up, and the next ones are quick
    // How many pictures the card has not finished yet. Without asking, a slow card would get more and more of them.
    waiting() { while (orders.length && gl.getSyncParameter(orders[0].fence, gl.SYNC_STATUS) !== gl.UNSIGNALED) { gl.deleteSync(orders.shift().fence); warm = true; } return orders.length; },
    late: () => api.waiting() > 1 && performance.now() - orders[0].at > 40,
    draw({ height, slope, bend, solid: deep, sizes, colors, view, chosen = -1, night = false, unseen = false }) {
      if (unseen) { gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, 1, 1); } else gl.disable(gl.SCISSOR_TEST); // a first picture that only warms up the card
      gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const { yaw, pitch, near, up, side, half, top, down } = view, paint = colors.flatMap(linear), eye = 1 / near, stand = [-Math.sin(yaw) * Math.cos(pitch) * eye, Math.sin(pitch) * eye, Math.cos(yaw) * Math.cos(pitch) * eye];
      for (const name of ['ground', 'turned']) {
        const { program, at } = programs[name]; gl.useProgram(program);
        gl.uniform4f(at('pose'), height, slope, bend, deep); gl.uniform1fv(at('size'), sizes); gl.uniform3fv(at('paint'), paint); gl.uniform4f(at('eye'), yaw, pitch, near, up); gl.uniform4f(at('frame'), half, top, down, side);
        if (name === 'ground') { if (deep) { gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.uniform1f(at('night'), +night); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } continue; }
        gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.frontFace(gl.CW); gl.uniform1i(at('chosen'), chosen); gl.uniform3f(at('stand'), ...stand);
        for (const p of shapes) { gl.bindVertexArray(p.vao); gl.drawElementsInstanced(gl.TRIANGLES, p.count, gl.UNSIGNED_SHORT, 0, p.times); }
        gl.bindVertexArray(null);
      }
      orders.push({ fence: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), at: performance.now() }); gl.flush();
    },
  };
  return api;
}
