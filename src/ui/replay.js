// Replay controls, laid out like a film editing bench.
import { h, s, txt, att, sty, cls, clamp } from './dom.js';

const CAMS = ['Director', 'Orbit', 'Chase', 'Prey', 'Talons', 'Side'];
const STOPS = [0.05, 0.1, 0.25, 0.5, 1];
const LOG = Math.log(1 / 0.05);
const toPos = (rate) => Math.log(rate / 0.05) / LOG;
const toRate = (pos) => 0.05 * Math.exp(pos * LOG);

export function createReplay(cb) {
  const ctl = (o) => cb.onReplayCtl?.(o);
  let duration = 0, open = false, idleT = 0, state = { p: 0, playing: true, rate: 1, cam: 'director', vision: false }, scrubbing = false;

  const drag = h('div', { class: 'drag', 'aria-hidden': 'true' });
  let dragId = null, lx = 0, ly = 0;
  drag.addEventListener('pointerdown', (e) => { dragId = e.pointerId; lx = e.clientX; ly = e.clientY; drag.setPointerCapture(dragId); cls(drag, 'held', true); });
  drag.addEventListener('pointermove', (e) => { if (e.pointerId !== dragId) return; cb.onReplayDrag?.(e.clientX - lx, e.clientY - ly); lx = e.clientX; ly = e.clientY; });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) drag.addEventListener(t, () => { dragId = null; cls(drag, 'held', false); });

  const close = h('button', { class: 'btn small', type: 'button', onclick: () => { api.hide(); cb.onReplayExit?.(); } }, 'Close');
  const top = h('div', { class: 'r-top chrome' }, h('div', { class: 'r-title' }, h('b', {}, 'Replay'), h('span', {}, 'Drag to look around')), close);

  const playIcon = s('path', { d: 'M6 4 L17 11 L6 18 Z' });
  const play = h('button', { class: 'play', type: 'button', 'aria-label': 'Pause', onclick: () => ctl({ play: !state.playing }) }, s('svg', { viewBox: '0 0 22 22' }, playIcon));

  const time = h('span', { class: 'time' });
  const done = h('i', { class: 'done' });
  const head = h('div', { class: 'headline' }, h('i', { class: 'head' }));
  const impact = h('div', { class: 'impact' }, h('i'), h('span', {}, 'impact'));
  const track = h('div', { class: 'scrub', role: 'slider', tabindex: 0, 'aria-label': 'Position', 'aria-valuemin': 0, 'aria-valuemax': 100 },
    h('div', { class: 'film' }, done), impact, head);
  const seekAt = (e) => { const r = track.getBoundingClientRect(); const p = clamp((e.clientX - r.left) / r.width, 0, 1); setP(p); ctl({ seek: p }); };
  track.addEventListener('pointerdown', (e) => { scrubbing = true; track.setPointerCapture(e.pointerId); seekAt(e); });
  track.addEventListener('pointermove', (e) => { if (scrubbing) seekAt(e); });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) track.addEventListener(t, () => { scrubbing = false; });
  track.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: -0.02, ArrowRight: 0.02, Home: -1, End: 1 }[e.key];
    if (d === undefined) return;
    e.preventDefault(); e.stopPropagation(); ctl({ seek: clamp(state.p + d, 0, 1) });
  });

  const rateOut = h('output');
  const range = h('input', { type: 'range', min: 0, max: 1000, step: 1, value: 1000, 'aria-label': 'Playback speed' });
  range.addEventListener('input', () => {
    let pos = range.value / 1000;
    for (const st of STOPS) if (Math.abs(pos - toPos(st)) < 0.035) pos = toPos(st);
    const rate = Math.round(toRate(pos) * 1000) / 1000;
    txt(rateOut, `${+rate.toFixed(2)}x`); ctl({ rate });
  });
  range.addEventListener('keydown', (e) => e.stopPropagation());
  const stops = h('div', { class: 'stops' }, STOPS.map((st) => h('button', { type: 'button', style: `--p:${toPos(st)}`, onclick: () => ctl({ rate: st }) }, `${st}x`)));
  const speed = h('div', { class: 'speed' }, h('div', { class: 'speed-head' }, h('span', {}, 'Speed'), rateOut), range, stops);

  const cams = CAMS.map((c) => h('button', { class: 'cam', type: 'button', 'aria-pressed': 'false', onclick: () => ctl({ cam: c.toLowerCase() }) }, c));
  const vision = h('button', { class: 'cam vision', type: 'button', 'aria-pressed': 'false', onclick: () => ctl({ vision: !state.vision }) }, 'Bird vision');
  const deck = h('div', { class: 'deck chrome' },
    h('div', { class: 'cams', role: 'group', 'aria-label': 'Camera' }, cams, vision),
    h('div', { class: 'transport' }, play, h('div', { class: 'scrub-wrap' }, track, time), speed));

  const el = h('section', { class: 'replay', 'aria-label': 'Replay', hidden: true }, drag, top, deck);

  function wake() {
    if (!open) return;
    cls(el, 'idle', false);
    clearTimeout(idleT);
    idleT = setTimeout(() => { if (!scrubbing && dragId === null && !el.querySelector(':focus-visible')) cls(el, 'idle', true); else wake(); }, 2600);
  }
  for (const t of ['pointermove', 'keydown']) addEventListener(t, wake, { passive: true });
  el.addEventListener('pointerdown', wake, { passive: true });   // the UI root stops pointerdown before window

  function setP(p) {
    const v = Math.round(p * 1000) / 1000;
    sty(done, 'transform', `scaleX(${v})`);
    sty(head, 'transform', `translateX(${(v * 100).toFixed(1)}%)`);
    txt(time, `${(v * duration).toFixed(2)} / ${duration.toFixed(2)} s`);
    att(track, 'aria-valuenow', Math.round(v * 100));
  }

  const api = {
    el,
    show(o) {
      duration = o.duration || 0; open = true; el.hidden = false;
      impact.style.left = `${clamp(o.impact, 0, 1) * 100}%`;
      setP(0); wake();
    },
    state(st) {
      state = st;
      if (!scrubbing) setP(st.p);
      if (play._p !== st.playing) {
        play._p = st.playing;
        playIcon.setAttribute('d', st.playing ? 'M6 4h3.5v14H6z M12.5 4H16v14h-3.5z' : 'M6 4 L18 11 L6 18 Z');
        play.setAttribute('aria-label', st.playing ? 'Pause' : 'Play');
      }
      const pos = Math.round(clamp(toPos(st.rate), 0, 1) * 1000);
      if (range._p !== pos) { range._p = pos; range.value = pos; range.style.setProperty('--f', pos / 1000); }
      txt(rateOut, `${+st.rate.toFixed(2)}x`);
      const cam = String(st.cam || '').toLowerCase();
      cams.forEach((b, i) => att(b, 'aria-pressed', String(CAMS[i].toLowerCase() === cam)));
      att(vision, 'aria-pressed', String(!!st.vision));
    },
    hide() { open = false; el.hidden = true; clearTimeout(idleT); },
  };
  return api;
}
