// Skill tree drawn as a spread wing. Five flight feathers are the five branches; the four nodes
// of a branch sit along its shaft. Geometry is computed in CSS px from the space available.
import { BRANCHES, SPECIES, canBuy } from '../core/skills.js';
import { h, s, clamp, reducedMotion } from './dom.js';

// parametric angle of each feather tip on the wing's ellipse, for wide and tall spaces
const PHI_WIDE = [83, 64.5, 46, 27.5, 9], PHI_TALL = [82, 63, 43.5, 24, 6];
const AT = [0.43, 0.585, 0.74, 0.895];    // node positions along the shaft
const ROMAN = ['I', 'II', 'III', 'IV'];
const WORDS = { owned: 'Learned', ok: 'Ready to learn', poor: 'Not enough points', locked: 'Locked' };

function feather(x0, L, wu, wl) {
  const f = L - x0, n = (v) => v.toFixed(1), p = (t) => n(x0 + f * t);
  return `M${n(x0)} 0 C${p(0.08)} ${n(-wu * 0.8)} ${p(0.4)} ${n(-wu * 1.08)} ${p(0.72)} ${n(-wu * 0.92)}`
    + ` C${p(0.9)} ${n(-wu * 0.78)} ${p(1.0)} ${n(-wu * 0.42)} ${n(L)} 1`
    + ` C${p(0.985)} ${n(wl * 0.55)} ${p(0.9)} ${n(wl * 0.9)} ${p(0.75)} ${n(wl)}`
    + ` L${p(0.69)} ${n(wl * 0.66)} L${p(0.67)} ${n(wl * 1.02)}`          // a split between barbs
    + ` C${p(0.45)} ${n(wl * 1.1)} ${p(0.12)} ${n(wl * 0.72)} ${n(x0)} 0 Z`;
}
function barbs(x0, L, wu, wl, step) {
  let d = '';
  for (let x = x0 + step; x < L; x += step) {
    d += `M${x.toFixed(1)} -0.5 q${(wu * 0.55).toFixed(1)} ${(-wu * 0.35).toFixed(1)} ${(wu * 1.25).toFixed(1)} ${(-wu * 1.2).toFixed(1)}`;
    d += `M${x.toFixed(1)} 0.5 q${(wl * 0.55).toFixed(1)} ${(wl * 0.35).toFixed(1)} ${(wl * 1.2).toFixed(1)} ${(wl * 1.2).toFixed(1)}`;
  }
  return d;
}

export function createWing(cb) {
  let save = null, bird = 'eagle', picked = null, geo = null, hoverT = 0, open = false, raf = 0;
  const seen = new Set();   // owned nodes already drawn, to animate only new ones

  const title = h('h2', {}, 'Skills'), sub = h('p', { class: 'sub' });
  const points = h('b'), pointsWord = h('span');
  const close = h('button', { class: 'btn small', type: 'button', onclick: () => done() }, 'Close');
  const head = h('header', {}, h('div', {}, title, sub), h('div', { class: 'points' }, points, pointsWord), close);
  const stage = h('div', { class: 'wing-stage' });

  const kicker = h('p', { class: 'kicker' }), name = h('h3'), desc = h('p', { class: 'desc' }), why = h('p', { class: 'why' });
  const learn = h('button', { class: 'btn primary', type: 'button', onclick: () => doLearn() });
  const detail = h('aside', { class: 'detail', 'aria-live': 'polite' }, kicker, name, desc, why, learn);

  const el = h('section', { class: 'screen skills', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Skills', hidden: true }, head, h('div', { class: 'body' }, stage, detail));

  const nodeInfo = (id) => {
    for (let b = 0; b < BRANCHES.length; b++) {
      const i = BRANCHES[b].nodes.findIndex((n) => n.id === id);
      if (i >= 0) return { b, i, branch: BRANCHES[b], node: BRANCHES[b].nodes[i] };
    }
    return null;
  };
  const owned = (b) => { let k = 0; while (k < 4 && save.owned.includes(BRANCHES[b].nodes[k].id)) k++; return k; };
  const fillTo = (g, k) => (k === 0 ? g.x0 : k >= 4 ? g.L + 12 : (g.L * AT[k - 1] + g.L * AT[k]) / 2);

  function build() {
    if (!save) return;
    const W = Math.round(stage.clientWidth), H = Math.round(stage.clientHeight);
    if (W < 60 || H < 60) return;
    cancelAnimationFrame(raf);
    const small = Math.min(W, H);
    const R = clamp(small * 0.03, 12, 19);
    const wl = clamp(small * 0.072, 19, 50), wu = wl * 0.66;
    const sx = clamp(W * 0.055, 30, 80), sy = H - clamp(wl * 1.3, 30, 70);
    const a = W - sx - clamp(W * 0.085, 34, 100), b = sy - clamp(H * 0.075, 30, 56);
    const uid = 'w' + bird;
    const PHI = b > a ? PHI_TALL : PHI_WIDE;

    const at = (phi) => { const r = phi * Math.PI / 180, x = a * Math.cos(r), y = b * Math.sin(r); return { L: Math.hypot(x, y), th: -Math.atan2(y, x) }; };
    const place = (phi, th) => `translate(${sx} ${sy}) rotate(${(th * 180 / Math.PI).toFixed(2)})`;
    const defs = s('defs'), back = s('g', { class: 'back' }), flight = s('g'), cov = s('g', { class: 'coverts' }), nodes = s('g'), labels = s('g'), fx = s('g', { class: 'fx' });

    // secondaries between the branch feathers
    for (const phi of [92, 73.75, 55.25, 36.75, 18.25, 0]) {
      const { L, th } = at(phi), Ls = L * (phi > 90 || phi < 1 ? 0.56 : 0.74);
      back.append(s('g', { transform: place(phi, th) },
        s('path', { class: 'vane', d: feather(Ls * 0.18, Ls, wu * 0.8, wl * 0.8) }),
        s('path', { class: 'hair', d: `M${Ls * 0.18} 0 L${Ls * 0.96} 0` })));
    }

    geo = PHI.map((phi, bi) => {
      const { L, th } = at(phi), x0 = L * 0.19, d = feather(x0, L, wu, wl), bd = barbs(x0, L, wu, wl, clamp(small * 0.012, 5, 9));
      const g = { L, th, x0, cur: 0, half: wl * 1.25 };
      defs.append(
        s('clipPath', { id: `${uid}-f${bi}` }, s('path', { d })),
        s('clipPath', { id: `${uid}-r${bi}` }, (g.clip = s('path'))),
        s('linearGradient', { id: `${uid}-g${bi}`, gradientUnits: 'userSpaceOnUse', x1: x0, y1: -wl, x2: L, y2: wl * 1.6 },
          ...[[0, 'var(--a2)'], [0.3, 'var(--a2)'], [0.55, 'var(--a1)'], [0.68, 'var(--sheen)'], [0.8, 'var(--a1)'], [1, 'var(--a2)']]
            .map(([o, c]) => s('stop', { offset: o, style: `stop-color:${c}` }))));
      const colour = s('g', { 'clip-path': `url(#${uid}-r${bi})` },
        s('path', { d, fill: `url(#${uid}-g${bi})`, opacity: 0.92 }),
        s('path', { class: 'lit-barbs', d: bd }),
        s('path', { class: 'shade', d: feather(x0, L, 1, wl * 0.96) }));
      if (!reducedMotion()) {
        const glint = s('rect', { class: 'glint', x: -80, y: -wl * 2, width: 34, height: wl * 4 },
          s('animate', { attributeName: 'x', values: `${x0 - 90};${L + 60};${L + 60}`, keyTimes: '0;0.45;1', dur: '6s', begin: `${bi * 0.35}s`, repeatCount: 'indefinite' }));
        colour.append(glint);
      }
      flight.append(s('g', { class: 'flight', transform: place(phi, th) },
        s('path', { class: 'vane', d }),
        s('g', { 'clip-path': `url(#${uid}-f${bi})` }, s('path', { class: 'barbs', d: bd }), colour),
        s('path', { class: 'edge', d }),
        s('path', { class: 'shaft', d: `M${x0 * 0.5} -1.8 L${L * 0.985} 0 L${x0 * 0.5} 1.8 Z` })));

      // branch label past the tip
      const lx = clamp(sx + Math.cos(th) * (L + 6), 34, W - 44);
      const ly = clamp(sy + Math.sin(th) * (L + 6) - (phi > 50 ? 10 : wu * 0.95 + 8), 13, H - 8);
      labels.append(s('text', { class: 'branch', x: lx, y: ly }, BRANCHES[bi].name));

      g.nodes = BRANCHES[bi].nodes.map((n, i) => {
        const x = sx + Math.cos(th) * L * AT[i], y = sy + Math.sin(th) * L * AT[i];
        const cost = s('text', { class: 'cost', y: R * 0.36, 'font-size': R * 1.05 }, String(n.cost));
        const ne = s('g', {
          class: 'node', tabindex: 0, role: 'button', 'data-id': n.id, transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})`,
          onpointerenter: (e) => { if (e.pointerType !== 'mouse') return; clearTimeout(hoverT); hoverT = setTimeout(() => pick(n.id), 110); },
          onpointerleave: () => clearTimeout(hoverT),
          onclick: () => { clearTimeout(hoverT); pick(n.id); },
          onfocus: () => pick(n.id),
          onkeydown: (e) => key(e, bi, i),
        },
        s('circle', { class: 'hit', r: Math.max(21, R + 6) }),
        s('g', { class: 'pop' },
          s('circle', { class: 'halo', r: R + 5 }), s('circle', { class: 'disc', r: R }), s('circle', { class: 'inner', r: R - 4 }),
          s('circle', { class: 'pupil', r: R * 0.36 }), s('circle', { class: 'catchlight', cx: -R * 0.13, cy: -R * 0.15, r: R * 0.11 }), cost),
        s('circle', { class: 'sel', r: R + 9 }));
        nodes.append(ne);
        return { el: ne, x, y, r: L * AT[i] };
      });
      return g;
    });

    // covert rows over the quills, longest first
    for (const [frac, count, wk] of [[0.31, 11, 0.55], [0.22, 9, 0.5], [0.13, 6, 0.45]]) {
      for (let j = 0; j < count; j++) {
        const phi = 92 - (j / (count - 1)) * 92, { L, th } = at(phi), Lc = L * frac;
        cov.append(s('g', { transform: place(phi, th) },
          s('path', { class: 'vane', d: feather(Lc * 0.1, Lc, wu * wk, wl * wk) }),
          s('path', { class: 'hair', d: `M${Lc * 0.15} 0 L${Lc * 0.9} 0` + barbs(Lc * 0.45, Lc * 0.9, wu * wk * 0.45, wl * wk * 0.45, 6) })));
      }
    }
    // leading edge of the wing, from the shoulder up the first feather
    const top = at(91), ex = sx + Math.cos(top.th) * top.L * 0.55 - wu, ey = sy + Math.sin(top.th) * top.L * 0.55;
    cov.append(s('path', { class: 'bone', d: `M${sx - 14} ${sy + 4} C${sx - 26} ${sy - b * 0.16} ${sx - 8} ${sy - b * 0.34} ${ex} ${ey}` }),
      s('path', { class: 'bone thin', d: `M${sx - 20} ${sy + 4} C${sx - 34} ${sy - b * 0.17} ${sx - 14} ${sy - b * 0.36} ${ex - 3} ${ey - 8}` }));

    const med = clamp(small * 0.065, 24, 40);
    const medNum = s('text', { class: 'med-num', y: med * 0.3, 'font-size': med * 0.95 });
    const medal = s('g', { class: 'medal', transform: `translate(${sx + med * 0.3} ${sy - med * 0.15})` },
      s('circle', { class: 'disc', r: med }), s('circle', { class: 'ring', r: med - 4 }), medNum);

    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H }, defs, back, flight, cov, medal, labels, nodes, fx);
    stage.replaceChildren(svg);
    geo.svg = svg; geo.fx = fx; geo.R = R; geo.medNum = medNum;
    geo.forEach((g, bi) => setFill(g, fillTo(g, owned(bi))));
    paint();
  }

  // the fill's leading edge runs along the barbs, so it is a chevron and not a straight cut
  function setFill(g, v) {
    g.cur = v;
    const e = g.half, x = v.toFixed(1), f = (v > g.x0 ? v + e * 0.95 : v).toFixed(1);
    g.clip.setAttribute('d', `M0 ${-e} L${f} ${-e} L${x} 0 L${f} ${e} L0 ${e} Z`);
  }

  function paint() {
    geo.forEach((g, bi) => g.nodes.forEach((n, i) => {
      const nd = BRANCHES[bi].nodes[i], st = canBuy(save, nd.id);
      for (const k of ['owned', 'ok', 'poor', 'locked']) n.el.classList.toggle(k, k === st);
      n.el.classList.toggle('picked', nd.id === picked);
      n.el.setAttribute('aria-label', `${BRANCHES[bi].name} ${ROMAN[i]}, ${nd.name}. ${nd.desc} Cost ${nd.cost}. ${WORDS[st]}.`);
    }));
    geo.medNum.textContent = save.points;
    points.textContent = save.points;
    pointsWord.textContent = save.points === 1 ? 'point to spend' : 'points to spend';
    info();
  }

  function info() {
    const x = nodeInfo(picked); if (!x) return;
    const st = canBuy(save, picked), { node, branch, i } = x;
    kicker.textContent = `${branch.name} ${ROMAN[i]}`;
    name.textContent = node.name;
    desc.textContent = node.desc;
    why.textContent = st === 'owned' ? 'Learned.'
      : st === 'locked' ? `Learn ${branch.nodes[i - 1].name} first. Costs ${node.cost}.`
        : st === 'poor' ? `Costs ${node.cost}. You have ${save.points}.`
          : `Costs ${node.cost} ${node.cost === 1 ? 'point' : 'points'}.`;
    learn.textContent = st === 'owned' ? 'Learned' : 'Learn';
    learn.disabled = st !== 'ok';
    detail.dataset.state = st;
  }

  function pick(id) { if (picked === id) return; picked = id; paint(); }

  function key(e, bi, i) {
    const to = { ArrowUp: [bi, i + 1], ArrowDown: [bi, i - 1], ArrowLeft: [bi - 1, i], ArrowRight: [bi + 1, i] }[e.key];
    if (to) { e.preventDefault(); e.stopPropagation(); geo[clamp(to[0], 0, 4)].nodes[clamp(to[1], 0, 3)].el.focus(); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); pick(BRANCHES[bi].nodes[i].id); if (!learn.disabled) learn.focus(); }
  }

  function doLearn() {
    if (canBuy(save, picked) !== 'ok') return;
    const id = picked;
    cb.onBuy?.(id);
    if (save.owned.includes(id)) refresh(save);
  }

  function animate(bi, i) {
    const g = geo[bi], n = g.nodes[i], from = g.cur, to = fillTo(g, owned(bi));
    if (reducedMotion()) { setFill(g, to); return; }
    const t0 = performance.now();
    cancelAnimationFrame(raf);
    geo.forEach((o, k) => { if (k !== bi) setFill(o, fillTo(o, owned(k))); });
    const step = (t) => {
      const k = clamp((t - t0) / 850, 0, 1);
      setFill(g, from + (to - from) * (1 - (1 - k) ** 3));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    n.el.classList.remove('bloom'); void n.el.getBoundingClientRect(); n.el.classList.add('bloom');
    const burst = s('g', { class: 'burst', transform: `translate(${n.x} ${n.y})` }, s('circle', { class: 'wave', r: geo.R }), s('circle', { class: 'wave late', r: geo.R }));
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * 360;
      burst.append(s('g', { transform: `rotate(${a})` }, s('path', { class: 'spark', d: `M${geo.R} 0 q6 -3 ${k % 2 ? 14 : 22} 0` })));
    }
    geo.fx.append(burst);
    setTimeout(() => burst.remove(), 1200);
  }

  function refresh(next) {
    save = next.owned ? next : next[bird];
    if (!open || !geo) return;
    const fresh = save.owned.filter((id) => !seen.has(id));
    save.owned.forEach((id) => seen.add(id));
    paint();
    if (fresh.length) { const x = nodeInfo(fresh[fresh.length - 1]); if (x) animate(x.b, x.i); }
    else geo.forEach((g, bi) => setFill(g, fillTo(g, owned(bi))));
  }

  function done() { api.hide(); cb.onSkills?.(false); }

  new ResizeObserver(() => { if (open) build(); }).observe(stage);

  const api = {
    el,
    get open() { return open; },
    show(sv, id) {
      bird = id; save = sv.owned ? sv : sv[id]; open = true;
      el.dataset.bird = id; el.hidden = false; el.parentNode?.classList.add('in-skills');
      sub.textContent = `${SPECIES[id].name}. Catches earn points.`;
      seen.clear(); save.owned.forEach((x) => seen.add(x));
      const all = BRANCHES.flatMap((b) => b.nodes);
      picked = (all.find((n) => canBuy(save, n.id) === 'ok') || all.find((n) => canBuy(save, n.id) === 'poor') || all[0]).id;
      build();
      requestAnimationFrame(() => close.focus({ preventScroll: true }));
    },
    refresh,
    hide() { open = false; el.hidden = true; el.parentNode?.classList.remove('in-skills'); clearTimeout(hoverT); cancelAnimationFrame(raf); stage.replaceChildren(); geo = null; },
    close: done,
  };
  return api;
}
