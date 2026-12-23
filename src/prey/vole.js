// Meadow vole (Microtus pennsylvanicus): blunt snout, ears mostly hidden in fur, small black eyes, short legs, short tail.
import { cap, ell, mammalInstance, makeLeg, makeBlend, footStep, makePin, mulberry, V, C, onSurface, gradient, fbm, clamp, lerp, smooth, damp } from './mammal.js';

const SIDES = [['L', 1], ['R', -1]];
const seeds = mulberry(411);
const EYE = [0.0128, 0.0385, 0.0605];

const bones = [
  ['pelvis', null, [0, 0.031, -0.022]], ['spine', 'pelvis', [0, 0.033, 0]], ['chest', 'spine', [0, 0.031, 0.022]], ['neck', 'chest', [0, 0.031, 0.036]],
  ['head', 'neck', [0, 0.032, 0.047]], ['nose', 'head', [0, 0.029, 0.071]], ['wL', 'nose', [0.006, 0.028, 0.069]], ['wR', 'nose', [-0.006, 0.028, 0.069]], ['tail1', 'pelvis', [0, 0.025, -0.044]], ['tail2', 'tail1', [0, 0.015, -0.064]],
];
for (const [n, s] of SIDES) bones.push(
  ['ear' + n, 'head', [0.0118 * s, 0.045, 0.044]],
  ['fu' + n, 'chest', [0.012 * s, 0.027, 0.027]], ['fl' + n, 'fu' + n, [0.0155 * s, 0.015, 0.0215]], ['fp' + n, 'fl' + n, [0.0155 * s, 0.0055, 0.033]],
  ['hu' + n, 'pelvis', [0.015 * s, 0.028, -0.022]], ['hl' + n, 'hu' + n, [0.023 * s, 0.021, -0.002]], ['hp' + n, 'hl' + n, [0.0215 * s, 0.007, -0.022]]);

const prims = (b) => {
  const P = [
    ell([0, 0.032, -0.019], [0.0245, 0.0270, 0.030], b('pelvis'), 0.012), ell([0, 0.0325, 0.004], [0.0245, 0.0265, 0.031], b('spine'), 0.012),
    ell([0, 0.0300, 0.026], [0.0205, 0.0225, 0.025], b('chest'), 0.012), cap([0, 0.031, 0.030], [0, 0.033, 0.047], 0.018, 0.0165, b('neck'), 0.01),
    ell([0, 0.033, 0.052], [0.0172, 0.0168, 0.021], b('head'), 0.009), cap([0, 0.031, 0.058], [0, 0.0285, 0.0765], 0.0128, 0.0062, b('head'), 0.006),
  ];
  for (const [n, s] of SIDES) P.push(
    ell([0.0085 * s, 0.0275, 0.062], [0.0085, 0.0085, 0.011], b('head'), 0.005),
    cap([0.012 * s, 0.028, 0.027], [0.0155 * s, 0.015, 0.022], 0.0092, 0.0052, b('fu' + n), 0.006), cap([0.0155 * s, 0.015, 0.022], [0.0155 * s, 0.0055, 0.033], 0.0048, 0.0031, b('fl' + n), 0.003),
    cap([0.0155 * s, 0.0055, 0.033], [0.0155 * s, 0.0032, 0.0385], 0.0030, 0.0027, b('fp' + n), 0.0022),
    cap([0.0135 * s, 0.027, -0.022], [0.0205 * s, 0.0215, -0.005], 0.0148, 0.0085, b('hu' + n), 0.007), cap([0.022 * s, 0.021, -0.003], [0.0215 * s, 0.0075, -0.022], 0.0072, 0.0040, b('hl' + n), 0.004),
    cap([0.0215 * s, 0.0065, -0.022], [0.022 * s, 0.0034, -0.006], 0.0037, 0.0031, b('hp' + n), 0.0025));
  return P;
};

const chestnut = C('#5a3d28'), back = C('#2c1f16'), flank = C('#6d6054'), belly = C('#a29b90'), skin = C('#86584c'), dusk = C('#3b2723');
function paint(p, n) {
  const g = fbm(p.x * 260 + 3, p.z * 260 + p.y * 120, 3), up = clamp(n.y * 0.5 + 0.5);
  const c = flank.clone().lerp(chestnut, smooth(0.45, 0.72, up)).lerp(back, smooth(0.78, 0.98, up) * 0.75);
  const under = smooth(0.0, 0.55, -n.y + (0.026 - p.y) * 30 + (g - 0.5) * 0.35) * (1 - 0.7 * smooth(0.018, 0.024, Math.abs(p.x))); c.lerp(belly, under);
  const g2 = fbm(p.x * 900 + p.y * 700, p.z * 500 + 9, 3); c.multiplyScalar(0.72 + g * 0.35 + g2 * 0.34);
  let fur = lerp(0.0074, 0.0048, under) * (0.85 + g * 0.3);
  fur *= lerp(1, 0.28, smooth(0.052, 0.074, p.z)); // short on the face
  const eye = Math.hypot(Math.abs(p.x) - EYE[0], p.y - EYE[1], p.z - EYE[2]);
  fur *= smooth(0.0034, 0.0095, eye); if (eye < 0.0052) c.multiplyScalar(0.45);
  const foot = smooth(0.0125, 0.0060, p.y) * smooth(0.012, 0.0135, Math.abs(p.x));
  c.lerp(skin, foot * (0.72 + g2 * 0.5)); fur *= 1 - foot * 0.85;
  c.lerp(dusk, smooth(0.0755, 0.0800, p.z)); fur = Math.min(fur, lerp(0.004, 0.0009, smooth(0.072, 0.079, p.z))) * smooth(0.0815, 0.0795, p.z);
  return { color: c, fur };
}

function details({ body, hard, hair, f, bi, rnd }) {
  const q = V(), n = V();
  for (const [nm, s] of SIDES) {
    // eyes: black beads set into the skin with a thin lid rim
    const e = V(EYE[0] * s, EYE[1], EYE[2]); onSurface(f, V(0, e.y - 0.002, e.z - 0.004), V(e.x, 0.002, 0.004), q); gradient(f, q, n);
    const c = q.clone().addScaledVector(n, -0.0006);
    hard.blob(c, V(0.0034, 0.0034, 0.0034), bi('head'), C('#030202'), null, 18, 14);
    const ring = []; for (let i = 0; i <= 16; i++) { const a = (i / 16) * Math.PI * 2; const t = V(0, 1, 0).cross(n).normalize(), u = n.clone().cross(t); ring.push(c.clone().addScaledVector(t, Math.cos(a) * 0.0033).addScaledVector(u, Math.sin(a) * 0.0031).addScaledVector(n, 0.0007)); }
    body.tube(ring, ring.map(() => 0.00065), 6, bi('head'), () => C('#4a2c20'));
    // ears: small round cups, mostly buried in the coat
    const base = V(0.0118 * s, 0.0455, 0.043), inner = C('#8b5c4c'), outer = C('#6e4c35');
    body.grid(8, 14, (i, j) => {
      const r = i / 8, a = (j / 14) * Math.PI * 2; const R = 0.0090;
      const axis = V(0.55 * s, 0.35, 0.76).normalize(), side = V(0, 1, 0).cross(axis).normalize(), up = axis.clone().cross(side);
      const p = base.clone().addScaledVector(up, 0.0060 + Math.sin(a) * R * r).addScaledVector(side, Math.cos(a) * R * r * 0.95).addScaledVector(axis, 0.0030 * r * r - 0.0012);
      return body.vert(p, axis.clone().addScaledVector(side, -Math.cos(a) * r * 0.6).addScaledVector(up, -Math.sin(a) * r * 0.6).normalize(), r > 0.8 ? outer : inner, bi('ear' + nm), r > 0.75 ? 0.0022 : 0, V(0, 0.3, -0.3));
    });
    body.grid(6, 14, (i, j) => {
      const r = i / 6, a = (j / 14) * Math.PI * 2, R = 0.0090;
      const axis = V(0.55 * s, 0.35, 0.76).normalize(), side = V(0, 1, 0).cross(axis).normalize(), up = axis.clone().cross(side);
      const p = base.clone().addScaledVector(up, 0.0060 + Math.sin(a) * R * r).addScaledVector(side, Math.cos(a) * R * r * 0.95).addScaledVector(axis, 0.0030 * r * r - 0.0022 - (1 - r * r) * 0.002);
      return body.vert(p, axis.clone().negate().add(V(0, 0.9, 0)).normalize(), outer, bi('ear' + nm), 0.0034, V(0, 0, -0.5));
    });
    // toes and claws
    for (const [bone, x, y, z, len, nToe] of [['fp', 0.0155, 0.0030, 0.0378, 0.0062, 4], ['hp', 0.022, 0.0030, -0.0072, 0.0082, 5]]) {
      for (let t = 0; t < nToe; t++) {
        const k = t / (nToe - 1) - 0.5, yaw = k * 1.35;
        const a = V(x * s + k * 0.0034 * s, y, z), m = a.clone().add(V(Math.sin(yaw) * len * 0.55 * s, -0.0006, Math.cos(yaw) * len * 0.55)), tip = m.clone().add(V(Math.sin(yaw) * len * 0.4 * s, -0.0015, Math.cos(yaw) * len * 0.4));
        body.tube([a, m, tip], [0.00105, 0.00078, 0.00052], 7, bi(bone + nm), (t) => skin.clone().multiplyScalar(1.05 - 0.2 * t));
        body.tube([tip, tip.clone().add(V(Math.sin(yaw) * 0.0007 * s, -0.0001, 0.0008)), tip.clone().add(V(Math.sin(yaw) * 0.0011 * s, -0.0007, 0.0012))], [0.00030, 0.00018, 0.00004], 4, bi(bone + nm), () => C('#8d7a6a'));
      }
    }
    // whiskers
    for (let i = 0; i < 17; i++) {
      const row = i % 4; onSurface(f, V(0, 0.029, 0.068), V(s * 0.8, (row - 1.6) * 0.22, 0.25 + rnd() * 0.45), q);
      const len = 0.012 + rnd() * 0.018, d = V(s * (0.75 + rnd() * 0.5), (row - 1.5) * 0.28 + (rnd() - 0.5) * 0.3, 0.35 - rnd() * 0.7).normalize();
      const pts = [0, 0.33, 0.66, 1].map((t) => q.clone().addScaledVector(d, len * t).add(V(0, -len * 0.28 * t * t, -len * 0.3 * t * t)));
      const tone = rnd() > 0.45 ? C('#d8cdbd') : C('#3a2a20');
      hair.tube(pts, [0.00016, 0.00012, 0.00008, 0.000025], 3, bi('w' + nm), () => tone);
    }
    // nostrils
    onSurface(f, V(0.001 * s, 0.0285, 0.07), V(0.32 * s, 0.14, 1), q); q.z -= 0.0004; hard.blob(q, V(0.0007, 0.0005, 0.0005), bi('nose'), C('#0c0605'), null, 8, 6);
  }
  // mouth line
  const lip = [-1, -0.5, 0, 0.5, 1].map((t) => onSurface(f, V(0, 0.028, 0.069), V(t * 0.75, -0.62 + t * t * 0.1, 1 - t * t * 0.4)).clone());
  body.tube(lip, [0.00035, 0.0005, 0.00055, 0.0005, 0.00035], 5, bi('head'), () => C('#3a1c16'));
  // tail: thin, short haired, darker above
  const pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(V(0, lerp(0.027, 0.0065, smooth(0, 1, t)), -0.040 - 0.045 * t)); }
  const half = (from, to, bone) => body.tube(pts.slice(from, to + 1), pts.slice(from, to + 1).map((_, i) => lerp(0.0048, 0.0014, (from + i) / 10)), 10, bone, (t) => C('#57402f').lerp(C('#2e1f16'), lerp(from, to, t) / 10), () => 0.0019);
  half(0, 5, bi('tail1')); half(5, 10, bi('tail2'));
}

const spec = {
  seed: 41, length: 0.17, cell: 0.0017, soft: 0.0028, strand: 0.00095, bones, prims, paint, details, skinRough: 0.9, grain: 0.75, grainCell: 0.00055,
  fur: { tipLift: 1.55, rootDark: 0.42, speckle: 0.75, rough: 0.82 },
};

const TAU = Math.PI * 2;

export function createVole(q) {
  const inst = mammalInstance('vole', spec, q), { rig, s } = inst, B = rig.by, off = V().copy(rig.root.userData.bind).sub(V(0, 0.031 * s, -0.022 * s));
  const legs = [];
  for (const [n, sx] of SIDES) {
    // walk: diagonal pairs. At speed: a bound, fronts together then hinds together
    legs.push({ n, sx, front: true, walk: sx > 0 ? 0 : 0.5, run: sx > 0 ? 0 : 0.07, ik: makeLeg(rig, ['fu' + n, 'fl' + n, 'fp' + n], [0.0155 * sx, 0.0032, 0.040], s, off) });
    legs.push({ n, sx, front: false, walk: sx > 0 ? 0.55 : 0.05, run: sx > 0 ? 0.48 : 0.53, ik: makeLeg(rig, ['hu' + n, 'hl' + n, 'hp' + n], [0.022 * sx, 0.0034, -0.005], s, off) });
  }
  const rest = new Map(rig.bones.map((b) => [b, b.position.clone()]));
  const blend = makeBlend(['run', 'sniff', 'eat', 'freeze', 'air', 'caught'], 10), tgt = {}, foot = {};
  const pin = makePin(inst.group, B.pelvis, B.spine, [0, 0.046, -0.004]);
  // mouth, relative to the head bone at bind
  const mouth = V(0, -0.0068, 0.0215).multiplyScalar(s), at = V();
  const seed = seeds() * 20;
  let phase = seeds(), time = seed, turn = 0, idleT = seeds() * 0.8, ct = 0, wasCaught = false;
  const carryPose = () => { B.pelvis.position.copy(rest.get(B.pelvis)); B.pelvis.rotation.set(0, 0, 0); B.spine.rotation.set(0.35, 0, 0); };
  carryPose(); pin.ref();

  function update(dt, st) {
    time += dt; turn = damp(turn, clamp(st.turn || 0, -6, 6), 8, dt);
    const state = st.state || 'move', alert = st.alert || 0, spd = Math.max(0, st.speed || 0);
    if (state === 'caught') { ct = wasCaught ? ct + dt : 0; wasCaught = true; } else wasCaught = false;
    tgt.caught = state === 'caught' ? 1 : 0; tgt.air = state === 'leap' ? 1 : 0;
    const stopped = !tgt.caught && !tgt.air && (state === 'freeze' || state === 'hide' || spd < 0.05);
    tgt.freeze = stopped ? Math.max(state === 'hide' ? 1 : 0, smooth(0.3, 0.55, alert)) : 0;
    // a calm stop: sniff the air, sit up and nibble, sniff again
    const calm = stopped ? 1 - tgt.freeze : 0; idleT = calm > 0.5 ? idleT + dt : seed % 0.7;
    const eating = smooth(0.0, 0.1, Math.sin((idleT - 0.7) * 1.25));
    tgt.eat = calm * eating * (idleT > 0.7 ? 1 : 0); tgt.sniff = calm - tgt.eat;
    tgt.run = stopped || tgt.caught || tgt.air ? 0 : smooth(0.02, 0.18, spd);
    const w = blend.step(dt, tgt), { run, sniff, eat, freeze: frz, air, caught } = w;

    const bound = smooth(0.9, 1.8, spd), freq = clamp(spd / 0.085, 3.5, 11);
    phase = (phase + dt * (spd > 0.02 ? freq : 0)) % 1;
    const stretch = bound * run, gallop = Math.sin(phase * TAU), step = Math.sin(phase * TAU * 2);
    const tw = Math.sin(time * 34) * (0.5 + 0.5 * Math.sin(time * 2.9 + seed)), chew = Math.sin(time * 27), cast = Math.sin(time * 2.1 + seed);
    const fight = caught * Math.exp(-ct / 2.0) * (0.35 + 0.65 * smooth(-0.3, 0.5, Math.sin(ct * 4.1 + 1.2))), limp = caught * smooth(1.0, 4.0, ct), sway = Math.sin(time * 2.6), sway2 = Math.sin(time * 1.9 + 1.1);

    const P = B.pelvis, rp = rest.get(P);
    P.position.set(rp.x, rp.y + s * (run * ((0.0012 * step) * (1 - bound) + bound * (0.0035 * Math.max(0, gallop) - 0.0015)) - frz * 0.0085 - eat * 0.0035 + air * 0.004 + Math.sin(time * 9) * 0.0002 * (sniff + eat)), rp.z);
    P.rotation.set(
      run * (0.03 * step * (1 - bound) - 0.13 * bound * Math.cos(phase * TAU)) - eat * 1.02 - sniff * 0.04 + frz * 0.02 - air * 0.22 + 0.34 * Math.sin(time * 14) * fight,
      turn * 0.05 * run + 0.42 * Math.sin(time * 9.3) * fight,
      clamp(-turn * 0.06, -0.3, 0.3) * run + 0.55 * Math.sin(time * 11.7) * fight);
    // the back ripples from hips to shoulders
    B.spine.rotation.set(run * ((1 - bound) * 0.09 * Math.sin(phase * TAU * 2 - 1.0) + bound * 0.24 * Math.cos(phase * TAU - 0.9)) + frz * 0.10 + eat * 0.30 + caught * 0.35 + 0.3 * Math.sin(time * 18) * fight + limp * 0.06 * sway,
      turn * 0.08 + run * 0.09 * gallop * (1 - bound) + 0.35 * Math.sin(time * 15) * fight, 0);
    B.chest.rotation.set(run * ((1 - bound) * -0.09 * Math.sin(phase * TAU * 2 - 2.0) - bound * 0.14 * Math.cos(phase * TAU - 1.8)) + frz * 0.08 + eat * 0.22 + limp * 0.1, turn * 0.07 - run * 0.08 * gallop * (1 - bound), 0);
    const look = sniff * (0.5 + 0.5 * cast);
    B.neck.position.copy(rest.get(B.neck)); B.neck.position.z -= eat * 0.0035 * s; B.neck.position.y -= eat * 0.001 * s;
    B.neck.rotation.set(eat * 0.18 - look * 0.28 + sniff * 0.12 - stretch * 0.05 + frz * 0.12 - air * 0.1 + limp * 0.3, turn * 0.09 + sniff * 0.45 * Math.sin(time * 1.3 + seed) + limp * 0.15 * sway2, 0);
    B.head.rotation.set(-look * 0.22 + sniff * (0.12 + 0.05 * Math.sin(time * 16)) + eat * (0.66 + 0.035 * chew) - run * 0.05 * step + frz * 0.02 - 0.35 * Math.abs(Math.sin(time * 12)) * fight + limp * 0.4,
      sniff * 0.25 * Math.sin(time * 2.4) + 0.45 * Math.sin(time * 10) * fight + limp * 0.12 * sway, sniff * 0.1 * Math.sin(time * 1.1) + eat * 0.04 * Math.sin(time * 5));
    const twitch = sniff + 0.25 * eat;
    B.nose.rotation.set(tw * 0.16 * twitch + eat * chew * 0.05, 0, 0); B.nose.position.copy(rest.get(B.nose)).y += s * (tw * 0.0006 * twitch + eat * chew * 0.0004);
    for (const [n, sx] of SIDES) {
      B['ear' + n].rotation.set(-stretch * 0.5 - frz * 0.6 - caught * 0.45 + sniff * 0.14 * Math.sin(time * 3 + sx), sx * (sniff * 0.28 * Math.sin(time * 1.9 + sx * 2)), 0);
      B['w' + n].rotation.set(tw * 0.1 * twitch, sx * (tw * 0.3 * twitch - run * 0.22 - frz * 0.3 + eat * 0.12 * chew), 0);
    }
    B.tail1.rotation.set(run * 0.1 * step + air * 0.15 - frz * 0.12 + eat * 1.0 + 0.6 * Math.sin(time * 16) * fight - limp * 0.45, -turn * 0.15 + run * 0.18 * Math.sin(phase * TAU - 2) + sniff * 0.1 * Math.sin(time * 1.3) + 0.8 * Math.sin(time * 13) * fight + limp * 0.18 * sway, 0);
    B.tail2.rotation.set(eat * 0.1 + 0.6 * Math.sin(time * 16 - 1) * fight - limp * 0.25, -turn * 0.12 + run * 0.2 * Math.sin(phase * TAU - 3) + 0.7 * Math.sin(time * 13 - 1.2) * fight + limp * 0.2 * sway2, 0);
    if (caught > 0.001) pin.hold(caught);

    // the elbows move up to let the paws reach the mouth
    for (const [n] of SIDES) { const u = B['fu' + n], r = rest.get(u); u.position.set(r.x, r.y - eat * 0.0025 * s, r.z + eat * 0.0055 * s); }
    inst.group.updateMatrixWorld(true);
    inst.group.worldToLocal(B.head.localToWorld(at.copy(mouth)));
    for (const L of legs) {
      const h = L.ik.home, f = L.front;
      let x = h.x, y = h.y, z = h.z, fp = 0, splay = 0;
      const p0 = L.walk + (L.run - L.walk) * bound;
      const duty = Math.min(f ? 0.52 : 0.55, (0.030 * freq) / Math.max(spd, 1e-3));
      footStep(foot, phase - p0, duty, spd > 0.02 ? (spd * duty) / (2 * freq) : 0);
      z += foot.z * (1 - caught - air - eat);
      if (run > 0.001 && foot.v >= 0) {
        const arc = Math.sin(Math.PI * foot.v); y += run * s * arc * (0.006 + 0.004 * bound); fp += run * arc * (f ? 0.9 : 0.8);
        if (stretch > 0.01) z += stretch * s * arc * (f ? 0.006 * foot.v : -0.010 * (1 - foot.v));
      }
      x *= 1 + frz * 0.06; z += frz * s * (f ? -0.001 : 0.004);
      if (!f) { z += eat * s * 0.006; x *= 1 + eat * 0.05; }
      if (eat > 0.01 && f) {
        const rub = Math.sin(time * 13.5 + L.sx) * 0.0007 * s;
        x += (L.sx * 0.0036 * s - x) * eat; y += (at.y - 0.0016 * s + rub - y) * eat; z += (at.z - 0.0012 * s - z) * eat; fp += -1.0 * eat; splay = -L.sx * 0.55 * eat;
      }
      if (air > 0.01) { z += air * s * (f ? 0.014 : -0.018); y += air * s * (f ? 0.008 : 0.004); fp += air * (f ? -0.5 : 1.3); }
      if (caught > 0.01) {
        const k = time * 26 + L.walk * 12 + (f ? 2 : 0), d = sway * 0.0016 + sway2 * 0.001 * L.sx;
        z += s * (fight * (f ? 0.009 : 0.015) * Math.sin(k) + caught * (f ? 0.003 : -0.011) + limp * d);
        y += s * (fight * 0.007 * Math.cos(k) + caught * (f ? 0.006 : 0.002) - limp * (f ? 0.008 : 0.006));
        x *= 1 + fight * 0.3; fp += fight * 0.8 * Math.sin(k + 1) + limp * (f ? 0.4 : 1.1);
      }
      L.ik.solve(x, y, z, fp, splay + L.sx * (frz * 0.08 + fight * 0.35 + caught * 0.05));
    }
  }
  update(0, { speed: 0, state: 'move' });
  return { group: inst.group, kind: 'vole', length: spec.length, update, lod: inst.lod, dispose: inst.dispose };
}
