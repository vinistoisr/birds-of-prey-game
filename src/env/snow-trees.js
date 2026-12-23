// Spruce, fir, birch, snags, stumps, logs and snow dens. Instanced, with near/far LOD chosen by camera distance.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry, vnoise, lerp, smooth } from '../lib/noise.js';
import { needleAtlas, farAtlas, barkTexture, birchTexture, twigTexture } from './snow-tex.js';
import { snowMaterial } from './snow-terrain.js';
import { creekX, forestAt, RADIUS, TREE_RADIUS } from './snow-world.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V3(0, 1, 0);

function geo(pos, nor, uv, idx, col) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); if (!nor) g.computeVertexNormals(); return g;
}
const merge = (list) => { const m = mergeGeometries(list, false); list.forEach((g) => g.dispose()); return m; };

/** Tapered, slightly gnarled tube along points. uvRect = [u0,v0,du,dv per metre or fraction] */
function tube(pts, radii, sides, seed, { gnarl = 0.12, uv = null, vScale = 0.5, col = null } = {}) {
  const pos = [], uvs = [], idx = [], cols = [], n = pts.length; const side = V3(), up = V3(), d = V3(); let len = 0;
  for (let i = 0; i < n; i++) {
    d.subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize();
    side.crossVectors(d, Math.abs(d.y) > 0.9 ? V3(1, 0, 0) : UP).normalize(); up.crossVectors(side, d).normalize();
    if (Math.abs(d.y) > 0.9) { side.set(1, 0, 0).addScaledVector(d, -d.x).normalize(); up.crossVectors(side, d).normalize(); }
    if (i) len += pts[i].distanceTo(pts[i - 1]);
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * 6.2831853, r = radii[i] * (1 + (vnoise((s % sides) * 1.7 + seed, i * 1.3) - 0.5) * gnarl * 2.6);
      pos.push(pts[i].x + (side.x * Math.cos(a) + up.x * Math.sin(a)) * r, pts[i].y + (side.y * Math.cos(a) + up.y * Math.sin(a)) * r, pts[i].z + (side.z * Math.cos(a) + up.z * Math.sin(a)) * r);
      if (uv) uvs.push(uv[0] + (s / sides) * uv[2], uv[1] + Math.abs(((len * 0.2) % 2) - 1) * uv[3]); else { const rep = Math.max(1, Math.round(radii[0] * 5)); uvs.push((s / sides) * rep, (len * vScale * rep) / Math.max(0.05, radii[0] * 6)); }
      if (col) cols.push(...col);
    }
  }
  for (let i = 0; i < n - 1; i++) for (let s = 0; s < sides; s++) { const a = i * (sides + 1) + s, b = a + 1, c = a + sides + 1, e = c + 1; idx.push(a, c, b, b, c, e); }
  return geo(pos, null, uvs, idx, col ? cols : null);
}

/** the same path through a spline, so bare limbs do not show their segments. swell = [metres, extra radius] collar at the start */
function smoothPath(pts, radii, k = 5, swell = null) {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), n = (pts.length - 1) * k, P = [], R = []; let len = 0;
  for (let i = 0; i <= n; i++) {
    const f = (i / n) * (pts.length - 1), j = Math.min(pts.length - 2, f | 0), p = curve.getPoint(i / n);
    if (i) len += p.distanceTo(P[i - 1]);
    P.push(p); R.push(lerp(radii[j], radii[j + 1], f - j) + (swell ? swell[1] * (1 - smooth(swell[0] - 0.3, swell[0] + 0.35, len)) : 0));
  }
  return [P, R];
}

/** Lumpy pillow of snow lying along the top of a limb or log. thinAt = point kept shallow for feet. */
function snowCap(pts, radii, thick, seed, thinAt = null, fine = false, spread = 1.45, keep = 0.22) {
  const pos = [], uvs = [], idx = [], S = fine ? 10 : 6, n = (pts.length - 1) * (fine ? 7 : 2) + 1;
  const curve = new THREE.CatmullRomCurve3(pts), side = V3(), up = V3(), d = V3(), p = V3();
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), f = t * (pts.length - 1), k = Math.min(pts.length - 2, f | 0), rr = lerp(radii[k], radii[k + 1], f - k);
    curve.getPoint(t, p); curve.getTangent(t, d); side.crossVectors(d, UP).normalize(); up.crossVectors(side, d).normalize();
    const end = smooth(0, 0.07, t) * smooth(1, 0.93, t), feet = thinAt ? lerp(keep, 1, smooth(0.09, 0.28, p.distanceTo(thinAt))) : 1;
    const th = thick * end * feet * (0.45 + 1.1 * vnoise(t * pts.length * 1.9 + seed, seed * 3.1) + (vnoise(t * pts.length * 6.3, seed) - 0.5) * 0.5);
    for (let s = 0; s <= S; s++) {
      const ragged = spread < 1.4 ? 0.7 + 0.6 * vnoise(t * pts.length * 5.3 + (s ? 3 : 9), seed) : 1;
      const a = lerp(-spread, spread, s / S) * ragged, c = Math.cos(a), r = rr * (0.94 + 0.14 * end);
      const lift = c * r + th * Math.pow(Math.max(0, c), 0.7) * (1 + (vnoise(s * 1.9 + seed, t * pts.length * 4) - 0.5) * 0.7), out = Math.sin(a) * (r + th * 0.3 * c);
      pos.push(p.x + side.x * out + up.x * lift, p.y + side.y * out + up.y * lift, p.z + side.z * out + up.z * lift); uvs.push(s / S, t);
    }
  }
  for (let i = 0; i < n - 1; i++) for (let s = 0; s < S; s++) { const a = i * (S + 1) + s, b = a + 1, c = a + S + 1, e = c + 1; idx.push(a, b, c, b, e, c); }
  return geo(pos, null, uvs, idx);
}

/** Curved card: rows of points along a bough. prof(s, across) writes position; returns nothing. */
function card(out, segs, rect, prof, nrm, ao, K = 3) {
  const base = out.pos.length / 3, p = V3(), nn = V3();
  for (let i = 0; i <= segs; i++) for (let k = 0; k < K; k++) {
    const s = i / segs, a = (k / (K - 1)) * 2 - 1; prof(p, s, a); nrm(nn, p, s, a);
    out.pos.push(p.x, p.y, p.z); out.nor.push(nn.x, nn.y, nn.z);
    out.uv.push(rect[0] + rect[2] * s, rect[1] + rect[3] * (k / (K - 1)));
    const c = ao(s); out.col.push(c, c, c);
  }
  for (let i = 0; i < segs; i++) for (let k = 0; k < K - 1; k++) { const a = base + i * K + k, b = a + 1, c = a + K, e = c + 1; out.idx.push(a, c, b, b, c, e); }
}

export const SPRUCES = [
  { h: 15, r: 2.8, n: 16, per: 6, base: 0.06, snow: 1, droop: 0.62 },
  { h: 11, r: 3.0, n: 13, per: 6, base: 0.05, snow: 1, droop: 0.55 },
  { h: 19, r: 2.5, n: 20, per: 5, base: 0.10, snow: 0.6, droop: 0.42 },
  { h: 4.6, r: 1.7, n: 8, per: 6, base: 0.05, snow: 1, droop: 0.7 },
];

function spruceGeo(v, seed) {
  const R = mulberry(seed), out = { pos: [], nor: [], uv: [], col: [], idx: [] };
  const half = (u, w) => [u, w, 0.492, 0.492];
  for (let w = 0; w < v.n; w++) {
    const t = w / v.n, y0 = v.h * lerp(v.base, 0.965, t), L = (v.r * Math.pow(1 - t, 0.72) + 0.32) * (0.93 + R() * 0.32);
    const per = t > 0.8 ? 4 : v.per - (v.n > 10 ? 1 : 0), a0 = w * 2.4 + R();
    for (let b = 0; b < per; b++) {
      const az = a0 + (b / per) * 6.283 + (R() - 0.5) * 0.6, len = L * (0.75 + R() * 0.45), y = y0 + (R() - 0.5) * (v.h / v.n) * 0.8;
      const cx = Math.cos(az), cz = Math.sin(az), wid = len * (0.95 + R() * 0.25), droop = v.droop * (0.7 + R() * 0.55) * (0.45 + 0.75 * (1 - t)), lift = 0.28 + t * 0.35;
      const yAt = (s) => y + len * (lift * s - droop * s * s + 0.16 * s * s * s * s);
      const nrm = (n, p, s, a) => n.set(cx * (0.25 + s * 0.45) - cz * a * 0.35, 0.85, cz * (0.25 + s * 0.45) + cx * a * 0.35).normalize();
      const ao = (s) => lerp(0.42, 1, smooth(0, 0.8, s));
      const snowy = R() < v.snow ? 0.004 : 0.502;
      card(out, 3, half(snowy, 0.504), (p, s, a) => { const d = 0.08 + s * len, ww = wid * 0.5 * a; p.set(cx * d - cz * ww, yAt(s) - Math.abs(a) * wid * 0.16 * (0.3 + s), cz * d + cx * ww); }, nrm, ao);
      // hanging fringe of needles under the midrib
      card(out, 2, [0.004, 0.02, 0.49, 0.475], (p, s, a) => { const d = 0.1 + s * len * 0.92, hang = (1 - a) * 0.5 * len * 0.34 * (1 - s * 0.55); p.set(cx * d, yAt(s * 0.92) - hang, cz * d); }, (n) => n.set(-cz * 0.5 + cx * 0.5, 0.45, cx * 0.5 + cz * 0.5).normalize(), (s) => lerp(0.3, 0.7, s), 2);
      // raised pillow of snow
      if (R() < v.snow * 0.72) {
        const s0 = 0.18 + R() * 0.3, s1 = Math.min(0.95, s0 + 0.38 + R() * 0.3), pw = wid * (0.3 + R() * 0.18), hh = 0.05 + len * 0.045;
        card(out, 2, [0.57, 0.27, 0.36, 0.21], (p, s, a) => { const u = lerp(s0, s1, s), d = 0.08 + u * len, ww = pw * a; p.set(cx * d - cz * ww, yAt(u) + hh * (a ? 0.25 : 1) - Math.abs(a) * pw * 0.15, cz * d + cx * ww); }, nrm, () => 1);
      }
    }
  }
  // leader tip
  for (let k = 0; k < 3; k++) { const az = k * 1.047, cx = Math.cos(az), cz = Math.sin(az); card(out, 3, half(0.004, 0.504), (p, s, a) => { const y = v.h * (0.9 + s * 0.13), w = a * (1 - s * 0.8) * 0.34; p.set(cx * w, y, cz * w); }, (n) => n.set(-cz, 0.7, cx).normalize(), () => 1); }
  const crown = geo(out.pos, out.nor, out.uv, out.idx, out.col);
  const tp = [], tr = []; for (let i = 0; i <= 6; i++) { const t = i / 6; tp.push(V3((R() - 0.5) * 0.1, v.h * t * 0.96 - (i ? 0 : 0.6), (R() - 0.5) * 0.1)); tr.push(lerp(v.h * 0.019, 0.025, Math.pow(t, 0.8)) * (i ? 1 : 1.5)); }
  const trunk = tube(tp, tr, 8, seed, { uv: [0.51, 0.01, 0.48, 0.23], col: [1, 1, 1] });
  return merge([crown, trunk]);
}

/** Distant spruce: three crossed cards of unit size. Instances scale it to width and height and pick a silhouette. */
function farCardGeo() {
  const pos = [], nor = [], uv = [], col = [], idx = [];
  for (let k = 0; k < 3; k++) {
    const az = (k / 3) * 3.1416, cx = Math.cos(az), cz = Math.sin(az), b = pos.length / 3;
    for (let j = 0; j <= 1; j++) for (let s = -1; s <= 1; s += 2) {
      pos.push(cx * s, j - 0.025, cz * s);
      // weighted by a typical width and height, so instance scaling leaves the lighting as it was
      const n = V3((cx * s * 0.45 - cz * 0.15) * 3.3, 0.8 * 15, (cz * s * 0.45 + cx * 0.15) * 3.3).normalize(); nor.push(n.x, n.y, n.z);
      uv.push((0.5 + s * 0.495) / 4, j); col.push(1, 1, 1);
    }
    idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
  }
  return geo(pos, nor, uv, idx, col);
}

/** Vertex patch for distant cards: pick the atlas column, and fold away trees that are drawn as near models. */
function cardPatch(U, s) {
  s.uniforms.uLod = U.uLod;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aVar; uniform vec4 uLod;')
    .replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv.x+=aVar*.25;')
    .replace('#include <project_vertex>', `#include <project_vertex>
 { vec3 o=instanceMatrix[3].xyz; vec3 d=vec3(o.x-uLod.x, max(0.,uLod.y-o.y-14.), o.z-uLod.z); if(dot(d,d)<uLod.w) gl_Position=vec4(2.,2.,2.,1.); }`);
}

function limbPath(R, from, az, len, rise, segs) {
  const pts = []; let x = from.x, y = from.y, z = from.z;
  for (let i = 0; i <= segs; i++) {
    pts.push(V3(x, y, z)); const t = i / segs, a = az + (R() - 0.5) * 0.3, st = len / segs;
    x += Math.cos(a) * st; z += Math.sin(a) * st; y += st * (rise + t * 0.25 + (R() - 0.5) * 0.2);
  }
  return pts;
}

/** Birch: white trunk, ascending limbs, fine twig cards. Returns [wood, twigs]. */
function birchGeo(seed, h, far) {
  const R = mulberry(seed), wood = [], out = { pos: [], nor: [], uv: [], col: [], idx: [] };
  const tp = [], tr = []; let x = 0, z = 0;
  for (let i = 0; i <= 9; i++) { const t = i / 9; tp.push(V3(x, t * h - (i ? 0 : 0.5), z)); tr.push(lerp(h * 0.015, 0.015, t) * (i ? 1 : 1.5)); x += (R() - 0.5) * 0.28; z += (R() - 0.5) * 0.28; }
  wood.push(tube(tp, tr, far ? 5 : 10, seed, { gnarl: 0.05 }));
  const twig = (p, dir, size) => {
    for (let k = 0; k < (far ? 1 : 2); k++) {
      const side = V3().crossVectors(dir, k ? V3(1, 0.2, 0) : UP).normalize();
      card(out, 1, [0, 0, 1, 1], (q, s, a) => q.copy(p).addScaledVector(dir, s * size).addScaledVector(side, a * size * 0.5 * (k ? 1 : 1)), (n) => n.set(dir.x * 0.3, 0.9, dir.z * 0.3).normalize(), () => 1);
    }
  };
  // twig texture grows upward, so swap uv axes: along = v, across = u
  for (let b = 0; b < 11; b++) {
    const i = 3 + Math.floor((b / 11) * 6), from = tp[i].clone().lerp(tp[i + 1], R()), az = b * 2.4 + R(), len = h * 0.22 * (1.1 - (i - 3) / 9) * (0.8 + R() * 0.4);
    const pts = limbPath(R, from, az, len, 0.55 + R() * 0.4, 4), rad = pts.map((_, k) => lerp(tr[i] * 0.45, 0.012, k / 4));
    if (!far || b % 2 === 0) wood.push(tube(pts, rad, far ? 3 : 5, b, { gnarl: 0.05 }));
    for (let k = 1; k <= 4; k += far ? 3 : 1) twig(pts[k], V3().subVectors(pts[k], pts[k - 1]).normalize().add(V3((R() - 0.5) * 1.2, R() * 0.6, (R() - 0.5) * 1.2)).normalize(), len * (0.45 + R() * 0.3));
  }
  twig(tp[9], V3(0, 1, 0), h * 0.12);
  const tg = geo(out.pos, out.nor, out.uv, out.idx, out.col), uv = tg.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i));
  return [merge(wood), tg];
}

/** Bare snag standing alone, with one level limb along +x to land on. */
function snagGeo(seed, h, limbY, det = 1) {
  const n = (v) => Math.max(5, Math.round(v * det));
  const R = mulberry(seed), wood = [], snow = [];
  const tp = [], tr = []; let x = 0, z = 0;
  for (let i = 0; i <= 10; i++) { const t = i / 10; tp.push(V3(x, t * h - (i ? 0 : 0.8), z)); tr.push(lerp(h * 0.03, h * 0.012, t) * (i ? 1 : 1.5)); if (i) { x += (R() - 0.5) * 0.16; z += (R() - 0.5) * 0.16; } }
  wood.push(tube(...smoothPath(tp, tr, det < 0.6 ? 1 : det < 1 ? 2 : 4), n(20), seed, { gnarl: 0.2 }));
  const top = tp[10], D = mulberry(seed * 7 + 5); // detail has its own dice
  for (let i = 0; i < 4; i++) wood.push(tube([top, V3(top.x + (R() - 0.5) * 0.6, top.y + 0.5 + R() * 1.4, top.z + (R() - 0.5) * 0.6)], [tr[10] * 0.55, 0.02], 5, i));
  snow.push(snowCap([V3(top.x - 0.75, top.y - 0.05, top.z), V3(top.x, top.y + 0.05, top.z), V3(top.x + 0.75, top.y - 0.05, top.z)], [0.3, 0.6, 0.3], 0.5, seed));
  snow.push(snowCap([V3(top.x, top.y - 0.05, top.z - 0.75), V3(top.x, top.y + 0.05, top.z), V3(top.x, top.y - 0.05, top.z + 0.75)], [0.3, 0.55, 0.3], 0.45, seed + 1));
  const f = Math.min(9.99, (limbY / h) * 10), at = tp[f | 0].clone().lerp(tp[(f | 0) + 1], f - (f | 0));
  const pts = [], rad = [];
  for (let i = 0; i <= 6; i++) { pts.push(V3(at.x + i * 0.72, limbY + (i === 6 ? 0.12 : 0), at.z + (i > 4 ? (i - 4) * 0.12 : 0))); rad.push(lerp(0.3, 0.13, i / 6)); }
  const [sp, sr] = smoothPath(pts, rad, Math.max(2, Math.round(6 * det)), [tr[f | 0], 0.14]);
  wood.push(tube(sp, sr, n(18), seed + 7, { gnarl: 0.13 }));
  // a ragged cap that leaves the bark showing down both sides
  snow.push(snowCap(pts, rad, 0.1, seed + 3, pts[4], det === 1, 0.7, 0.45));
  // broken twigs, knots and icicles, clear of the feet
  for (let i = 0; i < Math.round(12 * det); i++) {
    const g = 0.5 + D() * 5.3, j = g | 0, c = pts[j].clone().lerp(pts[j + 1], g - j), r = lerp(rad[j], rad[j + 1], g - j), side = D() < 0.5 ? -1 : 1, l = 0.12 + D() * D() * 0.7;
    if (Math.abs(c.x - pts[4].x) < 0.4) continue;
    const o = V3(c.x, c.y - r * 0.2, c.z + side * r * 0.7), m = V3(o.x + (D() - 0.3) * l * 0.5, o.y - (D() - 0.35) * l * 0.5, o.z + side * l * 0.6), e = V3(m.x + (D() - 0.3) * l * 0.5, m.y - (D() - 0.5) * l * 0.5, m.z + side * l * 0.3);
    wood.push(tube([o, m, e], [0.022 + l * 0.035, 0.012 + l * 0.016, 0.004], n(6), i, { gnarl: 0.2 }));
    if (i % 3 === 0) wood.push(tube([V3(c.x, c.y, c.z + side * r * 0.55), V3(c.x + 0.01, c.y + 0.01, c.z + side * (r + 0.035)), V3(c.x + 0.02, c.y + 0.02, c.z + side * (r + 0.05))], [r * 0.5, r * 0.33, 0.004], n(9), i + 2, { gnarl: 0.3 }));
  }
  for (let i = 0; i < Math.round(26 * det * det); i++) {
    const g = 0.4 + D() * 5.4, j = g | 0, c = pts[j].clone().lerp(pts[j + 1], g - j), r = lerp(rad[j], rad[j + 1], g - j), l = 0.03 + D() * D() * 0.26;
    c.z += (D() - 0.5) * r; c.y -= r * 0.85;
    snow.push(tube([c, V3(c.x, c.y - l * 0.5, c.z), V3(c.x, c.y - l, c.z)], [0.008 + l * 0.05, 0.004 + l * 0.02, 0.001], 5, i, { gnarl: 0.15 }));
  }
  // a short stub well above the limb, on the other side
  const k = Math.min(9, (f | 0) + 3), st = [tp[k], V3(tp[k].x - 1.1, tp[k].y + 0.5, tp[k].z + 0.2)];
  wood.push(tube(st, [tr[k] * 0.55, 0.03], 6, seed + 9, { gnarl: 0.3 })); snow.push(snowCap(st, [tr[k] * 0.55, 0.05], 0.1, seed + 11));
  return { wood: merge(wood), snow: merge(snow), perch: V3(pts[4].x, limbY + rad[4] + 0.045, pts[4].z), h };
}

/** The hero snag: perch point exactly at the origin, limb running along +x from a trunk on the left. */
function heroSnag(h) {
  const R = mulberry(4), P = h; const wood = [], snow = [];
  const tx = -1.25, tp = [], tr = []; for (let i = 0; i <= 10; i++) { const t = i / 10; tp.push(V3(tx - 0.12 * Math.sin(t * 3), t * (P + 3.2) - (i ? 0 : 0.8), -0.1 + 0.1 * Math.sin(t * 5))); tr.push(lerp(0.44, 0.17, t) * (i ? 1 : 1.5)); }
  wood.push(tube(...smoothPath(tp, tr, 4), 22, 3, { gnarl: 0.24 }));
  for (const [k, a, l] of [[3, 2.4, 0.8], [5, -2.6, 0.7], [7, 2.9, 0.6], [6, 1.9, 0.6]]) { const q = tp[k]; wood.push(tube([q, V3(q.x + Math.cos(a) * l, q.y + 0.15, q.z + Math.sin(a) * l)], [0.09, 0.012], 6, k, { gnarl: 0.3 })); }
  for (let i = 0; i < 4; i++) { const q = tp[10]; wood.push(tube([q, V3(q.x + (R() - 0.5) * 0.3, q.y + 0.3 + R() * 0.7, q.z + (R() - 0.5) * 0.3)], [0.08, 0.008], 5, i)); }
  const pts = [V3(tx, P - 0.34, -0.08), V3(-0.72, P - 0.17, -0.02), V3(-0.3, P - 0.1, 0.01), V3(0, P - 0.1, 0), V3(0.34, P - 0.09, -0.03), V3(0.75, P - 0.04, -0.14), V3(1.15, P + 0.08, -0.32), V3(1.6, P + 0.3, -0.55)];
  const rad = [0.15, 0.108, 0.082, 0.078, 0.07, 0.056, 0.038, 0.012];
  wood.push(tube(...smoothPath(pts, rad, 6, [0.36, 0.1]), 16, 11, { gnarl: 0.1 }));
  snow.push(snowCap(pts, rad, 0.036, 2, V3(0, P, 0), true));
  for (const [k, az, len, rise] of [[5, -1.2, 0.7, 0.5], [6, -0.5, 0.55, 0.15], [6, -2.2, 0.5, 0.8], [2, -2.1, 0.8, 0.35], [1, -1.4, 0.5, 0.7]]) { const b = limbPath(R, pts[k], az, len, rise, 4); const br = b.map((_, j) => lerp(rad[k] * 0.4, 0.004, j / 4)); wood.push(tube(b, br, 5, k)); if (rise < 0.3) snow.push(snowCap(b, br, 0.012, k)); }
  const ice = [];
  for (let i = 0; i < 46; i++) {
    const f = 0.5 + R() * 5.6, k = f | 0, c = pts[k].clone().lerp(pts[k + 1], f - k), r = lerp(rad[k], rad[k + 1], f - k), l = 0.025 + R() * R() * 0.2;
    c.x += (R() - 0.5) * 0.04; c.z += (R() - 0.3) * r * 0.9; c.y -= r * 0.9;
    ice.push(tube([c, V3(c.x, c.y - l * 0.45, c.z), V3(c.x, c.y - l, c.z)], [0.006 + l * 0.05, 0.003 + l * 0.022, 0.0008], 5, i, { gnarl: 0.15 }));
  }
  for (const [fy, az, len] of [[0.45, 2.6, 2.4], [0.62, -0.5, 1.6], [0.9, 0.3, 2.2], [1.04, 3.0, 1.5]]) { const f = Math.min(9, Math.floor(fy * 7.2)); const b = limbPath(R, tp[f], az, len, 0.2, 6); const br = b.map((_, j) => lerp(0.09, 0.012, j / 6)); wood.push(tube(b, br, 7, f)); snow.push(snowCap(b, br, 0.05, f)); }
  return { wood: merge(wood), snow: merge(snow), ice: merge(ice) };
}

function woodMaterial(U, map, { snowy = 0.55, color = 0xffffff, rough = 0.9, glow = 0.03 } = {}) {
  const m = new THREE.MeshStandardMaterial({ map, color, roughness: rough, bumpMap: map, bumpScale: 2.2 });
  // cap height and glow are uniforms so bark, birch, logs and perches share one program
  m.onBeforeCompile = (s) => {
    s.uniforms.uSnowy = { value: snowy }; s.uniforms.uGlow = { value: glow };
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSnowy,uGlow;').replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
 { vec3 wn=inverseTransformDirection(normal,viewMatrix); float cap=smoothstep(uSnowy,uSnowy+.25,wn.y+(diffuseColor.g-.1)*.5); cap=max(cap, smoothstep(.55,.95,dot(wn,vec3(-.8,.25,.55)))*smoothstep(.08,.3,diffuseColor.g)*.45); diffuseColor.rgb*=mix(.35,1.,smoothstep(-.85,.25,wn.y)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,.8,.95),cap); }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n totalEmissiveRadiance+=vec3(.25,.55,1.6)*diffuseColor.rgb*uGlow*3.;\n totalEmissiveRadiance+=vec3(.012,.035,.10)*pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);`);
  };
  m.customProgramCacheKey = () => 'wood';
  return m;
}

function foliageMaterial(U, map, msaa, test, cards = false) {
  const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.93, side: THREE.DoubleSide, alphaTest: test, alphaToCoverage: msaa > 0, shadowSide: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    if (cards) cardPatch(U, s);
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal=normalize(vNormal);')
      // distant cards seen edge-on would read as vertical lines
      .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>${cards ? '\n if(abs(dot(normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition))),normalize(vViewPosition)))<.45) discard;' : ''}`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n { float sn=smoothstep(.12,.55,diffuseColor.r); totalEmissiveRadiance+=diffuseColor.rgb*mix(vec3(.01,.045,.09),vec3(.01,.028,.11),sn); }'
        // against the moon a flat card picks up a grazing sheen and turns pale
        + (cards ? '\n reflectedLight.directSpecular*=0.; reflectedLight.indirectSpecular*=0.;' : ''));
  };
  m.customProgramCacheKey = () => 'foliage' + cards;
  return m;
}

/**
 * Places and builds all vegetation.
 * Returns { group, perches, obstacles, covers, update(camPos), trees, textures }
 */
export async function makeForest(q, U, heightAt, layout, heroSpot, tick) {
  const { clearings, lanes, sdf } = layout;
  const group = new THREE.Group(), textures = [];
  const atlas = needleAtlas(), far = farAtlas(SPRUCES); textures.push(atlas, far); await tick(0.3);
  const barkGrey = barkTexture(8, [146, 132, 122], 56), barkDark = barkTexture(12, [118, 94, 76], 46), birch = birchTexture(), twigs = twigTexture(); textures.push(barkGrey, barkDark, birch, twigs);
  const needleMat = foliageMaterial(U, atlas, q.msaa, 0.42), farMat = foliageMaterial(U, far, q.msaa, 0.38, true), twigMat = foliageMaterial(U, twigs, q.msaa, 0.3);
  farMat.color.setRGB(0.5, 0.54, 0.62); // stands in for the self-shadow the near boughs have
  const farDepth = new THREE.MeshDepthMaterial(); farDepth.onBeforeCompile = (s) => cardPatch(U, s); farDepth.customProgramCacheKey = () => 'farDepth';
  const birchMat = woodMaterial(U, birch, { snowy: 0.72, glow: 0.02, rough: 0.75 }), snagMat = woodMaterial(U, barkGrey, { snowy: 0.62 }), logMat = woodMaterial(U, barkDark, { snowy: 0.45 });
  // the landing snags: silvered wood and caps that catch the moon, so they read from far off
  const perchMat = woodMaterial(U, barkGrey, { snowy: 0.86, glow: 0.085, color: new THREE.Color(1.55, 1.6, 1.85) });
  const capMat = snowMaterial(U), perchCapMat = snowMaterial(U, { params: { emissive: new THREE.Color(0.10, 0.23, 0.55) } }), holeMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });

  const obstacles = [], covers = [], perches = [];
  const R = mulberry(123);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = V3(), S = V3(), E = new THREE.Euler();
  const make = () => ({ m: [], n: 0 });
  const put = (list, x, y, z, rot, s, tilt = 0, sy = s, sz = s) => { E.set(tilt * (R() - 0.5), rot, tilt * (R() - 0.5), 'YXZ'); M.compose(P.set(x, y, z), Q.setFromEuler(E), S.set(s, sy, sz)); const e = M.elements; for (let i = 0; i < 16; i++) list.m.push(e[i]); list.n++; };
  // anything over 4 m that stands within 40 m of open ground: r = trunk, c = crown, top = world height of the tip
  const block = (x, z, r, c, h, y, open = sdf(x, z)) => { if (h > 4 && open > -40 && Math.hypot(x, z) <= RADIUS) obstacles.push({ x, z, r, c, top: y + h }); };

  // --- landing snags first, so trees keep clear of them
  const det = q.tier === 'low' || q.tier === 'mini' ? 0.45 : q.tier === 'medium' ? 0.7 : 1;
  const snagVars = [snagGeo(21, 14, 9, det), snagGeo(34, 18, 12.5, det), snagGeo(55, 23, 15.5, det)];
  const snagLists = [make(), make(), make()], snagSpots = [{ x: heroSpot.x, z: heroSpot.z }];
  const offer = (x, z, fx, fz, gap) => {
    if (Math.hypot(x, z) > 655 || Math.abs(x - creekX(z)) < 7 || snagSpots.some((s) => Math.hypot(s.x - x, s.z - z) < gap)) return;
    if (Math.hypot(x - heroSpot.x, z - heroSpot.z + 16) < 54) return;
    snagSpots.push({ x, z });
    // limb points from the trunk out over open ground
    const k = (snagSpots.length - 2) % 3, v = snagVars[k], s = 0.9 + R() * 0.2, rot = Math.atan2(-(fz - z), fx - x), y = heightAt(x, z) - 0.2;
    put(snagLists[k], x, y, z, rot, s);
    block(x, z, v.h * 0.022 * s, v.h * 0.022 * s, v.h * s + 1.6, y);
    perches.push({ pos: v.perch.clone().multiplyScalar(s).applyAxisAngle(UP, rot).add(V3(x, y, z)), yaw: rot });
  };
  for (const gap of [112, 104, 96, 88, 82]) for (let i = 0; i < 900 && snagSpots.length < 61; i++) {
    if (i % 2) { const l = lanes[(i >> 1) % lanes.length], t = 0.2 + R() * 0.6, x = l.x + l.dx * t + (R() - 0.5) * 8, z = l.z + l.dz * t + (R() - 0.5) * 8; offer(x, z, l.x + l.dx, l.z + l.dz, gap); }
    else { const c = clearings[(i >> 1) % clearings.length], a = R() * 6.283, d = c.r * (0.45 + R() * 0.45); offer(c.x + Math.cos(a) * d, c.z + Math.sin(a) * d, c.x, c.z, gap); }
  }
  const hero = heroSnag(heroSpot.y - heightAt(heroSpot.x, heroSpot.z));
  {
    const y = heightAt(heroSpot.x, heroSpot.z);
    const iceMat = new THREE.MeshStandardMaterial({ color: 0xbfd8ff, roughness: 0.08, metalness: 0.2, emissive: 0x17386e, transparent: true, opacity: 0.82 });
    for (const [g, m] of [[hero.wood, snagMat], [hero.snow, capMat], [hero.ice, iceMat]]) { const o = new THREE.Mesh(g, m); o.position.set(heroSpot.x, y, heroSpot.z); o.castShadow = o.receiveShadow = true; group.add(o); }
    obstacles.push({ x: heroSpot.x - 1.25, z: heroSpot.z, r: 0.45, c: 0.45, top: heroSpot.y + 3.9 });
    perches.unshift({ pos: heroSpot.clone(), yaw: 0.5 });
  }
  const inst = (g, m, list) => { const o = new THREE.InstancedMesh(g, m, list.n); o.instanceMatrix.array.set(list.m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; group.add(o); return o; };
  snagVars.forEach((v, i) => { inst(v.wood, perchMat, snagLists[i]); inst(v.snow, perchCapMat, snagLists[i]); });
  await tick(0.42);

  // --- spruce and fir: every tree is a distant card, those near the camera are also drawn as full models
  // nothing taller than 4 m within 14 m of a snag
  const free = (x, z, d = 15) => { for (const s of snagSpots) if (Math.abs(s.x - x) < d && Math.abs(s.z - z) < d && Math.hypot(s.x - x, s.z - z) < d) return false; return true; };
  // keep the hero's sight line to the moon and the forest beyond open
  const corridor = (x, z) => { const dz = heroSpot.z - z, dx = x - heroSpot.x; return dz > -6 && dz < 40 && Math.abs(dx - dz * 0.14) < 7 + dz * 0.25; };
  const tx = [], ty = [], tz = [], ts = [], tv = [], trot = [];
  const addSpruce = (k, x, z, s, open) => {
    const y = heightAt(x, z) - 0.15, v = SPRUCES[k];
    tx.push(x); ty.push(y); tz.push(z); ts.push(s); tv.push(k); trot.push(R() * 6.283);
    block(x, z, v.h * 0.019 * s, v.r * s, v.h * s * 1.05, y, open);
  };
  const step = 6.9 / Math.sqrt(Math.max(0.45, q.density) / 0.75);
  for (let gx = -TREE_RADIUS; gx < TREE_RADIUS; gx += step) for (let gz = -TREE_RADIUS; gz < TREE_RADIUS; gz += step) {
    const x = gx + R() * step * 0.85, z = gz + R() * step * 0.85, r = Math.hypot(x, z);
    if (r > TREE_RADIUS) continue;
    const open = sdf(x, z), f = forestAt(x, z, open), p = (r < 620 ? 0.95 : r < 780 ? 0.62 : 0.45) * (open < -60 ? 0.8 : 1);
    if (R() > f * p || (open > -30 && (!free(x, z) || corridor(x, z)))) continue;
    const pick = R(), patch = vnoise(x * 0.03, z * 0.03);
    const k = f < 0.55 && pick < 0.6 ? 3 : patch > 0.58 ? 2 : pick < 0.55 ? 0 : pick < 0.88 ? 1 : 2;
    addSpruce(k, x, z, (0.68 + R() * 0.55 + patch * 0.15) * (r > 780 ? 1.2 : 1), open);
  }
  // a few saplings along the clearing edges, under 4 m
  for (const c of clearings) for (let i = 0; i < 6; i++) {
    const a = R() * 6.283, d = c.r * (0.8 + R() * 0.17), x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d;
    if (Math.abs(x - creekX(z)) > 5 && free(x, z) && !corridor(x, z)) addSpruce(3, x, z, 0.42 + R() * 0.4, 1);
  }
  // framing spruces behind the hero, off to the sides of the moon
  for (const [k, dx, dz, s] of [[0, -12, -21, 0.92], [1, 15, -24, 0.95], [3, -6, -16, 1.0], [3, 8, -18, 0.8]]) addSpruce(k, heroSpot.x + dx, heroSpot.z + dz, s);

  // --- birches along clearing edges and the creek
  const bl = [make(), make(), make()], BH = [13, 10, 15.5];
  let nb = 0; const birchN = Math.round(330 * Math.max(0.4, q.density));
  for (let i = 0; nb < birchN && i < 6000; i++) {
    const c = clearings[(i * 7) % clearings.length], a = R() * 6.283, d = c.r * (0.98 + R() * 0.16);
    let x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d;
    if (i % 4 === 0) { z = (R() - 0.5) * 1100; x = creekX(z) + (R() < 0.5 ? -1 : 1) * (6 + R() * 7); }
    const open = sdf(x, z);
    if (Math.hypot(x, z) > 660 || open > 0.5 || Math.abs(x - creekX(z)) < 4.5 || !free(x, z, 16) || corridor(x, z)) continue;
    const k = nb % 3, s = 0.75 + R() * 0.45;
    for (let j = 0; j < (R() < 0.3 ? 3 : 1); j++) {
      const bx = x + j * 0.5, bz = z + j * 0.3, y = heightAt(bx, bz) - 0.15, bs = s * (1 - j * 0.18);
      put(bl[k], bx, y, bz, R() * 6.283, bs, j ? 0.3 : 0.08); block(bx, bz, BH[k] * 0.015 * bs, BH[k] * 0.22 * bs, BH[k] * bs, y); nb++;
    }
  }
  // a clump beside the hero view
  for (const [dx, dz, s] of [[13, -22, 1], [14.4, -23.5, 0.8], [-15, -32, 0.9]]) { const x = heroSpot.x + dx, z = heroSpot.z + dz, y = heightAt(x, z) - 0.1; put(bl[0], x, y, z, R() * 6, s, 0.1); block(x, z, BH[0] * 0.015 * s, BH[0] * 0.22 * s, BH[0] * s, y); }
  await tick(0.55);

  // --- distant cards in 250 m tiles, so tiles behind the camera or outside the shadow box are skipped
  const n = tx.length, data = new Float32Array(n * 16), TILE = 350, tiles = new Map(), CELL = 40, W = Math.ceil((TREE_RADIUS * 2 + 80) / CELL), cells = Array.from({ length: W * W }, () => []);
  for (let i = 0; i < n; i++) {
    E.set(0.05 * (R() - 0.5), trot[i], 0.05 * (R() - 0.5), 'YXZ'); M.compose(P.set(tx[i], ty[i], tz[i]), Q.setFromEuler(E), S.setScalar(ts[i])); data.set(M.elements, i * 16);
    const key = Math.floor(tx[i] / TILE) + ',' + Math.floor(tz[i] / TILE); if (!tiles.has(key)) tiles.set(key, []); tiles.get(key).push(i);
    cells[Math.floor((tz[i] + TREE_RADIUS + 40) / CELL) * W + Math.floor((tx[i] + TREE_RADIUS + 40) / CELL)].push(i);
  }
  const card = farCardGeo();
  for (const list of tiles.values()) {
    const g = new THREE.BufferGeometry(); for (const name of ['position', 'normal', 'uv', 'color']) g.setAttribute(name, card.attributes[name]); g.setIndex(card.index);
    const vars = new Float32Array(list.length); g.setAttribute('aVar', new THREE.InstancedBufferAttribute(vars, 1));
    const o = new THREE.InstancedMesh(g, farMat, list.length);
    list.forEach((i, j) => { const v = SPRUCES[tv[i]], w = v.r * 1.22 * ts[i]; vars[j] = tv[i]; E.set(0, trot[i], 0); M.compose(P.set(tx[i], ty[i], tz[i]), Q.setFromEuler(E), S.set(w, v.h * 1.07 * ts[i], w)); o.setMatrixAt(j, M); });
    o.computeBoundingSphere(); o.customDepthMaterial = farDepth; o.castShadow = true; group.add(o);  // not receiving: crossed cards shadow each other into flat prisms
  }
  await tick(0.65);
  const nearMeshes = SPRUCES.map((v, i) => {
    const o = new THREE.InstancedMesh(spruceGeo(v, 100 + i), needleMat, 900); o.count = 0; o.frustumCulled = false; o.castShadow = o.receiveShadow = true; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(o); return o;
  });
  const birches = BH.map((h, i) => {
    const nn = birchGeo(200 + i, h, false), f = birchGeo(200 + i, h, true), list = bl[i];
    const mk = (parts, mats) => parts.map((g, p) => { const o = new THREE.InstancedMesh(g, mats[p], Math.max(1, list.n)); o.count = 0; o.frustumCulled = false; o.castShadow = o.receiveShadow = true; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(o); return o; });
    return { data: new Float32Array(list.m), n: list.n, near: mk(nn, [birchMat, twigMat]), far: mk(f, [birchMat, twigMat]) };
  });
  await tick(0.75);

  // --- stumps, logs, dens
  const stumpList = make(), logList = make(), denList = make(), sprigs = [], addSprig = (x, z, s) => sprigs.push([x, z, s]);
  const stumpG = (() => { const pts = [-0.3, 0.1, 0.5, 0.95].map((y) => V3(0, y, 0)); const wood = tube(pts, [0.62, 0.42, 0.34, 0.32], 11, 5, { gnarl: 0.28 });
    const cap = new THREE.SphereGeometry(0.43, 14, 7, 0, 6.2832, 0, 1.75); const p = cap.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.85 + vnoise(p.getX(i) * 5, p.getZ(i) * 5) * 0.35; p.setXYZ(i, p.getX(i) * k, p.getY(i) * 0.72 * k + 0.95, p.getZ(i) * k); } cap.computeVertexNormals(); return [wood, cap]; })();
  const logG = (() => { const pts = []; for (let i = 0; i <= 8; i++) pts.push(V3((i / 8) * 5 - 2.5, Math.sin(i * 0.8) * 0.07 + (i / 8) * 0.25, Math.sin(i * 0.5) * 0.14)); const rad = pts.map((_, i) => lerp(0.34, 0.23, i / 8));
    const wood = [tube(pts, rad, 12, 6, { gnarl: 0.2 })]; for (const i of [2, 5, 6]) wood.push(tube([pts[i], V3(pts[i].x + 0.3, pts[i].y + 0.75, pts[i].z + (i - 4) * 0.25)], [0.09, 0.015], 5, i));
    wood.push(tube([V3(-2.74, -0.03, 0), V3(-2.62, 0, 0.02), V3(-2.5, 0, 0)], [0.015, 0.24, 0.34], 12, 6, { gnarl: 0.5 }), tube([V3(2.5, 0.25, 0), V3(2.62, 0.26, 0), V3(2.76, 0.3, 0)], [0.23, 0.15, 0.015], 12, 8, { gnarl: 0.5 }));
    return [merge(wood), snowCap(pts, rad, 0.13, 5)]; })();
  const denG = (() => {
    const g = new THREE.SphereGeometry(1, 28, 12, 0, 6.2832, 0, 1.9), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), front = smooth(0.45, 0.85, z) * smooth(0.75, 0.45, Math.abs(x)), k = lerp(0.82 + vnoise(x * 2.3 + 4, z * 2.3 + y) * 0.42, 1, front);
      p.setXYZ(i, x * k * 1.25, y * k * 0.72, z * k);
    }
    g.computeVertexNormals(); return g; })();
  const surf = (x, y) => Math.sqrt(Math.max(0.05, 1 - (x / 1.25) ** 2 - (y / 0.72) ** 2));
  const holeG = (() => {
    const pos = [], col = [], uv = [], idx = [], NA = 20, NR = 4;
    for (let j = 0; j <= NR; j++) for (let i = 0; i <= NA; i++) {
      const a = (i / NA) * 6.2832, r = (j / NR) * (0.92 + vnoise(i * 1.3, 2) * 0.2), x = Math.cos(a) * r * 0.42, y = Math.max(0.02, 0.14 + Math.sin(a) * r * 0.3);
      pos.push(x, y, surf(x, y) + 0.035); uv.push(x, y); const c = Math.pow(j / NR, 3); col.push(0.001 + c * 0.012, 0.003 + c * 0.028, 0.012 + c * 0.085);
    }
    for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i, b = a + 1, c = a + NA + 1, e = c + 1; idx.push(a, c, b, b, c, e); }
    return geo(pos, null, uv, idx, col); })();
  const lipG = (() => {
    const pts = [], rad = []; for (let i = 0; i <= 16; i++) { const a = lerp(-0.25, 3.39, i / 16), x = Math.cos(a) * 0.47, y = 0.14 + Math.sin(a) * 0.33; pts.push(V3(x, y, surf(x, y) - 0.02)); rad.push(0.05 + Math.sin((i / 16) * 3.14) * 0.055); }
    return tube(pts, rad, 8, 9, { gnarl: 0.3 }); })();
  const spot = (i, lo, hi) => {
    for (let t = 0; t < 60; t++) {
      const c = clearings[(i + t) % clearings.length], a = R() * 6.283, d = c.r * (lo + R() * (hi - lo)), x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d;
      if (Math.hypot(x, z) < 620 && Math.abs(x - creekX(z)) > 6 && free(x, z, 8) && !corridor(x, z)) return { x, z, face: Math.atan2(c.x - x, c.z - z) };
    }
    return { x: 30 + i, z: 30, face: 0 };
  };
  for (let i = 0; i < 44; i++) {
    const s = spot(i, 0.55, 0.92), y = heightAt(s.x, s.z), fx = Math.sin(s.face), fz = Math.cos(s.face);
    put(denList, s.x, y - 0.1, s.z, s.face, 0.85 + R() * 0.4);
    if (i & 1) put(logList, s.x - fx * 0.5, y + 0.62, s.z - fz * 0.5, s.face + (R() - 0.5) * 0.5, 0.85 + R() * 0.3, 0.15);
    else addSprig(s.x - fx * 1.25, s.z - fz * 1.25, 0.55 + R() * 0.25);
    covers.push({ x: s.x + fx * 0.6, z: s.z + fz * 0.6, r: 1.5 });
  }
  for (let i = 0; i < 120; i++) { const s = spot(i + 5, 0.3, 1.0), k = 0.7 + R() * 0.7; put(stumpList, s.x, heightAt(s.x, s.z) - 0.1, s.z, R() * 6.3, k, 0.14); }
  for (let i = 0; i < 70; i++) { const s = spot(i + 11, 0.4, 1.0), k = 0.8 + R() * 0.6; put(logList, s.x, heightAt(s.x, s.z) + 0.02, s.z, R() * 6.3, k, 0.12); }
  put(logList, heroSpot.x + 2, heightAt(heroSpot.x + 2, heroSpot.z - 11) + 0.1, heroSpot.z - 11, 0.35, 1.1);
  put(stumpList, heroSpot.x - 2.4, heightAt(heroSpot.x - 2.4, heroSpot.z - 7) - 0.1, heroSpot.z - 7, 1, 1.2);
  inst(stumpG[0], logMat, stumpList); inst(stumpG[1], capMat, stumpList); inst(logG[0], logMat, logList); inst(logG[1], capMat, logList); inst(denG, capMat, denList); inst(holeG, holeMat, denList).castShadow = false; inst(lipG, capMat, denList);
  // low boughs over the other dens: saplings that are only ever near models
  const sprigList = make(); for (const [x, z, s] of sprigs) put(sprigList, x, heightAt(x, z) - 0.15, z, R() * 6.3, s, 0.05);
  inst(nearMeshes[3].geometry, needleMat, sprigList);
  await tick(0.8);

  // --- level of detail
  const nearR = { ultra: 80, high: 58, medium: 46, low: 36 }[q.tier] || 60;
  const last = V3(1e9, 0, 0), pool = Array.from({ length: 240 }, () => V3()), trees = [], counts = [0, 0, 0, 0];
  const update = (cam) => {
    if (Math.hypot(cam.x - last.x, cam.y - last.y, cam.z - last.z) < 4) return;
    last.copy(cam); const R2 = nearR * nearR; U.uLod.value.set(cam.x, cam.y, cam.z, R2);
    counts.fill(0); trees.length = 0; let np = 0, seen = 0;
    const lo = (v) => Math.max(0, Math.floor((v - nearR + TREE_RADIUS + 40) / CELL)), hi = (v) => Math.min(W - 1, Math.floor((v + nearR + TREE_RADIUS + 40) / CELL));
    for (let j = lo(cam.z); j <= hi(cam.z); j++) for (let i = lo(cam.x); i <= hi(cam.x); i++) for (const k of cells[j * W + i]) {
      const o = k * 16, x = data[o + 12], y = data[o + 13], z = data[o + 14], dx = x - cam.x, dz = z - cam.z, dy = Math.max(0, cam.y - y - 14);
      if (dx * dx + dy * dy + dz * dz >= R2) continue;
      const v = tv[k], c = counts[v]; if (c >= 900) continue;
      const a = nearMeshes[v].instanceMatrix.array; for (let e = 0; e < 16; e++) a[c * 16 + e] = data[o + e]; counts[v] = c + 1;
      if (v < 3 && seen++ % 2 === 0 && np < pool.length) trees.push(pool[np++].set(x, y + SPRUCES[v].h * 0.55 * ts[k], z));
    }
    for (let v = 0; v < 4; v++) { nearMeshes[v].count = counts[v]; nearMeshes[v].instanceMatrix.needsUpdate = true; }
    const bn = (nearR * 0.8) ** 2, bf = 300 * 300;
    for (const l of birches) {
      let a = 0, b = 0; const d = l.data, na = l.near[0].instanceMatrix.array, fa = l.far[0].instanceMatrix.array;
      for (let i = 0; i < l.n; i++) {
        const o = i * 16, dx = d[o + 12] - cam.x, dz = d[o + 14] - cam.z, dy = Math.max(0, cam.y - d[o + 13] - 14), r2 = dx * dx + dy * dy + dz * dz;
        if (r2 > bf) continue;
        const t = r2 < bn ? na : fa, at = (r2 < bn ? a++ : b++) * 16; for (let j = 0; j < 16; j++) t[at + j] = d[o + j];
      }
      for (let p = 0; p < 2; p++) { const m = l.near[p], f = l.far[p]; if (p) { m.instanceMatrix.array.set(na); f.instanceMatrix.array.set(fa); } m.count = a; f.count = b; m.instanceMatrix.needsUpdate = true; f.instanceMatrix.needsUpdate = true; }
    }
  };
  return { group, perches, obstacles, covers, update, trees, textures };
}
