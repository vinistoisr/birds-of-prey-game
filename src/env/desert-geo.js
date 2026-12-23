// Procedural desert plants and stone. Every builder returns one geometry with albedo and shading data per vertex.
import * as THREE from 'three';
import { mulberry, fbm, lerp, clamp } from '../lib/noise.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0), C = new THREE.Color();

class B {
  constructor() { this.pos = []; this.nrm = []; this.col = []; this.dat = []; this.idx = []; }
  get n() { return this.pos.length / 3; }
  v(p, n, c, rib = 0, spine = 0, sway = 0, rad = 0) { this.pos.push(p.x, p.y, p.z); this.nrm.push(n.x, n.y, n.z); this.col.push(c.r, c.g, c.b); this.dat.push(rib, spine, sway, rad); }
  /** a triangle with one flat normal */
  tri(a, b, c, col, spine = 0, sway = 0) {
    const n = V().subVectors(b, a).cross(V().subVectors(c, a)).normalize(), o = this.n;
    this.v(a, n, col, 0, spine, sway); this.v(b, n, col, 0, spine, sway); this.v(c, n, col, 0, spine, sway); this.idx.push(o, o + 1, o + 2);
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('aCol', new THREE.Float32BufferAttribute(this.col, 3)); g.setAttribute('aData', new THREE.Float32BufferAttribute(this.dat, 4));
    g.setIndex(this.idx); g.computeBoundingSphere(); return g;
  }
}

const hex = (h) => new THREE.Color(h);

/** tube along points. o: ribs, ribDepth, spine, sway, thin (grow with distance), cap ('dome' | 'flat' | null) */
function tube(b, pts, radii, sides, col, o = {}) {
  const { ribs = 0, depth = 0, spine = 0, sway = 0, thin = false, cap = null, shade = null } = o;
  const base = b.n, t = V(), a = V(), s = V(), n = V(), p = V(), c = new THREE.Color();
  const N = pts.length;
  for (let i = 0; i < N; i++) {
    t.subVectors(pts[Math.min(i + 1, N - 1)], pts[Math.max(i - 1, 0)]).normalize();
    if (!i) a.crossVectors(Math.abs(t.y) > 0.95 ? V(1, 0, 0) : UP, t).normalize(); else a.addScaledVector(t, -a.dot(t)).normalize();
    s.crossVectors(t, a);
    for (let j = 0; j <= sides; j++) {
      const w = (j % sides) / sides, q = w * Math.PI * 2, ph = (j / sides) * ribs * Math.PI * 2;
      n.copy(a).multiplyScalar(Math.cos(q)).addScaledVector(s, Math.sin(q));
      const ribbed = ribs && depth && sides >= ribs * 2, r = radii[i] * (ribbed ? 1 + depth * (Math.cos(ph) > 0 ? 1 : -1) : 1);
      p.copy(pts[i]).addScaledVector(n, r);
      c.copy(col); if (shade) shade(c, i / (N - 1), w, pts[i]);
      if (ribbed) c.multiplyScalar(Math.cos(ph) > 0 ? 1.1 : 0.8);
      b.v(p, n, c, ribs ? ph + 1e-3 : 0, spine, sway * (i / (N - 1)), thin ? radii[i] : 0);
    }
  }
  for (let i = 0; i < N - 1; i++) for (let j = 0; j < sides; j++) { const k = base + i * (sides + 1) + j, m = k + sides + 1; b.idx.push(k, k + 1, m, k + 1, m + 1, m); }
  if (o.spikes) { // real spines on the top stretch, where the bird and the camera come close
    const rnd = mulberry(77), top = pts[N - 1].y, e = V(), u = V(), q0 = V();
    for (let k = Math.floor(top * 13); (k + 0.5) / 13 > top - o.spikes; k--) {
      const y = (k + 0.5) / 13; if (y > top) continue; let i = N - 2; while (i > 0 && pts[i].y > y) i--;
      const f = (y - pts[i].y) / (pts[i + 1].y - pts[i].y), r = (radii[i] + (radii[i + 1] - radii[i]) * f) * (1 + depth);
      q0.lerpVectors(pts[i], pts[i + 1], f);
      for (let g = 0; g < ribs; g++) {
        const w = (g / ribs) * Math.PI * 2; n.copy(a).multiplyScalar(Math.cos(w)).addScaledVector(s, Math.sin(w)).normalize(); u.crossVectors(UP, n).normalize();
        p.copy(q0).addScaledVector(n, r - 0.002);
        for (let m = 0; m < 6; m++) {
          const x = (rnd() - 0.5) * 2.2, z = (rnd() - 0.62) * 2, L = 0.022 + rnd() * rnd() * 0.05;
          e.copy(n).addScaledVector(u, x).addScaledVector(UP, z).normalize().multiplyScalar(L).add(p); const h = u.clone().multiplyScalar(0.0016).addScaledVector(UP, x * 0.0012);
          b.tri(p.clone().sub(h), p.clone().add(h), e.clone(), hex(m & 1 ? 0xe6d6a4 : 0xb79a62), 0.8);
        }
      }
    }
  }
  if (cap) {
    const end = pts[N - 1], R = radii[N - 1];
    t.subVectors(end, pts[N - 2]).normalize(); a.crossVectors(Math.abs(t.y) > 0.95 ? V(1, 0, 0) : UP, t).normalize(); s.crossVectors(t, a);
    // rings closing toward the tip
    const rings = cap === 'dome' ? [[0.9, 0.42], [0.62, 0.74], [0.3, 0.9]] : [[0.95, 0.17], [0.82, 0.32], [0.58, 0.43], [0.3, 0.49]]; // a shallow woolly dome
    let prev = base + (N - 1) * (sides + 1);
    for (const [rr, h] of rings) {
      const o2 = b.n;
      for (let j = 0; j <= sides; j++) {
        const q = ((j % sides) / sides) * Math.PI * 2, ph = (j / sides) * ribs * Math.PI * 2;
        n.copy(a).multiplyScalar(Math.cos(q)).addScaledVector(s, Math.sin(q));
        const rib = cap === 'flat' && sides >= ribs * 2 ? 1 + 0.075 * rr * (Math.cos(ph) > 0 ? 1 : -1) : 1; // ribs run on over the crown
        p.copy(end).addScaledVector(n, R * rr * rib).addScaledVector(t, R * h);
        n.multiplyScalar(cap === 'dome' ? rr : rr * rr * 0.9).addScaledVector(t, cap === 'dome' ? h : 1 - rr * 0.6).normalize();
        c.copy(col); if (cap === 'flat') { if (rib < 1) c.multiplyScalar(0.82); c.lerp(hex(0xa8976a), clamp(0.75 - rr) * 1.1); } // wool toward the middle
        b.v(p, n, c, ribs ? ph + 1e-3 : 0, spine, sway);
      }
      for (let j = 0; j < sides; j++) { const k = prev + j, m = o2 + j; b.idx.push(k, k + 1, m, k + 1, m + 1, m); }
      prev = o2;
    }
    const tip = b.n; c.copy(col); if (cap === 'flat') c.lerp(hex(0xa8976a), 0.8);
    b.v(p.copy(end).addScaledVector(t, cap === 'dome' ? R * 0.96 : R * 0.5), t, c, 0, spine * 0.5, sway);
    for (let j = 0; j < sides; j++) b.idx.push(prev + j, prev + j + 1, tip);
  }
}

/** lumpy rounded form: rocks, fruit, cactus joints */
function blob(b, centre, rx, ry, rz, col, o = {}) {
  const { seg = 8, rows = 6, lump = 0, spine = 0, sway = 0, rib = 0, axis = null, seed = 0, flatTop = 0 } = o;
  const base = b.n, p = V(), n = V(), c = new THREE.Color(), Q = new THREE.Quaternion();
  if (axis) Q.setFromUnitVectors(UP, axis);
  for (let i = 0; i <= rows; i++) {
    const v = (i / rows) * Math.PI, sy = -Math.cos(v), sr = Math.sin(v);
    for (let j = 0; j <= seg; j++) {
      const u = ((j % seg) / seg) * Math.PI * 2, x = Math.cos(u) * sr, z = Math.sin(u) * sr;
      const k = 1 + (fbm(x * 1.7 + seed, z * 1.7 + sy * 2.3, 3) - 0.5) * lump;
      p.set(x * rx * k, sy * ry * k, z * rz * k); n.set(x / rx, sy / ry, z / rz).normalize();
      if (flatTop && sy * ry * k > flatTop) { p.y = flatTop; n.set(0, 1, 0); }
      if (axis) { p.applyQuaternion(Q); n.applyQuaternion(Q); }
      p.add(centre); c.copy(col);
      b.v(p, n, c, rib ? (j / seg) * rib * Math.PI * 2 + 1e-3 : 0, spine, sway);
    }
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < seg; j++) { const k = base + i * (seg + 1) + j, m = k + seg + 1; b.idx.push(k, m, k + 1, k + 1, m, m + 1); }
}

/** weathered rock: a lumpy rounded form, smooth normals mixed with a little of the face, horizontal joints on big ones */
function rock(b, centre, rx, ry, rz, col, det, seed, flatTop = 0) {
  const g = new THREE.IcosahedronGeometry(1, det), P = g.attributes.position, at = new Map(), ids = [], pts = [], c = new THREE.Color();
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), key = `${x.toFixed(4)},${y.toFixed(4)},${z.toFixed(4)}`;
    let k = at.get(key);
    if (k === undefined) {
      const joint = det > 1 ? Math.max(0, 1 - Math.abs(fbm(x * 0.8 + seed, y * 4.5 + z * 0.5, 2) - 0.5) * 14) * 0.09 : 0;
      const d = 0.74 + fbm(x * 1.5 + seed, z * 1.5 + y * 1.8, 3) * 0.56 + (det > 1 ? (fbm(x * 5 + y * 3, z * 5 - seed, 2) - 0.5) * 0.13 : 0) - joint;
      const q = V(Math.sign(x) * Math.abs(x) ** 0.75 * rx * d, Math.sign(y) * Math.abs(y) ** 0.75 * ry * d, Math.sign(z) * Math.abs(z) ** 0.75 * rz * d);
      if (flatTop && q.y > flatTop) q.y = flatTop;
      at.set(key, (k = pts.length)); pts.push({ p: q.add(centre), n: V(), shade: (0.82 + fbm(x * 2.3 + seed, y * 3.1 + z, 3) * 0.42) * (1 - joint * 3) });
    }
    ids.push(k);
  }
  const u = V(), w = V(), fn = [];
  for (let i = 0; i < ids.length; i += 3) {
    const A = pts[ids[i]], B2 = pts[ids[i + 1]], C2 = pts[ids[i + 2]], n = V().copy(u.subVectors(B2.p, A.p).cross(w.subVectors(C2.p, A.p)));
    A.n.add(n); B2.n.add(n); C2.n.add(n); fn.push(n.normalize());
  }
  const base = b.n;
  for (const o of pts) { o.n.normalize(); c.copy(col).multiplyScalar(o.shade); b.v(o.p, o.n, c); }
  for (const k of ids) b.idx.push(base + k);
  g.dispose();
}

// ---------------------------------------------------------------- saguaro
const SAG = hex(0x6f8c2c), SAG2 = hex(0x8a9a34);

/** a white flower crown with yellow centres and red buds */
function crownFlowers(b, top, R, rnd, k) {
  for (let i = 0; i < k; i++) {
    const a = rnd() * 6.283, d = Math.sqrt(rnd()) * R * 0.95, c = V(top.x + Math.cos(a) * d, top.y - d * d * 0.5 / R, top.z + Math.sin(a) * d), s = 0.075 + rnd() * 0.04;
    const out = V(Math.cos(a) * 0.6, 1, Math.sin(a) * 0.6).normalize(), x = V().crossVectors(out, V(1, 0, 0)).normalize(), z = V().crossVectors(x, out);
    for (let j = 0; j < 6; j++) {
      const q0 = (j / 6) * 6.283, q1 = q0 + 1.0;
      const pt = (q) => c.clone().addScaledVector(x, Math.cos(q) * s).addScaledVector(z, Math.sin(q) * s).addScaledVector(out, s * 0.6);
      b.tri(c, pt(q0), pt(q1), hex(0xf4ecd0));
    }
    blob(b, c.clone().addScaledVector(out, s * 0.35), s * 0.35, s * 0.3, s * 0.35, hex(0xf2b41e), { seg: 5, rows: 3 });
    if (i % 3 === 0) blob(b, c.clone().addScaledVector(x, s * 1.6), s * 0.4, s * 0.55, s * 0.4, hex(0x8c3a24), { seg: 5, rows: 3 });
  }
}

/** one saguaro flower, or a closed bud */
function crownFlower(b, c, out, s, bud) {
  if (bud) { blob(b, c, s * 0.55, s * 0.75, s * 0.55, hex(0x6f7a34), { seg: 6, rows: 4, axis: out }); return; }
  const x = V().crossVectors(out, V(0, 1, 0)).normalize(), z = V().crossVectors(x, out);
  for (let j = 0; j < 7; j++) {
    const pt = (q) => c.clone().addScaledVector(x, Math.cos(q) * s).addScaledVector(z, Math.sin(q) * s).addScaledVector(out, s * 0.5);
    b.tri(c, pt((j / 7) * 6.283), pt((j / 7) * 6.283 + 0.75), hex(0xf4ecd0));
  }
  blob(b, c.clone().addScaledVector(out, s * 0.3), s * 0.32, s * 0.25, s * 0.32, hex(0xf2b41e), { seg: 5, rows: 3 });
}

/** spec: {h, r, arms: [[azimuth, height fraction, reach, rise, radius factor]], holes, flowers, flat: 'crown' | armIndex} */
export function saguaro(spec, seed, lod) {
  const b = new B(), rnd = mulberry(seed), { h, r, arms = [], holes = 0, flowers = 0, flat = null } = spec;
  const near = lod === 0, ribs = 17, sides = near ? ribs * 4 : 9, depth = near ? 0.075 : 0;
  const skin = SAG.clone().lerp(SAG2, rnd()), rows = near ? 13 : 5;
  const shade = (c, t) => { c.lerp(hex(0x6b5a34), clamp(1 - t * 7) * 0.8); };
  const trunk = [], tr = [];
  const lean = (rnd() - 0.5) * 0.25;
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    trunk.push(V(Math.sin(t * 2.2) * lean * (flat === 'crown' ? 0.4 : 1), -0.3 + (h + 0.3) * t, Math.sin(t * 3.1) * lean * 0.5));
    tr.push(r * (t < 0.3 ? 0.86 + t * 0.47 : 1 + 0.06 * Math.sin(t * 9 + seed)) * (flat === 'crown' && t > 0.8 ? 1 - ((t - 0.8) / 0.2) ** 2 * 0.24 : 1));
  }
  tube(b, trunk, tr, sides, skin, { ribs, depth, spine: 1, cap: flat === 'crown' ? 'flat' : 'dome', shade, spikes: near && flat === 'crown' ? 2.6 : 0 });
  const tips = [];
  arms.forEach(([az, at, reach, rise, rk], k) => {
    const y = h * at, ax = Math.cos(az), az2 = Math.sin(az), R = r * rk, pts = [], rad = [];
    const n = near ? 11 : 6;
    for (let i = 0; i <= n; i++) {
      // out from the trunk, a round elbow, then straight up
      const t = i / n, bend = 0.45, u = Math.min(1, t / bend), w = Math.max(0, (t - bend) / (1 - bend));
      const x = t < bend ? reach * Math.sin(u * 1.5708) : reach + Math.sin(w * 2.6) * 0.08;
      const yy = t < bend ? (1 - Math.cos(u * 1.5708)) * reach * 0.8 : reach * 0.8 + w * rise;
      pts.push(V(ax * x, y + yy, az2 * x));
      rad.push(R * (t < 0.12 ? 0.72 : t < bend ? 0.84 + u * 0.16 : 1));
    }
    const flatArm = flat === k;
    tube(b, pts, rad, near ? sides : 8, skin, { ribs, depth, spine: 1, cap: flatArm ? 'flat' : 'dome' });
    tips.push({ p: flatArm ? pts[n].clone().add(V(0, R * 0.5, 0)) : pts[n], r: R, flat: flatArm });
  });
  if (near) for (let i = 0; i < holes; i++) {
    const a = rnd() * 6.283, y = h * (0.45 + rnd() * 0.38), t = clamp((y + 0.3) / (h + 0.3)), rr = r * 1.06;
    const c = V(Math.sin(t * 2.2) * lean + Math.cos(a) * rr, y, Math.sin(t * 3.1) * lean * 0.5 + Math.sin(a) * rr), out = V(Math.cos(a), 0, Math.sin(a));
    blob(b, c, 0.14, 0.03, 0.18, hex(0xa08a50), { seg: 9, rows: 4, axis: out });
    blob(b, c.clone().addScaledVector(out, 0.02), 0.085, 0.03, 0.115, hex(0x120a08), { seg: 9, rows: 4, axis: out });
  }
  const seats = flat === 'crown' ? [[trunk[rows], tr[rows]]] : tips.filter((t) => t.flat).map((t) => [t.p.clone().add(V(0, -t.r * 0.5, 0)), t.r]);
  if (near) for (const [c, R] of seats) {
    for (let i = 0; i < 51; i++) { // spine clusters on the rib ends round the shoulder
      const a = (Math.floor(i / 3) / 17) * 6.283 + (rnd() - 0.5) * 0.3, out = V(Math.cos(a), 0.5 + rnd(), Math.sin(a)).normalize();
      const p = V(c.x + Math.cos(a) * R * 0.95, c.y + R * 0.17, c.z + Math.sin(a) * R * 0.95), e = p.clone().addScaledVector(out, 0.05 + rnd() * 0.05);
      b.tri(p.clone().add(V(-Math.sin(a) * 0.004, 0, Math.cos(a) * 0.004)), p.clone().add(V(Math.sin(a) * 0.004, 0, -Math.cos(a) * 0.004)), e, hex(0xd8c890), 0.8);
    }
    for (let i = 0; i < 7; i++) { // white flowers and buds on the outer shoulder, clear of the feet
      const a = (i / 7) * 6.283 + rnd() * 0.5, at = V(c.x + Math.cos(a) * R * 0.98, c.y + R * 0.2, c.z + Math.sin(a) * R * 0.98);
      crownFlower(b, at, V(Math.cos(a), 0.8, Math.sin(a)).normalize(), 0.038 + rnd() * 0.012, i % 3 === 2);
    }
  }
  if (flowers && near) {
    if (flat !== 'crown') crownFlowers(b, V(trunk[rows].x, h + r * 0.9, trunk[rows].z), r * 0.85, rnd, flowers);
    for (const t of tips) if (!t.flat) crownFlowers(b, t.p.clone().add(V(0, t.r * 0.9, 0)), t.r * 0.85, rnd, Math.ceil(flowers * 0.6));
  }
  const g = b.geo();
  g.userData = { tips: tips.map((t) => t.p.clone()), crown: trunk[rows].clone().add(V(0, flat === 'crown' ? tr[rows] * 0.5 : 0, 0)), h, r };
  return g;
}

// ---------------------------------------------------------------- the rest of the plants
export function ocotillo(seed, lod) {
  const b = new B(), r = mulberry(seed), n = lod ? 7 : 13;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + r(), sp = 0.25 + r() * 0.75, L = 2.6 + r() * 2.2, seg = lod ? 3 : 7, pts = [], rad = [];
    for (let k = 0; k <= seg; k++) { const t = k / seg, x = sp * (t * 1.4 + t * t * 0.5); pts.push(V(Math.cos(a) * x + Math.sin(t * 5 + i) * 0.07, t * L * (1 - sp * 0.12), Math.sin(a) * x + Math.cos(t * 6 + i) * 0.07)); rad.push(lerp(0.05, 0.018, t)); }
    tube(b, pts, rad, lod ? 3 : 4, hex(0x5f6a34), { thin: true, sway: 0.6, spine: 0.5 });
    if (!lod) for (let k = 2; k < seg; k++) for (let j = 0; j < 3; j++) { // small leaves along the cane
      const p = pts[k].clone().lerp(pts[k + 1], r()), q = r() * 6.283, d = V(Math.cos(q), r() - 0.3, Math.sin(q)).multiplyScalar(0.09);
      b.tri(p, p.clone().add(d).add(V(0, 0.03, 0)), p.clone().add(d.multiplyScalar(0.8)).add(V(0.03, -0.02, 0.02)), hex(0x8ba32c), 0, 0.5);
    }
    // red flower spike at the tip
    const e = pts[seg], dir = e.clone().sub(pts[seg - 1]).normalize();
    blob(b, e.clone().addScaledVector(dir, 0.17), 0.085, 0.3, 0.085, hex(0xf0301a), { seg: lod ? 4 : 6, rows: 4, lump: 0.5, axis: dir, sway: 0.6, seed: i });
  }
  return b.geo();
}

export function barrel(seed, lod) {
  const b = new B(), r = mulberry(seed);
  blob(b, V(0, 0.36, 0), 0.38, 0.46, 0.38, hex(0x72862a).lerp(hex(0x8d7a28), r()), { seg: lod ? 10 : 40, rows: lod ? 6 : 12, spine: 1, rib: 20 });
  if (!lod) {
    for (let j = 0; j < 20; j++) for (let i = 1; i < 6; i++) { // curved red-gold spines
      const a = (j / 20) * 6.283, v = (i / 6) * 2.4 - 0.9, n = V(Math.cos(a) * Math.cos(v), Math.sin(v), Math.sin(a) * Math.cos(v));
      const p = V(n.x * 0.38, 0.36 + n.y * 0.46, n.z * 0.38), side = V(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(0.012);
      b.tri(p.clone().add(side), p.clone().sub(side), p.clone().addScaledVector(n, 0.1).add(V(0, -0.03, 0)), hex(0xd0662a), 0.7);
    }
    for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; blob(b, V(Math.cos(a) * 0.13, 0.81, Math.sin(a) * 0.13), 0.055, 0.075, 0.055, hex(i % 2 ? 0xf0b21c : 0xe88a14), { seg: 6, rows: 4 }); }
  }
  return b.geo();
}

export function cholla(seed, lod) {
  const b = new B(), r = mulberry(seed);
  tube(b, [V(0, -0.1, 0), V(0.03, 0.45, 0), V(-0.02, 0.95, 0.03)], [0.1, 0.085, 0.07], lod ? 5 : 8, hex(0x3a2a1c), { spine: 0.25 });
  const joint = (p, dir, len, depth) => {
    const c = p.clone().addScaledVector(dir, len * 0.5);
    blob(b, c, 0.085, len * 0.56, 0.085, hex(0x8c9a46), { seg: lod ? 5 : 8, rows: lod ? 4 : 6, lump: 0.45, axis: dir, spine: 1.5, seed: p.y * 9 });
    if (!lod) for (let i = 0; i < 22; i++) { // straw spines that catch the light
      const q = r() * 6.283, t = r(), s = V().crossVectors(dir, V(0.3, 0.1, 0.9)).normalize().applyAxisAngle(dir, q), base = p.clone().addScaledVector(dir, len * t).addScaledVector(s, 0.07);
      const side = V().crossVectors(dir, s).multiplyScalar(0.006);
      b.tri(base.clone().add(side), base.clone().sub(side), base.clone().addScaledVector(s, 0.08 + r() * 0.05), hex(0xf2dc9a), 0.9);
    }
    if (depth > 0) for (let k = 0; k < 2; k++) {
      const d = dir.clone().add(V((r() - 0.5) * 1.6, 0.25 + r() * 0.5, (r() - 0.5) * 1.6)).normalize();
      joint(p.clone().addScaledVector(dir, len * 0.9), d, len * (0.65 + r() * 0.3), depth - 1);
    }
  };
  for (let i = 0; i < 4; i++) { const a = i * 1.7 + r(); joint(V(0, 0.55 + i * 0.13, 0), V(Math.cos(a) * 0.8, 0.55 + r() * 0.5, Math.sin(a) * 0.8).normalize(), 0.34 + r() * 0.12, lod ? 1 : 2); }
  return b.geo();
}

export function pear(seed, lod) {
  const b = new B(), r = mulberry(seed);
  const pad = (p, yaw, tilt, s, depth) => {
    const axis = V(Math.sin(tilt) * Math.cos(yaw), Math.cos(tilt), Math.sin(tilt) * Math.sin(yaw));
    const c = p.clone().addScaledVector(axis, s * 0.9);
    const col = hex(0x718f3a).lerp(hex(r() < 0.2 ? 0x8a5a7a : 0x93a040), r() * 0.8);
    // a flattened disc facing its own way
    const face = yaw + (r() - 0.5) * 2.4, g = V(Math.cos(face), 0, Math.sin(face)); g.addScaledVector(axis, -g.dot(axis)).normalize();
    const side = V().crossVectors(axis, g), seg = lod ? 8 : 16, P = V(), N = V();
    for (const f of [1, -1]) {
      const base = b.n;
      const rings = lod ? [[1, 0], [0.6, 0.8]] : [[1, 0], [0.86, 0.6], [0.55, 0.92], [0.25, 1]];
      for (const [rr, th] of rings) for (let j = 0; j <= seg; j++) {
        const q = (j / seg) * 6.283;
        P.copy(c).addScaledVector(side, Math.cos(q) * s * 0.7 * rr).addScaledVector(axis, Math.sin(q) * s * rr).addScaledVector(g, f * th * 0.055);
        N.copy(g).multiplyScalar(f * (1.05 - rr)).addScaledVector(side, Math.cos(q) * rr * 0.8).addScaledVector(axis, Math.sin(q) * rr * 0.8).normalize();
        b.v(P, N, col, 0, 0.55, 0.05);
      }
      for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < seg; j++) { const k = base + i * (seg + 1) + j, m = k + seg + 1; if (f > 0) b.idx.push(k, k + 1, m, k + 1, m + 1, m); else b.idx.push(k, m, k + 1, k + 1, m, m + 1); }
      const mid = b.n; b.v(P.copy(c).addScaledVector(g, f * 0.058), N.copy(g).multiplyScalar(f), col, 0, 0.3, 0.05);
      const last = base + (rings.length - 1) * (seg + 1);
      for (let j = 0; j < seg; j++) if (f > 0) b.idx.push(last + j, last + j + 1, mid); else b.idx.push(last + j + 1, last + j, mid);
    }
    const top = c.clone().addScaledVector(axis, s * 0.86);
    if (depth > 0) for (let k = 0; k < 2; k++) pad(c.clone().addScaledVector(axis, s * 0.55).addScaledVector(side, (k - 0.5) * s * 0.7), yaw + (r() - 0.5) * 2.5, (r() - 0.5) * 1.5, s * (0.72 + r() * 0.2), depth - 1);
    else if (r() < 0.75) for (let k = 0; k < 4; k++) blob(b, top.clone().addScaledVector(side, (k - 1.5) * s * 0.2).add(V(0, 0.02 - Math.abs(k - 1.5) * 0.02, 0)), 0.04, 0.065, 0.04, hex(0xc4146a), { seg: lod ? 4 : 6, rows: 4 });
  };
  for (let i = 0; i < 5; i++) { const a = i * 2.4 + r(); pad(V(Math.cos(a) * 0.32 * r(), -0.08, Math.sin(a) * 0.32 * r()), a, 0.25 + r() * 0.8, 0.2 + r() * 0.1, i < 3 ? 2 : 1); }
  return b.geo();
}

/** fine foliage: many small leaves on a few stems. Far copies use fewer and larger leaves */
function foliage(b, rnd, centre, rx, ry, rz, count, size, cols, sway, wide = 0.34) {
  const col = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const u = rnd() * 6.283, v = Math.acos(2 * rnd() - 1), d = 0.45 + 0.55 * Math.sqrt(rnd());
    const n = V(Math.sin(v) * Math.cos(u), Math.cos(v), Math.sin(v) * Math.sin(u)), p = V(centre.x + n.x * rx * d, centre.y + n.y * ry * d, centre.z + n.z * rz * d);
    const x = V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(size), y = V().crossVectors(x, n).normalize().multiplyScalar(size * wide);
    col.copy(cols[(rnd() * cols.length) | 0]).multiplyScalar(0.7 + 0.5 * d + (n.y > 0 ? 0.12 : -0.12));
    const o = b.n;
    // the normal follows the crown's shape, so the mass is lit as one soft volume
    for (const q of [p.clone().add(x), p.clone().add(y), p.clone().sub(x), p.clone().sub(y)]) b.v(q, n, col, 0, 0.12, sway);
    b.idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
}

export function paloVerde(seed, lod) {
  const b = new B(), r = mulberry(seed), bark = hex(0x7f9a38);
  const tips = [];
  const limb = (p, dir, len, rad, depth) => {
    const mid = p.clone().addScaledVector(dir, len * 0.55).add(V((r() - 0.5) * len * 0.35, (r() - 0.3) * len * 0.2, (r() - 0.5) * len * 0.35)), end = mid.clone().addScaledVector(dir, len * 0.45).add(V((r() - 0.5) * len * 0.3, len * 0.12, (r() - 0.5) * len * 0.3));
    tube(b, [p, mid, end], [rad, rad * 0.75, rad * 0.5], lod ? 4 : depth > 1 ? 8 : 5, bark, { thin: true });
    if (depth <= 0) { tips.push(end); return; }
    for (let k = 0; k < 3; k++) limb(k ? mid.clone().lerp(end, k * 0.5) : end, V(dir.x + (r() - 0.5) * 1.5, 0.45 + r() * 0.6, dir.z + (r() - 0.5) * 1.5).normalize(), len * 0.68, rad * 0.5, depth - 1);
  };
  for (let i = 0; i < 3; i++) { const a = i * 2.1 + r(); limb(V(Math.cos(a) * 0.15, -0.2, Math.sin(a) * 0.15), V(Math.cos(a) * 0.65, 0.8, Math.sin(a) * 0.65).normalize(), 2.0 + r() * 0.5, 0.17, 2); }
  const cols = [hex(0x9aa82a), hex(0xc8b81e), hex(0x7f9430), hex(0xf0cc18)];
  for (let i = 0; i < tips.length; i += lod ? 2 : 1) foliage(b, r, tips[i], lod ? 1.0 : 0.7, lod ? 0.6 : 0.42, lod ? 1.0 : 0.7, lod ? 26 : 88, lod ? 0.2 : 0.085, cols, 0.7);
  return b.geo();
}

export function ironwood(seed, lod) {
  const b = new B(), r = mulberry(seed), bark = hex(0x5c4a40), tips = [];
  const limb = (p, dir, len, rad, depth) => {
    const mid = p.clone().addScaledVector(dir, len * 0.5).add(V((r() - 0.5) * len * 0.4, (r() - 0.5) * len * 0.2, (r() - 0.5) * len * 0.4)), end = mid.clone().addScaledVector(dir, len * 0.5).add(V((r() - 0.5) * len * 0.4, len * 0.05, (r() - 0.5) * len * 0.4));
    tube(b, [p, mid, end], [rad, rad * 0.72, rad * 0.5], lod ? 4 : depth > 1 ? 8 : 5, bark, { thin: true });
    if (depth <= 0) { tips.push(end); return; }
    for (let k = 0; k < 3; k++) limb(k ? mid.clone().lerp(end, k * 0.45) : end, V(dir.x + (r() - 0.5) * 1.8, 0.3 + r() * 0.5, dir.z + (r() - 0.5) * 1.8).normalize(), len * 0.66, rad * 0.52, depth - 1);
  };
  for (let i = 0; i < 2; i++) { const a = i * 3 + r(); limb(V(Math.cos(a) * 0.2, -0.2, Math.sin(a) * 0.2), V(Math.cos(a) * 0.45, 0.9, Math.sin(a) * 0.45).normalize(), 2.4 + r() * 0.5, 0.26, 2); }
  const cols = [hex(0x66744a), hex(0x87906a), hex(0x4f6038), hex(0x8a6e9a)];
  for (let i = 0; i < tips.length; i += lod ? 2 : 1) foliage(b, r, tips[i], lod ? 1.2 : 0.85, lod ? 0.75 : 0.55, lod ? 1.2 : 0.85, lod ? 30 : 100, lod ? 0.22 : 0.085, cols, 0.4);
  return b.geo();
}

/** bleached dead ironwood with one long limb to sit on. userData.perch is the top of that limb */
export function deadIronwood(seed, H, lod) {
  const b = new B(), r = mulberry(seed), wood = hex(0x8e7c70);
  const trunk = [V(0, -0.5, 0), V(0.2, H * 0.3, 0.05), V(-0.15, H * 0.58, -0.1), V(0.1, H * 0.82, 0)];
  tube(b, trunk, [0.52, 0.4, 0.32, 0.24], lod ? 6 : 28, wood, { cap: 'dome', ribs: 7, depth: 0.09 });
  const end = V(2.7, H, 0.3), arm = [trunk[3].clone().add(V(0, -0.3, 0)), V(1.0, H * 0.86 + 0.2, 0.05), V(1.9, H - 0.19, 0.2), end, V(3.4, H + 0.05, 0.45)];
  tube(b, arm, [0.22, 0.18, 0.15, 0.13, 0.06], lod ? 6 : 20, wood, { cap: 'dome', ribs: 5, depth: 0.07 });
  const spur = (p, d, l, rad, depth) => {
    const m = p.clone().addScaledVector(d, l * 0.55).add(V((r() - 0.5) * l * 0.4, (r() - 0.5) * l * 0.25, (r() - 0.5) * l * 0.4)), e = m.clone().addScaledVector(d, l * 0.45).add(V((r() - 0.5) * l * 0.4, (r() - 0.2) * l * 0.3, (r() - 0.5) * l * 0.4));
    tube(b, [p, m, e], [rad, rad * 0.62, 0.012], lod ? 3 : 6, wood, { thin: true });
    if (depth) for (let k = 0; k < 2; k++) spur(m.clone().lerp(e, k * 0.45), V(d.x + (r() - 0.5) * 1.5, d.y + (r() - 0.4), d.z + (r() - 0.5) * 1.5).normalize(), l * 0.55, rad * 0.45, depth - 1);
  };
  spur(trunk[1], V(-0.9, 0.3, 0.5).normalize(), 2.2, 0.2, 2);
  spur(trunk[2], V(-0.5, 0.55, -0.7).normalize(), 2.4, 0.18, 2);
  spur(trunk[2], V(0.2, 0.2, 0.95).normalize(), 1.6, 0.12, 1);
  spur(trunk[3], V(-0.55, 0.7, 0.25).normalize(), 1.7, 0.14, 1);
  spur(arm[2], V(0.2, -0.45, -0.9).normalize(), 1.0, 0.07, 1);
  const g = b.geo(); g.userData.perch = V(end.x, end.y + 0.13, end.z); return g;
}

/** creosote (kind 0, airy, dark, yellow flecks) and bursage (kind 1, low grey-sage mound) */
export function shrub(kind, seed, lod) {
  const b = new B(), r = mulberry(seed);
  const creo = [hex(0x6a8628), hex(0x879a2e), hex(0xa6a838), hex(0xecc81c)], burs = [hex(0x8f9a78), hex(0xaaac86), hex(0x76825c), hex(0xbcb080)];
  if (lod === 2) {
    if (kind === 0) { for (let i = 0; i < 6; i++) { const a = i * 1.05 + r(), tip = V(Math.cos(a) * 0.7, 1.0 + r() * 0.6, Math.sin(a) * 0.7); tube(b, [V(0, -0.05, 0), tip.clone().multiplyScalar(0.55).add(V(0, 0.12, 0)), tip], [0.034, 0.022, 0.009], 3, hex(0x6a5440), { thin: true, sway: 0.5 }); foliage(b, r, tip, 0.4, 0.32, 0.4, 26, 0.12, creo, 0.8, 0.45); } foliage(b, r, V(0, 0.65, 0), 0.75, 0.5, 0.75, 40, 0.13, creo, 0.6, 0.45); }
    else foliage(b, r, V(0, 0.2, 0), 0.6, 0.34, 0.6, 210, 0.08, burs, 0.35, 0.42);
  } else if (lod) {
    // far copies: a few broad leaves round a solid heart
    if (kind === 0) foliage(b, r, V(0, 0.75, 0), 0.9, 0.7, 0.9, 34, 0.2, creo, 0.5, 0.75); else foliage(b, r, V(0, 0.2, 0), 0.55, 0.3, 0.55, 20, 0.16, burs, 0.3, 0.75);
  } else if (kind === 0) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 6.283 + r(), sp = 0.3 + r() * 0.9, h = 1.0 + r() * 0.9;
      const tip = V(Math.cos(a) * sp, h, Math.sin(a) * sp), mid = tip.clone().multiplyScalar(0.5).add(V((r() - 0.5) * 0.3, 0.18, (r() - 0.5) * 0.3));
      tube(b, [V(0, -0.05, 0), mid, tip], [0.034, 0.022, 0.009], 3, hex(0x6a5440), { thin: true, sway: 0.5 });
      foliage(b, r, tip, 0.34, 0.27, 0.34, 62, 0.06, creo, 0.8);
    }
    foliage(b, r, V(0, 0.65, 0), 0.75, 0.5, 0.75, 90, 0.09, creo, 0.6);
  } else foliage(b, r, V(0, 0.2, 0), 0.62, 0.36, 0.62, 420, 0.058, burs, 0.35);
  // shaded heart, so the middle does not show the sand through
  blob(b, V(0, kind ? 0.04 : 0.3, 0), lod === 1 ? (kind ? 0.44 : 0.6) : 0.24, lod === 1 ? (kind ? 0.24 : 0.42) : 0.15, lod === 1 ? (kind ? 0.44 : 0.6) : 0.24, hex(kind ? 0x7a7c54 : 0x46541a), { seg: lod === 1 ? 5 : 7, rows: lod === 1 ? 3 : 4, lump: 0.7, seed });
  return b.geo();
}

/** a fallen or standing cactus skeleton: bare woody ribs */
export function skeleton(seed, lod) {
  const b = new B(), r = mulberry(seed), H = 3 + r() * 2.5, n = lod ? 6 : 12;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283, pts = [], rad = [], top = H * (0.55 + r() * 0.45);
    for (let k = 0; k <= 4; k++) { const t = k / 4, w = 0.24 + t * t * (r() * 0.4); pts.push(V(Math.cos(a + t * 0.3) * w, t * top - 0.1, Math.sin(a + t * 0.3) * w)); rad.push(0.035 * (1 - t * 0.6)); }
    tube(b, pts, rad, lod ? 3 : 5, hex(0x9a7c5c), { thin: true });
  }
  tube(b, [V(0, -0.2, 0), V(0, H * 0.28, 0)], [0.32, 0.25], lod ? 6 : 10, hex(0x6a5238), { cap: 'flat' });
  return b.geo();
}

/** granite boulder, unit size; flat = height of a flat top for perches */
export function boulder(seed, det, flat = 0) {
  const b = new B();
  rock(b, V(0, 0, 0), 1, 0.85, 1, hex(0x98786a), det, seed, flat);
  return b.geo();
}

/** a small heap of stones */
export function stones(seed, lod) {
  const b = new B(), r = mulberry(seed);
  rock(b, V(0, 0.14, 0), 0.55, 0.36, 0.48, hex(0x8c6658), lod ? 0 : 2, seed);
  for (let i = 0; i < 3; i++) { const a = i * 2.2 + r(); rock(b, V(Math.cos(a) * 0.7, 0.04, Math.sin(a) * 0.7), 0.2 + r() * 0.18, 0.15, 0.22, hex(0x7a5850), lod ? 0 : 1, seed + i * 3); }
  return b.geo();
}

/** burrow mound with dark mouths at the foot of the spoil */
export function burrow(seed) {
  const b = new B(), r = mulberry(seed);
  const prof = [[0.05, 0.3], [0.45, 0.28], [0.8, 0.17], [1.15, 0.06], [1.55, -0.12]], seg = 20, P = V(), N = V(), c = new THREE.Color();
  for (let i = 0; i < prof.length; i++) for (let j = 0; j <= seg; j++) {
    const q = ((j % seg) / seg) * 6.283, k = 0.8 + fbm(Math.cos(q) * 2 + seed, Math.sin(q) * 2 + i, 2) * 0.45;
    P.set(Math.cos(q) * prof[i][0] * k, prof[i][1] * k, Math.sin(q) * prof[i][0] * k); N.set(Math.cos(q) * (i ? 0.35 : 0), 1, Math.sin(q) * (i ? 0.35 : 0)).normalize();
    c.copy(hex(0xb07c56)).multiplyScalar(0.85 + r() * 0.25);
    b.v(P, N, c);
  }
  for (let i = 0; i < prof.length - 1; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, m = a + seg + 1; b.idx.push(a, a + 1, m, a + 1, m + 1, m); }
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1 + r(), d = 0.62, out = V(Math.cos(a) * 0.75, 0.55, Math.sin(a) * 0.75).normalize(), p = V(Math.cos(a) * d, 0.22, Math.sin(a) * d);
    blob(b, p, 0.2, 0.05, 0.17, hex(0xc99468), { seg: 10, rows: 4, axis: out });
    blob(b, p.clone().addScaledVector(out, 0.035), 0.12, 0.035, 0.095, hex(0x0c0606), { seg: 10, rows: 4, axis: out });
  }
  for (let i = 0; i < 9; i++) { const a = r() * 6.283, d = 0.5 + r() * 1.0; rock(b, V(Math.cos(a) * d, 0.05, Math.sin(a) * d), 0.05 + r() * 0.07, 0.04, 0.06, hex(0x8a6450), 0, i); }
  return b.geo();
}

/** dry grass tuft for the view-following layer */
export function tuft(seed) {
  const b = new B(), r = mulberry(seed);
  for (let i = 0; i < 12; i++) {
    const a = r() * 6.283, d = r() * 0.12, sp = r() * 0.34, h = 0.22 + r() * 0.3, x = Math.cos(a), z = Math.sin(a);
    const p0 = V(x * d, 0, z * d), p1 = V(x * (d + sp * 0.5), h * 0.7, z * (d + sp * 0.5)), p2 = V(x * (d + sp), h, z * (d + sp));
    tube(b, [p0, p1, p2], [0.011, 0.008, 0.003], 3, hex(r() < 0.6 ? 0xd8b868 : r() < 0.5 ? 0xa89a54 : 0x8a7a50), { thin: true, sway: 1 });
  }
  return b.geo();
}
export function pebble(seed) {
  const b = new B(), r = mulberry(seed);
  for (let i = 0; i < 4; i++) rock(b, V((r() - 0.5) * 0.9, 0.004, (r() - 0.5) * 0.9), 0.025 + r() * 0.06, 0.014 + r() * 0.025, 0.025 + r() * 0.05, hex(r() < 0.5 ? 0x8c6a5c : 0xb8906e), 0, seed + i);
  return b.geo();
}
