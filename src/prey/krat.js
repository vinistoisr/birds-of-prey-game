// Banner-tailed kangaroo rat (Dipodomys spectabilis): big head and eyes, tiny forepaws, very long hind feet, a tail longer than the body with a black banner and white tuft.
import * as THREE from 'three';
import { cap, ell, mammalInstance, makeLeg, makeBlend, footStep, makePin, mulberry, V, C, onSurface, gradient, fbm, clamp, lerp, smooth, damp } from './mammal.js';

const SIDES = [['L', 1], ['R', -1]];
const seeds = mulberry(913);
const EYE = [0.0170, 0.0690, 0.0550];
// tail path in bind space, root to tip; one bone per segment
const TAIL = [[0, 0.040, -0.044], [0, 0.031, -0.071], [0, 0.022, -0.099], [0, 0.0155, -0.127], [0, 0.0135, -0.155], [0, 0.0160, -0.182], [0, 0.0230, -0.208]];
const NT = TAIL.length - 1;

const bones = [
  ['pelvis', null, [0, 0.040, -0.022]], ['spine', 'pelvis', [0, 0.046, -0.002]], ['chest', 'spine', [0, 0.049, 0.018]], ['neck', 'chest', [0, 0.055, 0.031]],
  ['head', 'neck', [0, 0.063, 0.043]], ['nose', 'head', [0, 0.056, 0.072]], ['wL', 'nose', [0.006, 0.054, 0.071]], ['wR', 'nose', [-0.006, 0.054, 0.071]],
];
for (let i = 0; i < NT; i++) bones.push(['tail' + (i + 1), i ? 'tail' + i : 'pelvis', TAIL[i]]);
for (const [n, s] of SIDES) bones.push(
  ['ear' + n, 'head', [0.0150 * s, 0.079, 0.038]], ['ch' + n, 'head', [0.0095 * s, 0.056, 0.052]],
  ['fu' + n, 'chest', [0.0105 * s, 0.042, 0.026]], ['fl' + n, 'fu' + n, [0.0130 * s, 0.028, 0.027]], ['fp' + n, 'fl' + n, [0.0080 * s, 0.027, 0.041]],
  ['hu' + n, 'pelvis', [0.0165 * s, 0.040, -0.022]], ['hl' + n, 'hu' + n, [0.0275 * s, 0.028, 0.004]], ['hp' + n, 'hl' + n, [0.0235 * s, 0.0085, -0.026]]);

const prims = (b) => {
  const P = [
    ell([0, 0.041, -0.021], [0.0245, 0.0270, 0.028], b('pelvis'), 0.012), ell([0, 0.045, 0.000], [0.0215, 0.0240, 0.026], b('spine'), 0.012),
    ell([0, 0.048, 0.019], [0.0175, 0.0195, 0.020], b('chest'), 0.010), cap([0, 0.052, 0.027], [0, 0.062, 0.042], 0.0165, 0.0170, b('neck'), 0.009),
    // a large domed head that runs into a short pointed muzzle
    ell([0, 0.0650, 0.048], [0.0215, 0.0205, 0.0235], b('head'), 0.008), cap([0, 0.0625, 0.058], [0, 0.0555, 0.0775], 0.0125, 0.0045, b('head'), 0.007),
  ];
  for (const [n, s] of SIDES) P.push(
    ell([0.0115 * s, 0.0570, 0.053], [0.0098, 0.0095, 0.0125], b('ch' + n), 0.005),
    cap([0.0105 * s, 0.043, 0.025], [0.0130 * s, 0.028, 0.027], 0.0068, 0.0040, b('fu' + n), 0.005), cap([0.0130 * s, 0.028, 0.027], [0.0082 * s, 0.027, 0.041], 0.0038, 0.0025, b('fl' + n), 0.0025),
    cap([0.0080 * s, 0.027, 0.041], [0.0070 * s, 0.0245, 0.047], 0.0026, 0.0021, b('fp' + n), 0.0018),
    // thigh, shank and the very long hind foot
    ell([0.0180 * s, 0.038, -0.019], [0.0125, 0.0215, 0.0230], b('hu' + n), 0.008),
    cap([0.0170 * s, 0.040, -0.022], [0.0265 * s, 0.029, 0.001], 0.0160, 0.0080, b('hu' + n), 0.007), cap([0.0275 * s, 0.028, 0.004], [0.0235 * s, 0.0095, -0.025], 0.0070, 0.0037, b('hl' + n), 0.004),
    cap([0.0235 * s, 0.0075, -0.026], [0.0245 * s, 0.0040, 0.004], 0.0040, 0.0036, b('hp' + n), 0.0028), cap([0.0245 * s, 0.0040, 0.004], [0.0255 * s, 0.0036, 0.019], 0.0036, 0.0030, b('hp' + n), 0.0025));
  return P;
};

const buff = C('#b4854f'), dorsal = C('#6f5034'), pale = C('#d2ab76'), white = C('#eee9de'), dark = C('#35251c'), skin = C('#b98e7c'), black = C('#17110e');
const seg = (z, y, az, ay, bz, by) => { const u = bz - az, v = by - ay, t = clamp(((z - az) * u + (y - ay) * v) / (u * u + v * v)); return Math.hypot(z - az - u * t, y - ay - v * t); };
function paint(p, n) {
  const g = fbm(p.x * 260 + 3, p.z * 260 + p.y * 120, 3), up = clamp(n.y * 0.5 + 0.5), ax = Math.abs(p.x);
  const c = pale.clone().lerp(buff, smooth(0.42, 0.68, up)).lerp(dorsal, smooth(0.76, 0.99, up) * (0.55 + 0.45 * g));
  // white belly with a sharp edge along the flank, chin and lower cheek
  const line = lerp(0.028, 0.052, smooth(0.0, 0.06, p.z));
  const under = smooth(-0.0045, 0.0015, line - p.y + (g - 0.5) * 0.008) * (1 - smooth(0.35, 0.8, n.y));
  c.lerp(white, under);
  // white stripe from the rump across the thigh
  const hip = smooth(0.0052, 0.0028, seg(p.z, p.y, -0.049, 0.049, -0.003, 0.031) + (g - 0.5) * 0.003) * smooth(0.010, 0.018, ax);
  c.lerp(white, hip);
  // face: white spot over the eye and behind the ear, white cheek, dark whisker patch and nose ridge
  const brow = smooth(0.0085, 0.0045, Math.hypot(ax - 0.014, p.y - 0.081, p.z - 0.060));
  const post = smooth(0.0080, 0.0040, Math.hypot(ax - 0.0185, p.y - 0.073, p.z - 0.029));
  c.lerp(white, Math.max(brow, post));
  const patch = smooth(0.0078, 0.0040, Math.hypot(ax - 0.0085, (p.y - 0.0605) * 1.35, p.z - 0.0705) + (g - 0.5) * 0.003);
  c.lerp(dark, patch * 0.9);
  c.lerp(dark, smooth(0.0045, 0.0015, ax) * smooth(0.058, 0.070, p.z) * smooth(0.3, 0.7, n.y) * 0.55);
  const eye = Math.hypot(ax - EYE[0], p.y - EYE[1], p.z - EYE[2]);
  c.lerp(white, smooth(0.0125, 0.0090, eye) * 0.7); if (eye < 0.0079) c.copy(dark);
  const g2 = fbm(p.x * 900 + p.y * 700, p.z * 500 + 9, 3); c.multiplyScalar(under || hip ? 0.93 + g2 * 0.14 : 0.80 + g * 0.24 + g2 * 0.20);
  let fur = lerp(0.0070, 0.0050, under) * (0.85 + g * 0.3);
  fur *= lerp(1, 0.26, smooth(0.052, 0.076, p.z));
  fur *= smooth(0.0064, 0.0135, eye) * (1 - hip * 0.45);
  // bare-looking pale hind feet and hands
  const foot = Math.max(smooth(0.0135, 0.0065, p.y) * smooth(0.014, 0.019, ax), smooth(0.040, 0.044, p.z) * smooth(0.034, 0.029, p.y));
  c.lerp(white, foot * 0.75); c.lerp(skin, foot * 0.35); fur *= 1 - foot * 0.8;
  c.lerp(skin, smooth(0.0755, 0.0795, p.z)); fur = Math.min(fur, lerp(0.004, 0.0008, smooth(0.070, 0.078, p.z)));
  return { color: c, fur };
}

/** bone weights along the tail chain, t = 0 root, 1 tip */
function tailW(bi, t) {
  const f = clamp(t * NT - 0.5, 0, NT - 1), i = Math.floor(f), u = f - i;
  const out = [[bi('tail' + (i + 1)), 1 - u]]; if (i + 2 <= NT && u > 0.01) out.push([bi('tail' + (i + 2)), u]);
  if (t < 0.1) out.push([bi('pelvis'), (0.1 - t) * 8]);
  return out;
}
/** the tail: thin and buff with white sides at the root, then a black banner and a white tuft */
function tail(body, bi) {
  const pts = TAIL.map((p) => V(...p)); pts.push(V(0, 0.028, -0.222));
  const at = (t, out) => { const f = t * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)), u = f - i, a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(pts.length - 1, i + 2)];
    for (const k of ['x', 'y', 'z']) out[k] = 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u);
    return out; };
  const R = 40, S = 14, p = V(), p0 = V(), p1 = V(), t = V(), side = V(1, 0, 0), up = V(), n = V();
  body.grid(R, S, (i, j) => {
    const k = i / R, a = (j / S) * Math.PI * 2; at(k, p); at(Math.min(1, k + 0.02), p1); at(Math.max(0, k - 0.02), p0); t.subVectors(p1, p0).normalize(); up.crossVectors(t, side).normalize(); if (up.y < 0) up.negate();
    n.copy(side).multiplyScalar(Math.sin(a)).addScaledVector(up, Math.cos(a));
    const banner = smooth(0.47, 0.56, k) * smooth(0.81, 0.75, k), tuft = smooth(0.77, 0.83, k);
    const r = (lerp(0.0054, 0.0027, smooth(0, 0.45, k)) + banner * 0.0010 + tuft * 0.0007) * (i === R ? 0.05 : 1);
    const ca = Math.cos(a), lat = smooth(0.80, 0.96, Math.abs(Math.sin(a)) - ca * 0.10);
    const c = ca > 0.1 ? dorsal.clone().lerp(dark, smooth(0.0, 0.4, k) * 0.7 + 0.15) : white.clone().lerp(dark, smooth(0.2, -0.5, ca) * 0.55);
    c.lerp(white, lat * (1 - banner)); c.lerp(black, banner); c.lerp(white, tuft);
    const fur = lerp(0.0030, 0.0028, k) + banner * 0.0040 + tuft * 0.0075 * smooth(1.02, 0.90, k);
    p.addScaledVector(n, r);
    return body.vert(p, n, c, tailW(bi, k), fur, V().copy(t).multiplyScalar(-0.88));
  });
}

function details({ body, hard, hair, f, bi, rnd }) {
  const q = V(), n = V();
  for (const [nm, s] of SIDES) {
    // very large dark eyes, standing out from the side of the head
    const e = V(EYE[0] * s, EYE[1], EYE[2]); onSurface(f, V(0, e.y - 0.003, e.z - 0.006), V(e.x, 0.003, 0.006), q);
    n.set(s * 0.92, 0.14, 0.36).normalize();
    const c = q.clone().addScaledVector(n, -0.0030), t = V(0, 1, 0).cross(n).normalize(), u = n.clone().cross(t);
    hard.blob(c, V(0.0064, 0.0062, 0.0064), bi('head'), (d) => (d.x * n.x + d.y * n.y + d.z * n.z > 0.80 ? C('#030202') : C('#150905')), null, 22, 16);
    const ring = (rx, ry, lift) => Array.from({ length: 21 }, (_, i) => { const a = (i / 20) * Math.PI * 2; return c.clone().addScaledVector(t, Math.cos(a) * rx).addScaledVector(u, Math.sin(a) * ry).addScaledVector(n, lift); });
    const lid = ring(0.0062, 0.0059, 0.0024); body.tube(lid, lid.map(() => 0.00075), 6, bi('head'), () => C('#3a241a'));
    const rim = ring(0.0073, 0.0070, 0.0010); body.tube(rim, rim.map(() => 0.0010), 6, bi('head'), () => C('#e2cfae'), () => 0.0011);
    hard.blob(c.clone().addScaledVector(n, 0.0057).addScaledVector(u, 0.0022).addScaledVector(t, -0.0017 * s), V(0.0009, 0.0008, 0.0006), bi('head'), C('#ffffff').multiplyScalar(2.0), null, 8, 6);
    // small rounded ears
    const base = V(0.0150 * s, 0.0795, 0.038), axis = V(0.66 * s, 0.18, 0.72).normalize(), side = V(0, 1, 0).cross(axis).normalize(), up = axis.clone().cross(side);
    for (const front of [true, false]) body.grid(8, 16, (i, j) => {
      const r = i / 8, a = (j / 16) * Math.PI * 2, R = 0.0088;
      const p = base.clone().addScaledVector(up, 0.0052 + Math.sin(a) * R * r * 1.05).addScaledVector(side, Math.cos(a) * R * r * 0.9).addScaledVector(axis, 0.0030 * r * r - (front ? 0.0010 : 0.0022 + (1 - r * r) * 0.002));
      const nn = front ? axis.clone().addScaledVector(side, -Math.cos(a) * r * 0.6).addScaledVector(up, -Math.sin(a) * r * 0.6).normalize() : axis.clone().negate().add(V(0, 0.8, 0)).normalize();
      const col = r > 0.86 ? C('#e6d6bc') : front ? C('#7d5345').lerp(C('#4c3228'), 1 - r) : C('#7c5a3c');
      return body.vert(p, nn, col, bi('ear' + nm), front ? (r > 0.75 ? 0.0016 : 0) : 0.0028, V(0, 0.3, -0.4), r);
    });
    // tiny hands with four fingers, four long toes with claws on the hind foot
    for (const [bone, x, y, z, len, nToe, rad, gap] of [['fp', 0.0070, 0.0245, 0.0465, 0.0058, 4, 0.00075, 0.0022], ['hp', 0.0255, 0.0032, 0.0185, 0.0075, 4, 0.00125, 0.0030]]) {
      for (let i = 0; i < nToe; i++) {
        const k = i / (nToe - 1) - 0.5, yaw = k * 1.0, a = V(x * s + k * gap * s, y, z - Math.abs(k) * 0.002), m = a.clone().add(V(Math.sin(yaw) * len * 0.55 * s, -0.0005, Math.cos(yaw) * len * 0.55)), tip = m.clone().add(V(Math.sin(yaw) * len * 0.4 * s, -0.0010, Math.cos(yaw) * len * 0.4));
        body.tube([a, m, tip], [rad, rad * 0.78, rad * 0.55], 7, bi(bone + nm), (t2) => C('#d8bfae').lerp(C('#b98e7c'), t2));
        body.tube([tip, tip.clone().add(V(0, -0.0002, 0.0012)), tip.clone().add(V(0, -0.0011, 0.0018))], [0.00034, 0.00022, 0.00004], 4, bi(bone + nm), () => C('#6e5a4c'));
      }
    }
    // long whiskers
    for (let i = 0; i < 16; i++) {
      const row = i % 4; onSurface(f, V(0, 0.057, 0.070), V(s * 0.8, (row - 1.6) * 0.22, 0.25 + rnd() * 0.45), q);
      const len = 0.022 + rnd() * 0.028, d = V(s * (0.75 + rnd() * 0.5), (row - 1.5) * 0.24 + (rnd() - 0.5) * 0.3, 0.25 - rnd() * 0.8).normalize();
      const pts = [0, 0.33, 0.66, 1].map((t2) => q.clone().addScaledVector(d, len * t2).add(V(0, -len * 0.22 * t2 * t2, -len * 0.3 * t2 * t2)));
      const tone = rnd() > 0.5 ? C('#e8ded0') : C('#2e211a');
      hair.tube(pts, [0.00018, 0.00013, 0.00008, 0.000025], 3, bi('w' + nm), () => tone);
    }
    onSurface(f, V(0.0006 * s, 0.0558, 0.074), V(0.45 * s, 0.1, 1), q); q.z -= 0.0003; hard.blob(q, V(0.0006, 0.0005, 0.0005), bi('nose'), C('#1a0d0a'), null, 8, 6);
  }
  const lip = [-1, -0.5, 0, 0.5, 1].map((t) => onSurface(f, V(0, 0.055, 0.072), V(t * 0.75, -0.7 + t * t * 0.1, 0.9 - t * t * 0.4)).clone());
  body.tube(lip, [0.0003, 0.00045, 0.0005, 0.00045, 0.0003], 5, bi('head'), () => C('#4a241c'));
  tail(body, bi);
}

const spec = {
  seed: 93, length: 0.32, cell: 0.00198, soft: 0.0030, strand: 0.00090, bones, prims, paint, details, skinRough: 0.9, grain: 0.6, grainCell: 0.00055,
  originZ: 0, radius: 0.75, coatCell: 1.68, comb: 0.8,
  fur: { tipLift: 1.34, rootDark: 0.62, speckle: 0.45, rough: 0.86, glow: 0.012, fleck: 0.25 },
};

const TAU = Math.PI * 2;
const hash = (n) => { const x = Math.sin(n * 127.1 + 31.7) * 43758.5453; return x - Math.floor(x); };

// burrow mouth and sand grains, shared by every instance
let shared = null, users = 0;
function props() {
  if (!shared) shared = {
    hole: new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), holeMat: new THREE.MeshStandardMaterial({ color: '#1c120a', roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    lip: new THREE.TorusGeometry(1, 0.22, 6, 22).rotateX(-Math.PI / 2).scale(1, 0.55, 1), sandMat: new THREE.MeshStandardMaterial({ color: '#b5946a', roughness: 1 }),
    grain: new THREE.SphereGeometry(1, 5, 3),
  };
  users++; return shared;
}
function freeProps() { if (--users > 0 || !shared) return; for (const k in shared) shared[k].dispose(); shared = null; }

export function createKrat(q) {
  const inst = mammalInstance('krat', spec, q), { rig, s } = inst, B = rig.by, off = V().copy(rig.root.userData.bind).sub(V(0, 0.040 * s, -0.022 * s));
  const legs = [];
  for (const [n, sx] of SIDES) {
    legs.push({ n, sx, front: true, p0: sx > 0 ? 0 : 0.10, ik: makeLeg(rig, ['fu' + n, 'fl' + n, 'fp' + n], [0.0070 * sx, 0.0245, 0.047], s, off) });
    legs.push({ n, sx, front: false, p0: sx > 0 ? 0.50 : 0.52, ik: makeLeg(rig, ['hu' + n, 'hl' + n, 'hp' + n], [0.0255 * sx, 0.0036, 0.019], s, off) });
  }
  const tails = Array.from({ length: NT }, (_, i) => B['tail' + (i + 1)]);
  const rest = new Map(rig.bones.map((b) => [b, b.position.clone()]));
  const blend = makeBlend(['four', 'bound', 'flee', 'calm', 'stand', 'dive', 'air', 'caught'], 10), tgt = {}, foot = {};
  const pin = makePin(inst.group, B.pelvis, B.spine, [0, 0.062, 0]);
  // where the hands sit on the chest, and the mouth on the head, as bone offsets
  const handAt = (sx) => V(0.0070 * sx, 0.0245 - 0.049, 0.047 - 0.018).multiplyScalar(s), mouth = V(0, -0.0125, 0.026).multiplyScalar(s);
  const hands = [handAt(1), handAt(-1)], at = V(), mAt = V();

  const P2 = props(), hole = new THREE.Mesh(P2.hole, P2.holeMat), lip = new THREE.Mesh(P2.lip, P2.sandMat), NG = 14, grains = new THREE.InstancedMesh(P2.grain, P2.sandMat, NG), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), gp = V(), gs = V();
  hole.receiveShadow = lip.receiveShadow = true; hole.visible = lip.visible = false; grains.frustumCulled = false; grains.visible = false; inst.group.add(hole, lip, grains);

  const seed = seeds() * 20;
  let phase = seeds(), time = seed, turn = 0, ct = 0, ht = 0, wasCaught = false, wasHide = false, hop = Math.floor(seeds() * 99), idle = seeds() * 3, near = true;
  const carryPose = () => { B.pelvis.position.copy(rest.get(B.pelvis)); B.pelvis.rotation.set(-0.12, 0, 0); B.spine.rotation.set(0.12, 0, 0); };
  carryPose(); pin.ref();

  function update(dt, st) {
    time += dt; turn = damp(turn, clamp(st.turn || 0, -6, 6), 8, dt);
    const state = st.state || 'move', alert = st.alert || 0, spd = Math.max(0, st.speed || 0);
    if (state === 'caught') { ct = wasCaught ? ct + dt : 0; wasCaught = true; } else wasCaught = false;
    if (state === 'hide') { ht = wasHide ? ht + dt : 0; wasHide = true; } else wasHide = false;
    tgt.caught = state === 'caught' ? 1 : 0; tgt.air = state === 'leap' ? 1 : 0; tgt.dive = state === 'hide' ? 1 : 0;
    const busy = tgt.caught + tgt.air + tgt.dive, stopped = !busy && (state === 'freeze' || spd < 0.05);
    tgt.stand = stopped ? smooth(0.3, 0.6, alert) : 0; tgt.calm = stopped ? 1 - tgt.stand : 0;
    const moving = !busy && !stopped;
    tgt.flee = moving && state === 'flee' ? smooth(0.3, 1.2, spd) : 0;
    tgt.bound = moving ? smooth(0.45, 1.1, spd) * (1 - tgt.flee) : 0;
    tgt.four = moving ? 1 - tgt.flee - tgt.bound : 0;
    const w = blend.step(dt, tgt), { four, bound, flee, calm, stand, dive, air, caught } = w;
    const fast = bound + flee, run = four + fast;

    // hop clock: each new hop draws its own length, height and side kick, so a flight is never two alike
    const h0 = hash(hop + seed), freq = lerp(lerp(clamp(spd / 0.11, 2.5, 6), clamp(3.6 + spd * 0.25, 3.6, 5.2), smooth(0.4, 1.1, spd)), 2.8, flee) * (1 + (h0 - 0.5) * 0.45 * flee);
    if (spd > 0.02 && !busy) { phase += dt * freq; if (phase >= 1) { phase %= 1; hop++; } }
    const duty = clamp((lerp(0.036, 0.055, fast) * freq) / Math.max(spd, 1e-3), 0.05, lerp(0.55, 0.34, fast));
    // height from the time in the air (projectile), a little less than true for the slow hops
    const tAir = (1 - duty) / freq, apex = Math.min(0.20, 9.81 * tAir * tAir / 8) * lerp(0.22, lerp(0.52, 0.95, flee), smooth(0, 1, fast)) * (0.75 + 0.6 * hash(hop * 3 + 5));
    const ph = (((phase - 0.5) % 1) + 1) % 1; // 0 when the hind feet strike
    const fly = ph > duty ? (ph - duty) / (1 - duty) : -1, arc = fly >= 0 ? 4 * fly * (1 - fly) : 0, press = fly < 0 ? Math.sin(Math.PI * ph / duty) : 0;
    const kickX = (hash(hop * 7 + 2) - 0.5) * 2;

    const fight = caught * Math.exp(-ct / 2.0) * (0.35 + 0.65 * smooth(-0.3, 0.5, Math.sin(ct * 4.1 + 1.2))), limp = caught * smooth(1.0, 4.0, ct), sway = Math.sin(time * 2.4), sway2 = Math.sin(time * 1.8 + 1.1);
    const tw = Math.sin(time * 36) * (0.5 + 0.5 * Math.sin(time * 3.3 + seed)), chew = Math.sin(time * 29);
    // calm: sift the sand, then sit back and pack the cheeks, then look round
    idle = calm > 0.5 ? idle + dt : seed % 3;
    const cyc = idle % 6.5, stuff = calm * smooth(3.2, 3.6, cyc) * smooth(5.9, 5.4, cyc), sift = calm * smooth(0.1, 0.4, cyc) * smooth(3.3, 3.0, cyc), scan = calm - stuff - sift;
    const full = Math.max(0, stuff > 0.05 ? smooth(3.4, 5.4, cyc) : smooth(6.5, 5.9, cyc) * smooth(5.4, 5.9, cyc));
    // burrow: drop onto the hands at the mouth, then pour in head first
    const dig = dive * smooth(0.0, 0.25, ht), inn = dive * smooth(0.16, 0.75, ht);

    const P = B.pelvis, rp = rest.get(P);
    const erratic = flee * arc;
    // pitch: nose down is positive
    const pitch = four * (0.34 + 0.10 * Math.cos(TAU * (ph - 0.1))) + bound * (0.14 + 0.16 * (fly >= 0 ? fly - 0.5 : -0.3)) + flee * (fly >= 0 ? -0.22 + 0.52 * fly : 0.12 - 0.34 * ph / duty)
      + sift * 0.30 + stuff * -0.36 + scan * 0.26 + stand * -0.92 + air * (-0.35) + dig * 0.55 + inn * 0.62
      + caught * -0.12 + limp * 0.22 + 0.30 * Math.sin(time * 14) * fight;
    const lift = apex * arc * fast + four * apex * arc + air * 0.05;
    P.position.set(rp.x + s * (kickX * 0.012 * erratic), rp.y + lift + s * (-press * 0.006 * run - four * 0.008 - sift * 0.006 - stuff * 0.007 - scan * 0.006 + stand * 0.009 - dig * 0.008 + caught * 0.018) - inn * s * 0.115 - dive * smooth(0.9, 1.5, ht) * s * 0.05, rp.z + s * (stand * -0.002 + inn * 0.085 + dig * 0.012 + caught * 0.010));
    P.rotation.set(pitch, turn * 0.05 * run + kickX * 0.28 * erratic + 0.40 * Math.sin(time * 9.3) * fight, clamp(-turn * 0.07, -0.35, 0.35) * run - kickX * 0.20 * erratic + 0.5 * Math.sin(time * 11.7) * fight);
    const flex = run * (fly >= 0 ? 0.10 - 0.22 * arc : 0.16 * press);
    B.spine.rotation.set(flex + sift * 0.16 + stuff * 0.12 + stand * 0.06 + dig * 0.12 + caught * 0.20 + 0.28 * Math.sin(time * 18) * fight + limp * 0.08 * sway, turn * 0.08 + 0.32 * Math.sin(time * 15) * fight, 0);
    B.chest.rotation.set(flex * 0.5 + sift * 0.12 + stuff * 0.10 + stand * 0.06 + limp * 0.12, turn * 0.07, 0);
    // the head stays level while the body pitches under it
    const level = -(pitch * 0.55 + flex) * (run + stand);
    B.neck.rotation.set(level * 0.5 + sift * -0.22 + stuff * 0.22 + scan * (-0.30 + 0.06 * Math.sin(time * 3)) + stand * 0.10 + limp * 0.3 + 0.1 * air,
      turn * 0.09 + scan * 0.55 * Math.sin(time * 1.7 + seed) + stand * 0.30 * Math.tanh(4 * Math.sin(time * 1.1 + seed)) + limp * 0.15 * sway2, 0);
    B.head.rotation.set(level * 0.5 + sift * (-0.38 + 0.06 * Math.sin(time * 5)) + stuff * (0.36 + 0.05 * chew) + stand * 0.16 - 0.35 * Math.abs(Math.sin(time * 12)) * fight + limp * 0.4,
      0.45 * Math.sin(time * 10) * fight + limp * 0.12 * sway, scan * 0.14 * Math.sin(time * 1.3));
    const twitch = stand * 1.3 + scan + 0.4 * sift;
    B.nose.rotation.set(tw * 0.22 * twitch + stuff * chew * 0.07, 0, 0); B.nose.position.copy(rest.get(B.nose)).y += s * (tw * 0.0009 * twitch + stuff * chew * 0.0005);
    for (const [n, sx] of SIDES) {
      B['ear' + n].rotation.set(-fast * 0.55 - caught * 0.45 - inn * 0.8 + stand * 0.12 + 0.12 * Math.sin(time * 3.1 + sx) * scan, sx * (scan + stand) * 0.30 * Math.sin(time * 2.1 + sx * 2 + seed), 0);
      B['w' + n].rotation.set(tw * 0.1 * twitch, sx * (tw * 0.25 * twitch - fast * 0.30 + stuff * 0.14 * chew), 0);
      const c = B['ch' + n], puff = 1 + full * 0.42 + stuff * 0.02 * chew; c.scale.set(puff, 1 + (puff - 1) * 0.7, 1 + (puff - 1) * 0.5);
    }

    // tail: undo the body pitch at the root, stream and countersteer when travelling, prop on the ground when upright
    for (let i = 0; i < NT; i++) {
      const k = i / (NT - 1), b = tails[i];
      let rx = 0, ry = 0;
      if (i === 0) rx += -pitch * (run + calm * 0.9 + caught * 0.2) - pitch * stand * 0.80;
      rx += four * (0.02 * Math.sin(phase * TAU - i * 0.6));
      // streaming: held up in a shallow curve, whipping down on push off and up before landing
      rx += fast * ((i === 0 ? 0.30 : i < 3 ? -0.02 : -0.13) + 0.17 * Math.sin(phase * TAU - i * 0.7 + 1.2));
      ry += fast * (clamp(turn, -4, 4) * 0.085 - kickX * flee * (fly >= 0 ? Math.sin(Math.PI * fly) : 0) * 0.20) - turn * 0.02 * four;
      rx += stand * (i === 0 ? 0.11 : i === 1 ? 0.10 : i === 2 ? -0.02 : i > 3 ? 0.06 : 0);
      ry += stand * 0.10 + calm * (0.11 * Math.sin(time * 0.7 + seed) * k + 0.08);
      rx += air * (i < 2 ? 0.05 : -0.10);
      rx += inn * (i === 0 ? -0.45 : -0.10) + dive * 0.05 * Math.sin(time * 6 - i) * k;
      rx += caught * (i < 3 ? -0.22 : -0.05) * (0.4 + limp) + 0.45 * Math.sin(time * 16 - i * 0.8) * fight;
      ry += 0.55 * Math.sin(time * 13 - i * 0.9) * fight + limp * 0.12 * (i % 2 ? sway2 : sway);
      b.rotation.set(rx, ry, 0);
    }
    if (caught > 0.001) pin.hold(caught);

    inst.group.updateMatrixWorld(true);
    inst.group.worldToLocal(B.head.localToWorld(mAt.copy(mouth)));
    for (const L of legs) {
      const h = L.ik.home, f = L.front;
      let x = h.x, y = h.y, z = h.z, fp = 0, splay = 0;
      if (f) {
        // held against the chest unless a mode puts the hands somewhere else
        inst.group.worldToLocal(B.chest.localToWorld(at.copy(hands[L.sx > 0 ? 0 : 1])));
        x = at.x; y = at.y; z = at.z;
        const down = Math.min(1, four + sift + scan + dig * (1 - inn));
        if (down > 0.001) {
          footStep(foot, phase - L.p0, Math.min(0.55, (0.022 * freq) / Math.max(spd, 1e-3)), spd > 0.02 ? (spd * Math.min(0.55, (0.022 * freq) / Math.max(spd, 1e-3))) / (2 * freq) : 0);
          let gx = L.sx * 0.0110 * s, gy = 0.0030 * s, gz = 0.034 * s + four * foot.z, gfp = -0.15;
          if (foot.v >= 0) { gy += four * s * 0.012 * Math.sin(Math.PI * foot.v); gfp += four * 0.8 * Math.sin(Math.PI * foot.v); }
          const rake = time * 15 + (L.sx > 0 ? 0 : Math.PI);
          gz += sift * s * (0.010 + 0.009 * Math.sin(rake)) + dig * s * (0.012 + 0.010 * Math.sin(rake * 1.6)); gy += sift * s * Math.max(0, Math.cos(rake)) * 0.006 + dig * s * Math.max(0, Math.cos(rake * 1.6)) * 0.008;
          gx *= 1 + sift * 0.25 * Math.sin(rake * 0.5);
          x += (gx - x) * down; y += (gy - y) * down; z += (gz - z) * down; fp += gfp * down + down * pitch * 0.2;
        }
        if (stuff > 0.01) {
          const rub = Math.sin(time * 15 + L.sx * 1.6) * 0.0012 * s;
          x += (L.sx * 0.0060 * s - x) * stuff; y += (mAt.y - 0.002 * s + rub - y) * stuff; z += (mAt.z - 0.002 * s - z) * stuff; fp += -0.6 * stuff; splay = -L.sx * 0.4 * stuff;
        }
        if (fast > 0.01) { y += s * fast * 0.001 * Math.sin(phase * TAU); fp += 0.35 * fast; }
        if (air > 0.01) { z += air * s * 0.006; y += air * s * -0.004; }
        if (inn > 0.01) z += inn * s * 0.01;
      } else {
        footStep(foot, phase - L.p0, duty, spd > 0.02 && !busy ? (spd * duty) / (2 * freq) : 0);
        const travel = run * (1 - caught - air - dive - stand - calm);
        z += foot.z * clamp(travel) + s * (four * 0.006 - fast * 0.006);
        if (foot.v >= 0 && run > 0.001) {
          const v = foot.v, a = Math.sin(Math.PI * v);
          // trailing leg stretches back after push off, then swings through ahead of the body
          y += run * (lift * lerp(0.75, 0.55, four) * a + s * a * 0.008); z -= run * s * fast * 0.030 * a * (1 - v) * (1 + flee * 0.5); z += run * s * fast * 0.014 * a * v;
          fp += run * (lerp(1.0, 2.0, fast) * a * (1 - v) - 0.45 * a * v);
        } else fp += run * fast * 0.5 * smooth(0.55, 1, foot.u);
        x *= 1 + stand * 0.04 - fast * 0.08;
        z += stand * s * -0.002 + calm * s * 0.002;
        if (air > 0.01) { z += air * s * -0.045; y += air * s * 0.030; fp += air * 1.7; }
        if (inn > 0.01) { const k2 = Math.sin(time * 22 + L.sx * 1.5) * (1 - smooth(0.6, 1.1, ht)); y += inn * s * (0.020 - 0.075 * smooth(0.45, 0.9, ht) + 0.006 * k2); z += inn * s * (0.030 * smooth(0.3, 0.9, ht) - 0.015 + 0.012 * k2); fp += inn * 1.9; }
      }
      if (caught > 0.01) {
        const k = time * 26 + L.sx * 2 + (f ? 2 : 0), d = sway * 0.0016 + sway2 * 0.001 * L.sx;
        z += s * (fight * (f ? 0.006 : 0.020) * Math.sin(k) + caught * (f ? -0.002 : -0.012) + limp * d);
        y += s * (fight * 0.008 * Math.cos(k) + caught * (f ? -0.003 : -0.006) - limp * (f ? 0.005 : 0.008));
        x *= 1 + fight * 0.25; fp += fight * 0.8 * Math.sin(k + 1) + limp * (f ? 0.5 : 1.25);
      }
      L.ik.solve(x, y, z, fp, splay + L.sx * (fight * 0.30 + caught * 0.05));
    }

    // burrow mouth and thrown sand
    const open = dive;
    hole.visible = lip.visible = open > 0.02;
    if (hole.visible) { const r = 0.040 * s * smooth(0, 0.6, open); hole.position.set(0, 0.0008, 0.064 * s); hole.scale.set(r * 0.86, 1, r); lip.position.set(0, 0, 0.064 * s); lip.scale.set(r * 0.98, r, r * 1.1); }
    const spray = Math.max(sift, dig * (1 - smooth(0.7, 1.3, ht)));
    grains.visible = near && spray > 0.05;
    if (grains.visible) {
      for (let i = 0; i < NG; i++) {
        const c = time * 2.6 + i / NG, k = c % 1, r1 = hash(i * 3 + Math.floor(c)), r2 = hash(i * 5 + 1 + Math.floor(c)), sx = i & 1 ? 1 : -1, back = dive > 0.5 ? 1 : 0;
        gp.set(sx * (0.008 + 0.022 * k * (0.4 + r1)) * s, (0.001 + 4 * k * (1 - k) * (0.006 + 0.016 * r2 + back * 0.02)) * s, (0.036 + (r2 - 0.5) * 0.02 - k * (0.012 + back * 0.05)) * s);
        const g = (0.0009 + 0.0009 * r1) * s * spray * (1 - k * 0.5); M.compose(gp, Q, gs.set(g, g, g)); grains.setMatrixAt(i, M);
      }
      grains.instanceMatrix.needsUpdate = true;
    }
  }
  update(0, { speed: 0, state: 'move' });
  let dead = false;
  return {
    group: inst.group, kind: 'krat', length: spec.length, update,
    lod(d) { inst.lod(d); near = d <= 14; if (!near) grains.visible = false; },
    dispose() { if (dead) return; dead = true; grains.dispose(); freeProps(); inst.dispose(); },
  };
}
