// Juvenile snowshoe hare (Lepus americanus) in winter coat: white with black ear tips, very large furred hind feet, dark eyes with a pale ring.
import { cap, ell, mammalInstance, makeLeg, makeBlend, cyc, mulberry, V, C, onSurface, gradient, fbm, clamp, lerp, smooth, damp } from './mammal.js';

const SIDES = [['L', 1], ['R', -1]];
const seeds = mulberry(571);
const EYE = [0.0272, 0.134, 0.108];

const bones = [
  ['pelvis', null, [0, 0.078, -0.075]], ['spine', 'pelvis', [0, 0.086, -0.030]], ['chest', 'spine', [0, 0.085, 0.020]], ['neck', 'chest', [0, 0.094, 0.052]],
  ['head', 'neck', [0, 0.120, 0.084]], ['nose', 'head', [0, 0.116, 0.130]], ['tail1', 'pelvis', [0, 0.090, -0.128]],
];
for (const [n, s] of SIDES) bones.push(
  ['ear' + n, 'head', [0.013 * s, 0.150, 0.090]], ['eart' + n, 'ear' + n, [0.019 * s, 0.177, 0.0785]],
  ['fu' + n, 'chest', [0.021 * s, 0.072, 0.044]], ['fl' + n, 'fu' + n, [0.024 * s, 0.043, 0.030]], ['fp' + n, 'fl' + n, [0.022 * s, 0.014, 0.054]],
  ['hu' + n, 'pelvis', [0.031 * s, 0.077, -0.078]], ['hl' + n, 'hu' + n, [0.046 * s, 0.056, -0.028]], ['hp' + n, 'hl' + n, [0.043 * s, 0.020, -0.092]]);

const prims = (b) => {
  const P = [
    ell([0, 0.084, -0.076], [0.046, 0.054, 0.056], b('pelvis'), 0.028), ell([0, 0.085, -0.028], [0.041, 0.048, 0.060], b('spine'), 0.030),
    ell([0, 0.083, 0.024], [0.034, 0.042, 0.048], b('chest'), 0.028), cap([0, 0.090, 0.048], [0, 0.118, 0.084], 0.029, 0.024, b('neck'), 0.022),
    ell([0, 0.130, 0.099], [0.0285, 0.0285, 0.036], b('head'), 0.016), cap([0, 0.125, 0.112], [0, 0.114, 0.139], 0.0205, 0.0112, b('head'), 0.012),
    ell([0, 0.097, -0.132], [0.019, 0.019, 0.017], b('tail1'), 0.010),
  ];
  for (const [n, s] of SIDES) P.push(
    ell([0.0135 * s, 0.117, 0.111], [0.0145, 0.0140, 0.020], b('head'), 0.010), ell([0.0065 * s, 0.111, 0.133], [0.0082, 0.0074, 0.009], b('head'), 0.004),
    cap([0.021 * s, 0.072, 0.040], [0.024 * s, 0.044, 0.031], 0.0185, 0.0105, b('fu' + n), 0.014), cap([0.024 * s, 0.043, 0.030], [0.022 * s, 0.014, 0.054], 0.0098, 0.0072, b('fl' + n), 0.006),
    cap([0.022 * s, 0.012, 0.054], [0.022 * s, 0.0085, 0.068], 0.0084, 0.0072, b('fp' + n), 0.005),
    cap([0.030 * s, 0.076, -0.080], [0.043 * s, 0.058, -0.034], 0.034, 0.0165, b('hu' + n), 0.016), cap([0.046 * s, 0.056, -0.028], [0.043 * s, 0.021, -0.092], 0.0158, 0.0092, b('hl' + n), 0.009),
    cap([0.043 * s, 0.017, -0.092], [0.045 * s, 0.0095, -0.050], 0.0105, 0.0108, b('hp' + n), 0.007), cap([0.045 * s, 0.0095, -0.050], [0.047 * s, 0.0085, -0.004], 0.0108, 0.0092, b('hp' + n), 0.006));
  return P;
};

const white = C('#e9e6e0'), cream = C('#cdbfa8'), tan = C('#b39a80'), shade = C('#d6dae2'), black = C('#141010'), rose = C('#b98379');
function paint(p, n) {
  const g = fbm(p.x * 130 + 3, p.z * 130 + p.y * 70, 3), ax = Math.abs(p.x);
  const c = white.clone().lerp(shade, smooth(0.2, -0.8, n.y));
  // juvenile: traces of the brown summer coat on the muzzle bridge, forehead and feet
  c.lerp(cream, smooth(0.45, 0.75, fbm(p.x * 55, p.z * 55 + p.y * 45, 4)) * 0.55);
  c.lerp(tan, smooth(0.11, 0.135, p.z) * smooth(0.115, 0.135, p.y) * 0.75);
  c.multiplyScalar(0.9 + g * 0.2);
  let fur = 0.0105 * (0.8 + g * 0.4);
  fur *= lerp(1, 0.32, smooth(0.095, 0.135, p.z));
  if (p.y < 0.022) fur = Math.min(fur, lerp(0.0038, 0.0075, smooth(0.0, 0.022, p.y)));
  const eye = Math.hypot(ax - EYE[0], p.y - EYE[1], p.z - EYE[2]);
  c.lerp(cream, smooth(0.0135, 0.0098, eye)); c.lerp(white, smooth(0.0118, 0.0092, eye)); if (eye < 0.0083) c.copy(C('#4a3830'));
  fur *= smooth(0.0068, 0.017, eye);
  if (p.z > 0.138 && p.y < 0.122) c.lerp(rose, smooth(0.138, 0.147, p.z) * 0.6);
  fur *= lerp(1, 1.5, smooth(0.015, 0.004, Math.hypot(ax, p.y - 0.097, p.z + 0.14) - 0.015));
  return { color: c, fur };
}

/** ear: a long furred scoop. front is the hollow pink-grey side, the back is white with a black tip */
function ear(body, bi, nm, s) {
  const base = V(0.0125 * s, 0.150, 0.092), tip = V(0.0268 * s, 0.206, 0.0593), axis = tip.clone().sub(base);
  const L = axis.length(); axis.normalize();
  const face = V(0.62 * s, 0.1, 0.78).addScaledVector(axis, -V(0.62 * s, 0.1, 0.78).dot(axis)).normalize(), side = axis.clone().cross(face).normalize();
  const root = bi('ear' + nm), end = bi('eart' + nm);
  for (const front of [true, false]) {
    body.grid(22, 14, (i, j) => {
      const t = i / 22, v = (j / 14) * 2 - 1, w = 0.0155 * Math.pow(Math.sin(Math.PI * clamp(0.16 + t * 0.84)), 0.75) * (1 - 0.25 * t) + 0.0006;
      const cup = v * v * 0.0075 * (1 - t * 0.5), thick = (1 - v * v) * 0.0028 * (1 - t * 0.6);
      const p = base.clone().addScaledVector(axis, t * L - 0.006 * (1 - t)).addScaledVector(side, v * w * (t < 0.12 ? 0.75 : 1)).addScaledVector(face, cup - 0.0035 + (front ? 0 : -thick));
      p.z -= t * t * 0.006;
      const nn = face.clone().multiplyScalar(front ? 1 : -1).addScaledVector(side, v * (front ? -0.7 : 0.7)).normalize();
      const k = smooth(0.79, 0.87, t + v * v * 0.05), rim = Math.abs(v) > 0.72;
      const c = front ? (rim ? white.clone() : white.clone().lerp(rose, 0.62 * (1 - v * v) * smooth(0.05, 0.3, t) * (1 - t * 0.5))) : white.clone().lerp(cream, 0.35 + 0.3 * (1 - Math.abs(v)));
      c.lerp(black, k);
      const fur = front ? (rim ? 0.0042 : 0.0011) : 0.0042;
      const blend = smooth(0.35, 0.65, t), baseW = smooth(0.16, 0.0, t);
      return body.vert(p, nn, c, [[root, (1 - blend) * (1 - baseW)], [end, blend], [bi('head'), baseW]], fur, V().copy(axis).multiplyScalar(0.8));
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
    const lid = ring(0.0067, 0.0060, 0.0024); body.tube(lid, lid.map(() => 0.00085), 6, bi('head'), () => C('#2a1c18'));
    const pale = ring(0.0087, 0.0080, 0.0014); body.tube(pale, pale.map(() => 0.0017), 7, bi('head'), () => C('#d9ccb6'), () => 0.0014);
    ear(body, bi, nm, s);
    // claws peeking from the furry paws
    for (const [bone, x, y, z, nToe, spread] of [['fp', 0.022, 0.0065, 0.0745, 4, 0.0034], ['hp', 0.047, 0.0065, 0.003, 4, 0.0050]]) for (let i = 0; i < nToe; i++) {
      const k = i - (nToe - 1) / 2; const a = V(x * s + k * spread * s, y, z - Math.abs(k) * 0.002);
      body.blob(a.clone().add(V(0, 0, -0.001)), V(0.0028, 0.0030, 0.0055), bi(bone + nm), C('#d8cfc2'), null, 8, 6);
      hard.tube([a.clone().add(V(0, 0, 0.004)), a.clone().add(V(0, -0.001, 0.008)), a.clone().add(V(0, -0.004, 0.010))], [0.0009, 0.0006, 0.0001], 5, bi(bone + nm), () => C('#6d5648'));
    }
    for (let i = 0; i < 20; i++) {
      const row = i % 4; onSurface(f, V(0, 0.115, 0.128), V(s * 0.85, (row - 1.8) * 0.2, 0.35 + rnd() * 0.4), q);
      const len = 0.022 + rnd() * 0.034, d = V(s * (0.8 + rnd() * 0.5), (row - 1.4) * 0.22 + (rnd() - 0.5) * 0.3, 0.3 - rnd() * 0.75).normalize();
      const pts = [0, 0.33, 0.66, 1].map((k) => q.clone().addScaledVector(d, len * k).add(V(0, -len * 0.25 * k * k, -len * 0.3 * k * k)));
      const tone = rnd() > 0.3 ? C('#f4efe6') : C('#4a3a30');
      hair.tube(pts, [0.00024, 0.00018, 0.00011, 0.00003], 3, bi('nose'), () => tone);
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
  seed: 57, length: 0.30, cell: 0.0034, soft: 0.009, strand: 0.00155, bones, prims, paint, details, comb: 0.65,
  fur: { tipLift: 1.12, rootDark: 0.72, speckle: 0.2, rough: 0.92, glow: 0.035 },
};

// bound cycle, 8 keys: hind toes [z,y], front toes [z,y], body lift and pitch. Hind feet land ahead of where the front feet stood.
const HZ = [0.070, 0.045, -0.035, -0.150, -0.200, -0.095, 0.045, 0.085];
const HY = [0.000, 0.000, 0.000, 0.012, 0.052, 0.048, 0.022, 0.002];
const HA = [0.000, 0.050, 0.500, 1.800, 2.700, 1.300, 0.100, -0.100];
const FZ = [0.025, 0.055, 0.095, 0.130, 0.120, 0.095, 0.055, 0.025];
const FY = [0.008, 0.028, 0.052, 0.050, 0.020, 0.000, 0.000, 0.000];
const FA = [0.600, 0.400, -0.100, -0.500, -0.200, 0.000, 0.150, 0.500];
const BY = [-0.008, -0.006, 0.010, 0.040, 0.050, 0.028, 0.004, -0.008];
const BP = [0.070, -0.040, -0.190, -0.150, 0.000, 0.130, 0.160, 0.130];
const SP = [0.220, 0.100, -0.090, -0.180, -0.120, 0.010, 0.100, 0.220];

export function createHare(q) {
  const inst = mammalInstance('hare', spec, q), { rig, s } = inst, B = rig.by, off = V().copy(rig.root.userData.bind).sub(V(0, 0.078 * s, -0.075 * s));
  const legs = [];
  for (const [n, sx] of SIDES) {
    legs.push({ n, sx, front: true, ik: makeLeg(rig, ['fu' + n, 'fl' + n, 'fp' + n], [0.022 * sx, 0.0085, 0.070], s, off) });
    legs.push({ n, sx, front: false, ik: makeLeg(rig, ['hu' + n, 'hl' + n, 'hp' + n], [0.047 * sx, 0.0085, -0.004], s, off) });
  }
  const rest = new Map(rig.bones.map((b) => [b, b.position.clone()]));
  const blend = makeBlend(['run', 'still', 'sit', 'freeze', 'dive', 'air', 'caught'], 9), tgt = {};
  let phase = 0, time = seeds() * 20, spd = 0, turn = 0;

  function update(dt, st) {
    time += dt; spd = damp(spd, st.speed || 0, 8, dt); turn = damp(turn, clamp(st.turn || 0, -6, 6), 8, dt);
    const state = st.state || 'move', alert = st.alert || 0;
    tgt.caught = state === 'caught' ? 1 : 0; tgt.air = state === 'leap' ? 1 : 0; tgt.freeze = state === 'freeze' ? 1 : 0; tgt.dive = state === 'hide' ? 1 : 0;
    const busy = tgt.caught + tgt.air + tgt.freeze + tgt.dive;
    tgt.run = busy ? 0 : smooth(0.02, 0.25, spd); const calm = busy ? 0 : 1 - tgt.run;
    tgt.sit = calm * smooth(0.35, 0.75, alert); tgt.still = calm - tgt.sit;
    const w = blend.step(dt, tgt), { run, still, sit, freeze: frz, dive, air, caught } = w;
    phase = (phase + dt * clamp(spd / 0.42, 0.9, 4.6)) % 1;
    const hop = lerp(0.55, 1, smooth(0.2, 2.0, spd));
    const nib = Math.sin(time * 14) * (still + sit), tw = Math.sin(time * 1.6);
    const kick = Math.sin(time * 19), kick2 = Math.sin(time * 19 + 2.2), writhe = Math.sin(time * 6.5);

    const P = B.pelvis, rp = rest.get(P);
    P.position.set(rp.x, rp.y + s * (run * hop * cyc(BY, phase) - sit * 0.014 - frz * 0.030 - dive * 0.008 + air * 0.040 + caught * 0.055), rp.z + s * (caught * 0.04 + sit * 0.012));
    P.rotation.set(run * hop * cyc(BP, phase) - sit * 0.92 + frz * 0.03 + dive * 0.32 - air * 0.12 + caught * (-0.55 + writhe * 0.22), turn * 0.07 + caught * 0.25 * writhe, caught * 0.2 * Math.sin(time * 4.1));
    B.spine.rotation.set(run * hop * cyc(SP, phase) - sit * 0.20 + frz * 0.06 - dive * 0.05 - air * 0.12 + caught * (0.05 + 0.18 * writhe), turn * 0.10 + caught * 0.2 * writhe, 0);
    B.chest.rotation.set(run * hop * cyc(SP, phase + 0.1) * 0.6 - sit * 0.12 + frz * 0.06 - dive * 0.08 - air * 0.05 + caught * 0.10, turn * 0.08, 0);
    B.neck.rotation.set(-run * hop * (cyc(BP, phase) * 0.8 + cyc(SP, phase) * 0.7) - run * 0.08 + sit * 0.55 + frz * 0.30 - dive * 0.05 - air * 0.0 + caught * 0.35, turn * 0.10 + still * 0.2 * tw * Math.sin(time * 0.47) + sit * 0.35 * Math.sin(time * 0.8), 0);
    B.head.rotation.set(-run * hop * cyc(SP, phase) * 0.35 + sit * 0.62 + still * (0.05 + 0.12 * Math.max(0, Math.sin(time * 0.6))) - frz * 0.28 - dive * 0.3 + air * 0.1 + caught * 0.3 * writhe, sit * 0.4 * Math.sin(time * 0.8 - 0.4) + caught * 0.35 * Math.sin(time * 7.7), 0);
    B.nose.position.copy(rest.get(B.nose)).y += s * nib * 0.00055; B.nose.rotation.x = nib * 0.05;
    for (const [n, sx] of SIDES) {
      const scan = Math.sin(time * 1.7 + sx * 1.9) * Math.sin(time * 0.61 + sx), back = run * (0.75 + 0.25 * Math.sin(phase * 6.283)) + air * 1.0 + dive * 0.7 + frz * 0.8 + caught * (0.9 + 0.4 * kick);
      B['ear' + n].rotation.set(-back + sit * 0.62 + still * 0.05 * scan, sit * scan * 0.9 + still * scan * 0.35, -sx * (frz * 0.34 + dive * 0.3) + sx * sit * 0.08);
      B['eart' + n].rotation.set(-back * 0.14 + caught * 0.25 * kick2 + still * 0.08 * scan, 0, 0);
    }
    B.tail1.rotation.set(run * (0.5 + 0.3 * Math.sin(phase * 6.283)) + caught * 0.5 * kick - frz * 0.2, caught * 0.4 * kick2, 0);

    inst.group.updateMatrixWorld(true);
    const stride = lerp(0.55, 1, hop);
    for (const L of legs) {
      const h = L.ik.home, f = L.front, ph = phase + (f && L.sx < 0 ? 0.07 : 0);
      let x = h.x, y = h.y, z = h.z, fp = 0;
      if (run > 0.001) {
        z = lerp(z, s * (f ? cyc(FZ, ph) : cyc(HZ, ph)) * stride + h.z * (1 - stride), run);
        y += run * s * Math.max(0, f ? cyc(FY, ph) : cyc(HY, ph)) * hop; fp += run * (f ? cyc(FA, ph) : cyc(HA, ph)); if (!f) x *= 1 + run * 0.08;
      }
      if (sit > 0.01) {
        if (f) { y += sit * s * (0.060 + 0.002 * Math.sin(time * 3 + L.sx)); z += sit * s * -0.048; x *= 1 - sit * 0.35; fp += sit * 0.85; } else { z += sit * s * -0.010; }
      }
      z += frz * s * (f ? -0.006 : 0.008) + dive * s * (f ? 0.042 : -0.180); x *= 1 + frz * 0.04;
      if (dive > 0.01) { fp += dive * (f ? -0.2 : 2.7); y += dive * s * (f ? 0.002 : 0.025); }
      if (air > 0.01) { z += air * s * (f ? 0.048 : -0.190); y += air * s * (f ? 0.045 : 0.040); fp += air * (f ? -0.3 : 2.7); }
      if (caught > 0.01) {
        const k = L.sx > 0 ? kick : kick2;
        if (f) { z += caught * s * (0.005 + 0.012 * k); y += caught * s * (0.040 + 0.008 * k); fp += caught * (0.7 + 0.4 * k); }
        else { z += caught * s * (-0.050 + 0.040 * k); y += caught * s * (0.004 - 0.008 * k); fp += caught * (1.3 - 0.6 * k); x *= 1 + caught * 0.15; }
      }
      L.ik.solve(x, y, z, fp, L.sx * (frz * 0.05 + caught * 0.12));
    }
  }
  update(0, { speed: 0, state: 'move' });
  return { group: inst.group, kind: 'hare', length: spec.length, update, lod: inst.lod, dispose: inst.dispose };
}
