// The sound effects. None of them is a recording: each one is noise and small knocks, heard through the resonances of
// the thing they happen to. Pure functions, so they run in a worker, in Node and in the tests.
// Times are in seconds, pitches in hertz, loudness in dB.
import { dice } from './kit.js';

const TAU = 2 * Math.PI;
const bump = (t, at, width) => Math.exp(-(((t - at) / width) ** 2)); // swells and fades
const fall = (t, at, fade, rise = .0004) => t < at ? 0 : Math.min(1, (t - at) / rise) * Math.exp((at - t) / fade); // starts at once, dies out
const ramp = (t, a, b) => { t = Math.min(1, Math.max(0, (t - a) / (b - a))); return t * t * (3 - 2 * t); }; // 0 before a, 1 after b
const db = v => 10 ** (v / 20);

/* ---------- the workshop ---------- */
function workshop(rate, seconds, seed, take, loop) {
  const n = Math.round(rate * seconds), rnd = dice(Math.imul(seed + 101 * take, 2654435761)), own = dice(Math.imul(seed, 1597334677)), STEP = seconds > .6 ? 48 : seconds > .3 ? 16 : 6;
  const ROUNDS = loop ? 2 : 1, WARM = Math.max(0, n - Math.ceil(.25 * rate)); // the filters of a loop run over its last quarter second first, so its end fits its beginning
  for (let i = 0; i < 9; i++) { rnd(); own(); }
  const blank = () => new Float32Array(n), between = (a, b) => a + (b - a) * rnd(), either = () => rnd() < .5 ? -1 : 1;

  // x times a level that changes over time.
  function shape(x, level) {
    for (let i = 0, g = level(0); i < n; i += STEP) { const next = level((i + STEP) / rate), d = (next - g) / STEP; for (let j = i; j < i + STEP && j < n; j++) { x[j] *= g; g += d; } g = next; }
    return x;
  }
  const hiss = (level = () => 1) => { const x = blank(); for (let i = 0; i < n; i++) x[i] = 2 * rnd() - 1; return shape(x, level); };

  // One contact: a push of `width` seconds. The shorter, the brighter.
  function touch(x, at, push, width) {
    for (let i = Math.ceil((at - width / 2) * rate); i < (at + width / 2) * rate; i++) if (loop || (i >= 0 && i < n)) x[(i + n) % n] += push * (.5 + .5 * Math.cos(TAU * (i / rate - at) / width));
    return x;
  }
  // Something lands: the first contact, a few smaller ones right after it, and the scratch of two surfaces.
  function strike(x, at, push, { width = 2e-4, spread = .002, count = 5, scratch = .2 } = {}) {
    touch(x, at, push, width);
    for (let i = 1; i < count; i++) { const late = rnd() ** 1.4; touch(x, at + late * spread, push * (1 - .75 * late) * between(.25, .8), width * between(.4, 1)); }
    const from = Math.floor(at * rate), len = Math.ceil(1.5 * spread * rate); for (let i = 0; i < len; i++) if (loop || from + i < n) x[(from + i) % n] += push * scratch * (2 * rnd() - 1) * (1 - i / len) ** 2;
    return x;
  }
  // Many tiny contacts at random moments, about often(t) per second. A few are much stronger than the rest.
  function crumbs(x, often, push, width) {
    for (let t = 0; t < seconds;) {
      const now = often(t); if (now < 2) { t += .002; continue; }
      t -= Math.log(1 - rnd()) / now;
      if (t < seconds) touch(x, t, either() * push * (rnd() + .05) ** -.45, width * between(.5, 1.7));
    }
    return x;
  }
  // The resonances of a thing between two pitches. `ring` is how many swings they last, but never longer than `most` seconds.
  // strength(f) in dB colours it. It has its own dice: every take is the same thing, only touched a little differently.
  function thing(count, from, to, ring, strength = () => 0, most = .02) {
    return Array.from({ length: count }, (_, i) => { const f = from * (to / from) ** ((i + .1 + .8 * own()) / count); return [f, Math.min(most, ring / (Math.PI * f)) * (.7 + .7 * own()), (own() < .5 ? -1 : 1) * db(strength(f) + 7 * own() - 3.5)]; });
  }
  // The thing, knocked or rubbed by x. Every resonance is [hertz, seconds it rings, strength].
  function body(x, modes) {
    const y = blank();
    for (const [f, ring, strength] of modes) {
      if (f > .45 * rate) continue;
      const r = Math.exp(-1 / (ring * rate)), a = 2 * r * Math.cos(TAU * f / rate), b = r * r, k = strength / Math.sqrt(ring * rate);
      let p = 0, q = 0, x1 = 0, x2 = 0;
      for (let round = ROUNDS; round--;) for (let i = round ? WARM : 0; i < n; i += STEP) {
        if (Math.abs(p) + Math.abs(q) < 1e-9) p = q = 0; // silent: very small numbers are slow
        for (let j = i, end = Math.min(n, i + STEP); j < end; j++) { const u = x[j], v = k * (u - x2) + a * p - b * q; q = p; p = v; x2 = x1; x1 = u; if (!round) y[j] += v; }
      }
    }
    return y;
  }
  // Filters. The pitch may be a function of time: then the filter moves.
  function filter(kind, x, pitch, q = .7) {
    const moves = typeof pitch === 'function', [dry, middle, lower] = kind === 'low' ? [0, 0, 1] : kind === 'band' ? [0, 1 / q, 0] : [1, -1 / q, -1];
    let s1 = 0, s2 = 0, g = 0, a = 0;
    for (let round = ROUNDS; round--;) for (let i = round ? WARM : 0; i < n; i += STEP) {
      if (Math.abs(s1) + Math.abs(s2) < 1e-9) s1 = s2 = 0;
      if (moves || !a) { g = Math.tan(Math.PI * Math.min(moves ? pitch(i / rate) : pitch, .45 * rate) / rate); a = 1 / (1 + g * (g + 1 / q)); }
      for (let j = i, end = Math.min(n, i + STEP); j < end; j++) {
        const v = x[j], mid = a * (s1 + g * (v - s2)), low = s2 + g * mid; s1 = 2 * mid - s1; s2 = 2 * low - s2;
        if (!round) x[j] = dry * v + middle * mid + lower * low;
      }
    }
    return x;
  }
  // Irregular changes of loudness around 1, between `slow` and `fast` times a second. Worked out once, coarsely.
  function uneven(depth, slow, fast) {
    const size = Math.ceil(seconds * fast * 5) + 1, step = seconds / (size - 1), table = new Float32Array(size + 1);
    for (let k = 0; k < 14; k++) { const f = slow * (fast / slow) ** ((k + rnd()) / 14), w = TAU * (loop ? Math.max(1, Math.round(f * seconds)) / seconds : f), p = TAU * rnd(); for (let i = 0; i < size; i++) table[i] += Math.sin(w * i * step + p); }
    for (let i = 0; i < size; i++) table[i] = Math.exp(depth * table[i] / 2.65); table[size] = table[size - 1];
    return t => { const at = Math.min(seconds, t) / step, i = Math.floor(at); return table[i] + (table[i + 1] - table[i]) * (at - i); };
  }
  // Noise in colours: bands of [hertz, dB], and every band flickers a little on its own.
  function colour(x, bands, depth = 0, slow = 6, fast = 60) {
    const y = blank(), part = blank();
    for (const [f, level] of bands) { part.set(x); filter('band', part, f, .9); if (depth) shape(part, uneven(depth, slow, fast)); add(y, part, db(level)); }
    return y;
  }
  // The loudest stretch of `window` seconds.
  function loudest(x, window) {
    const w = Math.min(n, Math.round(window * rate)); let sum = 0, top = 1e-20;
    for (let i = 0; i < n; i++) { sum += x[i] * x[i]; if (i >= w) sum -= x[i - w] * x[i - w]; if (sum > top) top = sum; }
    return Math.sqrt(top / w);
  }
  const add = (x, y, g = 1) => { for (let i = 0; i < n; i++) x[i] += g * y[i]; return x; };
  // Layers on top of each other, each with its own loudness.
  function mix(...layers) {
    const y = blank();
    for (const [x, level] of layers) { const g = db(level) / loudest(x, .01); for (let i = 0; i < n; i++) y[i] += g * x[i]; }
    return y;
  }
  // The table and the things on it answer a moment later, a little duller.
  function desk(x, much = 1) {
    const y = blank();
    for (const [late, g] of [[.0013, .42], [.0029, -.33], [.0047, .26], [.0074, -.18], [.0112, .13], [.0171, -.08]]) { const d = Math.round(late * rate); for (let i = d; i < n; i++) y[i] += much * g * x[i - d]; }
    return add(x, filter('low', y, 5500));
  }
  // No rumble, silent ends, and the loudest 50 ms as loud as asked.
  function finish(x, loud) {
    filter('high', x, 32);
    if (!loop) { const a = Math.round(.0015 * rate), z = Math.round(Math.min(.03, .15 * seconds) * rate); for (let i = 0; i < a; i++) x[i] *= i / a; for (let i = 0; i < z; i++) x[n - 1 - i] *= .5 - .5 * Math.cos(Math.PI * i / z); }
    const g = db(loud) / loudest(x, .05); for (let i = 0; i < n; i++) x[i] *= g;
    return x;
  }
  return { rnd, between, either, blank, shape, hiss, touch, strike, crumbs, thing, body, uneven, colour, add, mix, desk, finish, low: (x, f, q) => filter('low', x, f, q), band: (x, f, q) => filter('band', x, f, q), high: (x, f, q) => filter('high', x, f, q) };
}

const voice = (seconds, loud, seed, recipe, more) => ({ seconds, ...more, make(rate, take = 0) { const shop = workshop(rate, seconds, seed, take, more?.loop); return shop.finish(recipe(shop), loud); } });

/* ---------- the sounds ---------- */
export const voices = {
  // A fingernail over the edge of a thin card: a scrape of a few milliseconds and a small knock.
  tick: voice(.05, -36.6, 24, s => {
    const nail = s.hiss(t => .02 * bump(t, .006, .003) + .6 * bump(t, .0098, .0013) + .03 * fall(t, .009, .0065));
    s.strike(nail, .0085, .35, { width: 9e-5, spread: .002, count: 6, scratch: .3 });
    return s.desk(s.body(nail, s.thing(26, 1000, 14000, 10, f => -3 * Math.abs(Math.log2(f / 5800)), .0014)), .22);
  }, { takes: 4 }),

  // A finger on a key.
  hover: voice(.055, -38.8, 10, s => {
    const tip = s.hiss(t => .03 * bump(t, .006, .003) + .05 * fall(t, .009, .0095));
    s.strike(tip, .0085, 1, { width: 1.3e-4, spread: .0014, count: 4, scratch: .35 });
    return s.desk(s.body(tip, s.thing(28, 520, 12000, 6, f => f < 1800 ? -5 : .5 * Math.log2(f / 1800), .0025)), .8);
  }, { takes: 4 }),

  // The key goes down: skin, the key on its stop, the case under it.
  press: voice(.17, -26.2, 42, s => {
    const skin = s.low(s.hiss(t => .3 * ramp(t, .003, .014) * (1 - ramp(t, .014, .024))), 3400), key = s.blank();
    s.strike(key, .0118, .22, { width: 1.6e-4, spread: .003, count: 5, scratch: .4 });
    s.strike(key, .0150, 1, { width: 1.6e-4, spread: .005, count: 9, scratch: .3 });
    s.strike(key, .0385, .03, { width: 4e-4, spread: .003, count: 4, scratch: .3 });
    s.add(skin, key);
    return s.desk(s.mix([s.body(skin, s.thing(32, 900, 12000, 7, f => -1.7 * Math.log2(f / 2000))), 0], [s.body(key, s.thing(9, 230, 900, 7)), 0], [s.low(s.hiss(t => fall(t, .015, .033, .002)), 900), -22]), .8);
  }, { takes: 3 }),

  // A rubber stamp on a card on a table: the paper, the thump of the rubber, the table.
  stamp: voice(.22, -26.2, 5, s => {
    const paper = s.low(s.hiss(t => .16 * ramp(t, .001, .004) * (1 - ramp(t, .009, .017)) + .014 * fall(t, .012, .03)), 4600), pad = s.blank();
    s.strike(pad, .0125, 1, { width: 4e-4, spread: .0024, count: 6, scratch: .35 });
    s.strike(pad, .036, .04, { width: 4e-4, spread: .004, count: 5, scratch: .5 });
    s.add(paper, pad);
    return s.desk(s.mix([s.body(pad, [[128, .0085, 1], [205, .005, .5], [330, .004, -.35]]), 3], [s.body(paper, s.thing(28, 420, 13000, 4, f => -1.4 * Math.log2(f / 900), .003)), 0], [s.low(s.hiss(t => fall(t, .012, .05, .002)), 620), -22]), .5);
  }, { takes: 3 }),

  // The blade of the printer: a row of teeth through paper, and the stop.
  cut: voice(.17, -26.5, 17, s => {
    const blade = s.hiss(t => .035 * ramp(t, .002, .007) * (1 - ramp(t, .012, .02)) + .035 * fall(t, .0125, .034));
    for (let i = 0; i < 14; i++) s.touch(blade, .0135 + .0011 * i + s.between(-4e-4, 4e-4), s.either() * s.between(.12, .5) * (1 - i / 18), s.between(8e-5, 1.8e-4));
    s.strike(blade, .0125, 1, { width: 1.4e-4, spread: .006, count: 9, scratch: .45 });
    return s.mix([s.body(blade, s.thing(34, 1100, 11000, 32, f => -3.4 * Math.abs(Math.log2(f / 3900)), .0065)), 0], [s.body(blade, s.thing(8, 330, 1100, 3, () => 0, .003)), -11]);
  }),

  // A fingertip strokes foil: fine ridges, and the film crackles.
  foil: voice(.21, -27.5, 59, s => {
    const speed = t => bump(t, .080, .036) + .18 * ramp(t, .01, .09) * (1 - ramp(t, .12, .21)), rub = s.hiss(t => .3 * speed(t));
    for (let t = .012; t < .2; t += s.between(.6, 1.4) / (300 + 900 * speed(t))) s.touch(rub, t, s.between(.3, 1) * speed(t), s.between(8e-5, 2.2e-4));
    s.add(rub, s.shape(s.crumbs(s.blank(), () => 220, .5, 1e-4), speed));
    const film = s.low(rub, t => 11000 - 5000 * ramp(t, .03, .15));
    return s.high(s.mix([s.body(film, s.thing(32, 1100, 12000, 6, f => -.4 * Math.log2(f / 2200))), 0], [s.body(film, s.thing(7, 520, 1100, 5)), -4]), 300);
  }, { takes: 3 }),

  // A plastic card turns over in the hand, slaps down flat, and a corner settles.
  flip: voice(.42, -31.1, 56, s => {
    const air = s.low(s.colour(s.hiss(t => .85 * bump(t, .046, .013) + bump(t, .092, .019) + .35 * bump(t, .125, .010)), [[300, -2], [640, -2], [1400, -8], [3200, -13]], .5, 30, 200), 8000, .6), card = s.hiss(t => .035 * fall(t, .1685, .018) + .02 * bump(t, .163, .004));
    s.strike(card, .1675, 1, { width: 7e-5, spread: .003, count: 11, scratch: .5 });
    s.strike(card, .287, .014, { width: 1.2e-4, spread: .003, count: 4 });
    return s.mix([s.body(card, s.thing(48, 250, 15000, 10, f => Math.log2(f / 3000) - (f < 420 ? 4 : 0), .0014)), 0], [air, -26]);
  }, { takes: 2 }),

  // Vinyl comes off its paper. It holds and gives, never twice the same, and faster towards the end.
  peel: voice(.40, -31.8, 18, s => {
    const film = [s.blank(), s.blank(), s.blank()], air = s.blank(), gaps = Array.from({ length: 11 }, (_, i) => (1 - .05 * i) * (s.rnd() < .25 ? .24 : s.between(.3, 1.8))), all = gaps.reduce((a, b) => a + b), tear = [];
    let at = .014; for (let i = 0; i < 12; i++) { tear.push([at, s.between(.35, 1)]); at += .360 * gaps[i] / all; }
    for (const [t, push] of tear) { s.strike(film[Math.floor(3 * s.rnd())], t, push, { width: s.between(4e-5, 1.5e-4), spread: s.between(6e-4, .0026), count: 3 + Math.floor(4 * s.rnd()), scratch: s.between(.1, .5) }); s.touch(air, t + s.between(.003, .008), push * s.rnd() ** 2, s.between(.006, .011)); }
    const hold = s.hiss(t => { let v = .008; for (const [at, push] of tear) v += .16 * push * (bump(t, at - .002, .005) + .6 * fall(t, at, .006)); return v * ramp(t, 0, .012) * (1 - ramp(t, .378, .396)); });
    const pops = film.map((x, i) => [s.body(x, s.thing(30, [850, 1050, 1350][i], 15000, 7, f => .9 * Math.log2(f / 3000), .0016)), 0]); // the loose piece grows, so it sounds different every time
    return s.mix([s.mix(...pops), 0], [s.colour(hold, [[1500, -4], [3500, 0], [7000, -1], [11000, -6]], .6, 30, 300), -10], [s.low(air, 170), -12]);
  }, { takes: 2 }),

  // Lumps of snow land on the heading: powder in the air, the lumps, and then it all sifts down.
  snow: voice(1.6, -22.1, 23, s => {
    const weight = s.blank(), lump = s.blank(), lumps = [];
    for (let i = 0; i < 24; i++) lumps.push([.47 + .44 * (i + s.rnd()) / 24, .10 + .34 * s.rnd() ** 3]);
    lumps.push([.566, .5], [.692, 1], [.772, .5], [.862, .72]);
    for (const [at, size] of lumps) { s.touch(weight, at + .006, size ** 2, .008 + .008 * size); s.strike(lump, at, size ** .8, { width: 7e-4, spread: .010 + .014 * size, count: Math.round(6 + 18 * size), scratch: .4 }); }
    const landing = t => ramp(t, .44, .50) * (1 - ramp(t, .80, 1.08)), sifting = t => ramp(t, .5, .9) * (1 - ramp(t, .90, 1.62)), flakes = s.hiss(s.uneven(.12, 4, 40));
    const falling = s.high(s.hiss(t => ramp(t, .22, .48) ** 2 * (1 - ramp(t, .5, .8))), 5200);
    return s.mix([s.body(s.shape(flakes, t => landing(t) + .24 * sifting(t)), s.thing(50, 400, 16000, 3, f => .9 * Math.log2(f / 4000))), -7], [s.low(s.colour(lump, [[330, -9], [600, 0], [1100, -1], [2100, -2], [4200, -6]]), 9000, .6), -1], [falling, -18], [s.low(weight, 190), -19]);
  }),

  // The skier's flip: pushes off, turns through the air, touches down with the tails and lands at 0.81 s.
  jump: voice(1.2, -23.5, 9, s => {
    const turn = t => ramp(t, .05, .33) * (1 - ramp(t, .42, .72)) + .035 * ramp(t, .5, .65) * (1 - ramp(t, .70, .80)), flap = s.uneven(.16, 3, 30), skis = s.blank(), weight = s.blank();
    const air = s.colour(s.low(s.hiss(t => turn(t) * flap(t)), t => 1800 + 5200 * turn(t) ** 2), [[190, -4], [360, 0], [700, 0], [1400, -2], [2800, -5], [5600, -9]], .2, 5, 30);
    const spray = t => .34 * ramp(t, .02, .095) * (1 - ramp(t, .11, .4)) + ramp(t, .755, .79) * fall(t, .755, .11) + .40 * ramp(t, .80, .86) * (1 - ramp(t, .97, 1.2)), snow = s.shape(s.hiss(s.uneven(.12, 5, 70)), spray);
    s.strike(skis, .104, .2, { width: 5e-4, spread: .012, count: 8 }); s.strike(skis, .731, .3, { width: 1.4e-4, spread: .016, count: 12, scratch: .7 });
    s.strike(skis, .786, .6, { width: 5e-4, spread: .02, count: 14 }); s.strike(skis, .812, 1, { width: 6e-4, spread: .02, count: 18, scratch: .3 });
    s.touch(weight, .11, .12, .014); s.touch(weight, .814, 1, .015); s.touch(weight, .836, -.5, .02);
    return s.mix([s.low(s.colour(snow, [[330, -4], [650, 0], [1300, 0], [2600, -1], [5200, -2], [10000, -6]], .14, 4, 40), 10000, .6), -6], [s.body(snow, s.thing(36, 260, 9000, 5, f => -1.5 * Math.log2(f / 1200))), -2], [air, -7], [s.body(skis, s.thing(28, 260, 9000, 5, f => -2 * Math.log2(f / 700))), 1], [s.low(weight, 150), -4]);
  }),

  // Skis over firm snow: the hiss is heard through the ski, and every unevenness of the slope knocks softly on it.
  glide: voice(3.4, -30, 54, s => {
    const run = s.uneven(.24, .7, 3.5), grit = s.uneven(.06, 14, 80), hiss = s.hiss(t => run(t) * grit(t)), slope = s.uneven(.42, 3, 26), under = s.hiss(slope), knocks = s.blank();
    for (let t = 0; t < 3.4; t += s.between(.03, .19)) s.touch(knocks, t, s.either() * s.rnd() ** 1.6, s.between(1.2e-3, 3.6e-3));
    return s.mix([s.low(s.colour(hiss, [[1100, 0], [2100, 0], [3900, -2], [7000, -6]], .08, 2, 20), 8000, .6), -3], [s.body(hiss, s.thing(40, 300, 7000, 5, f => -2 * Math.log2(f / 1000))), 0], [s.colour(under, [[290, -4], [520, 0], [820, 0]], .22, 3, 30), -1], [s.body(knocks, s.thing(9, 170, 1000, 4)), -9]);
  }, { loop: true }),

  // A thermal printer: nine short feeds, each a rattle of the motor and its gears, with the paper rubbing past.
  print: voice(.81, -27.4, 55, s => {
    const motor = s.blank(), lines = [];
    for (let line = 0; line < 9; line++) {
      const at = .09 * line + .008 + s.between(-.005, .005), long = s.between(.050, .060), push = s.between(.7, 1.15), peak = s.between(.008, .024); lines.push([at, long, push]);
      for (let t = 0; t < long; t += s.between(.84, 1.16) / (430 + 300 * ramp(t, 0, .012))) s.touch(motor, at + t, push * (.22 + .3 * ramp(t, 0, peak) + .55 * bump(t, peak, .006)) * s.between(.5, 1), s.between(2.6e-4, 5.5e-4));
      s.strike(motor, at + long, .25 * push, { width: 5e-4, spread: .004, count: 3, scratch: .1 });
    }
    const feed = t => { let v = .1; for (const [at, long, push] of lines) v = Math.max(v, push * ramp(t, at - .006, at + .012) * (1 - ramp(t, at + long - .004, at + long + .008))); return v; };
    return s.low(s.mix([s.body(motor, s.thing(30, 330, 8000, 11, f => -5 * Math.log2(f / 700))), 0], [s.body(s.hiss(feed), s.thing(40, 500, 8000, 4, f => -2 * Math.log2(f / 1000))), -6]), 5200, .6);
  }, { loop: true }),

  /* four of our own */
  // A mitten brushes snow away: soft wool, and clumps that roll along with it.
  brush: voice(2.6, -31, 47, s => {
    const hand = s.uneven(.20, 1.2, 4.4), wool = s.uneven(.10, 14, 80), rub = s.hiss(t => hand(t) * wool(t)), rolling = s.uneven(.34, 3, 24), under = s.hiss(t => hand(t) * rolling(t)), clumps = s.blank();
    for (let t = 0; t < 2.6; t += s.between(.02, .13)) s.touch(clumps, t, s.either() * s.rnd() ** 2, s.between(1.4e-3, 4e-3));
    return s.mix([s.low(s.colour(rub, [[900, 0], [1700, -1], [3200, -5]], .12, 2, 20), 6000, .6), -2], [s.body(rub, s.thing(36, 300, 7000, 4, f => -2 * Math.log2(f / 700))), 0], [s.colour(under, [[260, -3], [470, 0], [800, 0]], .25, 3, 26), -6], [s.body(clumps, s.thing(9, 160, 900, 3)), -17]);
  }, { loop: true }),

  // A puff of wind lifts the powder and carries it off.
  gust: voice(.92, -26, 53, s => {
    const puff = t => ramp(t, .01, .27) * (1 - ramp(t, .30, .91)) ** 1.5, whirl = s.uneven(.26, 3, 22), lift = t => ramp(t, .12, .34) * (1 - ramp(t, .38, .90)) ** 1.4;
    const wind = s.hiss(t => puff(t) * whirl(t)), wander = s.uneven(.14, 2, 9), powder = s.hiss(lift);
    return s.mix([s.band(wind.slice(), t => (210 + 440 * puff(t)) * wander(t), .8), 0], [s.low(wind, t => 320 + 1500 * puff(t), .6), -4], [s.low(s.colour(powder, [[2400, -4], [4600, 0], [8500, 0]], .16, 5, 40), 9000, .6), -18]);
  }),

  // The switch of a small lamp: the spring gives, the rocker snaps over.
  lamp: voice(.13, -27.5, 59, s => {
    const rocker = s.hiss(t => .02 * ramp(t, .003, .009) * fall(t, 0, .03) + .02 * fall(t, .025, .016));
    s.strike(rocker, .009, .2, { width: 1.6e-4, spread: .002, count: 4, scratch: .3 }); s.strike(rocker, .0245, 1, { width: 1.1e-4, spread: .003, count: 7, scratch: .25 }); s.strike(rocker, .0325, .16, { width: 1.4e-4, spread: .002, count: 3 });
    return s.mix([s.body(rocker, s.thing(30, 1100, 12000, 11, f => -1.5 * Math.abs(Math.log2(f / 2800)))), 0], [s.body(rocker, s.thing(8, 260, 1100, 8)), -3], [s.body(rocker, s.thing(3, 1700, 4200, 60)), -20]);
  }, { takes: 2 }),

  // A postcard slides over the table and stops. You hear the rubbing through the card.
  paper: voice(.36, -28.5, 61, s => {
    const speed = t => ramp(t, .004, .12) * (1 - ramp(t, .15, .345)) ** 1.1, rub = s.shape(s.hiss(s.uneven(.05, 10, 70)), speed), stop = s.strike(s.blank(), .318, 1, { width: 5e-4, spread: .006, count: 6 });
    return s.high(s.mix([s.body(rub, s.thing(44, 500, 9000, 8)), 0], [s.low(s.colour(rub, [[700, -3], [1400, 0], [2800, 0], [5600, -2]], .16, 8, 60), t => 4000 + 5000 * speed(t), .6), -9], [s.body(stop, s.thing(14, 260, 5000, 5)), -21]), 420);
  }, { takes: 2 }),

  /* and two for the barbell */
  // It lands: the rubber, the floor under it, a small bounce, and the plates that rattle on their sleeves.
  thud: voice(.62, -21.5, 31, s => {
    const rubber = s.blank(), iron = s.blank();
    s.strike(rubber, .006, 1, { width: 8e-4, spread: .006, count: 9, scratch: .3 }); s.strike(rubber, .131, .15, { width: 8e-4, spread: .006, count: 6, scratch: .3 });
    for (const [t, push] of [[.011, 1], [.026, .5], [.043, .62], [.069, .3], [.137, .42], [.152, .2], [.183, .12]]) s.strike(iron, t + s.between(-.003, .003), push * s.between(.8, 1.2), { width: 6e-5, spread: .0018, count: 5, scratch: .3 });
    return s.mix([s.body(rubber, [[61, .055, 1], [88, .042, .8], [127, .030, -.65], [196, .018, .45]]), 0], [s.low(s.body(rubber, s.thing(24, 230, 2600, 3, f => -4 * Math.log2(f / 230), .012)), 2800), -6], [s.body(iron, s.thing(28, 850, 7800, 60, f => -1.3 * Math.abs(Math.log2(f / 2300)), .10)), -17], [s.low(s.hiss(t => fall(t, .006, .07, .003)), 420), -17]);
  }, { takes: 3 }),

  // One plate is pushed up against the next: short, iron on iron, and the sleeve hums a little.
  plate: voice(.32, -33.5, 47, s => {
    const knock = s.blank(); s.strike(knock, .005, 1, { width: 7e-5, spread: .0022, count: 7, scratch: .35 }); s.strike(knock, .032 + s.between(-.005, .005), .22, { width: 7e-5, spread: .002, count: 4, scratch: .3 });
    return s.desk(s.mix([s.body(knock, s.thing(30, 760, 8600, 70, f => -1.2 * Math.abs(Math.log2(f / 2200)), .075)), 0], [s.body(knock, s.thing(7, 230, 640, 9, () => 0, .026)), -3]), .3);
  }, { takes: 4 }),
};

// sound.js starts this file as a worker: a name, a take and a sample rate come in, the samples go out.
if (typeof WorkerGlobalScope !== 'undefined') onmessage = ({ data: [name, take, rate] }) => { const { make, takes = 1 } = voices[name], samples = make(rate, take); postMessage({ name, take, takes, samples }, [samples.buffer]); };
