// Touch controls for coarse pointers. State lands in `touch`:
// x, y are screen convention (right and down positive), -1..1. flap, brake, focus are held.
// dive, perch, ability are set true on press and cleared by the game.
import { h, s } from './dom.js';

const RADIUS = 56;
const GLYPH = {
  dive: 'M4 5 L16 24 L28 5 M10 5 L16 15 L22 5',
  flap: 'M3 20 C8 9 13 9 16 17 C19 9 24 9 29 20',
  focus: 'M3 16 C9 8 23 8 29 16 C23 24 9 24 3 16 Z M16 12.5 a3.5 3.5 0 1 0 0.1 0',
  perch: 'M3 22 H29 M16 22 V14 M11 22 C10 26 8 27 7 27 M21 22 C22 26 24 27 25 27 M11 8 C14 5 19 5 21 9 L25 10 L20 12',
  ability: 'M16 16 m-3 0 a3 3 0 1 0 6 0 a3 3 0 1 0 -6 0 M9 9 a10 10 0 0 0 0 14 M23 9 a10 10 0 0 1 0 14',
  brake: 'M6 10 H26 M9 16 H23 M12 22 H20',
};

export function createTouch() {
  const touch = { x: 0, y: 0, active: false, flap: false, brake: false, focus: false, dive: false, held: false, perch: false, ability: false };
  const knob = h('i', { class: 'knob' });
  const base = h('div', { class: 'stick' }, knob);
  const zone = h('div', { class: 'stick-zone', 'aria-label': 'Steering area' }, base);
  let id = null, ox = 0, oy = 0;

  function rest() {
    id = null; touch.x = touch.y = 0; touch.active = false;
    base.classList.remove('on'); base.style.transform = ''; knob.style.transform = '';
  }
  function move(e) {
    if (e.pointerId !== id) return;
    let dx = e.clientX - ox, dy = e.clientY - oy;
    const d = Math.hypot(dx, dy);
    if (d > RADIUS) { dx *= RADIUS / d; dy *= RADIUS / d; }
    touch.x = dx / RADIUS; touch.y = dy / RADIUS;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
  }
  zone.addEventListener('pointerdown', (e) => {
    if (id !== null) return;
    e.preventDefault();
    id = e.pointerId; ox = e.clientX; oy = e.clientY; touch.active = true;
    zone.setPointerCapture(id);
    base.classList.add('on');
    base.style.transform = '';
    const r = base.getBoundingClientRect();
    base.style.transform = `translate(${ox - (r.left + r.width / 2)}px, ${oy - (r.top + r.height / 2)}px)`;
  });
  zone.addEventListener('pointermove', move);
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, (e) => { if (e.pointerId === id) rest(); });

  const releases = [];
  function button(key, label, hold) {
    const b = h('button', { class: `tbtn t-${key}`, type: 'button' }, s('svg', { viewBox: '0 0 32 32' }, s('path', { d: GLYPH[key] })), h('span', {}, label));
    const up = () => { b.classList.remove('down'); if (hold) touch[key] = false; if (key === 'dive') touch.held = false; };
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      try { b.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
      b.classList.add('down'); touch[key] = true; if (key === 'dive') touch.held = true;
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, up);
    releases.push(() => { up(); touch[key] = false; });
    return b;
  }
  const pad = h('div', { class: 'pad' },
    button('dive', 'Dive / Strike', false), button('flap', 'Flap', true), button('focus', 'Focus', true),
    button('brake', 'Brake', true), button('perch', 'Perch', false), button('ability', 'Sense', false));
  const el = h('div', { class: 'touch', hidden: true }, zone, pad);
  el.addEventListener('contextmenu', (e) => e.preventDefault());

  const reset = () => { rest(); releases.forEach((f) => f()); };
  addEventListener('blur', reset);
  const btn = (k) => pad.querySelector(`.t-${k}`);
  return { el, touch, reset, ready(k, on) { btn(k)?.classList.toggle('ready', !!on); } };
}
