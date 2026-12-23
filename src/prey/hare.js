// Juvenile snowshoe hare (Lepus americanus) in winter coat: white with black ear tips, very large furred hind feet, dark eyes with a pale ring.
import { cap, ell, mammalInstance, makeLeg, makeBlend, footStep, makePin, mulberry, V, C, onSurface, gradient, fbm, clamp, lerp, smooth, damp } from './mammal.js';

const SIDES = [['L', 1], ['R', -1]];
const seeds = mulberry(571);
const EYE = [0.0272, 0.134, 0.108];

const bones = [
  ['pelvis', null, [0, 0.078, -0.075]], ['spine', 'pelvis', [0, 0.086, -0.030]], ['chest', 'spine', [0, 0.085, 0.020]], ['neck', 'chest', [0, 0.094, 0.052]],
  ['head', 'neck', [0, 0.120, 0.084]], ['nose', 'head', [0, 0.116, 0.130]], ['wL', 'nose', [0.008, 0.112, 0.132]], ['wR', 'nose', [-0.008, 0.112, 0.132]], ['tail1', 'pelvis', [0, 0.090, -0.128]],
];
for (const [n, s] of SIDES) bones.push(
  ['ear' + n, 'head', [0.013 * s, 0.150, 0.090]], ['eart' + n, 'ear' + n, [0.019 * s, 0.177, 0.0785]],
  ['fu' + n, 'chest', [0.021 * s, 0.072, 0.044]], ['fl' + n, 'fu' + n, [0.024 * s, 0.043, 0.030]], ['fp' + n, 'fl' + n, [0.022 * s, 0.014, 0.054]],
  ['hu' + n, 'pelvis', [0.031 * s, 0.077, -0.078]], ['hl' + n, 'hu' + n, [0.046 * s, 0.056, -0.028]], ['hp' + n, 'hl' + n, [0.043 * s, 0.020, -0.092]]);

const prims = (b) => {
  const P = [
    ell([0, 0.084, -0.077], [0.045, 0.054, 0.056], b('pelvis'), 0.028), ell([0, 0.087, -0.030], [0.037, 0.046, 0.058], b('spine'), 0.030),
    ell([0, 0.083, 0.022], [0.031, 0.041, 0.047], b('chest'), 0.026), cap([0, 0.090, 0.046], [0, 0.119, 0.082], 0.025, 0.021, b('neck'), 0.020),
    // skull with a flat brow and a deep, blunt muzzle
    ell([0, 0.1305, 0.096], [0.0245, 0.0270, 0.034], b('head'), 0.014), cap([0, 0.128, 0.110], [0, 0.116, 0.139], 0.0178, 0.0105, b('head'), 0.009),
    ell([0, 0.097, -0.134], [0.017, 0.019, 0.016], b('tail1'), 0.008),
  ];
  for (const [n, s] of SIDES) P.push(
    // cheeks, whisker pads and the ridge over the eye
    ell([0.0140 * s, 0.1145, 0.105], [0.0125, 0.0135, 0.019], b('head'), 0.008), ell([0.0063 * s, 0.1115, 0.134], [0.0078, 0.0072, 0.0085], b('head'), 0.0035),
    ell([0.0175 * s, 0.143, 0.104], [0.0085, 0.0055, 0.014], b('head'), 0.006),
    cap([0.020 * s, 0.073, 0.040], [0.024 * s, 0.044, 0.031], 0.0170, 0.0092, b('fu' + n), 0.012), cap([0.024 * s, 0.043, 0.030], [0.022 * s, 0.014, 0.054], 0.0088, 0.0064, b('fl' + n), 0.005),
    cap([0.022 * s, 0.012, 0.054], [0.022 * s, 0.0080, 0.069], 0.0078, 0.0068, b('fp' + n), 0.004),
    // haunches, shank and the long flat hind foot of a snowshoe hare
    ell([0.030 * s, 0.074, -0.074], [0.022, 0.035, 0.036], b('hu' + n), 0.012),
    cap([0.030 * s, 0.076, -0.080], [0.044 * s, 0.058, -0.032], 0.030, 0.0145, b('hu' + n), 0.013), cap([0.046 * s, 0.056, -0.028], [0.043 * s, 0.021, -0.092], 0.0136, 0.0082, b('hl' + n), 0.007),
    cap([0.043 * s, 0.017, -0.092], [0.046 * s, 0.0090, -0.046], 0.0098, 0.0100, b('hp' + n), 0.006), cap([0.046 * s, 0.0090, -0.046], [0.049 * s, 0.0078, 0.012], 0.0112, 0.0096, b('hp' + n), 0.006));
  return P;
};

const white = C('#e6e2da'), cream = C('#bfae95'), tan = C('#9a7f64'), shade = C('#d2d7e0'), black = C('#141010'), rose = C('#a9746a'), umber = C('#6e5644'), slate = C('#8b857e');
function paint(p, n) {
  const g = fbm(p.x * 130 + 3, p.z * 130 + p.y * 70, 3), ax = Math.abs(p.x);
  const c = white.clone().lerp(shade, smooth(0.2, -0.8, n.y));
  // juvenile: traces of the brown summer coat on the muzzle bridge, forehead and feet
  c.lerp(cream, smooth(0.45, 0.75, fbm(p.x * 55, p.z * 55 + p.y * 45, 4)) * 0.55);
  c.lerp(tan, smooth(0.11, 0.135, p.z) * smooth(0.115, 0.135, p.y) * 0.75);
  // summer hairs still in the saddle, on the crown and down the nose: soft patches, then fine flecks
  const back = smooth(-0.15, 0.75, n.y) * smooth(-0.155, -0.12, p.z), m = fbm(p.x * 75 + 9, p.z * 58 + p.y * 40, 4), m2 = fbm(p.x * 260 + 1, p.z * 230 + p.y * 190, 3);
  c.lerp(umber, back * smooth(0.40, 0.66, m) * 0.62); c.lerp(slate, smooth(-0.2, 0.6, n.y) * smooth(0.50, 0.68, fbm(p.x * 48 + 31, p.z * 40, 3)) * 0.5); c.lerp(umber, back * smooth(0.56, 0.70, m2) * 0.55);
  c.multiplyScalar(0.88 + g * 0.24);
  let fur = 0.0105 * (0.8 + g * 0.4);
  fur *= lerp(1, 0.28, smooth(0.092, 0.132, p.z));
  if (p.y < 0.022) fur = Math.min(fur, lerp(0.0038, 0.0075, smooth(0.0, 0.022, p.y)));
  const eye = Math.hypot(ax - EYE[0], p.y - EYE[1], p.z - EYE[2]);
  c.lerp(cream, smooth(0.0135, 0.0098, eye)); c.lerp(white, smooth(0.0118, 0.0092, eye)); if (eye < 0.0083) c.copy(C('#4a3830'));
  fur *= smooth(0.0068, 0.017, eye);
  if (p.z > 0.138 && p.y < 0.122) c.lerp(rose, smooth(0.138, 0.147, p.z) * 0.6);
  fur *= lerp(1, 1.5, smooth(0.015, 0.004, Math.hypot(ax, p.y - 0.097, p.z + 0.14) - 0.015));
  return { color: c, fur };
}

/** ear: a thin long scoop with a furred rim. front is the hollow skin side, the back is pale brown with a black tip. u carries how much light passes. */
function ear(body, bi, nm, s) {
  const base = V(0.0115 * s, 0.150, 0.090), tip = V(0.0285 * s, 0.214, 0.0580), axis = tip.clone().sub(base);
  const L = axis.length(); axis.normalize();
  const face = V(0.66 * s, 0.1, 0.74).addScaledVector(axis, -V(0.66 * s, 0.1, 0.74).dot(axis)).normalize(), side = axis.clone().cross(face).normalize();
  const root = bi('ear' + nm), end = bi('eart' + nm);
  const vein = C('#8a4f48');
  for (const front of [true, false]) {
    body.grid(30, 18, (i, j) => {
      const t = i / 30, v = (j / 18) * 2 - 1, w = 0.0150 * Math.pow(Math.sin(Math.PI * clamp(0.13 + t * 0.85)), 0.8) * (1 - 0.2 * t) + 0.0004;
      const cup = v * v * 0.0085 * (1 - t * 0.55), thick = (1 - v * v) * 0.0012 * (1 - t * 0.6) + 0.0002;
      const p = base.clone().addScaledVector(axis, t * L - 0.006 * (1 - t)).addScaledVector(side, v * w * (t < 0.12 ? 0.7 : 1)).addScaledVector(face, cup - 0.0035 + (front ? 0 : -thick));
      p.z -= t * t * 0.007;
      const nn = face.clone().multiplyScalar(front ? 1 : -1).addScaledVector(side, v * (front ? -0.7 : 0.7)).normalize();
      const k = smooth(0.80, 0.90, t + v * v * 0.06), rim = Math.abs(v) > 0.74;
      const g = fbm(t * 26 + (front ? 3 : 11), v * 7 + s * 5, 3), branch = smooth(0.82, 0.98, Math.cos((v * 3.2 + Math.sin(t * 9 + v * 4) * 0.5) * Math.PI)) * smooth(0.06, 0.2, t) * smooth(0.85, 0.55, t);
      const c = front ? (rim ? cream.clone().lerp(white, g) : white.clone().lerp(rose, smooth(0.95, 0.35, Math.abs(v)) * smooth(0.04, 0.25, t) * 0.92).lerp(vein, branch * 0.45)) : cream.clone().lerp(white, smooth(0.2, 0.9, Math.abs(v))).lerp(umber, smooth(0.42, 0.72, g) * 0.6 * (1 - v * v));
      c.lerp(black, k);
      const fur = front ? (rim ? 0.0030 : 0.0007) : (rim ? 0.0030 : 0.0017);
      const blend = smooth(0.35, 0.65, t), baseW = smooth(0.16, 0.0, t), thin = (1 - k) * (rim ? 0.35 : 1) * smooth(0.02, 0.2, t) * (front ? 1 : 0.8);
      return body.vert(p, nn, c, [[root, (1 - blend) * (1 - baseW)], [end, blend], [bi('head'), baseW]], fur, V().copy(axis).multiplyScalar(0.85), thin);
    });
  }
}

function details({ body, hard, hair, f, bi, rnd }) {
  const q = V(), n = V();
  for (const [nm, s] of SIDES) {
    const e = V(EYE[0] * s, EYE[1], EYE[2]); onSurface(f, V(0, e.y - 0.004, e.z - 0.008), V(e.x, 0.004, 0.008), q); gradient(f, q, n);
    n.set(s * 0.93, 0.08, 0.36).normalize();
    const c = q.clone().addScaledVector(n, -0.0030);
    const t = V(0, 1, 0).cross(n).normalize(), u = n.clone().cross(t);
    hard.blob(c, V(0.0068, 0.0064, 0.0068), bi('head'), (d) => (d.x * n.x + d.y * n.y + d.z * n.z > 0.86 ? C('#030202') : C('#1c0d06')), null, 24, 18);
    const ring = (rx, ry, lift) => Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * Math.PI * 2; return c.clone().addScaledVector(t, Math.cos(a) * rx).addScaledVector(u, Math.sin(a) * ry).addScaledVector(n, lift); });
    const lid = ring(0.0067, 0.0060, 0.0024); body.tube(lid, lid.map((_, i) => 0.00050 + 0.00060 * Math.max(0, Math.sin((i / 24) * Math.PI * 2))), 6, bi('head'), () => C('#241611'));
    // upper lid line and a fixed catch light
    const top = Array.from({ length: 13 }, (_, i) => { const a = (0.12 + (i / 12) * 0.76) * Math.PI; return c.clone().addScaledVector(t, Math.cos(a) * 0.0074).addScaledVector(u, Math.sin(a) * 0.0068 + 0.0003).addScaledVector(n, 0.0028); });
    body.tube(top, top.map((_, i) => 0.0002 + 0.0005 * Math.sin((i / 12) * Math.PI)), 5, bi('head'), () => C('#5a3f30'));
    hard.blob(c.clone().addScaledVector(n, 0.0064).addScaledVector(u, 0.0022).addScaledVector(t, -0.0018 * s), V(0.00085, 0.00075, 0.0006), bi('head'), C('#ffffff').multiplyScalar(2.2), null, 8, 6);
    const pale = ring(0.0089, 0.0082, 0.0012); body.tube(pale, pale.map(() => 0.0015), 7, bi('head'), () => C('#cdbba0'), () => 0.0014);
    ear(body, bi, nm, s);
    // claws peeking from the furry paws
    for (const [bone, x, y, z, nToe, spread] of [['fp', 0.022, 0.0062, 0.0745, 4, 0.0032], ['hp', 0.049, 0.0062, 0.018, 4, 0.0046]]) for (let i = 0; i < nToe; i++) {
      const k = i - (nToe - 1) / 2; const a = V(x * s + k * spread * s, y, z - Math.abs(k) * 0.002);
      body.blob(a.clone().add(V(0, 0, -0.001)), V(0.0028, 0.0030, 0.0058), bi(bone + nm), C('#cfc3b0'), null, 8, 6);
      body.tube([a.clone().add(V(0, 0, 0.004)), a.clone().add(V(0, -0.001, 0.008)), a.clone().add(V(0, -0.004, 0.010))], [0.0007, 0.0004, 0.00008], 5, bi(bone + nm), () => C('#4a382c'));
    }
    for (let i = 0; i < 20; i++) {
      const row = i % 4; onSurface(f, V(0, 0.115, 0.128), V(s * 0.85, (row - 1.8) * 0.2, 0.35 + rnd() * 0.4), q);
      const len = 0.022 + rnd() * 0.034, d = V(s * (0.8 + rnd() * 0.5), (row - 1.4) * 0.22 + (rnd() - 0.5) * 0.3, 0.3 - rnd() * 0.75).normalize();
      const pts = [0, 0.33, 0.66, 1].map((k) => q.clone().addScaledVector(d, len * k).add(V(0, -len * 0.25 * k * k, -len * 0.3 * k * k)));
      const tone = rnd() > 0.3 ? C('#f4efe6') : C('#4a3a30');
      hair.tube(pts, [0.00024, 0.00018, 0.00011, 0.00003], 3, bi('w' + nm), () => tone);
    }
    // nostril slits
    const nos = [V(0.0012, 0.1145, 0.13), V(0.0045, 0.118, 0.13)].map((p, i) => onSurface(f, V(p.x * s * 0.5, p.y - 0.001, p.z), V(s * (i ? 0.5 : 0.12), i ? 0.3 : 0.05, 1)).clone());
    body.tube(nos, [0.0006, 0.00095], 6, bi('nose'), () => C('#5a3630'));
  }
  const tipN = onSurface(f, V(0, 0.113, 0.128), V(0, -0.1, 1)).clone();
  body.tube([tipN.clone().add(V(0, 0.001, 0.0002)), onSurface(f, V(0, 0.111, 0.128), V(0, -0.55, 1)).clone()], [0.0006, 0.0006], 5, bi('head'), () => C('#6a453c'));
  const lip = [-1, -0.5, 0, 0.5, 1].map((t) => onSurface(f, V(0, 0.112, 0.124), V(t * 0.7, -0.72 + Math.abs(t) * 0.08, 0.9 - t * t * 0.4)).clone());
  body.tube(lip, [0.0004, 0.0007, 0.0006, 0.0007, 0.0004], 5, bi('head'), () => C('#6a453c'));
}

const spec = {
  seed: 57, length: 0.30, cell: 0.0034, soft: 0.009, strand: 0.00150, bones, prims, paint, details, comb: 0.65, coatCell: 1.68, grain: 0.22,
  fur: { tipLift: 1.14, rootDark: 0.68, speckle: 0.34, rough: 0.9, glow: 0.028, fleck: 0.3 },
};

const TAU = Math.PI * 2;

export function createHare(q) {
  const inst = mammalInstance('hare', spec, q), { rig, s } = inst, B = rig.by, off = V().copy(rig.root.userData.bind).sub(V(0, 0.078 * s, -0.075 * s));
  const legs = [];
  for (const [n, sx] of SIDES) {
    // bounding: the two front feet strike one after the other, then both hind feet together past them
    legs.push({ n, sx, front: true, p0: sx > 0 ? 0 : 0.09, ik: makeLeg(rig, ['fu' + n, 'fl' + n, 'fp' + n], [0.022 * sx, 0.0080, 0.072], s, off) });
    legs.push({ n, sx, front: false, p0: sx > 0 ? 0.46 : 0.485, ik: makeLeg(rig, ['hu' + n, 'hl' + n, 'hp' + n], [0.049 * sx, 0.0080, 0.014], s, off) });
  }
  const rest = new Map(rig.bones.map((b) => [b, b.position.clone()]));
  const blend = makeBlend(['run', 'calm', 'sit', 'freeze', 'dive', 'air', 'caught'], 9), tgt = {}, foot = {};
  const pin = makePin(inst.group, B.pelvis, B.spine, [0, 0.128, -0.012]);
  const seed = seeds() * 20;
  let phase = seeds(), time = seed, turn = 0, ct = 0, wasCaught = false;
  const carryPose = () => { const rp = rest.get(B.pelvis); B.pelvis.position.set(rp.x, rp.y + s * 0.055, rp.z + s * 0.04); B.pelvis.rotation.set(-0.55, 0, 0); B.spine.rotation.set(0.05, 0, 0); };
  carryPose(); pin.ref();

  function update(dt, st) {
    time += dt; turn = damp(turn, clamp(st.turn || 0, -6, 6), 8, dt);
    const state = st.state || 'move', alert = st.alert || 0, spd = Math.max(0, st.speed || 0);
    if (state === 'caught') { ct = wasCaught ? ct + dt : 0; wasCaught = true; } else { wasCaught = false; }
    tgt.caught = state === 'caught' ? 1 : 0; tgt.air = state === 'leap' ? 1 : 0; tgt.dive = state === 'hide' ? 1 : 0;
    const stopped = state === 'freeze' || spd < 0.08;
    tgt.freeze = !tgt.caught && !tgt.air && !tgt.dive && state === 'freeze' ? smooth(0.82, 0.96, alert) : 0;
    const busy = tgt.caught + tgt.air + tgt.freeze + tgt.dive;
    tgt.run = busy || state === 'freeze' ? 0 : smooth(0.02, 0.3, spd);
    const idle = !tgt.caught && !tgt.air && !tgt.dive && stopped ? clamp(1 - tgt.freeze - tgt.run) : 0;
    tgt.sit = idle * smooth(0.22, 0.5, alert); tgt.calm = idle - tgt.sit;
    const w = blend.step(dt, tgt), { run, calm, sit, freeze: frz, dive, air, caught } = w;

    // stride grows with speed; time on the ground is what the legs can reach at that speed
    const stride = lerp(0.40, 0.82, smooth(0.9, 4.5, spd)), freq = clamp(spd / stride, 1.8, 6.2);
    phase = (phase + dt * (spd > 0.02 ? freq : 0)) % 1;
    const fast = smooth(1.2, 4.0, spd), hop = lerp(0.6, 1, smooth(0.3, 2.2, spd)) * run;
    const bPitch = 0.02 + 0.15 * Math.cos(TAU * (phase - 0.05)), bFlex = 0.05 + 0.20 * Math.cos(TAU * (phase - 0.30)), bLift = 0.018 + 0.022 * Math.cos(TAU * (phase - 0.80));
    // grazing: head down, lifting now and then to chew and look
    const look = smooth(0.55, 0.9, Math.sin(time * 0.85 + seed)), graze = calm * (1 - look), chew = Math.sin(time * 15) * (calm * (0.4 + 0.6 * look) + sit * 0.3);
    const slow = run * (1 - fast) * (1 - smooth(0.2, 0.6, alert)), bite = Math.sin(time * 3.1) * graze;
    const lean = clamp(-turn * 0.075, -0.32, 0.32) * run;

    // struggle: hard kicks that come in bouts and die away, then a loose hang that sways
    const fight = caught * Math.exp(-ct / 2.2) * (0.35 + 0.65 * smooth(-0.3, 0.5, Math.sin(ct * 3.6 + 1.2))), limp = caught * smooth(1.0, 4.5, ct);
    const kick = Math.sin(time * 21), kick2 = Math.sin(time * 21 + 2.4), writhe = Math.sin(time * 7.5), sway = Math.sin(time * 2.3), sway2 = Math.sin(time * 1.7 + 1.3);

    const P = B.pelvis, rp = rest.get(P);
    P.position.set(rp.x, rp.y + s * (bLift * hop - sit * 0.014 - frz * 0.030 - dive * 0.008 - calm * 0.006 + air * 0.040 + caught * 0.055), rp.z + s * (caught * 0.04 + sit * 0.012));
    P.rotation.set(bPitch * hop - sit * 0.95 + frz * 0.03 + dive * 0.32 + calm * 0.10 - air * 0.12 - caught * 0.55 + writhe * 0.24 * fight,
      turn * 0.05 * run + 0.28 * writhe * fight, lean + 0.22 * Math.sin(time * 9.1) * fight);
    B.spine.rotation.set(bFlex * hop - sit * 0.20 + frz * 0.08 - dive * 0.05 + calm * (0.10 + 0.008 * Math.sin(time * 6.5)) - air * 0.12 + caught * 0.05 + 0.22 * writhe * fight + limp * 0.04 * sway,
      turn * 0.10 + 0.25 * writhe * fight, -lean * 0.3);
    B.chest.rotation.set(bFlex * hop * 0.55 - sit * 0.12 + frz * 0.06 - dive * 0.08 + calm * 0.10 - air * 0.05 + caught * 0.10 + limp * 0.08, turn * 0.08, 0);
    const glance = Math.tanh(3 * Math.sin(time * 0.9 + seed)) * 0.5;
    B.neck.rotation.set(-hop * (bPitch * 0.8 + bFlex * 0.7) - run * 0.06 + slow * 0.22 + sit * 0.50 + frz * 0.32 + graze * 0.62 + calm * look * 0.05 - dive * 0.05 + caught * 0.52 + limp * 0.18 + 0.22 * fight * kick2,
      turn * 0.10 + sit * glance * 0.6 + calm * 0.18 * Math.sin(time * 0.6) + limp * 0.12 * sway2, 0);
    B.head.rotation.set(-hop * bFlex * 0.35 + slow * 0.18 + sit * 0.56 + graze * 0.40 + bite * 0.07 + calm * look * -0.05 - frz * 0.30 - dive * 0.3 + air * 0.1 + caught * 0.22 + limp * 0.18 + 0.28 * writhe * fight,
      sit * glance * 0.4 + 0.3 * Math.sin(time * 8.7) * fight, lean * -0.5 + calm * 0.06 * bite + limp * 0.1 * sway);
    const sniff = Math.sin(time * 13) * (calm + sit) * (0.5 + 0.5 * Math.sin(time * 2.1));
    B.nose.position.copy(rest.get(B.nose)).y += s * (sniff * 0.0007 + chew * 0.0004); B.nose.rotation.x = sniff * 0.07 + chew * 0.03;
    for (const [n, sx] of SIDES) {
      // each ear turns on its own, holds, then flicks to the next bearing
      const scan = Math.tanh(3.5 * Math.sin(time * (sx > 0 ? 1.15 : 0.83) + sx * 2.1 + seed)), flick = Math.max(0, Math.sin(time * 2.3 + sx * 4 + seed) - 0.93) * 14;
      const back = run * (0.20 + 1.15 * fast + 0.12 * Math.sin(phase * TAU)) + air * 1.0 + dive * 0.9 + frz * 1.0 + graze * 0.45 + caught * 1.15 + fight * 0.3 * kick;
      B['ear' + n].rotation.set(-back + sit * 0.66 + calm * look * 0.15 + flick * 0.2 * (calm + sit), sit * scan * 1.0 + calm * scan * 0.45, -sx * (frz * 0.34 + dive * 0.3 + limp * 0.1) + sx * (sit * 0.06 + calm * 0.12));
      B['eart' + n].rotation.set(-back * 0.12 + 0.3 * kick2 * fight + 0.08 * scan * (calm + sit) - limp * 0.18, 0, limp * 0.1 * sway * sx);
      B['w' + n].rotation.set(sniff * 0.12, sx * (sniff * 0.22 + chew * 0.06 - run * 0.25), 0);
    }
    B.tail1.rotation.set(run * (0.5 + 0.3 * Math.sin(phase * TAU)) + 0.5 * kick * fight - frz * 0.2 - limp * 0.4, 0.4 * kick2 * fight + limp * 0.15 * sway, 0);
    if (caught > 0.001) pin.hold(caught);

    inst.group.updateMatrixWorld(true);
    for (const L of legs) {
      const h = L.ik.home, f = L.front;
      let x = h.x, y = h.y, z = h.z, fp = 0;
      const duty = Math.min(f ? 0.24 : 0.28, ((f ? 0.070 : 0.095) * freq) / Math.max(spd, 1e-3));
      footStep(foot, phase - L.p0, duty, spd > 0.02 ? (spd * duty) / (2 * freq) : 0);
      // contact keeps to the ground speed whatever the pose weights are doing
      const air01 = 1 - caught - air - dive;
      z += foot.z * air01;
      if (run > 0.001) {
        z += run * (f ? 0.006 : -0.012 + 0.020 * fast) * s; if (!f) x *= 1 + run * 0.12;
        if (foot.v >= 0) {
          const v = foot.v, arc = Math.sin(Math.PI * v), early = arc * (1 - v), late = arc * v;
          y += run * s * (f ? arc * 0.038 : early * 0.026 + late * 0.040) * lerp(0.7, 1, fast);
          z += run * s * (f ? late * 0.035 * fast - early * 0.010 : late * 0.045 * fast - early * 0.045 * fast);
          fp += run * (f ? 0.9 * early - 0.55 * late * fast : 1.7 * early * lerp(0.6, 1, fast) - 0.10 * late);
        } else fp += run * (f ? 0.35 : 0.75) * smooth(0.35, 1, foot.u);
      }
      if (sit > 0.01) {
        if (f) { y += sit * s * (0.060 + 0.002 * Math.sin(time * 3 + L.sx)); z += sit * s * -0.048; x *= 1 - sit * 0.35; fp += sit * 0.85; } else { z += sit * s * 0.014; x *= 1 + sit * 0.06; }
      }
      if (calm > 0.01) z += calm * s * (f ? 0.004 : 0.004);
      z += frz * s * (f ? -0.006 : 0.008) + dive * s * (f ? 0.042 : -0.180); x *= 1 + frz * 0.04;
      if (dive > 0.01) { fp += dive * (f ? -0.2 : 2.7); y += dive * s * (f ? 0.002 : 0.025); }
      if (air > 0.01) { z += air * s * (f ? 0.048 : -0.190); y += air * s * (f ? 0.045 : 0.040); fp += air * (f ? -0.3 : 2.7); }
      if (caught > 0.01) {
        const k = L.sx > 0 ? kick : kick2, dangle = sway * 0.009 + sway2 * 0.004 * L.sx;
        if (f) { z += caught * s * 0.005 + s * (0.020 * k * fight + limp * (-0.004 + dangle)); y += caught * s * 0.040 + s * (0.012 * k * fight - limp * 0.018); fp += caught * 0.7 + 0.6 * k * fight + limp * 0.55; }
        else { z += caught * s * -0.050 + s * (0.060 * k * fight + limp * (0.012 + dangle * 1.3)); y += caught * s * 0.004 - s * (0.018 * k * fight + limp * 0.020); fp += caught * 1.3 - 0.8 * k * fight + limp * 0.6; x *= 1 + caught * 0.12; }
      }
      L.ik.solve(x, y, z, fp, L.sx * (frz * 0.05 + caught * 0.06 + fight * 0.10));
    }
  }
  update(0, { speed: 0, state: 'move' });
  return { group: inst.group, kind: 'hare', length: spec.length, update, lod: inst.lod, dispose: inst.dispose };
}
