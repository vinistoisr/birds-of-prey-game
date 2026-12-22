// One skinned coat from face to tail base, so the neck stays closed and feathered at every head angle.
import * as THREE from 'three';
import { coatBuilder } from './feathers.js';
import { outlineAt, surfaceX } from './species.js';
import { clamp, lerp, smooth, vnoise } from '../lib/noise.js';

const cat = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

export function eyeCentres(S) {
  const E = S.eye, x = (E.x ?? surfaceX(S.profile, E.z, E.y)) - E.inset;
  return [new THREE.Vector3(x, E.y, E.z), new THREE.Vector3(-x, E.y, E.z)];
}

/** the body outline as a surface over (arc length from the face, angle from the top) */
function bodySurface(S) {
  const R = S.profile, T = [];
  const g = (k) => R[clamp(k, 0, R.length - 1)];
  for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < 8; j++) T.push(R[0].map((_, k) => cat(g(i - 1)[k], g(i)[k], g(i + 1)[k], g(i + 2)[k], j / 8)));
  T.push(R[R.length - 1]);
  const acc = [0]; for (let i = 1; i < T.length; i++) { const a = T[i - 1], b = T[i]; acc.push(acc[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], (b[2] + b[3] + b[4] - a[2] - a[3] - a[4]) / 3)); }
  const len = acc[acc.length - 1], o = [0, 0, 0, 0, 0];
  const row = (s) => {
    let lo = 0, hi = T.length - 1; const c = clamp(s, 0, len);
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (acc[m] > c) hi = m; else lo = m; }
    const t = (c - acc[lo]) / (acc[hi] - acc[lo] || 1); for (let k = 0; k < 5; k++) o[k] = lerp(T[lo][k], T[hi][k], t);
    if (s > len) o[0] -= s - len;
    if (s < 0) { const k = clamp(1 + s / 0.008); o[2] *= k; o[3] *= k; o[4] *= k; }
    return o;
  };
  const eyes = eyeCentres(S), E = S.eye;
  const at = (s, a, out) => {
    const [z, yc, w, up, dn] = row(s), ca = Math.cos(a); out.set(Math.sin(a) * w, yc + ca * (ca > 0 ? up : dn), z);
    for (const e of eyes) {
      if (E.brow) { // supraorbital shelf, the raptor scowl
        const dx = out.x - e.x, dy = out.y - (e.y + E.r * 1.25), dz = (out.z - e.z) * 0.7, k = Math.exp(-(dx * dx + dy * dy + dz * dz) / (E.r * E.r * 0.85));
        out.x += Math.sign(e.x) * k * E.brow * 0.85; out.y += k * E.brow * 0.45;
      }
      const d = out.distanceTo(e); if (d < E.r * 1.25) out.x -= Math.sign(e.x) * (1 - d / (E.r * 1.25)) * E.r * 0.25;
    }
    return out;
  };
  return { at, row, len, flip: false, h: 0.002, k: 0.03, eyes };
}

export function createPlumage(S, q, mat, rnd, parent) {
  const surf = bodySurface(S), H = S.head, [n0, n1] = H.neck, o = {};
  // ---- bones: torso, two neck joints, head
  const yc = (z) => outlineAt(S.profile, z, o).y;
  const pivots = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, yc(n0 - 0.02), n0 - 0.02), new THREE.Vector3(0, yc((n0 + n1) / 2), (n0 + n1) / 2), new THREE.Vector3(0, H.c[1] - 0.008, lerp(n1, H.c[2], 0.45))];
  const bones = pivots.map((p, i) => { const b = new THREE.Bone(); b.position.copy(p); if (i) b.position.sub(pivots[i - 1]); return b; });
  bones[0].add(bones[1]); bones[1].add(bones[2]); bones[2].add(bones[3]);
  const span = H.c[2] - n0, ctrl = [n0 - span * 0.85, n0 - span * 0.18, n1 - span * 0.02, H.c[2] + span * 0.1];
  surf.weights = (p, i4, w4) => {
    let k = 0; while (k < 2 && p.z > ctrl[k + 1]) k++; const t = smooth(0, 1, (p.z - ctrl[k]) / (ctrl[k + 1] - ctrl[k]));
    i4[0] = k; i4[1] = k + 1; i4[2] = i4[3] = 0; w4[0] = 1 - t; w4[1] = t; w4[2] = w4[3] = 0;
  };
  // ---- coat
  const bare = surf.eyes.map((p) => ({ p, r: S.eye.r * 1.22 }));
  if (S.beak.gape) { const B = S.beak; for (const x of [1, -1]) for (let k = 0; k <= 8; k++) { const z = B.pos[2] + lerp(0.14, -0.29, k / 8) * B.L, y = B.pos[1] + lerp(-0.17, -0.28, k / 8) * B.D; bare.push({ p: new THREE.Vector3(x * (surfaceX(S.profile, z, y) + 0.001), y, z), r: B.D * 0.085 }); } }
  const coat = coatBuilder(true), paint = { c: new THREE.Color(), fx: new THREE.Vector4() };
  const size = (z) => { const C = S.coat; let i = 0; while (i < C.length - 2 && C[i + 1][0] > z) i++; const t = clamp((C[i][0] - z) / (C[i][0] - C[i + 1][0])); return [lerp(C[i][1], C[i + 1][1], t), lerp(C[i][2], C[i + 1][2], t), lerp(C[i][3], C[i + 1][3], t)]; };
  const owl = S.eye.x !== undefined, faceZ = owl ? H.c[2] + 0.024 : 9;
  coat.shell(surf, -0.008, surf.len, 90, 0, Math.PI * 2, 48, -0.0004, paint, (P, N) => { S.paint(P.x, P.y, P.z, N.y, 0.3 + 0.4 * vnoise(P.x * 160 + P.y * 90, P.z * 160), paint.c, paint.fx); paint.c.multiplyScalar(0.88); paint.fx.w = 0; });
  const P = new THREE.Vector3(), Q = new THREE.Vector3(), beakAt = new THREE.Vector3(...S.beak.pos);
  const thin = 1 / Math.sqrt(clamp(q.density ?? 1, 0.35, 1));
  let row = 0;
  for (let s = 0.0015; s < surf.len - 0.004; row++) {
    const z = surf.row(s)[0]; let [l, w, lift] = size(z); l *= Math.sqrt(thin); w *= thin;
    const [, , rw, up, dn] = surf.row(s); const circ = Math.PI * (rw * 2 + up + dn) * 0.98; const n = Math.max(8, Math.round(circ / (w * 0.56)));
    const hk = z > S.hackle[0] && z < S.hackle[1];
    for (let j = 0; j < n; j++) {
      const a = ((j + (row % 2) * 0.5 + (rnd() - 0.5) * 0.45) / n) * Math.PI * 2, sj = Math.max(0.001, s + (rnd() - 0.5) * l * 0.16);
      surf.at(sj, a, P); if (P.z > faceZ && Math.abs(P.x) < 0.052 && P.y > 0.030 && P.y < 0.098) continue;
      let L = l * (0.85 + rnd() * 0.3), W = w * (0.9 + rnd() * 0.3), tip = lift * (0.6 + rnd() * 0.9);
      if (hk && Math.cos(a) > -0.45) { L *= 1.05 + rnd() * 0.45; W *= 0.55 + rnd() * 0.25; tip *= 1.0 + rnd() * 0.9; } // loose, ragged hackles
      if (P.distanceTo(beakAt) < S.beak.D * 0.34) continue;
      let cut = 1; for (let k = 0; k <= 5; k++) { surf.at(sj + L * k / 5, a, Q); if (bare.some((e) => Q.distanceTo(e.p) < e.r)) { cut = (k - 1) / 5; break; } }
      if (cut < 0.15) continue; L *= cut; if (cut < 1) tip *= 0.3;
      surf.at(sj, a + 0.03, Q); const radius = Math.max(0.004, Q.distanceTo(P) / 0.03);
      const jitter = rnd(); S.paint(P.x, P.y, P.z, clamp((P.y - surf.row(sj)[1]) / 0.03, -1, 1), jitter, paint.c, paint.fx);
      coat.feather(surf, sj, a, L, ((rnd() - 0.5) * L * (hk ? 0.5 : 0.22)) / radius, 0, Math.min(1.3, (W * 1.12) / radius), 0.0002, tip, Math.min(0.0024, W * 0.055), paint);
    }
    s += l * 0.3;
  }
  if (S.beak.gape) { // fleshy mouth line running back under the eye, with the dark slit along it
    const B = S.beak, slit = new THREE.Color('#2a1606');
    const sAt = (z) => { let lo = 0, hi = surf.len; for (let k = 0; k < 24; k++) { const m = (lo + hi) / 2; if (surf.row(m)[0] > z) lo = m; else hi = m; } return lo; };
    for (const side of [1, -1]) for (const [half, lift, col] of [[0.075, 0.0009, B.gape], [0.014, 0.0012, slit]]) {
      const patch = { flip: false, h: 0.02, k: 0.1, weights: surf.weights, at: (u, v, out) => {
        const t = clamp(u), z = B.pos[2] + lerp(0.30, -0.27, t) * B.L, y = B.pos[1] + (-0.16 - 0.13 * t * t) * B.D, s = sAt(z), r = surf.row(s), ry = r[1], ry2 = y > ry ? r[3] : r[4], rw = r[2];
        const ang = Math.acos(clamp((y - ry) / ry2, -1, 1)), wide = half * B.D * Math.sin(Math.PI * clamp(0.12 + t * 0.86));
        return surf.at(s, side * ang + (v * wide) / Math.max(0.006, Math.hypot(rw * Math.cos(ang), ry2 * Math.sin(ang))), out);
      } };
      paint.c.copy(col); paint.fx.set(0, 0, 0, 0); coat.shell(patch, 0, 1, 14, -1, 1, 4, lift, paint);
    }
  }
  const geo = coat.build(); const mesh = new THREE.SkinnedMesh(geo, mat); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.name = 'coat';
  parent.add(bones[0], mesh); parent.updateMatrixWorld(true); const skeleton = new THREE.Skeleton(bones); mesh.bind(skeleton);
  return { mesh, geo, skeleton, root: bones[0], neck1: bones[1], neck2: bones[2], head: bones[3], pivot: pivots[3], surf };
}
