// The stickers: they spread out around the card, and stay where you stick them. Hold or drag to peel, arrow keys to move.
import { $, $$, clamp } from './kit.js';
import { play } from './sound.js';

const KEY = 'alexwik-stickers', LONG = 518 / 324;

export function stickers(stage, changed) {
  const holder = $('.holder', stage), card = $('.card', stage), layer = $('.stuck', stage), afloat = $('.afloat', stage), opener = $('.peel', stage), post = $('.post', stage);
  const sheet = $('#sheet', stage).content.firstElementChild.cloneNode(true), slots = new Map($$('.slot', sheet).map(b => [b.dataset.id, b]));
  const on = new Map(); // the stickers on the card, by id
  let stuck = [], open = false, back = false, held = null, lifted = false;

  /* where a sticker may sit: all of it stays on the card, however crooked it is */
  function spot(id, x, y) {
    const d = slots.get(id).dataset, w = +d.w, h = w * d.tall, t = Math.abs(d.a) * Math.PI / 180;
    const room = (along, across) => 1.25 + (along * Math.cos(t) + across * Math.sin(t)) / 2, keep = (v, r) => clamp(v, r, 100 - r);
    return { id, x: keep(x ?? +d.x, room(w, h)), y: keep(y ?? +d.y, room(h, w) * LONG) };
  }
  function saved() {
    try {
      const list = JSON.parse(localStorage.getItem(KEY)) || [], ids = new Set(list.map(s => s.id));
      return ids.size === list.length && list.every(s => slots.has(s.id) && Number.isFinite(s.x) && Number.isFinite(s.y)) ? list.map(s => spot(s.id, s.x, s.y)) : [];
    } catch { return []; }
  }
  function set(list) { stuck = list; draw(); try { localStorage.setItem(KEY, JSON.stringify(stuck)); } catch {} }
  const stick = s => { set([...stuck.filter(o => o.id !== s.id), s]); play('stamp', 1.12); };
  const peel = id => set(stuck.filter(o => o.id !== id));

  function draw() {
    for (const [id, slot] of slots) {
      const s = stuck.find(o => o.id === id); let b = on.get(id);
      slot.setAttribute('aria-pressed', !!s);
      if (!s) { b?.remove(); on.delete(id); continue; }
      if (!b) {
        b = document.createElement('button'); b.type = 'button'; b.dataset.id = id;
        b.setAttribute('aria-label', `Peel off ${slot.getAttribute('aria-label')} sticker`); b.setAttribute('aria-describedby', 'sticker-words');
        b.append($('.vinyl', slot).cloneNode(true)); grip(b, id, true); on.set(id, b); layer.append(b);
      }
      b.disabled = back;
      Object.assign(b.style, { width: `${slot.dataset.w}%`, left: `${s.x}%`, top: `${s.y}%`, zIndex: stuck.indexOf(s) + 1 });
    }
  }

  /* holding one */
  function let_go() {
    if (!held) return;
    clearTimeout(held.timer); for (const b of [slots.get(held.id), on.get(held.id)]) b?.removeAttribute('data-held');
    held = null; afloat.replaceChildren(); afloat.style.width = 0;
  }
  function lift(x, y) {
    if (!held.up) {
      clearTimeout(held.timer); held.up = lifted = true;
      const slot = slots.get(held.id); for (const b of [slot, on.get(held.id)]) b?.setAttribute('data-held', 'true');
      afloat.style.width = `${slot.dataset.w}%`; afloat.replaceChildren($('.vinyl', slot).cloneNode(true)); play('peel');
    }
    const r = holder.getBoundingClientRect(); afloat.style.transform = `translate3d(${x - r.left}px, ${y - r.top}px, 0) translate(-50%, -50%)`;
  }
  function grip(b, id, onCard) {
    b.addEventListener('contextmenu', e => e.preventDefault());
    b.addEventListener('pointerdown', e => {
      if (!e.isPrimary || e.button || held) return;
      e.stopPropagation(); b.setPointerCapture(e.pointerId); lifted = false;
      const r = b.getBoundingClientRect(), me = held = { id, pointer: e.pointerId, x: e.clientX, y: e.clientY, moved: false, up: false };
      me.timer = setTimeout(() => { if (held === me) lift(r.left + r.width / 2, r.top + r.height / 2); }, 300);
    });
    b.addEventListener('pointermove', e => {
      if (held?.pointer !== e.pointerId) return;
      e.stopPropagation();
      if (!held.moved && Math.hypot(e.clientX - held.x, e.clientY - held.y) < 6) return;
      held.moved = true; lift(e.clientX, e.clientY);
    });
    b.addEventListener('pointerup', e => {
      const h = held; if (h?.pointer !== e.pointerId) return;
      let_go(); if (!h.up) return;
      const r = card.getBoundingClientRect(), x = 100 * (e.clientX - r.left) / r.width, y = 100 * (e.clientY - r.top) / r.height;
      if (h.moved && x >= -3 && x <= 103 && y >= -5 && y <= 105) stick(spot(id, x, y));
      else if (onCard) peel(id);
      else if (!h.moved) stick(spot(id));
    });
    for (const n of ['lostpointercapture', 'pointercancel']) b.addEventListener(n, let_go);
    b.addEventListener('click', e => {
      if (onCard) { // with the keyboard; a finger holds or drags instead
        if (e.detail) return;
        play('peel'); peel(id); (open ? slots.get(id) : opener).focus({ preventScroll: true });
      } else if (!(e.detail && lifted)) { play('peel'); if (stuck.some(s => s.id === id)) peel(id); else stick(spot(id)); }
    });
    if (onCard) b.addEventListener('keydown', e => {
      const to = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key], s = stuck.find(o => o.id === id);
      if (!to || !s) return;
      e.preventDefault(); const far = e.shiftKey ? 5 : 1; stick(spot(id, s.x + to[0] * far, s.y + to[1] * far * LONG));
    });
  }

  /* the sheet */
  function fill() {
    opener.hidden = back; post.hidden = !back;
    opener.setAttribute('aria-expanded', open); opener.title = open ? 'Close stickers' : 'Stickers'; opener.setAttribute('aria-label', opener.title);
    if (open) opener.parentElement.after(sheet); else sheet.remove();
  }
  function show(yes, focus = true) {
    if (yes === open) return;
    open = yes; stage.dataset.sheet = yes;
    if (!yes) { let_go(); if (location.hash === '#stickers') history.replaceState(history.state, '', '#id'); }
    fill(); changed();
    if (!yes && focus) requestAnimationFrame(() => opener.focus({ preventScroll: true }));
  }
  for (const [id, b] of slots) grip(b, id, false);
  opener.addEventListener('click', e => { if (open) return show(false); show(true); play('foil'); if (!e.detail) $('button', sheet).focus(); });
  addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (held) { lifted = true; let_go(); } else if (open) show(false); });
  addEventListener('pointerdown', e => { if (open && !holder.contains(e.target)) show(false, false); });
  addEventListener('blur', let_go);

  stuck = saved(); draw();
  // The pictures come when the page has nothing better to do, so the sheet opens with everything on it.
  const early = () => (window.requestIdleCallback || setTimeout)(() => { for (const i of $$('img', sheet)) new Image().src = i.getAttribute('src'); });
  if (document.readyState === 'complete') early(); else addEventListener('load', early, { once: true });
  return { get open() { return open; }, show, turned(yes) { back = yes; if (yes) let_go(); for (const b of on.values()) b.disabled = yes; fill(); } };
}
