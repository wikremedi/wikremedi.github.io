// Sound effects: when they play, how often and how loud. What they are made of is in voices.js.
// Most browsers stay silent until the first click, tap or key, so that is what starts the sound; where it is allowed, the card is heard as it arrives.
// If anything is missing or fails, the page is simply silent.
import { still } from './kit.js';

const KEY = 'alexwik-sound', RATE = 48000;
const PAUSE = { tick: 75, hover: 75, press: 95, foil: 360, stamp: 105, flip: 220, peel: 130, lamp: 160, snow: 1600, paper: 220, cut: 500, jump: 1200, gust: 900, plate: 28, thud: 110 }; // ms before the same sound may start again
const LOOPS = ['glide', 'brush', 'print'], EARLY = ['tick', 'hover', 'press', 'foil', 'stamp', 'flip', 'peel', 'lamp', 'snow'], LATER = ['plate', 'thud'], ALL = [...new Set([...EARLY, ...Object.keys(PAUSE), ...LOOPS])].filter(n => !LATER.includes(n)); // the barbell asks for its own
const GESTURES = ['pointerdown', 'pointerup', 'pointercancel', 'click', 'keydown'];
const DIRECT = ['foil', 'flip', 'peel', 'press', 'stamp']; // answers to a tap: worth waiting for while a phone wakes up its sound
let on = false, button, ctx, resumed, session, finger, latest, guest = null, greeting = false;
const last = new Map(), moving = new Map(); // when a sound was last asked for, and the loops that are running

/* ---------- making them ---------- */
// A worker computes the samples, one sound at a time, so the page never waits. The shelf keeps them.
const shelf = new Map();
let worker, busy = false, queue = [];
function order(name, now) {
  let s = shelf.get(name);
  if (!s) { s = { takes: [], turn: 0 }; s.ready = new Promise(done => { s.done = done; }); shelf.set(name, s); queue.push([name, 0]); }
  if (now && !s.takes.length) queue.sort((a, b) => (b[0] === name) - (a[0] === name)); // somebody is waiting for it
  next(); return s;
}
function next() {
  if (busy || !queue.length) return;
  busy = true; // if the worker fails it stays busy, and the page silent
  try {
    if (!worker) {
      worker = new Worker(new URL('./voices.js', import.meta.url), { type: 'module' });
      worker.onmessage = e => { try { keep(e.data); busy = false; } catch {} next(); };
      worker.onerror = e => e.preventDefault();
    }
    worker.postMessage([...queue.shift(), RATE]);
  } catch {}
}
function keep({ name, take, takes, samples }) {
  const buffer = new AudioBuffer({ length: samples.length, numberOfChannels: 1, sampleRate: RATE }), s = shelf.get(name);
  buffer.copyToChannel(samples, 0); s.takes.push(buffer); s.done();
  if (take + 1 < takes) queue.push([name, take + 1]);
  else if (!queue.length && shelf.size >= ALL.length) { worker.terminate(); worker = null; }
}

/* ---------- starting and stopping ---------- */
const running = () => ctx?.state === 'running';
const phone = () => { try { return navigator.maxTouchPoints > 0 ? navigator.audioSession : undefined; } catch {} };
function release() { try { if (session?.type === 'playback') session.type = 'auto'; } catch {} session = null; }
function route() { try { const s = phone(); if (s?.type === 'auto') { s.type = 'playback'; session = s; } } catch {} } // otherwise the silent switch of an iPhone mutes the page
function unlock(tapped = true) { // without a tap it is only a try: some browsers know the visitor and allow it
  if (typeof AudioContext === 'undefined' || document.hidden) return;
  if (tapped) route();
  try { if (!ctx) { ctx = new AudioContext(); ctx.onstatechange = started; } } catch { release(); return; }
  for (const name of tapped ? ALL : EARLY) order(name);
  if (running()) return started();
  const p = ctx.resume().catch(() => {}); if (!tapped) return;
  resumed = p; p.then(() => { if (resumed === p) resumed = undefined; });
}
function started() { show(); if (running()) { route(); for (const name of ALL) order(name); greet(); } }
function close() {
  if (ctx) ctx.onstatechange = null;
  ctx?.close().catch(() => {}); ctx = resumed = finger = latest = undefined; greeting = false;
  last.clear(); moving.clear(); release(); show();
}
const away = () => { if (!document.hidden) { if (!ctx) unlock(false); } else if (session) close(); }; // a phone gets its sound back while the page is out of sight
function gesture(e) {
  if (!e.isTrusted || button.contains(e.target)) return;
  if (e.type === 'pointercancel') { finger = undefined; return; } // the finger is scrolling
  if (e.type === 'pointerdown' || e.type === 'pointerup') {
    if (!e.isPrimary || e.button) return;
    if (e.type === 'pointerdown' && e.pointerType !== 'mouse') { if (!running()) finger = {}; return; } // a finger may start sound when it lifts, not when it lands
  }
  const cue = finger?.cue; finger = undefined;
  unlock(); if (cue) play(cue);
}

/* ---------- for the pages ---------- */
// One short sound.
export function play(cue, rate = 1) {
  const name = cue === 'unmute' ? 'tick' : cue, asked = performance.now();
  if (!on || !PAUSE[name]) return;
  if (finger && (name === 'foil' || name === 'peel')) { finger.cue = name; return; } // heard as soon as the finger lifts
  if (name === 'foil' && greeting) return; // the card is about to be heard anyway
  if (!ctx) unlock(false);
  if (!ctx || document.hidden || asked - (last.get(name) ?? -1e9) < PAUSE[name]) return;
  const waking = !running(); if (waking && !resumed) return;
  last.set(name, asked); latest = name;
  const here = ctx, s = order(name, true), wait = name === 'flip' && !still() ? 170 : 0; // the card needs a moment to come round
  Promise.all([s.ready, resumed]).then(() => {
    const left = asked + wait - performance.now(), patience = latest === name && (cue === 'unmute' || waking && DIRECT.includes(name)) ? 2500 : 300; // ms; a sound that comes too late is worse than none
    if (here !== ctx || !running() || document.hidden || last.get(name) !== asked || left < -patience) return;
    const source = ctx.createBufferSource();
    source.buffer = s.takes[s.turn++ % s.takes.length]; source.playbackRate.value = rate; source.connect(ctx.destination);
    source.start(ctx.currentTime + Math.max(0, left) / 1e3, name === 'jump' ? Math.max(0, -left) / 1e3 : 0); // a late jump skips its beginning, so the landing still fits
  }).catch(() => {});
}

// Sounds that will be needed in a moment.
export function stock(...names) { if (on && running()) for (const name of names) order(name); }

// The card shimmers when it arrives. That is heard at once where the browser allows it, otherwise at the first tap, if nothing else has made a sound by then.
export function arrive(card) { guest = card; greet(); }
async function greet() {
  if (!guest || !on || !running() || document.hidden) return;
  const card = guest, here = ctx; guest = null; if (last.size || finger) return;
  greeting = true; await order('foil', true).ready; if (here !== ctx) return;
  greeting = false; const r = card.getBoundingClientRect();
  if (!last.size && !finger && r.height && r.top >= 0 && r.bottom <= innerHeight) play('foil');
}

// Buttons that click: a light note when you point at one, a deeper one when you press.
export function keySound(key, rate) {
  const touch = () => play('hover', rate);
  key.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && matchMedia('(any-hover: hover)').matches) touch(); });
  key.addEventListener('focus', () => { if (key.matches(':focus-visible')) touch(); });
  key.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && !e.button) play('press'); });
  key.addEventListener('pointerup', e => { if (e.pointerType !== 'mouse' && e.isPrimary) play('press'); });
  key.addEventListener('click', e => { if (!e.detail) play('press'); });
}

// A sound that lasts as long as something moves: call it every frame, amount 0 to 1, pan -1 to 1. Without the next call it dies away.
export function run(cue, amount, pan = 0) {
  if (!on || !(amount >= .018) || !running() || document.hidden || !LOOPS.includes(cue)) return;
  try {
    const now = ctx.currentTime, v = Math.min(1, amount); let m = moving.get(cue);
    if (!m || m.until <= now) {
      const [buffer] = order(cue, true).takes; if (!buffer) return; // still being made, the next frame asks again
      const source = ctx.createBufferSource(), volume = ctx.createGain(), side = cue === 'print' ? null : ctx.createStereoPanner?.();
      source.buffer = buffer; source.loop = true; volume.gain.value = 0; source.connect(volume);
      if (side) { side.pan.value = .6 * pan; volume.connect(side).connect(ctx.destination); } else volume.connect(ctx.destination);
      m = { source, volume, side, until: 0 }; moving.set(cue, m);
      source.onended = () => { if (moving.get(cue) === m) moving.delete(cue); };
      source.start(0, cue === 'print' ? 0 : Math.random() * buffer.duration); // skis and mittens never begin at the same place
    }
    const g = m.volume.gain; g.cancelScheduledValues(now); g.setTargetAtTime(.76 * Math.sqrt(v), now, .012); g.setTargetAtTime(0, now + .045, .019);
    m.source.playbackRate.setTargetAtTime(.78 + .32 * v, now, .04); m.side?.pan.setTargetAtTime(.6 * pan, now, .045);
    m.source.stop(m.until = now + .18);
  } catch {}
}

// The switch in the menu: playing, ready to start, or off. Without a switch a page is silent.
function show() {
  const now = running() ? 'on' : on ? 'ready' : 'off';
  button.dataset.sound = now; button.setAttribute('aria-pressed', now === 'on');
  button.title = { on: 'Mute sound effects', ready: 'Start sound effects', off: 'Enable sound effects' }[now];
}
export function soundButton(b) {
  if (!b || button) return;
  button = b;
  let kept = null; try { kept = localStorage.getItem(KEY); } catch {}
  const prepare = () => { if (on && !ctx) unlock(false); }, idle = () => window.requestIdleCallback ? requestIdleCallback(prepare, { timeout: 2000 }) : setTimeout(prepare, 300);
  function turn(to) {
    on = to;
    const wire = on ? 'addEventListener' : 'removeEventListener';
    for (const type of GESTURES) window[wire](type, gesture, { capture: true, passive: true });
    document[wire]('visibilitychange', away);
    on ? show() : close();
  }
  turn(kept !== 'off');
  if (on) document.readyState === 'complete' ? idle() : addEventListener('load', idle, { once: true });
  b.addEventListener('click', () => {
    turn(!running()); if (on) { unlock(); play('unmute'); } // while the browser still holds it back, the first press starts it
    try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch {}
  });
}
