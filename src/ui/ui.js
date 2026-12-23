// DOM and SVG interface over the game canvas.
//   createUI(root, cb) -> ui
// Keys: while the HUD or the skill screen is up the UI consumes K, and while the catch card is
// up it consumes R (capture phase, so the game does not also see them). Everything else,
// Esc included, belongs to the game.
import '@fontsource/cormorant/latin-500.css';
import '@fontsource/cormorant/latin-600.css';
import '@fontsource/cormorant/latin-500-italic.css';
import '@fontsource/alegreya-sc/latin-500.css';
import '@fontsource/alegreya-sc/latin-700.css';
import './ui.css';
import { SPECIES } from '../core/skills.js';
import { h, s, keyed, eyeMark, clamp, reducedMotion } from './dom.js';
import { createHud } from './hud.js';
import { createTouch } from './touch.js';
import { createWing } from './wing.js';
import { createReplay } from './replay.js';

const PLATES = {
  eagle: { n: 'I', prey: 'Salmon', sight: 'Two foveae in each eye. It picks out fish from high over the water.' },
  hawk: { n: 'II', prey: 'Vole', sight: 'Four cone types, one reaching into violet. It watches the grass for movement.' },
  owl: { n: 'III', prey: 'Snowshoe hare', sight: 'Large eyes fixed in the skull. It turns its head to look and listens as it does.' },
  harris: { n: 'IV', prey: 'Kangaroo rat, sidewinder', sight: 'Its sight resolves flicker faster than ours. Movement stands out against still ground.', short: 'Harris\'s hawk' },
};
const KEYS = [
  ['Mouse', 'Look and steer'], ['[W]', 'Flap (hold)'], ['[S]', 'Brake'], ['[A] [D]', 'Bank hard'], ['[Shift] or right mouse', 'Focus'],
  ['[Space] or left click', 'Tap to dive. Hold, let go to strike'], ['Mouse down low', 'Skim the ground or water for speed'], ['[E]', 'Perch'], ['[Q]', 'Sense'], ['[F]', 'Call'], ['[K]', 'Skills'], ['[V]', 'Camera'], ['[R]', 'Replay'],
];
const TOUCH_KEYS = [
  ['Left side', 'Drag to look and steer'], ['Dive / Strike', 'Tap to dive. Hold, let go on green'], ['Flap', 'Hold'], ['Brake', 'Hold'],
  ['Pull down low', 'Skim for speed'], ['Focus', 'Hold'], ['Perch', 'Tap near a branch'], ['Sense', 'Tap when ready'],
];
const QUALITY = ['auto', 'low', 'medium', 'high', 'ultra'];
const cap = (t) => t[0].toUpperCase() + t.slice(1);
const n = (v) => Math.round(v).toLocaleString('en-CA');

export function createUI(root, cb) {
  const isTouch = matchMedia('(pointer: coarse)').matches;
  root.classList.add('bop');
  root.classList.toggle('is-touch', isTouch);
  if (!root.dataset.bird) root.dataset.bird = 'eagle';
  let bird = 'eagle';

  // keep UI presses from reaching game listeners on window
  for (const t of ['pointerdown', 'mousedown', 'click', 'contextmenu', 'wheel']) root.addEventListener(t, (e) => e.stopPropagation());
  root.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && e.target.closest?.('button, [role=button], input')) e.stopPropagation(); });
  addEventListener('gesturestart', (e) => e.preventDefault());

  /* ---------- loading ---------- */
  const lidTop = s('path', { class: 'lid' }), lidBot = s('path', { class: 'lid' }), crease = s('path', { class: 'crease' });
  const eyeClip = s('path'), irisFib = [];
  const fibres = s('g', { class: 'iris-fibres' });
  for (let i = 0; i < 96; i++) {
    const a = (i / 96) * Math.PI * 2 - Math.PI / 2, r1 = 17 + (i % 3) * 3, r2 = 44 - (i % 2) * 4;
    const l = s('line', { x1: Math.cos(a) * r1, y1: Math.sin(a) * r1, x2: Math.cos(a + 0.05) * r2, y2: Math.sin(a + 0.05) * r2 });
    irisFib.push(l); fibres.append(l);
  }
  const pupil = s('circle', { class: 'pupil', r: 8 });
  const loadLabel = h('p', { class: 'load-label' }), loadPct = h('p', { class: 'load-pct' });
  const loading = h('section', { class: 'screen loading', hidden: true, role: 'progressbar', 'aria-label': 'Loading', 'aria-valuemin': 0, 'aria-valuemax': 100 },
    s('svg', { class: 'eye', viewBox: '-110 -70 220 140' },
      s('clipPath', { id: 'bop-eye' }, eyeClip),
      s('g', { 'clip-path': 'url(#bop-eye)' }, s('circle', { class: 'iris-bed', r: 46 }), fibres, s('circle', { class: 'iris-ring', r: 46 }), s('circle', { class: 'iris-ring', r: 16 }), pupil,
        s('circle', { class: 'glint', cx: -14, cy: -14, r: 5 })),
      lidTop, lidBot, crease),
    h('h1', {}, 'Birds of Prey'), loadLabel, loadPct);

  function setLoading(p, label) {
    p = clamp(p, 0, 1);
    if (loading.hidden) { loading.hidden = false; loading.classList.remove('out'); }
    const o = 6 + 54 * (1 - (1 - p) ** 2);
    const top = `M-100 4 C-62 ${4 - o * 1.25} 40 ${-o * 1.35} 100 -6`, bot = `C52 ${-6 + o * 1.3} -48 ${4 + o * 1.25} -100 4`;
    lidTop.setAttribute('d', top);
    lidBot.setAttribute('d', `M100 -6 ${bot}`);
    eyeClip.setAttribute('d', `${top} ${bot} Z`);
    crease.setAttribute('d', `M-92 ${-10 - o * 0.45} C-50 ${-18 - o * 0.95} 45 ${-22 - o * 0.98} 102 ${-18 - o * 0.3}`);
    const lit = Math.round(p * irisFib.length);
    irisFib.forEach((l, i) => l.classList.toggle('lit', i < lit));
    pupil.setAttribute('r', (6 + p * 9).toFixed(1));
    if (label !== undefined) loadLabel.textContent = label;
    loadPct.textContent = `${Math.round(p * 100)}%`;
    loading.setAttribute('aria-valuenow', Math.round(p * 100));
  }
  function hideLoading() {
    if (loading.hidden) return;
    loading.classList.add('out');
    setTimeout(() => { if (loading.classList.contains('out')) loading.hidden = true; }, reducedMotion() ? 0 : 650);
  }

  /* ---------- picker ---------- */
  const strip = h('div', { class: 'strip' });
  const picker = h('section', { class: 'picker', hidden: true, 'aria-label': 'Choose a bird' }, strip,
    h('h1', { class: 'title' }, eyeMark(22), h('span', {}, 'Birds of Prey')));
  let panels = [], rects = [], rectsDirty = true, picking = false;
  const dirty = () => { rectsDirty = true; };
  strip.addEventListener('scroll', dirty, { passive: true });
  addEventListener('resize', dirty);
  strip.addEventListener('wheel', (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) strip.scrollLeft += e.deltaY; }, { passive: true });

  function showPicker(saves = {}, opts) {
    picking = false;
    picker.classList.toggle('posters', !!opts?.posters);
    picker.classList.remove('leaving');
    panels = Object.keys(SPECIES).map((id) => {
      const sp = SPECIES[id], pl = PLATES[id], sv = saves[id] || {};
      const flown = (sv.catches || 0) > 0 || (sv.bestDay || 0) > 0;
      let sx = 0, sy = 0, sl = 0;
      const el = h('button', {
        class: 'panel', type: 'button', 'data-bird': id,
        'aria-label': `${sp.name}. Prey: ${pl.prey}. ${sp.place}.`,
        onpointerenter: (e) => { if (e.pointerType === 'mouse') cb.onHover?.(id); },
        onpointerleave: (e) => { if (e.pointerType === 'mouse') cb.onHover?.(null); },
        onfocus: () => cb.onHover?.(id), onblur: () => cb.onHover?.(null),
        onpointerdown: (e) => { sx = e.clientX; sy = e.clientY; sl = strip.scrollLeft; },
        onclick: (e) => {
          if (picking) return;
          // detail 0 is a keyboard activation; otherwise reject anything that moved like a swipe
          if (e.detail !== 0 && (Math.hypot(e.clientX - sx, e.clientY - sy) > 10 || Math.abs(strip.scrollLeft - sl) > 4)) return;
          picking = true;
          cb.onPick?.(id);
        },
      },
      opts?.posters ? h('span', { class: 'poster', 'aria-hidden': 'true' }, h('img', {
        src: `/posters/${id}.jpg`, alt: '', draggable: 'false',
        onload: (e) => e.target.classList.add('on'), onerror: (e) => e.target.remove(),
      })) : null,
      h('span', { class: 'plate-no' }, `Plate ${pl.n}`),
      h('span', { class: 'frame' }),
      h('span', { class: 'info' },
        h('i', { class: 'latin' }, sp.latin),
        h('span', { class: 'name' }, sp.name),
        h('span', { class: 'orn' }, h('i')),
        h('span', { class: 'facts' }, h('span', {}, h('small', {}, 'Prey'), pl.prey), h('span', {}, h('small', {}, 'Place'), sp.place)),
        h('span', { class: 'sight' }, pl.sight),
        h('span', { class: 'progress' }, flown
          ? `${n(sv.catches || 0)} caught, best day ${sv.bestDay || 1}, ${(sv.owned || []).length} of 20 skills`
          : 'Not yet flown'),
        h('span', { class: 'go' }, `Fly the ${pl.short || id}`)));
      return el;
    });
    strip.replaceChildren(...panels);
    strip.onkeydown = (e) => {
      const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      const i = panels.indexOf(document.activeElement);
      if (!d) return;
      e.preventDefault(); e.stopPropagation();
      panels[i < 0 ? 0 : clamp(i + d, 0, panels.length - 1)].focus();
    };
    picker.hidden = false;
    strip.scrollLeft = 0;
    dirty();
  }
  function hidePicker(id) {
    if (picker.hidden) return;
    picking = true;
    picker.classList.add('leaving');
    panels.forEach((p) => p.classList.toggle('chosen', p.dataset.bird === id));
    if (id) { bird = id; root.dataset.bird = id; }
    setTimeout(() => { if (picker.classList.contains('leaving')) picker.hidden = true; }, reducedMotion() ? 0 : 520);
  }
  function getPanelRects() {
    if (picker.hidden) return [];
    if (rectsDirty) {
      rects = panels.map((p) => { const r = p.getBoundingClientRect(); return { id: p.dataset.bird, x: r.left, y: r.top, w: r.width, h: r.height }; });
      rectsDirty = !(rects.length && rects[0].w > 0);
    }
    return rects;
  }

  /* ---------- HUD and touch ---------- */
  const hud = createHud(cb, isTouch);
  const pad = createTouch();
  function showHUD(id) {
    bird = id; root.dataset.bird = id;
    hud.el.hidden = false; hud.el._h = false;
    pad.el.hidden = !isTouch;
    root.classList.add('flying');
  }
  function hideHUD() {
    hud.el.setAttribute('hidden', ''); hud.el._h = true;
    pad.el.hidden = true; pad.reset();
    root.classList.remove('flying');
    hintBox.classList.remove('on');
    awards.replaceChildren();
  }

  /* ---------- toasts and hints ---------- */
  const toasts = h('div', { class: 'toasts', 'aria-live': 'polite' });
  function toast(text, sub, kind = 'info') {
    const t = h('div', { class: `toast ${kind}` }, h('b', {}, text), sub ? h('span', {}, sub) : null);
    for (const o of [...toasts.children]) if (o.firstChild.textContent === text) o.remove(); // a repeat replaces the one on screen
    toasts.append(t);
    while (toasts.children.length > 3) toasts.firstChild.remove();
    setTimeout(() => t.classList.add('out'), 3000);
    setTimeout(() => t.remove(), 3450);
  }
  const hintBox = h('div', { class: 'hint', 'aria-live': 'polite' });
  let hintT = 0;
  function hint(text, ms = 4000) {
    clearTimeout(hintT);
    if (!text) { hintBox.classList.remove('on'); return; }
    hintBox.replaceChildren(keyed(text));
    hintBox.classList.add('on');
    hintT = setTimeout(() => hintBox.classList.remove('on'), ms);
  }

  /* ---------- bonus awards ---------- */
  const awards = h('div', { class: 'awards', 'aria-live': 'polite' });
  function award(text, points) {
    const a = h('div', { class: 'award' }, h('span', {}, points ? `${text} +${n(points)}` : text));
    awards.append(a);
    while (awards.children.length > 3) awards.firstChild.remove();
    setTimeout(() => a.classList.add('out'), 1450);
    setTimeout(() => a.remove(), 1800);
  }

  /* ---------- catch card ---------- */
  const card = h('aside', { class: 'card', hidden: true, 'aria-label': 'Catch' });
  let cardT = 0;
  function hideCatchCard() { clearTimeout(cardT); card.hidden = true; }
  function replayNow() { hideCatchCard(); cb.onReplay?.(); }
  function catchCard(c) {
    clearTimeout(cardT);
    const ms = Math.round(c.timingMs), off = Math.abs(ms) < 1 ? 'on time' : `${Math.abs(ms)} ms ${ms > 0 ? 'late' : 'early'}`;
    const btn = h('button', { class: 'replay-btn', type: 'button', 'aria-label': 'Replay this catch', title: 'Replay (R)', onclick: () => { btn.blur(); replayNow(); } },
      s('svg', { viewBox: '0 0 22 22' }, s('path', { d: 'M5 11a6 6 0 1 0 2-4.6 M7 2.5v4.2h4.2' })), isTouch ? null : h('kbd', {}, 'R'));
    card.replaceChildren(
      h('div', { class: 'card-text' },
        h('p', {}, h('em', { class: `grade ${String(c.grade).toLowerCase()}` }, c.grade), h('b', {}, `+${n(c.points)}`)),
        h('small', {}, c.bonus?.length ? [h('i', {}, c.bonus.join(', ')), ' · '] : null, c.streak > 1 ? `${off}, ${c.streak} in a row` : off)),
      btn);
    card.hidden = true; void card.offsetWidth; card.hidden = false;
    cardT = setTimeout(hideCatchCard, 4500);
  }

  /* ---------- skills ---------- */
  const wing = createWing(cb);

  /* ---------- replay ---------- */
  const replay = createReplay(cb);

  /* ---------- pause and game over ---------- */
  const modal = (cls, label) => h('section', { class: `screen modal ${cls}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': label, hidden: true });
  const pause = modal('pause', 'Paused'), over = modal('over', 'Game over');
  let muted = false, quality = 'auto';

  let peekT = 0, holding = false;
  function peek(on) {
    clearTimeout(peekT);
    pause.classList.toggle('peek', on);
    if (on && !holding) peekT = setTimeout(() => peek(false), 1100);
  }

  function showPause(o = {}) {
    holding = false; peek(false);
    muted = !!o.muted; quality = o.quality || 'auto';
    const resume = h('button', { class: 'btn primary', type: 'button', onclick: () => { hidePause(); cb.onResume?.(); } }, 'Resume');
    const sound = h('button', { class: 'btn', type: 'button', 'aria-pressed': String(!muted), onclick: () => {
      muted = !muted; sound.textContent = muted ? 'Sound off' : 'Sound on'; sound.setAttribute('aria-pressed', String(!muted)); cb.onMute?.(muted);
    } }, muted ? 'Sound off' : 'Sound on');
    const tiers = QUALITY.map((q) => h('button', { type: 'button', 'aria-pressed': String(q === quality), onclick: () => {
      quality = q; tiers.forEach((t, i) => t.setAttribute('aria-pressed', String(QUALITY[i] === q))); cb.onQuality?.(q);
    } }, cap(q)));
    const range = h('input', { type: 'range', min: 0, max: 100, step: 5, 'aria-label': 'Vision strength' });
    range.value = o.vision ?? 100;
    const fill = () => range.style.setProperty('--f', range.value / 100);
    range.addEventListener('input', () => { fill(); peek(true); cb.onVision?.(Number(range.value)); });
    range.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
    range.addEventListener('pointerdown', () => { holding = true; });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) range.addEventListener(t, () => { if (!holding) return; holding = false; if (pause.classList.contains('peek')) peek(true); });
    fill();
    pause.replaceChildren(h('div', { class: 'plate' },
      h('div', { class: 'col' },
        eyeMark(30), h('h2', {}, 'Paused'),
        resume,
        o.replay ? h('button', { class: 'btn', type: 'button', onclick: () => { hidePause(); cb.onResume?.(); cb.onReplay?.(); } }, 'Replay last catch') : '',
        h('button', { class: 'btn', type: 'button', onclick: () => cb.onSkills?.(true) }, 'Skills'),
        sound,
        h('div', { class: 'quality' }, h('small', {}, 'Picture quality'), h('div', { class: 'seg', role: 'group', 'aria-label': 'Picture quality' }, tiers)),
        h('div', { class: 'strength' }, h('small', {}, 'Vision strength'), range, h('div', { class: 'ends' }, h('small', {}, 'Natural'), h('small', {}, 'Full'))),
        h('button', { class: 'btn quiet', type: 'button', onclick: () => { hidePause(); cb.onQuit?.(); } }, 'Change bird'),
        h('a', { class: 'credits', href: '/credits.html', target: '_blank', rel: 'noopener' }, 'Sound credits')),
      h('div', { class: 'col controls' }, h('h3', {}, 'Controls'),
        h('dl', {}, (isTouch ? TOUCH_KEYS : KEYS).map(([k, v]) => [h('dt', {}, keyed(k)), h('dd', {}, v)])))));
    pause.hidden = false;
    pad.reset();
    resume.focus({ preventScroll: true });
    pause.scrollTop = 0;
  }
  function hidePause() { holding = false; peek(false); pause.hidden = true; }

  /* ---------- trouble ---------- */
  const trouble = modal('over trouble', 'Problem');
  trouble.setAttribute('role', 'alertdialog');
  function showTrouble({ title, text, button, onClick }) {
    const go = h('button', { class: 'btn primary', type: 'button', onclick: () => onClick?.() }, button);
    trouble.setAttribute('aria-label', title);
    trouble.replaceChildren(h('div', { class: 'plate' }, eyeMark(30), h('h2', {}, title), h('p', { class: 'lede' }, text), go));
    trouble.hidden = false;
    pad.reset();
    go.focus({ preventScroll: true });
  }
  function hideTrouble() { trouble.hidden = true; }

  function showGameOver(o) {
    const again = h('button', { class: 'btn primary', type: 'button', onclick: () => { hideGameOver(); cb.onRestart?.(); } }, 'Fly again');
    const row = (l, v) => [h('dt', {}, l), h('dd', {}, n(v))];
    over.replaceChildren(h('div', { class: 'plate' },
      eyeMark(30), h('h2', {}, 'Out of energy'),
      h('p', { class: 'lede' }, `The ${SPECIES[bird].name.replace(/^[A-Z](?!arris)/, (c) => c.toLowerCase())} did not eat in time.`),
      h('dl', { class: 'tally' }, row('Days', o.day), row('Catches', o.catches), row('Perfect strikes', o.perfects), row('Best', o.best), row('Skill points', o.points)),
      h('div', { class: 'row' }, again, h('button', { class: 'btn', type: 'button', onclick: () => { hideGameOver(); cb.onQuit?.(); } }, 'Change bird'))));
    over.hidden = false;
    pad.reset();
    hideCatchCard();
    again.focus({ preventScroll: true });
  }
  function hideGameOver() { over.hidden = true; }

  /* ---------- keys ---------- */
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const take = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (e.code === 'KeyK' && (wing.open || (!hud.el.hidden && over.hidden && replay.el.hidden))) {
      take();
      if (!e.repeat) { if (wing.open) wing.close(); else cb.onSkills?.(true); }
    } else if (e.code === 'KeyR' && !card.hidden && !wing.open && pause.hidden) {
      take();
      if (!e.repeat) replayNow();
    }
  }, true);

  root.append(picker, hud.el, pad.el, hintBox, awards, toasts, card, replay.el, pause, over, wing.el, loading, trouble);

  return {
    isTouch, touch: pad.touch,
    setLoading, hideLoading,
    showPicker, hidePicker, getPanelRects,
    showHUD, hideHUD, hud: (st) => { hud.update(st); if (isTouch) { pad.ready('dive', st.target?.ready && st.mode !== 'dive' || (st.strike?.armed && st.strike.ring <= st.strike.window)); pad.ready('perch', st.perchable); } },
    toast, hint, award, catchCard, hideCatchCard,
    showTrouble, hideTrouble,
    showSkills: (save, id) => wing.show(save, id), refreshSkills: (save) => wing.refresh(save), hideSkills: () => wing.hide(),
    showReplay(o) { hideCatchCard(); hint(''); root.classList.add('replaying'); pad.reset(); replay.show(o); },
    replayState: replay.state,
    hideReplay() { root.classList.remove('replaying'); replay.hide(); },
    showPause, hidePause, showGameOver, hideGameOver,
  };
}
