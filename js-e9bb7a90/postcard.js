// Postcard Studio: put stamps on a card, write on it, and save it as a picture.
import { theme } from './theme.js';
import { play, soundButton } from './sound.js';
import { $, clamp, make } from './kit.js';
theme(play);
soundButton($('.tool-sound'));

const CARD = { w: 1683, h: 935 }, SIZE = { min: 140, max: 510 }, WIDE = 1.45;
const studio = $('.studio'), card = $('.postcard'), sheet = $('.postcard-paper'), shelf = $('.tray-shelf'), tools = $('.studio-row > div'), say = $('[role=status]', studio);
const { stamps: kinds, first, shelf: front } = JSON.parse($('#stamp-list').textContent);
const kind = Object.fromEntries(kinds.map(([code, name, shape]) => [code, { name, shape, ratio: shape === 'wide' ? WIDE : 1 }]));
const order = [...front, ...Object.keys(kind).filter(code => !front.includes(code))];
const turn = a => a * Math.PI / 180, button = name => $(`[data-do=${name}]`, studio);

/* ---------- the pictures ---------- */
const hand = getComputedStyle(studio).getPropertyValue('--hand').trim(), cut = new Map();
const load = async src => { const i = new Image(); i.src = src; await i.decode(); return i; };
const blank = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

// A stamp is a picture on cream paper with a toothed edge.
function stamp(code) {
  if (!cut.has(code)) cut.set(code, load(`/img/stamps/${code}.webp?v=24fe35a5`).then(art => {
    const { shape, ratio } = kind[code], round = shape === 'round', w = 540, h = Math.round(w / ratio), rim = round ? 13 : 21, c = blank(w, h), g = c.getContext('2d');
    const cream = g.createLinearGradient(0, 0, w, h); cream.addColorStop(0, '#fff8e8'); cream.addColorStop(1, '#f2dfb9'); g.fillStyle = cream;
    const disc = r => { g.beginPath(); g.arc(w / 2, h / 2, r, 0, 7); };
    if (round) { disc(w / 2); g.fill(); g.save(); disc(w / 2 - rim); g.clip(); } else { g.fillRect(0, 0, w, h); g.save(); }
    g.drawImage(art, rim, rim, w - 2 * rim, h - 2 * rim); g.restore();
    g.globalCompositeOperation = 'destination-out'; g.beginPath();
    const hole = (x, y) => { g.moveTo(x + 8, y); g.arc(x, y, 8, 0, 7); };
    if (round) for (let i = 0; i < 67; i++) hole(w / 2 + 273 * Math.cos(turn(360 * i / 67)), h / 2 + 273 * Math.sin(turn(360 * i / 67)));
    else {
      const across = Math.round(w / 26), down = Math.round(h / 26);
      for (let i = 0; i < across; i++) for (const y of [0, h]) hole((i + .5) * w / across, y);
      for (let i = 0; i < down; i++) for (const x of [0, w]) hole(x, (i + .5) * h / down);
    }
    g.fill(); return c;
  }));
  return cut.get(code);
}
async function fill(canvas, code) { const c = await stamp(code); canvas.width = c.width; canvas.height = c.height; canvas.getContext('2d').drawImage(c, 0, 0); }

/* ---------- the handwriting ---------- */
// Words wrap at the edge of the note; a word that is wider than the note breaks.
function wrap(g, text, width) {
  const lines = [];
  for (const part of text.split('\n')) {
    let line = '';
    for (const word of part.trim().split(/\s+/)) {
      if (line && g.measureText(`${line} ${word}`).width > width) { lines.push(line); line = ''; }
      if (line) line += ' ';
      for (const letter of word) { if (line && g.measureText(line + letter).width > width) { lines.push(line); line = ''; } line += letter; }
    }
    lines.push(line);
  }
  return lines;
}
let paper;
function write(g, { message, to }) {
  const pen = px => { g.font = `${px}px ${hand}`; };
  g.drawImage(paper, 0, 0, CARD.w, CARD.h);
  g.save(); g.globalCompositeOperation = 'multiply'; g.fillStyle = getComputedStyle(studio).getPropertyValue('--pen');
  g.save(); g.translate(130, 323); g.rotate(turn(-6));
  let px = 137, lines;
  for (; ; px -= 2) { pen(px); lines = wrap(g, message, 622); if (px < 28 || px * lines.length * .92 <= 337) break; }
  // The second line of a short note starts a little further in.
  lines.forEach((line, i) => g.fillText(line, lines.length === 2 && i ? Math.min(88, 640 - g.measureText(line).width) : 0, 48 + .94 * px * (i - (lines.length - 1) / 2)));
  g.restore();
  to.split('\n').forEach((line, i) => {
    for (px = 87; pen(px), px >= 28 && g.measureText(line).width > 617; px -= 2);
    g.save(); g.translate(942, 521 + 91 * i); g.rotate(turn(-1.5)); g.fillText(line, 0, 0, 617); g.restore();
  });
  g.restore();
}

/* ---------- the card and its history ---------- */
let last = first.length, start;
const fresh = () => ({ message: studio.dataset.message, to: studio.dataset.to, stamps: start });
// Keeps a stamp whole: never over the edge of the card, never too small or too big.
function settle(s) {
  const size = clamp(s.size, SIZE.min, SIZE.max), h = size / kind[s.code].ratio, c = Math.abs(Math.cos(turn(s.angle))), n = Math.abs(Math.sin(turn(s.angle))), round = kind[s.code].shape === 'round';
  const x = round ? size / 2 : (size * c + h * n) / 2, y = round ? size / 2 : (size * n + h * c) / 2;
  return { ...s, size, x: clamp(s.x, x, CARD.w - x), y: clamp(s.y, y, CARD.h - y) };
}
start = first.map(([code, x, y, size, angle], id) => settle({ id, code, x, y, size, angle }));
let past = [fresh()], at = 0, chosen = null, held = null, grip = null, from = 0, count = 7;
const now = () => past[at], find = id => now().stamps.find(s => s.id === id);
function change(what) { past = [...past.slice(Math.max(0, at - 59), at + 1), { ...now(), ...what }]; at = past.length - 1; show(); }
function step(by) { grip = held = chosen = null; const to = clamp(at + by, 0, past.length - 1); if (to !== at) play('tick', 1 + .12 * by); at = to; show(); }
function pick(id) { if (chosen !== id) { chosen = id; show(); } }
function put(s) { chosen = s.id; held = null; change({ stamps: [...now().stamps.filter(o => o.id !== s.id), settle(s)] }); say.textContent = `${kind[s.code].name} stamp placed`; }
const adjust = s => { play('tick'); put(s); }; // a little bigger, a little further
const thump = s => { play('stamp', clamp(1.25 - s.size / 1100, .8, 1.15)); put(s); }; // small stamps sound lighter
function bin(s) { play('peel'); chosen = null; change({ stamps: now().stamps.filter(o => o.id !== s.id) }); button('undo').focus({ preventScroll: true }); say.textContent = `${kind[s.code].name} stamp removed`; }

// A new stamp goes to the first free place on the card.
const PLACES = [[1438, 722], [1012, 742], [928, 228], [1228, 734], [572, 672], [242, 668], [1432, 238]];
function another(code) {
  const size = kind[code].shape === 'wide' ? 350 : 272, free = PLACES.find(([x, y]) => now().stamps.every(s => Math.hypot(x - s.x, y - s.y) > .39 * (size + s.size)));
  const [x, y] = free || [300 + 1050 * Math.random(), 360 + 365 * Math.random()];
  return settle({ id: last++, code, size, angle: Math.round(28 * Math.random() - 14), x, y });
}
const SHUFFLE = [[1440, 254], [282, 666], [612, 680], [1300, 728], [956, 206], [952, 684]];
function shuffle() {
  const deck = now().stamps.map(s => [Math.random(), s]).sort((a, b) => a[0] - b[0]);
  chosen = null; play('paper');
  change({ stamps: deck.map(([, s], i) => settle({ ...s, x: SHUFFLE[i % 6][0] + 116 * Math.random() - 58, y: SHUFFLE[i % 6][1] + 100 * Math.random() - 50, angle: Math.round(42 * Math.random() - 21) })) });
}

/* ---------- on the page ---------- */
const placed = new Map(), pens = {};
let written;
function show() {
  const { stamps } = now(), all = held ? [...stamps.filter(s => s.id !== held.id), held] : stamps;
  for (const [id, b] of placed) if (!all.some(s => s.id === id)) { b.remove(); placed.delete(id); }
  all.forEach((s, i) => {
    let b = placed.get(s.id);
    if (!b) {
      b = make('button', 'placed', '<canvas aria-hidden="true"></canvas>'); b.type = 'button'; b.dataset.id = s.id;
      b.setAttribute('aria-label', `${kind[s.code].name} stamp`); b.setAttribute('aria-describedby', 'stamp-keys');
      b.style.aspectRatio = kind[s.code].ratio; b.style.setProperty('--wait', s.id < first.length ? `${50 + 83 * i}ms` : '0ms');
      placed.set(s.id, b); card.append(b); fill(b.firstChild, s.code).catch(failed);
    }
    b.setAttribute('aria-pressed', chosen === s.id); b.dataset.moving = held?.id === s.id; b.style.zIndex = i + 1;
    for (const [k, v] of [['--x', 100 * s.x / CARD.w], ['--y', 100 * s.y / CARD.h], ['--w', 100 * s.size / CARD.w]]) b.style.setProperty(k, `${v}%`);
    b.style.setProperty('--a', `${s.angle}deg`);
  });
  const s = find(chosen); tools.hidden = !s;
  if (s) { tools.setAttribute('aria-label', `${kind[s.code].name} stamp controls`); button('smaller').disabled = s.size <= SIZE.min; button('larger').disabled = s.size >= SIZE.max; }
  button('undo').disabled = !at; button('redo').disabled = at === past.length - 1; button('shuffle').disabled = !stamps.length;
  if (written?.message !== now().message || written?.to !== now().to) { written = now(); write(sheet.getContext('2d'), written); for (const k in pens) pens[k](); }
}
function fillShelf() {
  shelf.replaceChildren(...order.slice(from, from + count).map((code, i) => {
    const b = make('button', 'sample', '<canvas aria-hidden="true"></canvas>'); b.type = 'button'; b.dataset.code = code; b.title = kind[code].name; b.setAttribute('aria-label', `Add ${kind[code].name}`);
    b.style.setProperty('--wait', `${41 * i}ms`); b.style.setProperty('--a', `${[-4, 5, -2, 4, -5, 3, -4, 2][i]}deg`);
    fill(b.firstChild, code).catch(failed); return b;
  }));
}
function browse(by) { play('paper', 1.25); const end = Math.floor((order.length - 1) / count) * count; from = by < 0 ? (from ? from - count : end) : from === end ? 0 : from + count; fillShelf(); }

// The two texts on the card are buttons until you click them.
function pen(key, { cls, name, empty, rows, long }) {
  const b = make('button', `pen ${cls}`); b.type = 'button'; card.append(b);
  pens[key] = () => { const t = now()[key]; b.textContent = t ? '' : empty; b.setAttribute('aria-label', `Edit ${name}${t ? `, ${t}` : ''}`); };
  b.addEventListener('click', () => {
    const area = make('textarea', `pen ${cls}`), back = () => requestAnimationFrame(() => b.focus({ preventScroll: true })); let cancel = false;
    area.rows = 3; area.maxLength = long; area.value = now()[key]; area.setAttribute('aria-label', name);
    area.addEventListener('keydown', e => {
      if (e.isComposing) return;
      if (e.key === 'Escape') { cancel = true; area.blur(); back(); } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { area.blur(); back(); }
    });
    area.addEventListener('blur', () => {
      const lines = area.value.trim().split('\n'), text = [...lines.slice(0, rows - 1), lines.slice(rows - 1).join(' ')].slice(0, Math.max(1, lines.length)).join('\n');
      area.replaceWith(b); if (!cancel && text !== now()[key]) change({ [key]: text });
    }, { once: true });
    b.replaceWith(area); area.focus(); area.select();
  });
}
function failed() {
  if ($('[role=alert]', card)) return;
  const p = make('p', '', 'The artwork couldn’t load. <button type="button">Try again</button>'); p.setAttribute('role', 'alert');
  $('button', p).addEventListener('click', () => location.reload()); card.append(p); card.setAttribute('aria-busy', false);
}
async function save() {
  const { stamps } = now(), c = blank(CARD.w, CARD.h), g = c.getContext('2d'), art = await Promise.all(stamps.map(s => stamp(s.code)));
  write(g, now()); Object.assign(g, { shadowBlur: 12, shadowColor: '#411e0a61', shadowOffsetY: 7 });
  stamps.forEach((s, i) => { const h = s.size / kind[s.code].ratio; g.save(); g.translate(s.x, s.y); g.rotate(turn(s.angle)); g.drawImage(art[i], -s.size / 2, -h / 2, s.size, h); g.restore(); });
  c.toBlob(blob => {
    play('cut');
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'postcard.png'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000); say.textContent = 'Postcard PNG ready';
  }, 'image/png');
}

/* ---------- hands and keys ---------- */
const where = e => { const r = sheet.getBoundingClientRect(); return { x: (e.clientX - r.left) * CARD.w / r.width, y: (e.clientY - r.top) * CARD.h / r.height }; };
studio.addEventListener('pointerdown', e => {
  const b = e.target.closest('.placed, .sample');
  if (!b) { if (card.contains(e.target)) pick(null); return; }
  if (!e.isPrimary || e.button) return;
  const adding = b.classList.contains('sample'), s = adding ? another(b.dataset.code) : find(+b.dataset.id);
  b.setPointerCapture(e.pointerId); grip = { ...where(e), id: e.pointerId, s, adding, moved: false };
  if (!adding) pick(s.id);
});
studio.addEventListener('pointermove', e => {
  if (grip?.id !== e.pointerId) return;
  const { x, y } = where(e), { s, adding } = grip;
  if (!grip.moved && Math.hypot(x - grip.x, y - grip.y) < 8) return;
  if (!grip.moved) play('peel', 1.12);
  grip.moved = true; held = settle({ ...s, x: adding ? x : s.x + x - grip.x, y: adding ? y : s.y + y - grip.y }); show();
});
function letGo(e) {
  if (grip?.id !== e.pointerId) return;
  const { x, y } = where(e), { s, adding, moved } = grip, over = x >= 0 && x <= CARD.w && y >= 0 && y <= CARD.h, was = held;
  grip = held = null;
  if (e.type === 'pointerup' && adding && !moved) thump(s);
  else if (e.type === 'pointerup' && was && (!adding || over)) thump(was);
  else show();
}
studio.addEventListener('pointerup', letGo); studio.addEventListener('pointercancel', letGo);
const DO = {
  shuffle, save, undo: () => step(-1), redo: () => step(1), prev: () => browse(-1), next: () => browse(1),
  reset() { play('paper', .85); chosen = null; from = 0; change(fresh()); fillShelf(); },
  smaller: s => adjust({ ...s, size: s.size - 36 }), larger: s => adjust({ ...s, size: s.size + 36 }), left: s => adjust({ ...s, angle: s.angle - 15 }), right: s => adjust({ ...s, angle: s.angle + 15 }), bin,
};
studio.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.do) DO[b.dataset.do](find(chosen));
  else if (b.classList.contains('placed')) pick(+b.dataset.id);
  else if (b.classList.contains('sample') && !e.detail) thump(another(b.dataset.code)); // the keyboard; a finger or mouse has already let go of it
});
studio.addEventListener('focusin', e => { if (e.target.matches('.placed:focus-visible')) pick(+e.target.dataset.id); });
document.addEventListener('keydown', e => {
  if (e.target instanceof HTMLTextAreaElement) return;
  if (e.key === 'Escape') { grip = held = chosen = null; show(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); step(e.shiftKey ? 1 : -1); return; }
  const s = e.target.matches?.('.placed') && find(+e.target.dataset.id); if (!s || e.ctrlKey || e.metaKey) return;
  const far = e.shiftKey ? 36 : 10, move = { ArrowUp: { y: s.y - far }, ArrowDown: { y: s.y + far }, ArrowLeft: { x: s.x - far }, ArrowRight: { x: s.x + far }, '[': { angle: s.angle - 10 }, ']': { angle: s.angle + 10 }, '+': { size: s.size + 28 }, '-': { size: s.size - 28 } }[e.key];
  if (move) { e.preventDefault(); adjust({ ...s, ...move }); }
  else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); bin(s); }
});

/* ---------- ready ---------- */
const small = matchMedia('(max-width: 680px)');
const fit = () => { count = small.matches ? 8 : 7; from = 0; fillShelf(); };
Promise.all([load('/img/postcard/airmail.webp?v=0b5e493e'), document.fonts.load(`400 120px ${hand}`).catch(() => {}), ...first.map(([code]) => stamp(code))]).then(([art]) => {
  paper = art;
  pen('message', { cls: 'pen-message', name: 'message', empty: 'Write a note', rows: 6, long: 96 });
  pen('to', { cls: 'pen-to', name: 'recipient', empty: 'Add a name', rows: 3, long: 72 });
  card.setAttribute('aria-busy', false); button('save').disabled = false; show(); fit(); small.addEventListener('change', fit);
  // The rest of the stamps come when the page has nothing better to do.
  const rest = order.slice(count); (window.requestIdleCallback || setTimeout)(async function more() { for (const code of rest) await stamp(code).catch(() => {}); });
}).catch(failed);
