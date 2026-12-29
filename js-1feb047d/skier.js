// The little skier under the heading. Blue suit, yellow stripe, amber goggles.
import { clamp, dice, ease } from './kit.js';

const rnd = dice(42), PLUME = Array.from({ length: 38 }, () => ({ t: rnd(), h: rnd(), r: .55 + 1.3 * rnd() }));
const NAVY = '#14304f', SUIT = '#1f63c6', DEEP = '#174a98', SUN = '#ffc928', WHITE = '#fffdf4', STEEL = '#425873', SKI = '#f4b81a';

function figure(g, bob, dark) {
  const b = 3 * bob, hip = [-9 - b, -19 + b], chest = [2 - b, -30 + 1.5 * b];
  const line = (color, width, ...p) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.strokeStyle = color; g.lineWidth = width; g.stroke(); };
  const dot = (color, x, y, r) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  g.lineCap = g.lineJoin = 'round';
  g.fillStyle = dark ? '#09132266' : '#5474983b'; g.beginPath(); g.ellipse(-3, 1, 26, 2.3, -.05, 0, 7); g.fill();
  for (const leg of [-1, 1]) { // the far leg first
    const x = -3 * leg, y = 2 * leg;
    line(dark ? '#b0d5ec' : NAVY, 2, x - 22, y, x + 19, y, x + 23, y - 1, x + 26, y - 4);
    line(SKI, 1.8, x + 17, y - .2, x + 22, y - 1.2, x + 25, y - 3.5);
    line(leg < 0 ? NAVY : '#27527a', 5.8, ...hip, x + 5, y - 12 + b, x, y - 4);
    line(NAVY, 4, x - 1, y - 2, x + 4, y - 2);
    line(WHITE, 1.4, x - 2, y - 6, x + 1, y - 5);
  }
  line('#364e66', 1.1, 17, chest[1] + 9, -12, -5);                      // far pole
  line(DEEP, 5, ...chest, 8, chest[1] + 8, 15, chest[1] + 7);           // far arm
  dot(NAVY, 16, chest[1] + 7, 2.8);
  line(DEEP, 12, ...hip, ...chest);                                     // body
  line(SUIT, 11, hip[0] - 1, hip[1] - 2, chest[0], chest[1] - 1);
  line(SUN, 2, hip[0] - 5, hip[1] - 3, chest[0] - 3, chest[1] - 4);
  line(STEEL, 1.3, 10, chest[1] + 11, -33, b - 4); dot(STEEL, -30, b - 5, 1.9); // near pole
  line('#3a82e6', 6, ...chest, chest[0] - 1, chest[1] + 10, 8, chest[1] + 10);  // near arm
  line(WHITE, 2.4, chest[0] - 3, chest[1] + 5, chest[0] + 2, chest[1] + 6);
  dot(NAVY, 10, chest[1] + 10, 3.2);
  g.translate(chest[0] + 6, chest[1] - 7); g.rotate(.26 - .14 * bob);   // head
  dot(NAVY, 0, 0, 7.6); dot(WHITE, -.6, -1, 6.5);
  line('#8fb4d6', 1.5, -5, -4, -3, -5, 0, -6);
  line(NAVY, 2.8, -6, 0, 6, 0); line(NAVY, 6, 3, .7, 7, .7); line('#ffb52e', 3.7, 3, .4, 7, .4);
  dot(WHITE, 6, -.2, 1); dot(NAVY, -2.5, 1, 2.4);
}

// `top` is where the slope starts, `scrolled` how far that is below the top of the window.
export function skier(g, W, H, top, scrolled, dark) {
  const p = (.91 * H - scrolled) / (.82 * H);
  if (p <= 0 || p >= 1) return;
  const k = clamp(W / 890, .74, 1.05), x = (W + 124) * (.72 * p + .28 * ease(p)) - 62, drop = Math.min(44, .05 * W);
  const slope = u => k * (60 - drop * (1 - ease((u + .04) / .32)) + 5 * Math.sin(3 * Math.PI * u) + 88 * ease((u - .67) / .4));
  const u = x / W, y = slope(u), turn = Math.atan((slope(u + .001) - slope(u - .001)) / (.002 * W)), bob = Math.sin(3 * Math.PI * u + .6);
  const tail = Math.min(286, .43 * W), tracks = new Path2D();
  g.save(); g.globalAlpha = 1 - ease((p - .89) / .11); g.translate(0, top);
  for (const side of [-2, 2]) for (let i = 0; i <= 44; i++) { const tx = x - tail * (1 - i / 44), ty = slope(tx / W) + side * k; i ? tracks.lineTo(tx, ty) : tracks.moveTo(tx, ty); }
  const press = color => { const f = g.createLinearGradient(x - tail, 0, x, 0); f.addColorStop(0, 'transparent'); f.addColorStop(1, color); g.strokeStyle = f; g.stroke(tracks); };
  g.lineWidth = 1.15 * k;
  press(dark ? '#a4c3d893' : '#6e96b978'); g.translate(0, -k); press(dark ? '#e3f8ff22' : '#ffffffe0');
  g.translate(x, y + k); g.rotate(turn); g.scale(k, k);
  for (const s of PLUME) {
    const t = (s.t + x / 88) % 1; if (t < 0) continue;
    g.fillStyle = s.h < .55 ? '#93b7d66e' : '#ffffffdd'; g.beginPath(); g.arc(-9 - 46 * t, -4 * s.h * t * (1 - t) * (15 + 7 * bob), s.r * (1 - t), 0, 7); g.fill();
  }
  figure(g, bob, dark);
  g.restore();
}
