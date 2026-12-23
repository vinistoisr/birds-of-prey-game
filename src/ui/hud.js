// In-flight HUD: energy iris, day and catch count, flight readouts, target reticle, strike moment.
import { h, s, keyed, txt, att, sty, cls, show, clamp } from './dom.js';

const FIBRES = 72;
const RET_R = 22, ALERT_R = 44, ALERT_C = 2 * Math.PI * ALERT_R;
const FLOW = { skim: 'Skimming', updraft: 'Rising' };
const MOODS = { feeding: 'Feeding', looking: 'Looking up', alert: 'Alert', running: 'Running' };
const STAR = 'M0 -6 L1.6 -1.9 L6 -1.9 L2.5 0.9 L3.7 5.2 L0 2.6 L-3.7 5.2 L-2.5 0.9 L-6 -1.9 L-1.6 -1.9 Z';
const MODES = { fly: 'Flying', dive: 'Diving', slow: 'Strike', perch: 'Perched', recover: 'Recovering' };

function irisGauge() {
  const fibres = [], g = s('g', { class: 'fibres' });
  for (let i = 0; i < FIBRES; i++) {
    const a = (i / FIBRES) * Math.PI * 2 - Math.PI / 2, r1 = i % 6 === 0 ? 45 : 49, r2 = i % 2 ? 62 : 64;
    const l = s('line', { x1: Math.cos(a) * r1, y1: Math.sin(a) * r1, x2: Math.cos(a) * r2, y2: Math.sin(a) * r2 });
    fibres.push(l); g.append(l);
  }
  const stam = s('circle', { class: 'stam', r: 40, pathLength: 100, transform: 'rotate(-90)' });
  const num = s('text', { class: 'num', y: 8 });
  const lab = s('text', { class: 'lab', y: 24 }, 'energy');
  const flow = s('circle', { class: 'flow', stroke: 'url(#bop-flow)', r: 72, pathLength: 100, transform: 'rotate(-90)' });
  const flowG = s('g', {}, s('circle', { class: 'flow-bed', r: 72 }), flow);
  const svg = s('svg', { viewBox: '-70 -70 140 140', 'aria-hidden': 'true' },
    s('linearGradient', { id: 'bop-flow', x1: 0, y1: 0, x2: 1, y2: 1 }, s('stop', { class: 'g1', offset: 0 }), s('stop', { class: 'g2', offset: 0.35 }), s('stop', { class: 'g3', offset: 0.65 }), s('stop', { class: 'g4', offset: 1 })),
    s('circle', { class: 'disc', r: 68 }), s('circle', { class: 'rule', r: 67 }), s('circle', { class: 'rule faint', r: 43 }),
    g, s('circle', { class: 'stam-bed', r: 40 }), stam, num, lab, flowG);
  return { svg, fibres, stam, num, flow, flowG, lit: -1 };
}

function talonGlyph() {
  // foot seen from above, pointing +x: three front toes, one hind toe, curved claws
  const toe = (rot, len) => s('g', { transform: `rotate(${rot})` },
    s('path', { class: 'toe', d: `M5 -2.6 Q ${len * 0.6} -3.6 ${len} -1.6 L ${len} 1.6 Q ${len * 0.6} 3.6 5 2.6 Z` }),
    s('path', { class: 'claw', d: `M${len - 1} -2.2 C ${len + 8} -4 ${len + 14} 0 ${len + 13} 8 C ${len + 9} 2 ${len + 5} 1.5 ${len - 1} 2.2 Z` }));
  return s('g', { class: 'talon' }, toe(-38, 17), toe(0, 21), toe(38, 17), toe(180, 12), s('circle', { class: 'toe', r: 6.5 }));
}

export function createHud(cb, isTouch) {
  const gaugeLow = !isTouch; // the energy dial sits bottom left on desktop, top left on touch
  const gauge = irisGauge();
  const low = h('div', { class: 'low-note' }, 'Energy low. Eat soon.');
  const mode = h('div', { class: 'mode' });
  const senseArc = s('circle', { class: 'arc', r: 9, pathLength: 100, transform: 'rotate(-90)' });
  const sense = h('div', { class: 'sense' }, s('svg', { viewBox: '-12 -12 24 24' }, s('circle', { class: 'bed', r: 9 }), senseArc), h('span', {}, 'Sense ', isTouch ? null : h('kbd', {}, 'Q')));
  const flowWord = h('div', { class: 'flow-word' });
  const gaugeBox = h('div', { class: 'gauge', role: 'meter', 'aria-label': 'Energy', 'aria-valuemin': 0 }, gauge.svg, h('div', { class: 'gauge-side' }, flowWord, mode, sense, low));

  const day = h('b'), catches = h('b'), streak = h('b');
  const streakBox = h('span', { class: 'streak' }, streak, ' in a row');
  const next = h('i');
  const taskText = h('span', { class: 'task-text' }), taskCount = h('b');
  const task = h('div', { class: 'task' }, s('svg', { viewBox: '0 0 14 14', 'aria-hidden': 'true' }, s('path', { d: 'M2 7.5 L5.5 11 L12 3' })), taskText, taskCount);
  const status = h('div', { class: 'status' },
    h('div', { class: 'counts' }, h('span', {}, 'Day ', day), h('span', {}, catches, ' caught'), streakBox),
    h('div', { class: 'next' }, h('span', {}, 'Next skill point'), h('div', { class: 'ruler' }, next)), task);

  const speed = h('b'), alt = h('b');
  const flight = h('div', { class: 'flight' }, h('div', {}, speed, h('small', {}, 'km/h')), h('div', {}, alt, h('small', {}, 'm up')));

  const points = h('span', { class: 'badge' });
  const press = (fn) => (e) => { e.currentTarget.blur(); fn(); };
  const skillsBtn = h('button', { class: 'hud-btn skills-btn', type: 'button', onclick: press(() => cb.onSkills?.(true)) },
    h('span', {}, 'Skills'), points, isTouch ? null : h('kbd', {}, 'K'));
  const pauseBtn = h('button', { class: 'hud-btn pause-btn', type: 'button', 'aria-label': 'Pause', onclick: press(() => cb.onPause?.()) },
    s('svg', { viewBox: '0 0 16 16' }, s('path', { d: 'M5 3v10M11 3v10' })), isTouch ? null : h('kbd', {}, 'Esc'));
  const topBtns = h('div', { class: 'top-btns' }, skillsBtn, pauseBtn);

  const prompt = h('div', { class: 'prompt', 'aria-live': 'polite' });
  const lowVeil = h('div', { class: 'veil low-veil' }), focusVeil = h('div', { class: 'veil focus-veil' }), slowVeil = h('div', { class: 'veil slow-veil' });

  // target reticle
  const ticks = [0, 90, 180, 270].map((a) => s('g', { transform: `rotate(${a})` }, s('g', { class: 'tick' }, s('path', { d: 'M27 0H40M27 -4V4' }))));
  const alertArc = s('circle', { class: 'alert', r: ALERT_R, transform: 'rotate(180)' });
  const dist = s('text', { class: 'dist', y: 64 }), note = s('text', { class: 'note', y: 81 });
  const reticle = s('g', { class: 'reticle' },
    s('circle', { class: 'alert-bed', r: ALERT_R, 'stroke-dasharray': `${ALERT_C / 2} ${ALERT_C}`, transform: 'rotate(180)' }), alertArc,
    s('g', { class: 'ring' }, s('circle', { class: 'halo', r: RET_R }), s('circle', { class: 'main', r: RET_R }), s('circle', { class: 'dot', r: 1.6 })),
    ...ticks, s('path', { class: 'star', d: STAR, transform: 'translate(20 -20)' }), dist, note);
  const arrowHead = s('g', {}, s('path', { class: 'arrow', d: 'M19 0 L-8 -13 L-1 0 L-8 13 Z' }), s('path', { class: 'wake', d: 'M-13 -9 L-19 0 L-13 9' }));
  const arrowDist = s('text', { class: 'dist' });
  const arrow = s('g', { class: 'edge' }, arrowHead, arrowDist);

  // strike moment
  const band = s('circle', { class: 'band' }), bandEdge = s('circle', { class: 'band-edge' });
  const best = s('circle', { class: 'best' }), bestEdge = s('circle', { class: 'best-edge' });
  const reach = s('circle', { class: 'reach' }), ringBack = s('circle', { class: 'ring-back' }), ring = s('circle', { class: 'ring' });
  const word = s('text', { class: 'word' });
  const prey = s('g', {}, band, best, bandEdge, bestEdge, reach, ringBack, ring, s('path', { class: 'cross', d: 'M-9 0H-3M3 0H9M0 -9V-3M0 3V9' }), word);
  const linkBack = s('line', { class: 'link-back' }), link = s('line', { class: 'link' });
  const talon = talonGlyph();
  const strikeG = s('g', { class: 'strike' }, linkBack, link, prey, talon);

  // landing marks: a branch glyph over each reachable perch
  const marks = Array.from({ length: 4 }, () => { const t = s('text', { class: 'dist', y: -46 }), g = s('g', { class: 'land' }, s('path', { class: 'stem', d: 'M0 -4V-22' }), s('circle', { class: 'disc', r: 13, cy: -32 }), s('path', { class: 'twig', d: 'M-8 -29H8M2 -29L6 -35M-3 -29V-25M-5 -35a4 4 0 0 1 7 1l3 1' }), s('path', { class: 'tip', d: 'M0 0L-5 -7H5Z' }), t); g._t = t; return g; });
  // next feeding ground: a paw over the spot, or a small pointer at the screen edge
  const paw = () => s('g', { class: 'paw' }, s('path', { d: 'M0 -1 C3.5 -1 6.5 3 5 5.4 C3.6 7.4 1.6 5.6 0 5.6 C-1.6 5.6 -3.6 7.4 -5 5.4 C-6.5 3 -3.5 -1 0 -1 Z' }),
    s('circle', { cx: -6.4, cy: -1.6, r: 2 }), s('circle', { cx: -2.6, cy: -5.4, r: 2.2 }), s('circle', { cx: 2.6, cy: -5.4, r: 2.2 }), s('circle', { cx: 6.4, cy: -1.6, r: 2 }));
  const groundDist = s('text', { class: 'dist', y: -50 });
  const groundMark = s('g', { class: 'land ground' }, s('path', { class: 'stem', d: 'M0 -4V-19' }), s('circle', { class: 'disc', r: 13, cy: -32 }), s('g', { transform: 'translate(0 -32)' }, paw()),
    s('path', { class: 'tip', d: 'M0 0L-5 -7H5Z' }), s('path', { class: 'star', d: STAR, transform: 'translate(13 -43)' }), groundDist);
  const groundHead = s('path', { class: 'arrow', d: 'M12 0 L-5 -8 L-1 0 L-5 8 Z' }), groundEdgeDist = s('text', { class: 'dist' }), groundPaw = s('g', {}, paw());
  const groundEdge = s('g', { class: 'ground-edge' }, groundHead, groundPaw, s('path', { class: 'star', d: STAR, transform: 'translate(0 -13)' }), groundEdgeDist);

  // stalking: what the animal is doing and where it would run
  const coverLine = s('line', { class: 'cover-line' }), coverDist = s('text', { class: 'cover-dist' }), mood = s('text', { class: 'mood' });
  const den = s('g', {}, s('path', { class: 'den', d: 'M-14 6 C-12 -5 -7 -10 0 -10 C7 -10 12 -5 14 6 Z' }), s('path', { class: 'den-hole', d: 'M-5 6 V2.5 A5 5 0 0 1 5 2.5 V6 Z' }), s('path', { class: 'den-floor', d: 'M-18 6 H18' }), coverDist);
  const stalkG = s('g', { class: 'stalk' }, coverLine, den, mood);

  const aim = s('svg', { class: 'aim', 'aria-hidden': 'true' }, ...marks, groundMark, groundEdge, stalkG, reticle, arrow, strikeG);

  const el = h('div', { class: 'hud', hidden: true }, lowVeil, focusVeil, slowVeil, aim, gaugeBox, status, flight, topBtns, prompt);
  show(reticle, false); show(arrow, false); show(strikeG, false);
  show(gauge.flowG, false); show(flowWord, false); show(task, false); show(groundMark, false); show(groundEdge, false); show(stalkG, false);

  let vw = innerWidth, vh = innerHeight;
  addEventListener('resize', () => { vw = innerWidth; vh = innerHeight; });

  function drawTarget(t, striking) {
    const inset = t && t.x > 40 && t.x < vw - 40 && t.y < vh - 70 && !(gaugeLow && t.x < 200 && t.y > vh - 230), seen = !!t && t.onScreen && (t.locked && t.ready ? true : inset);
    const on = !!t && !striking && seen, off = !!t && !striking && !seen;
    show(reticle, on); show(arrow, off);
    if (on) {
      att(reticle, 'transform', `translate(${t.x.toFixed(1)} ${t.y.toFixed(1)}) scale(1.15)`);
      cls(reticle, 'locked', t.locked); cls(reticle, 'ready', t.ready); cls(reticle, 'hidden-prey', t.hidden);
      const a = Math.round(clamp(t.alert, 0, 1) * 50) / 50;
      att(alertArc, 'stroke-dasharray', `${(a * ALERT_C / 2).toFixed(1)} ${ALERT_C}`);
      cls(reticle, 'alarmed', a > 0.65); cls(reticle, 'rare', t.rare);
      txt(dist, `${Math.round(t.dist)} m`);
      txt(note, t.hidden ? 'in cover' : t.ready ? (a > 0.65 ? 'dive now' : 'dive') : a > 0.95 ? 'it saw you' : a > 0.65 ? 'alert' : t.ready ? 'dive' : t.locked ? 'fly closer' : '');
    }
    if (off) {
      const cx = vw / 2, cy = vh / 2, dx = t.x - cx, dy = t.y - cy;
      const mx = Math.max(40, cx - 44), my = Math.max(40, cy - (isTouch ? 130 : 84));
      const k = Math.min(mx / (Math.abs(dx) || 1e-3), my / (Math.abs(dy) || 1e-3)), ex = cx + dx * k;
      att(arrow, 'transform', `translate(${ex.toFixed(1)} ${(gaugeLow && ex < 260 ? Math.min(cy + dy * k, vh - 235) : cy + dy * k).toFixed(1)})`);
      const ang = Math.atan2(dy, dx);
      att(arrowHead, 'transform', `rotate(${(ang * 180 / Math.PI).toFixed(0)})`);
      att(arrowDist, 'x', (-Math.cos(ang) * 50).toFixed(0)); att(arrowDist, 'y', (-Math.sin(ang) * 38 + 5).toFixed(0));
      txt(arrowDist, `${Math.round(t.dist)} m`);
      cls(arrow, 'alarmed', t.alert > 0.65);
    }
  }

  function drawGround(g) {
    const on = !!g && g.on, off = !!g && !g.on;
    show(groundMark, on); show(groundEdge, off);
    if (on) {
      att(groundMark, 'transform', `translate(${g.x.toFixed(1)} ${g.y.toFixed(1)})`);
      cls(groundMark, 'rare', g.rare); txt(groundDist, `${Math.round(g.d)} m`);
    }
    if (off) {
      // its own inset, so it never sits on the target arrow
      const cx = vw / 2, cy = vh / 2, dx = g.x - cx, dy = g.y - cy;
      // below the top text on touch, and never on the button cluster
      const mx = Math.max(30, cx - 20), my = Math.max(30, cy - (dy > 0 ? 56 : !isTouch ? 124 : vh > vw ? 215 : 100));
      const k = Math.min(mx / (Math.abs(dx) || 1e-3), my / (Math.abs(dy) || 1e-3));
      const ex = cx + dx * k, ey = isTouch && ex > vw - 250 ? Math.min(cy + dy * k, vh - 240) : cy + dy * k;
      att(groundEdge, 'transform', `translate(${ex.toFixed(1)} ${ey.toFixed(1)})`);
      const ang = Math.atan2(dy, dx), c = Math.cos(ang), sn = Math.sin(ang);
      att(groundHead, 'transform', `rotate(${(ang * 180 / Math.PI).toFixed(0)})`);
      att(groundPaw, 'transform', `translate(${(-c * 17).toFixed(0)} ${(-sn * 17).toFixed(0)})`);
      att(groundEdgeDist, 'x', (-c * 46).toFixed(0)); att(groundEdgeDist, 'y', (-sn * 34 + 5).toFixed(0));
      cls(groundEdge, 'rare', g.rare); txt(groundEdgeDist, `${Math.round(g.d)} m`);
    }
  }

  // distance along the ray (ux, uy) from the animal at which it leaves a box around it
  const leave = (ux, uy, hw, y0, y1) => Math.min(ux ? hw / Math.abs(ux) : 1e9, uy ? (uy > 0 ? y1 : y0) / uy : 1e9);
  function drawStalk(k) {
    const a = k ? Math.round(clamp(k.k, 0, 1) * 20) / 20 : 0;
    show(stalkG, a > 0);
    if (!a) return;
    sty(stalkG, 'opacity', String(a));
    att(mood, 'x', k.x.toFixed(1)); att(mood, 'y', (k.y - 60).toFixed(1));
    txt(mood, k.word || MOODS[k.mood] || '');
    att(mood, 'data-mood', k.mood);
    const c = k.cover;
    show(den, !!c);
    if (!c) { show(coverLine, false); return; }
    let x = clamp(c.x, 44, vw - 44), y = clamp(c.y, 30, vh - 40);
    const dx = x - k.x, dy = y - k.y, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
    // the distance and note sit under the reticle, the mood word above it: keep clear of both
    const low = dy > 0 && Math.abs(ux / (uy || 1e-3)) * 60 < 52, high = dy < 0 && Math.abs(ux / (uy || 1e-3)) * 52 < 62;
    const clear = low ? leave(ux, uy, 52, -48, 102) : high ? leave(ux, uy, 62, -78, 48) : 48;
    const inBox = low ? Math.abs(dx) < 52 && dy < 112 : high && Math.abs(dx) < 62 && dy > -84;
    if (inBox) { x = k.x + ux * (clear + 16); y = k.y + uy * (clear + 16); }
    // on touch, stop the line short of the button cluster
    if (isTouch && x > vw - 262 && y > vh - 236) {
      const back = Math.max(ux > 0 ? (vw - 262 - k.x) / ux : 0, uy > 0 ? (vh - 236 - k.y) / uy : 0);
      if (back > 64) { x = k.x + ux * back; y = k.y + uy * back; }
    }
    const from = Math.max(48, clear), to = Math.hypot(x - k.x, y - k.y) - 16;
    show(coverLine, to > from + 6);
    att(coverLine, 'x1', (k.x + ux * from).toFixed(1)); att(coverLine, 'y1', (k.y + uy * from).toFixed(1));
    att(coverLine, 'x2', (k.x + ux * to).toFixed(1)); att(coverLine, 'y2', (k.y + uy * to).toFixed(1));
    att(den, 'transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
    att(coverDist, 'y', dy < 0 ? -18 : 21);
    txt(coverDist, `${Math.round(c.d)} m to cover`);
  }

  function drawStrike(k) {
    show(strikeG, !!k);
    if (!k) return;
    const span = clamp(Math.min(vw, vh) * 0.2, 74, 180), r0 = Math.max(12, k.reach);
    const x = k.x.toFixed(1), y = k.y.toFixed(1), ax = k.ax.toFixed(1), ay = k.ay.toFixed(1);
    att(prey, 'transform', `translate(${x} ${y})`);
    const w = k.window * span, p = k.perfect * span;
    att(band, 'r', (r0 + w / 2).toFixed(1)); att(band, 'stroke-width', w.toFixed(1)); att(bandEdge, 'r', (r0 + w).toFixed(1));
    att(best, 'r', (r0 + p / 2).toFixed(1)); att(best, 'stroke-width', p.toFixed(1)); att(bestEdge, 'r', (r0 + p).toFixed(1));
    att(reach, 'r', r0.toFixed(1));
    const rr = (r0 + clamp(k.ring, 0, 1) * span).toFixed(1);
    att(ring, 'r', rr); att(ringBack, 'r', rr);
    const inW = k.ring <= k.window, inP = k.ring <= k.perfect, onAim = k.err < 1;
    cls(strikeG, 'in-window', inW); cls(strikeG, 'armed', k.armed); cls(strikeG, 'in-perfect', inP); cls(strikeG, 'on-aim', onAim);
    sty(strikeG, '--fit', `${onAim ? Math.round((0.45 + 0.55 * (1 - clamp(k.err, 0, 1))) * 10) * 10 : 0}%`);
    att(word, 'y', (-(r0 + span) - 14).toFixed(0));
    txt(word, k.done ? '' : !k.armed ? 'Hold' : inW ? 'Let go' : !onAim ? 'Line up' : 'Wait');
    for (const l of [link, linkBack]) { att(l, 'x1', ax); att(l, 'y1', ay); att(l, 'x2', x); att(l, 'y2', y); }
    att(talon, 'transform', `translate(${ax} ${ay}) rotate(${(Math.atan2(k.y - k.ay, k.x - k.ax) * 180 / Math.PI).toFixed(0)})`);
  }

  return {
    el,
    update(st) {
      const f = clamp(st.energy / (st.energyMax || 100), 0, 1), lit = Math.ceil(f * FIBRES - 1e-6);
      if (gauge.lit !== lit) {
        for (let i = 0; i < FIBRES; i++) cls(gauge.fibres[i], 'lit', i < lit);
        gauge.lit = lit;
      }
      const isLow = f < 0.25;
      cls(el, 'is-low', isLow);
      txt(gauge.num, String(Math.ceil(st.energy)));
      att(gaugeBox, 'aria-valuenow', Math.ceil(st.energy)); att(gaugeBox, 'aria-valuemax', Math.round(st.energyMax));
      sty(lowVeil, 'opacity', isLow ? (Math.round((0.45 + (0.25 - f) * 2.2) * 40) / 40).toString() : '0');
      att(gauge.stam, 'stroke-dasharray', `${Math.round(clamp(st.stamina, 0, 1) * 100)} 100`);
      cls(gauge.stam, 'spent', st.stamina < 0.2);
      const hasFlow = st.flow != null;
      show(gauge.flowG, hasFlow);
      if (hasFlow) att(gauge.flow, 'stroke-dasharray', `${Math.round(clamp(st.flow, 0, 1) * 100)} 100`);
      cls(gauge.flow, 'on', st.flowOn);
      show(flowWord, !!FLOW[st.flowOn]);
      if (st.flowOn) txt(flowWord, FLOW[st.flowOn] || '');
      const T = st.task;
      show(task, !!T);
      if (T) {
        if (task._k !== T.text) { task._k = T.text; taskText.textContent = `Today: ${T.text}`; }
        txt(taskCount, `${Math.floor(T.n)}/${T.of}`);
        cls(task, 'done', T.done);
      }
      txt(mode, MODES[st.mode] || '');
      cls(el, 'diving', st.mode === 'dive');
      const ab = Math.round(clamp(st.ability, 0, 1) * 100);
      att(senseArc, 'stroke-dasharray', `${ab} 100`); cls(sense, 'ready', ab >= 100);
      txt(day, String(st.day)); txt(catches, String(st.catches));
      show(streakBox, st.streak > 1); txt(streak, String(st.streak));
      sty(next, 'transform', `scaleX(${(Math.round(clamp(st.toNext, 0, 1) * 100) / 100)})`);
      txt(speed, String(Math.round(st.speed * 3.6))); txt(alt, String(Math.max(0, Math.round(st.alt))));
      txt(points, String(st.points)); cls(skillsBtn, 'has-points', st.points > 0);
      if (prompt._p !== st.prompt) {
        prompt._p = st.prompt;
        prompt.replaceChildren(keyed(st.prompt || ''));
        prompt.classList.toggle('on', !!st.prompt);
      }
      sty(focusVeil, 'opacity', (Math.round(clamp(st.focus, 0, 1) * 25) / 25).toString());
      sty(slowVeil, 'opacity', (Math.round(clamp(st.slow, 0, 1) * 25) / 25).toString());
      cls(el, 'slowed', st.slow > 0.4);
      drawTarget(st.target, !!st.strike);
      drawGround(st.ground);
      drawStalk(st.stalk);
      drawStrike(st.strike);
      for (let i = 0; i < marks.length; i++) { const p = st.perches?.[i], on = !!p?.on; show(marks[i], on); if (!on) continue; att(marks[i], 'transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) scale(${(p.near ? 1.25 : Math.max(0.62, 1 - p.d / 320)).toFixed(2)})`); cls(marks[i], 'near', p.near); txt(marks[i]._t, `${Math.round(p.d)} m`); }
    },
  };
}
