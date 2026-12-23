// Wing: flight feathers hang off the joints; coverts and arm skin ride one airfoil grid rebuilt from those joints,
// so elbow and wrist stay closed. Past half fold everything blends to a shape laid along the flank.
import * as THREE from 'three';
import { surfaceX, outlineAt } from './species.js';
import { clamp, lerp, smooth } from '../lib/noise.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z); const D = Math.PI / 180;
const LP = [0.60, 0.64, 0.70, 0.77, 0.85, 0.93, 0.99, 1.0, 0.94, 0.82];
const CS = [0, 0.035, 0.10, 0.20, 0.34, 0.50, 0.68, 0.85, 1.0];
const NV = 33, NC = CS.length, NG = NV * NC; // grid nodes, top side then bottom side
const airfoil = (c) => Math.sqrt(Math.max(0, c)) * (1 - 0.86 * c) * 1.1;
// folded targets: [z offset from the shoulder in humerus lengths, angle up from the flank's widest line]
const F_LE = [[0.22, 62], [0.40, 34], [0.46, 2], [-0.1, -24], [-0.7, -18]];
const F_TE = [[-0.6, 74], [-1.6, 46], [-0.8, -20], [-0.8, -30], [-0.9, -18]];

export function createWing(S, q, side, { flightGeo, primMat, secMat, covMat, rnd, keep }) {
  const W = S.wing, k0 = W.sec / 0.345, group = new THREE.Group(); group.scale.x = side;
  const inst = (mat, n) => { const m = new THREE.InstancedMesh(flightGeo, mat, n); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(m); keep(m); return m; };
  const nP = 10, nS = W.nSec, nT = 6, nA = 3; const prim = inst(primMat, nP), sec = inst(secMat, nS + nT + nA);
  const Sh = V(...W.S), El = V(), Wr = V(), Ti = V();
  const bone = (yaw, el, len, from, out) => out.set(Math.cos(yaw) * Math.cos(el) * len, Math.cos(yaw) * Math.sin(el) * len, Math.sin(yaw) * len).add(from);

  // ---- points on the flank, used by the folded shape
  const o = {}, z0 = W.S[2], outN = (p, out) => { outlineAt(S.profile, p.z, o); const h = p.y > o.y ? o.up : o.dn; return out.set(Math.max(p.x, 0.01) / (o.w * o.w), (p.y - o.y) / (h * h), 0).normalize(); };
  const onBody = (z, ang, clear, out = V()) => { outlineAt(S.profile, z, o); const a = ang * D, h = a > 0 ? o.up : o.dn; return out.set(Math.max(0.010, o.w * Math.cos(a)) + clear, o.y + h * Math.sin(a) * 1.04, z); };
  const hug = (p, clear) => { outlineAt(S.profile, p.z, o); p.y = clamp(p.y, o.y - o.dn * 0.85, o.y + o.up + 0.012); p.x = Math.max(0.006, surfaceX(S.profile, p.z, p.y)) + clear; return p; };

  // ---- grid
  const G = new Float32Array(NG * 2 * 3), N = new Float32Array(NG * 2 * 3), folded = new Float32Array(NG * 2 * 3), foldN = new Float32Array(NG * 2 * 3);
  const st = Array.from({ length: 5 }, () => ({ L: V(), E: V(), up: V() }));
  const thick = [0.19, 0.16, 0.115, 0.07, 0.012].map((t) => t * W.sec), chord = [0.58, 0.54, 0.46, 0.30, 0.06].map((c) => c * W.sec);
  { const L = F_LE.map(([z, a]) => onBody(z0 + z * W.hum, a, 0)), E = F_TE.map(([z, a]) => onBody(z0 + z * W.hum, a, 0)), p = V(), nn = V();
    for (let i = 0; i < NV; i++) {
      const v = (i / (NV - 1)) * 4, j = Math.min(3, Math.floor(v)), t = v - j;
      for (let c = 0; c < NC; c++) for (let b = 0; b < 2; b++) {
        p.lerpVectors(L[j], L[j + 1], t).multiplyScalar(1 - CS[c]).addScaledVector(nn.lerpVectors(E[j], E[j + 1], t), CS[c]);
        hug(p, b ? 0.001 : 0.011 * k0 + airfoil(CS[c]) * 0.008); outN(p, nn); const k = (b * NG + i * NC + c) * 3; p.toArray(folded, k); if (b) nn.negate(); nn.toArray(foldN, k);
      }
    } }
  const a0 = V(), a1 = V(), up = V(), C = V(), dv = V(), dc = V(), nv = V();
  const at = (b, i, c) => (b * NG + i * NC + c) * 3;
  function buildGrid(k) {
    for (let i = 0; i < NV; i++) {
      const v = (i / (NV - 1)) * 4, j = Math.min(3, Math.floor(v)), t = v - j, A = st[j], B = st[j + 1];
      a0.lerpVectors(A.L, B.L, t); a1.lerpVectors(A.E, B.E, t); up.lerpVectors(A.up, B.up, t).normalize(); C.subVectors(a1, a0); const T = lerp(thick[j], thick[j + 1], t);
      for (let c = 0; c < NC; c++) {
        const u = CS[c], h = T * airfoil(u), top = (i * NC + c) * 3, bot = top + NG * 3, x = a0.x + C.x * u, y = a0.y + C.y * u, z = a0.z + C.z * u;
        G[top] = x + up.x * h; G[top + 1] = y + up.y * h; G[top + 2] = z + up.z * h; G[bot] = x - up.x * h * 0.35; G[bot + 1] = y - up.y * h * 0.35; G[bot + 2] = z - up.z * h * 0.35;
      }
    }
    if (k > 0) for (let i = 0; i < G.length; i++) G[i] += (folded[i] - G[i]) * k;
    for (let b = 0; b < 2; b++) for (let i = 0; i < NV; i++) {
      const v = (i / (NV - 1)) * 4, j = Math.min(3, Math.floor(v)), t = v - j; up.lerpVectors(st[j].up, st[j + 1].up, t).normalize();
      for (let c = 0; c < NC; c++) {
        const i0 = at(b, Math.max(0, i - 1), c), i1 = at(b, Math.min(NV - 1, i + 1), c), c0 = at(b, i, Math.max(0, c - 1)), c1 = at(b, i, Math.min(NC - 1, c + 1)), me = at(b, i, c);
        dv.set(G[i1] - G[i0], G[i1 + 1] - G[i0 + 1], G[i1 + 2] - G[i0 + 2]); dc.set(G[c1] - G[c0], G[c1 + 1] - G[c0 + 1], G[c1 + 2] - G[c0 + 2]); nv.crossVectors(dv, dc);
        if (nv.lengthSq() < 1e-12 || nv.dot(up) < 0) nv.copy(up); else nv.normalize();
        if (b) nv.negate();
        if (c < 2) nv.multiplyScalar(c ? 0.8 : 0.45).addScaledVector(dc.normalize(), c ? -0.45 : -0.9).normalize(); // rounded leading edge
        if (k > 0) { nv.x += (foldN[me] - nv.x) * k; nv.y += (foldN[me + 1] - nv.y) * k; nv.z += (foldN[me + 2] - nv.z) * k; nv.normalize(); }
        nv.toArray(N, me);
      }
    }
  }

  // ---- coverts and skin as weighted copies of grid nodes
  const refI = [], refW = [], lifts = [], col = [], fx = [], uv = [], rest = [], idx = [], c3 = new THREE.Color(), f4 = new THREE.Vector4();
  const spanLen = W.hum * 0.55 + W.ulna * 0.9 + W.hand * 0.95; // metres along the leading edge, spread
  const vert = (v, c, b, lift, u, t) => {
    if (c < 0) { c = -c; b = 1; lift = lift * 0.6; } // wrap round the leading edge
    const fv = clamp(v / 4) * (NV - 1), i = Math.min(NV - 2, Math.floor(fv)), tv = fv - i; let ci = 0; while (ci < NC - 2 && CS[ci + 1] < c) ci++; const tc = (c - CS[ci]) / (CS[ci + 1] - CS[ci]);
    const base = b * NG + i * NC + ci; refI.push(base, base + 1, base + NC, base + NC + 1); refW.push((1 - tv) * (1 - tc), (1 - tv) * tc, tv * (1 - tc), tv * tc); lifts.push(lift);
    col.push(c3.r, c3.g, c3.b); fx.push(f4.x, f4.y, f4.z, f4.w); uv.push(u, t); rest.push((v / 4) * spanLen, 0, c * W.sec * 0.6); return lifts.length - 1;
  };
  const tri = (a, b, c, under) => (under ? idx.push(a, c, b) : idx.push(a, b, c));
  for (let b = 0; b < 2; b++) { // skin
    const base = lifts.length;
    for (let i = 0; i < NV; i++) for (let c = 0; c < NC; c++) { S.covert(c < 3 ? 0 : c < 5 ? 1 : 2, (i / (NV - 1)) * 4, b === 1, 0.35, c3, f4); c3.multiplyScalar(0.85); f4.w = 0; vert((i / (NV - 1)) * 4, CS[c], b, 0, 0.3, 0.3); }
    for (let i = 0; i < NV - 1; i++) for (let c = 0; c < NC - 1; c++) { const a = base + i * NC + c; tri(a, a + NC, a + 1, b); tri(a + 1, a + NC, a + NC + 1, b); }
  }
  const dens = Math.sqrt(clamp(q.density ?? 1, 0.35, 1));
  // row, side, root chord position, chord length, width in metres (eagle), lift at root and tip
  const ROWS = [[3, 0, 0.44, 0.66, 0.030, 0.0008, 0.0032], [2, 0, 0.23, 0.40, 0.025, 0.0028, 0.0050], [1, 0, 0.09, 0.28, 0.020, 0.0046, 0.0062], [0, 0, 0.015, 0.18, 0.015, 0.0056, 0.0072], [0, 0, -0.045, 0.16, 0.014, 0.0062, 0.0080],
    [3, 1, 0.50, 0.44, 0.036, 0.0008, 0.0030], [2, 1, 0.28, 0.38, 0.030, 0.0020, 0.0040], [1, 1, 0.11, 0.30, 0.024, 0.0032, 0.0052], [0, 1, -0.03, 0.20, 0.017, 0.0040, 0.0060]];
  for (const [row, b, c0, len, wm, l0, l1] of ROWS) {
    const w = (wm * k0) / dens, n = Math.round(spanLen / (w * 0.52)), wv = (w / spanLen) * 4 * 1.12;
    for (let i = 0; i < n; i++) {
      const v = ((i + 0.5 + (rnd() - 0.5) * 0.5) / n) * 3.96, r = rnd(), lenj = len * (0.85 + rnd() * 0.3), cj = c0 + (rnd() - 0.5) * 0.04, skew = (rnd() - 0.5) * wv * 0.5 + wv * 0.25;
      S.covert(row, v, b === 1, r, c3, f4); const base = lifts.length;
      for (let j = 0; j <= 3; j++) for (let u = 0; u <= 2; u++) { const t = j / 3; vert(v + (u - 1) * 0.5 * wv + skew * t, cj + lenj * t, b, (l0 + (l1 - l0) * t * t + (u === 1 ? 0.0014 : 0)) * k0 + 0.0004, u / 2, t); }
      for (let j = 0; j < 3; j++) for (let u = 0; u < 2; u++) { const a = base + j * 3 + u; tri(a, a + 1, a + 3, b); tri(a + 1, a + 4, a + 3, b); }
    }
  }
  const nVerts = lifts.length, RI = new Uint16Array(refI), RW = new Float32Array(refW), LF = new Float32Array(lifts);
  const geo = new THREE.BufferGeometry(); const posA = new THREE.BufferAttribute(new Float32Array(nVerts * 3), 3).setUsage(THREE.DynamicDrawUsage), norA = new THREE.BufferAttribute(new Float32Array(nVerts * 3), 3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posA); geo.setAttribute('normal', norA);
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setAttribute('aFx', new THREE.Float32BufferAttribute(fx, 4)); geo.setAttribute('aRest', new THREE.Float32BufferAttribute(rest, 3)); geo.setIndex(idx);
  const cov = new THREE.Mesh(keep(geo), covMat); cov.castShadow = cov.receiveShadow = true; cov.frustumCulled = false; cov.name = 'coverts'; group.add(cov);
  function skin() {
    const P = posA.array, Q = norA.array;
    for (let i = 0; i < nVerts; i++) {
      const i4 = i * 4, a = RI[i4] * 3, b = RI[i4 + 1] * 3, c = RI[i4 + 2] * 3, d = RI[i4 + 3] * 3, wa = RW[i4], wb = RW[i4 + 1], wc = RW[i4 + 2], wd = RW[i4 + 3], l = LF[i], o3 = i * 3;
      const nx = N[a] * wa + N[b] * wb + N[c] * wc + N[d] * wd, ny = N[a + 1] * wa + N[b + 1] * wb + N[c + 1] * wc + N[d + 1] * wd, nz = N[a + 2] * wa + N[b + 2] * wb + N[c + 2] * wc + N[d + 2] * wd;
      P[o3] = G[a] * wa + G[b] * wb + G[c] * wc + G[d] * wd + nx * l; P[o3 + 1] = G[a + 1] * wa + G[b + 1] * wb + G[c + 1] * wc + G[d + 1] * wd + ny * l; P[o3 + 2] = G[a + 2] * wa + G[b + 2] * wb + G[c + 2] * wc + G[d + 2] * wd + nz * l;
      Q[o3] = nx; Q[o3 + 1] = ny; Q[o3 + 2] = nz;
    }
    posA.needsUpdate = norA.needsUpdate = true;
  }

  // ---- flight feathers. folded placement is fixed: [root, direction, normal, length]
  const fold = (root, target, len) => { const n = V(); outN(root, n); return { p: root, d: target.clone().sub(root).normalize(), n, l: len ?? target.distanceTo(root) }; };
  const tailZ = S.tail.base[2], tailTop = (z) => { outlineAt(S.profile, z, o); return o.y + o.up; };
  const fP = [], fS = [];
  for (let i = 0; i < nP; i++) {
    const t = i / (nP - 1), root = onBody(z0 + lerp(0.15, -0.75, t) * W.hum, lerp(-20, 0, t), 0.007 + 0.0007 * i), len = W.prim * LP[i] * 0.95;
    const tz = Math.max(tailZ - S.tail.len * lerp(0.55, 0.92, Math.sin(t * 2.2)), root.z - len);
    fP.push(fold(root, V(-0.006 + 0.022 * (1 - t), tailTop(tailZ) + 0.004 + 0.022 * t - (tz < tailZ ? 0.008 : 0), tz)));
  }
  for (let i = 0; i < nS; i++) { const t = i / (nS - 1), root = onBody(z0 - lerp(0.0, 1.0, t) * W.hum, lerp(-6, 46, t), 0.005 + 0.0004 * i); fS.push(fold(root, onBody(root.z - W.sec, lerp(-8, 40, t), 0.008 + 0.0004 * i), W.sec * lerp(1, 0.92, t))); }
  for (let i = 0; i < nT; i++) { const t = (i + 0.4) / nT, root = onBody(z0 + lerp(-0.85, 0.0, t) * W.hum, lerp(48, 72, t), 0.005 + 0.0005 * i); fS.push(fold(root, onBody(root.z - W.sec * 0.95, lerp(44, 68, t), 0.001), W.sec * lerp(0.92, 0.7, t))); }
  for (let i = 0; i < nA; i++) { const root = onBody(z0 + (0.1 - i * 0.05) * W.hum, 14 - i * 4, 0.006); fS.push(fold(root, onBody(root.z - W.sec * 0.3, 14 - i * 4, 0.006), W.sec * 0.2)); }
  const P = V(), dr = V(), nr = V(), x = V(), y = V(), m = new THREE.Matrix4(), scl = V(), L0 = V();
  const lay = (mesh, i, p, yaw, el, wd, ln, off, tw, f, k) => {
    dr.set(Math.cos(yaw) * Math.cos(el), Math.cos(yaw) * Math.sin(el), Math.sin(yaw)); nr.set(-Math.sin(el), Math.cos(el), 0); dr.addScaledVector(nr, tw); nr.addScaledVector(dr, -tw); P.copy(p).addScaledVector(nr, off);
    if (k > 0) { P.lerp(f.p, k); dr.lerp(f.d, k).normalize(); nr.lerp(f.n, k).normalize(); ln += (f.l - ln) * k; wd *= 1 - 0.12 * k; }
    x.crossVectors(nr, dr).normalize(); y.crossVectors(dr, x); m.makeBasis(x, y, dr).scale(scl.set(wd, ln, ln)).setPosition(P); mesh.setMatrixAt(i, m);
  };
  const last = new Float32Array(7).fill(1e9), E3 = V(), pat = V();
  const twDir = V(), twUp = V();
  const station = (j, L, B, yaw, el, tw) => {
    const s = st[j]; s.L.copy(L); twDir.set(Math.cos(yaw) * Math.cos(el), Math.cos(yaw) * Math.sin(el), Math.sin(yaw)); twUp.set(-Math.sin(el), Math.cos(el), 0);
    s.E.copy(twDir).addScaledVector(twUp, tw).normalize().multiplyScalar(chord[j]).add(B); s.up.copy(twUp).addScaledVector(twDir, -tw).normalize();
    pat.subVectors(B, L); s.L.addScaledVector(twUp, -tw * Math.max(0, -pat.z)); // the leading edge pitches about the bone
  };

  /** a: {fold, e0, e1, e2, twist, sweep, flex} */
  function update(a) {
    if (Math.abs(a.fold - last[0]) + Math.abs(a.e0 - last[1]) + Math.abs(a.e1 - last[2]) + Math.abs(a.e2 - last[3]) + Math.abs(a.twist - last[4]) + Math.abs(a.sweep - last[5]) + Math.abs(a.flex - last[6]) < 1e-4) return;
    last[0] = a.fold; last[1] = a.e0; last[2] = a.e1; last[3] = a.e2; last[4] = a.twist; last[5] = a.sweep; last[6] = a.flex;
    const f = a.fold, k = smooth(0.45, 0.98, f), sw = a.sweep;
    const hum = lerp(-18, -98, f) * D + sw * 0.25, uln = lerp(24, 84, f) * D + sw * 0.35, han = lerp(-7, -93, f) * D + sw; const roll = -f * f * 60 * D, e0 = a.e0 * (1 - f) + roll, e1 = a.e1 * (1 - f) + roll, e2 = a.e2 * (1 - f) + roll;
    bone(hum, e0, W.hum, Sh, El); bone(uln, e1, W.ulna, El, Wr); bone(han, e2, W.hand, Wr, Ti);
    const tw = a.twist * (1 - f);
    // covert stations: leading edge and the line the greater coverts reach to
    pat.subVectors(Wr, Sh); const te = clamp(E3.subVectors(El, Sh).dot(pat) / pat.lengthSq(), 0.2, 0.8);
    station(0, L0.copy(Sh).setZ(Sh.z + W.lead * 1.5), Sh, -96 * D + sw * 0.2, e0, tw * 0.5);
    L0.lerpVectors(Sh, Wr, te); L0.z = Math.max(L0.z, El.z) + W.lead * 1.1; station(1, L0, El, -92 * D + sw * 0.4, (e0 + e1) / 2, tw);
    station(2, L0.copy(Wr).setZ(Wr.z + W.lead * 1.1), Wr, lerp(-80, -92, f) * D + sw * 0.5, (e1 + e2) / 2, tw);
    E3.lerpVectors(Wr, Ti, 0.55); station(3, L0.copy(E3).setZ(E3.z + W.lead * 0.7), E3, lerp(-52, -92, f) * D + sw * 0.8, e2 + a.flex * 0.12 * (1 - f), tw);
    station(4, L0.copy(Ti).setZ(Ti.z + 0.004), Ti, lerp(-14, -92, f) * D + sw, e2 + a.flex * 0.25 * (1 - f), tw);
    buildGrid(k); skin();
    for (let i = 0; i < nP; i++) { const t = i / (nP - 1); L0.lerpVectors(Wr, Ti, 0.08 + t * 0.90); const yaw = lerp(lerp(-82, -10, Math.pow(t, 0.92)), lerp(-94, -90, t), Math.pow(f, 0.8)) * D + sw * lerp(0.4, 1, t), slot = W.slot * t * t; lay(prim, i, L0, yaw, e2 + (a.flex * (0.12 + slot * 0.45) * t) * (1 - f), W.primW * lerp(1.5, 0.94, Math.pow(t, 0.7)), W.prim * LP[i] * lerp(1, 0.92, f), -0.0009 * i * (1 - f) + f * 0.001 * i, tw, fP[i], k); }
    for (let i = 0; i < nS; i++) { const t = i / (nS - 1); L0.lerpVectors(Wr, El, t * 0.98); lay(sec, i, L0, lerp(lerp(-84, -98, t), -91, f) * D + sw * 0.4, lerp(e2, e1, clamp(t * 4)) - 0.02 * (1 - f), W.secW, W.sec * lerp(1, 0.96, t), 0.0003 * i * (1 - f), tw, fS[i], k); }
    for (let i = 0; i < nT; i++) { const t = (i + 0.4) / nT; L0.lerpVectors(El, Sh, t * 0.92); lay(sec, nS + i, L0, lerp(-97, -91, f) * D, lerp(e1, e0, clamp(t * 2)), W.secW * 1.05, W.sec * lerp(0.95, 0.66, t), 0.003 + 0.0006 * i, tw, fS[nS + i], k); }
    for (let i = 0; i < nA; i++) { L0.copy(Wr).setZ(Wr.z + W.lead * 0.8); lay(sec, nS + nT + i, L0, (-22 - i * 8) * D + sw * 0.6, e2, W.secW * 0.45, W.sec * (0.24 - i * 0.04), thick[2] * 0.22 - i * 0.002, tw, fS[nS + nT + i], k); }
    prim.instanceMatrix.needsUpdate = sec.instanceMatrix.needsUpdate = true;
  }
  return { side, group, update };
}
