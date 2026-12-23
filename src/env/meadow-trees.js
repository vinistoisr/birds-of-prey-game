// Trees, snags, fence line, hay bales, windmill pump, burrows, thickets and creek stones.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry, fbm, lerp, clamp, smooth } from '../lib/noise.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
/** split, knotted surface for sawn and hewn timber: pushes vertices in and out around the y axis */
function weather(g, amt) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x);
    const k = 1 + (fbm(Math.cos(a) * 3 + 7, Math.sin(a) * 3 + y * 0.8) - 0.5) * amt + (fbm(a * 5, y * 6) - 0.5) * amt * 0.4;
    p.setXYZ(i, x * k, y + (Math.abs(y) > 0.3 ? (fbm(x * 40, z * 40) - 0.5) * 0.16 : 0), z * k);
  }
  g.computeVertexNormals(); return g;
}
/** a bird sits across a limb: yaw at right angles to azimuth az, facing the middle of the map */
const across = (az, x, z) => { const fx = -Math.sin(az), fz = Math.cos(az), s = fx * x + fz * z > 0 ? -1 : 1; return Math.atan2(fx * s, fz * s); };

function canvas(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

const barkTex = (size, rnd, base, dark, light) => canvas(size / 2, size, (g, w, h) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) { // vertical furrows, drawn twice so they wrap
    const x = rnd() * w, y = rnd() * h, l = 14 + rnd() * 90, wd = 1 + rnd() * 5;
    g.strokeStyle = rnd() < 0.55 ? dark : light; g.lineWidth = wd; g.globalAlpha = 0.25 + rnd() * 0.6;
    for (const oy of [0, -h]) { g.beginPath(); g.moveTo(x, y + oy); g.bezierCurveTo(x + (rnd() - 0.5) * 18, y + oy + l * 0.33, x + (rnd() - 0.5) * 18, y + oy + l * 0.66, x + (rnd() - 0.5) * 10, y + oy + l); g.stroke(); }
  }
  for (let i = 0; i < 1400; i++) { g.globalAlpha = 0.5 * rnd(); g.fillStyle = rnd() < 0.8 ? '#c9b98a' : '#8fa04a'; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); }
}, true);

/** a sprig of leaves; oak leaves are lobed, cottonwood leaves are broad triangles */
const leafTex = (size, rnd, oak, hues) => canvas(size, size, (g, w) => {
  const S = w / 256;
  g.strokeStyle = '#3a2814'; g.lineWidth = 3 * S;
  for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(w / 2, w / 2); g.lineTo(w / 2 + (rnd() - 0.5) * w * 0.7, w / 2 + (rnd() - 0.5) * w * 0.7); g.stroke(); }
  for (let i = 0; i < 62; i++) {
    const a = rnd() * 6.283, r = Math.sqrt(rnd()) * w * 0.38, x = w / 2 + Math.cos(a) * r, y = w / 2 + Math.sin(a) * r, L = (oak ? 27 : 21) * S * (0.7 + rnd() * 0.6);
    g.save(); g.translate(x, y); g.rotate(rnd() * 6.283);
    const [h, s, l] = hues[(rnd() * hues.length) | 0];
    const gr = g.createLinearGradient(-L, 0, L, 0); gr.addColorStop(0, `hsl(${h},${s}%,${l * 0.6}%)`); gr.addColorStop(1, `hsl(${h + 12},${s}%,${l * 1.25}%)`);
    g.fillStyle = gr; g.beginPath();
    for (let k = 0; k <= 28; k++) {
      const t = (k / 28) * 6.283, lobe = oak ? 1 + 0.26 * Math.sin(t * 7) : 1 + 0.04 * Math.sin(t * 19);
      const px = Math.cos(t) * L * 0.62 * lobe, py = Math.sin(t) * L * (oak ? 0.36 : 0.5) * lobe * (oak ? 1 : 1 - 0.35 * Math.cos(t));
      k ? g.lineTo(px, py) : g.moveTo(px, py);
    }
    g.fill(); g.strokeStyle = `hsla(${h + 20},${s}%,${l * 1.7}%,.75)`; g.lineWidth = 1.2 * S;
    g.beginPath(); g.moveTo(-L * 0.6, 0); g.lineTo(L * 0.55, 0); g.stroke(); g.restore();
  }
});

/** tapered tube along points, with bark uv */
function tube(out, pts, radii, sides) {
  out.paths?.push([pts, radii, sides]);
  const { pos, nrm, uv, idx } = out, o = pos.length / 3, t = V(), a = V(), b = V(), n = V();
  let len = 0;
  for (let i = 0; i < pts.length; i++) {
    t.subVectors(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]).normalize();
    a.crossVectors(Math.abs(t.y) > 0.95 ? V(1, 0, 0) : UP, t).normalize(); b.crossVectors(t, a);
    if (i) len += pts[i].distanceTo(pts[i - 1]);
    for (let j = 0; j <= sides; j++) {
      const q = (j / sides) * Math.PI * 2; n.copy(a).multiplyScalar(Math.cos(q)).addScaledVector(b, Math.sin(q));
      const r = radii[i] * (1 + (sides > 6 ? Math.sin(q * 5 + i * 1.7) * 0.09 : 0));
      pos.push(pts[i].x + n.x * r, pts[i].y + n.y * r, pts[i].z + n.z * r); nrm.push(n.x, n.y, n.z); uv.push((j / sides) * Math.max(1, Math.round(radii[0] * 4)), len * 0.45);
    }
  }
  for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < sides; j++) { const p = o + i * (sides + 1) + j, q = p + sides + 1; idx.push(p, p + 1, q, p + 1, q + 1, q); }
}
const geoOf = (o) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(o.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.nrm, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(o.uv, 2)); g.setIndex(o.idx); return g;
};

/** weathered dead wood along a path already laid out: smooth spline, ridges and checks, knots, lichen. collar = radius of the parent it grows from */
function deadWood(out, pts, radii, sides, seed, collar = 0, feet = null, det = 1) {
  const { pos, nrm, uv, idx, col } = out, o = pos.length / 3, curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const big = radii[0] > 0.1, S = big ? Math.round(18 * det) : det < 1 ? Math.max(3, sides) : Math.max(5, sides + 1), R = (pts.length - 1) * (big ? Math.max(2, Math.round(5 * det)) : det < 1 ? 1 : 2);
  const c = V(), d = V(), a = V(), b = V(), n = V();
  let len = 0, px = 0, py = 0, pz = 0;
  for (let i = 0; i <= R; i++) {
    const u = i / R, f = u * (pts.length - 1), k = Math.min(pts.length - 2, f | 0), rr = lerp(radii[k], radii[k + 1], f - k);
    curve.getPoint(u, c); curve.getTangent(u, d);
    if (!i) a.crossVectors(Math.abs(d.y) > 0.9 ? V(1, 0, 0) : UP, d).normalize(); else a.addScaledVector(d, -a.dot(d)).normalize();
    b.crossVectors(d, a);
    if (i) len += Math.hypot(c.x - px, c.y - py, c.z - pz);
    px = c.x; py = c.y; pz = c.z;
    const free = feet ? clamp((c.distanceTo(feet) - 0.18) / 0.3, 0, 1) : 1;
    const swell = collar ? rr * 0.75 * (1 - clamp((len - collar * 0.6) / 0.55, 0, 1)) ** 2 : 0;
    for (let j = 0; j <= S; j++) {
      const w = (j % S) / S, q = w * Math.PI * 2; n.copy(a).multiplyScalar(Math.cos(q)).addScaledVector(b, Math.sin(q));
      const check = Math.max(0, fbm(w * 26 + seed, len * 0.45) - 0.58), knot = smooth(0.66, 0.78, fbm(w * 9 + seed * 3, len * 2.2));
      const r = rr * (1 + free * ((fbm(w * 17 + seed, len * 1.1) - 0.5) * 0.34 - check * 0.8 + knot * 0.26)) + swell * (0.8 + 0.5 * fbm(w * 11, seed));
      pos.push(c.x + n.x * r, c.y + n.y * r, c.z + n.z * r); nrm.push(n.x, n.y, n.z);
      uv.push(Math.abs(w * 2 - 1) * Math.max(1, Math.round(radii[0] * 4)), len * 0.45);
      const lichen = smooth(0.56, 0.68, fbm(w * 12 + seed, len * 3.4)), rust = smooth(0.62, 0.72, fbm(w * 8 - seed, len * 1.3 + 5));
      const g = (0.62 + 0.72 * fbm(w * 31, len * 0.9 + seed)) * (1 - clamp(check * 4 + knot * 0.45, 0, 0.65)) * (0.8 + 0.22 * smooth(-0.8, 0.4, n.y));
      col.push(g * lerp(lerp(1, 0.8, lichen), 1.22, rust), g * lerp(lerp(1, 1.08, lichen), 0.72, rust), g * lerp(lerp(1, 0.62, lichen), 0.34, rust));
    }
  }
  for (let i = 0; i < R; i++) for (let j = 0; j < S; j++) { const p = o + i * (S + 1) + j, q = p + S + 1; idx.push(p, p + 1, q, p + 1, q + 1, q); }
}

/** a round post from y0 to y1 with a worn lip and end grain on top: rings, checks and a few splinters outside the feet */
function post(r1, r0, y0, y1, sides, seed, splinters = 0, det = 1) {
  const pos = [], uv = [], col = [], idx = [], S = sides, H = y1 - y0;
  const rows = []; // [radius, height, shade, is top]
  const up = Math.round(14 * det), rings = det < 1 ? 3 : 8;
  sides = Math.max(8, Math.round(sides * det));
  for (let i = 0; i <= up; i++) { const t = i / up; rows.push([lerp(r0, r1, t), y0 + t * (H - 0.035), 1, false]); }
  rows.push([r1 * 0.985, y1 - 0.012, 1.08, false], [r1 * 0.93, y1, 1.15, true]);
  for (let k = rings; k >= 0; k--) rows.push([r1 * 0.9 * (k / (rings + 1)) + 0.001, y1, (k % 2 ? 0.5 : 1.02) * (k < 2 ? 0.55 : 1), true]);
  rows.forEach(([r, y, shade, top], i) => {
    for (let j = 0; j <= S; j++) {
      const w = (j % S) / S, a = w * Math.PI * 2;
      const check = Math.max(0, fbm(w * 19 + seed, y * 0.8) - 0.57), lump = 1 + (fbm(w * 11 + seed, y * 2.1) - 0.5) * 0.3 - check * (top ? 0.3 : 1.0) + (fbm(w * 5 + seed, y * 0.4) - 0.5) * 0.2;
      pos.push(Math.cos(a) * r * lump, y, Math.sin(a) * r * lump);
      uv.push(top ? Math.cos(a) * r * 1.4 : Math.abs(w * 2 - 1) * 2, top ? Math.sin(a) * r * 1.4 : y * 0.45);
      const g = shade * (0.66 + 0.66 * fbm(w * 33 + seed, y * 1.3 + (top ? r * 9 : 0))) * (1 - clamp(check * (top ? 5 : 3.4), 0, 0.7));
      const moss = top ? 0 : smooth(0.55, 0.7, fbm(w * 9 + seed * 2, y * 2.6)) * 0.8;
      col.push(g * lerp(1, 0.82, moss), g * lerp(top ? 0.94 : 1, 1.04, moss), g * lerp(top ? 0.86 : 1, 0.56, moss));
    }
  });
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < S; j++) { const a = i * (S + 1) + j, b = a + S + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = geoOfUv(pos, uv, col, idx);
  if (!splinters) return g;
  const r = mulberry(seed * 13 + 1), list = [g];
  for (let k = 0; k < splinters; k++) {
    const a = 2.4 + r() * 1.5, hh = 0.07 + r() * 0.13, c = new THREE.ConeGeometry(0.025 + r() * 0.02, hh, 4).translate(Math.cos(a) * r1 * 0.9, y1 + hh * 0.4, Math.sin(a) * r1 * 0.9);
    c.setAttribute('color', new THREE.Float32BufferAttribute(new Array(c.attributes.position.count * 3).fill(0.85), 3)); list.push(c);
  }
  return mergeGeometries(list);
}
function geoOfUv(pos, uv, col, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const white = (g) => { g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); return g; };

/** one limb that wanders, then forks; returns leaf sites in `leaves` */
function limb(out, leaves, rnd, start, dir, len, rad, depth, style) {
  const n = depth === 0 ? 5 : 4, pts = [start.clone()], radii = [rad * (depth === 0 ? 1.55 : 1)], d = dir.clone().normalize(), p = start.clone();
  for (let i = 1; i <= n; i++) {
    d.x += (rnd() - 0.5) * style.kink; d.z += (rnd() - 0.5) * style.kink; d.y += (rnd() - 0.5) * style.kink * 0.6 + (depth ? style.rise : 0.05); d.normalize();
    p.addScaledVector(d, len / n); pts.push(p.clone()); radii.push(rad * (1 - (i / n) * (depth >= 3 ? 0.8 : 0.38)));
  }
  tube(out, pts, radii, [11, 7, 5, 3, 3][depth]);
  if (depth >= style.depth) { if (leaves) for (let i = 2; i <= n; i++) leaves.push(pts[i]); return; }
  const kids = depth === 0 ? style.boughs : 3;
  const az0 = rnd() * 6.283;
  for (let k = 0; k < kids; k++) {
    const at = depth === 0 ? n - (k % 3) : n - (k === 0 ? 0 : 1 + (k > 1 ? 1 : 0));
    const az = az0 + (k / kids) * 6.283 + (rnd() - 0.5) * 0.8;
    const cd = V(Math.cos(az), style.spread + (rnd() - 0.4) * 0.5, Math.sin(az)).normalize().lerp(d, depth === 0 ? 0.12 : 0.35).normalize();
    limb(out, leaves, rnd, pts[at], cd, len * (depth === 0 ? style.first : 0.72) * (0.8 + rnd() * 0.4), radii[at] * (depth === 0 ? 0.55 : 0.68), depth + 1, style);
  }
}

/** a long bare limb to sit on; returns the point on its upper surface */
function perchLimb(out, rnd, from, az, len, rad) {
  const pts = [], radii = [];
  for (let i = 0; i <= 7; i++) {
    const t = i / 7;
    pts.push(V(from.x + Math.cos(az) * len * t, from.y + Math.sin(t * 2.2) * len * 0.11 + (i % 2) * 0.06, from.z + Math.sin(az) * len * t));
    radii.push(lerp(rad, rad * 0.34, t));
  }
  tube(out, pts, radii, 8);
  const jit = (k) => V((rnd() - 0.5) * k, (rnd() - 0.5) * k, (rnd() - 0.5) * k);
  const twig = (s, d, l, r, depth) => {
    const m = s.clone().addScaledVector(d, l * 0.55).add(jit(l * 0.3)), e = m.clone().addScaledVector(d, l * 0.45).add(jit(l * 0.45));
    tube(out, [s, m, e], [r, r * 0.6, 0.008], 4);
    if (depth) for (let k = 0; k < 2; k++) twig(m.clone().lerp(e, k * 0.5), d.clone().add(jit(1.6)).normalize(), l * 0.55, r * 0.42, depth - 1);
  };
  // side shoots hang below and reach out past the end, leaving the top clear for feet
  for (const i of [2, 4, 6]) twig(pts[i], V(-Math.sin(az) * (i % 4 ? 1 : -1), -0.15 + rnd() * 0.3, Math.cos(az) * (i % 4 ? 1 : -1)).normalize(), 0.6 + rnd() * 0.6, radii[i] * 0.5, 1);
  twig(pts[7], V(Math.cos(az), 0.5, Math.sin(az)).normalize(), 0.9, radii[7], 1);
  const p = pts[5].clone().lerp(pts[6], 0.4); p.y += lerp(radii[5], radii[6], 0.4);
  return p;
}

export function createProps(q, U, heightAt, creekZ) {
  let rnd = mulberry(4471); const group = new THREE.Group();
  const perches = [], obstacles = [], covers = [], bare = [];
  const texS = q.tex >= 2048 ? 1024 : 512, det = q.tier === 'low' || q.tier === 'mini' ? 0.45 : q.tier === 'medium' ? 0.7 : 1;
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, ...o });
  const mesh = (g, m, cast = true) => { const x = new THREE.Mesh(g, m); x.castShadow = cast; x.receiveShadow = true; group.add(x); return x; };
  const oakBark = barkTex(texS, rnd, '#4a3426', '#140b07', '#8d6c4c'), cwBark = barkTex(texS, rnd, '#7a6248', '#2a1a10', '#c4a87c'), deadBark = barkTex(texS, rnd, '#8f8072', '#33281f', '#d8c8ae');
  const barkMat = (map) => std({ map, bumpMap: map, bumpScale: 3 });
  const mats = { oak: barkMat(oakBark), cw: barkMat(cwBark), dead: barkMat(deadBark) };

  // ---- leaf material: alpha to coverage, gentle sway, glows when the sun is behind it
  const leafMat = (map) => {
    const m = std({ map, side: THREE.DoubleSide, alphaTest: q.msaa ? 0.35 : 0.5, alphaToCoverage: !!q.msaa, roughness: 0.75 });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uTime: U.uTime, uSunDir: U.uSunDir, uSunCol: U.uSunCol });
      s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
vec3 ip = instanceMatrix[3].xyz;
transformed.x += sin(uTime*1.9 + ip.x*1.3 + ip.y)*.12*(position.y+.5);
transformed.z += cos(uTime*1.4 + ip.z*1.7)*.10*(position.x+.5);`);
      s.fragmentShader = 'uniform vec3 uSunDir, uSunCol;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `
float bk = pow(max(dot(normalize(-vViewPosition), normalize((viewMatrix*vec4(uSunDir,0.)).xyz)),0.),3.);
outgoingLight += diffuseColor.rgb * uSunCol * (bk*.95 + .06);
#include <opaque_fragment>`);
    };
    return m;
  };
  const oakLeaf = leafMat(leafTex(texS / 2, rnd, true, [[18, 72, 34], [32, 80, 38], [6, 66, 30], [58, 62, 30], [44, 85, 42]]));
  const cwLeaf = leafMat(leafTex(texS / 2, rnd, false, [[46, 90, 48], [52, 82, 44], [34, 86, 46], [70, 60, 34]]));
  const card = new THREE.PlaneGeometry(1, 1, 2, 1); { const p = card.attributes.position; for (let i = 0; i < p.count; i++) if (p.getX(i) === 0) p.setZ(i, 0.16); card.computeVertexNormals(); }
  const M = new THREE.Matrix4(), E = new THREE.Euler(), Q = new THREE.Quaternion(), S = V(), P = V(), C = new THREE.Color();
  const setAt = (m, i, pos, rx, ry, rz, sx, sy = sx, sz = sx) => { M.compose(pos, Q.setFromEuler(E.set(rx, ry, rz)), S.set(sx, sy, sz)); m.setMatrixAt(i, M); };

  const foliage = (sites, mat, count, size, centre) => {
    const m = new THREE.InstancedMesh(card, mat, count);
    m.castShadow = true; m.receiveShadow = true;
    for (let i = 0; i < count; i++) {
      const s = sites[(rnd() * sites.length) | 0];
      P.set(s.x + (rnd() - 0.5) * 1.5, s.y + (rnd() - 0.5) * 1.1, s.z + (rnd() - 0.5) * 1.5);
      setAt(m, i, P, (rnd() - 0.5) * 1.6, rnd() * 6.283, (rnd() - 0.5) * 1.6, size * (0.6 + rnd() * 0.7));
      const k = Math.min(1, 0.55 + Math.max(0, P.y - centre) * 0.13 + rnd() * 0.3); m.setColorAt(i, C.setRGB(k * (0.9 + rnd() * 0.3), k, k * 0.9));
    }
    m.computeBoundingSphere(); return m;
  };

  // ---- living trees: five unique shapes, shared by every tree on the map so startup stays short
  const OAK = { depth: 3, boughs: 6, kink: 0.75, rise: 0.06, spread: 0.30, first: 1.45 };
  const COTTON = { depth: 3, boughs: 5, kink: 0.4, rise: 0.16, spread: 0.95, first: 0.82 };
  const buffers = () => ({ pos: [], nrm: [], uv: [], idx: [] });
  const variants = ['oak', 'oak', 'oak', 'cw', 'cw'].map((kind, vi) => {
    const r = mulberry(100 + vi * 17), oak = kind === 'oak', out = buffers(), leaves = [];
    const height = oak ? 3.6 + r() * 1.2 : 8 + r() * 2.5, rad = oak ? 0.62 + r() * 0.2 : 0.5 + r() * 0.14;
    limb(out, leaves, r, V(0, -0.6, 0), V((r() - 0.5) * 0.15, 1, (r() - 0.5) * 0.15), height, rad, 0, oak ? OAK : COTTON);
    // roots flaring into the soil
    for (let k = 0; k < 6; k++) { const a = k + r(); tube(out, [V(0, 0.9, 0), V(Math.cos(a) * rad * 1.8, 0.1, Math.sin(a) * rad * 1.8), V(Math.cos(a) * rad * 4, -0.7, Math.sin(a) * rad * 4)], [rad * 0.55, rad * 0.34, 0.05], 5); }
    const g = geoOf(out); g.computeBoundingBox(); g.computeBoundingSphere();
    const size = oak ? 1.15 : 1.0;
    const fol = foliage(leaves, oak ? oakLeaf : cwLeaf, Math.round((oak ? 1500 : 1200) * (0.4 + 0.6 * q.density)), size, oak ? 6 : 12);
    let crown = 0, top = g.boundingBox.max.y;
    for (const s of leaves) { crown = Math.max(crown, Math.hypot(s.x, s.z)); top = Math.max(top, s.y); }
    return { g, fol, mat: oak ? mats.oak : mats.cw, rad, crown: crown + 1.2, top: top + 1 };
  });
  // placement must not depend on the quality tier, which changes how many random numbers the leaves use
  rnd = mulberry(8123);
  const living = [], trees = [];
  const tree = (kind, x, z) => {
    const i = trees.length, v = variants[kind === 'oak' ? i % 3 : 3 + (i % 2)], s = 0.86 + rnd() * 0.28, yaw = rnd() * 6.283, y = heightAt(x, z);
    const bark = mesh(v.g, v.mat), leaves = v.fol.clone(); group.add(leaves);
    for (const m of [bark, leaves]) { m.position.set(x, y, z); m.rotation.y = yaw; m.scale.setScalar(s); }
    trees.push({ leaves, x, z, full: v.fol.count });
    obstacles.push({ x, z, r: v.rad * s, c: v.crown * s, top: y + v.top * s }); bare.push([x, z, v.rad * s * 3.2]); living.push([x, z]);
  };
  [['oak', -34, -52], ['oak', 62, 18], ['oak', -102, 30], ['oak', 148, -118], ['oak', -205, -96], ['oak', 30, -230], ['oak', 250, 176], ['oak', -148, -268], ['oak', -290, 205],
    ['oak', -182, 32], ['cw', -60, null], ['cw', 92, null], ['cw', 212, null], ['cw', -226, null], ['cw', -332, null], ['cw', 440, null], ['cw', -520, null],
  ].forEach(([kind, x, z], i) => tree(kind, x, z === null ? creekZ(x) + (i % 2 ? 13 : -14) : z));
  // two distant groves, then lone oaks far apart
  for (const [gx, gz] of [[-470, -390], [430, 410]]) for (let k = 0; k < 6; k++) tree(k % 3 ? 'oak' : 'cw', gx + Math.cos(k * 2.4) * (5 + k * 6), gz + Math.sin(k * 2.4) * (5 + k * 6));
  for (let tries = 0, n = 0; n < 16 && tries < 900; tries++) {
    const a = rnd() * 6.283, rr = 300 + rnd() * 470, x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    if (living.every(([lx, lz]) => Math.hypot(x - lx, z - lz) > 150)) { tree('oak', x, z); n++; }
  }

  // ---- perches: isolated dead trees, single weathered poles and short fence runs on a lattice, one always within reach
  const bleached = std({ map: deadBark, bumpMap: deadBark, bumpScale: 3, color: 0xfff4e4, emissive: 0x4c372a, vertexColors: true });
  // the lift follows lichen, checks and end grain
  bleached.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance*=vColor.rgb*vColor.rgb;'); };
  bleached.customProgramCacheKey = () => 'bleached';
  // 60 points evened out over the playable disc (Lloyd relaxation), then stepped aside from anything in the way
  const sites = Array.from({ length: 64 }, (_, i) => { const a = i * 2.39996, r = 700 * Math.sqrt((i + 0.5) / 64); return [Math.cos(a) * r, Math.sin(a) * r]; });
  {
    const samples = [];
    for (let x = -696; x <= 696; x += 24) for (let z = -696; z <= 696; z += 24) if (Math.hypot(x, z) < 696) samples.push([x, z]);
    const sum = sites.map(() => [0, 0, 0]);
    for (let it = 0; it < 14; it++) {
      for (const c of sum) c.fill(0);
      for (const [x, z] of samples) {
        let best = 0, bd = 1e12;
        for (let i = 0; i < sites.length; i++) { const dx = x - sites[i][0], dz = z - sites[i][1], d = dx * dx + dz * dz; if (d < bd) { bd = d; best = i; } }
        sum[best][0] += x; sum[best][1] += z; sum[best][2]++;
      }
      sum.forEach(([x, z, n], i) => { if (n) { sites[i][0] = x / n; sites[i][1] = z / n; } });
    }
    for (const p of sites) {
      let [x, z] = p;
      for (let t = 0; t < 14; t++) { // trees, the windmill, the portrait spot and the creek bed
        const crowded = living.some(([lx, lz]) => Math.hypot(x - lx, z - lz) < 42) || Math.hypot(x + 48, z + 92) < 42 || Math.hypot(x + 126, z - 70) < 42 || Math.abs(z - creekZ(x)) < 9;
        if (!crowded) break;
        x = p[0] + Math.cos(t * 2.4) * (8 + t * 3); z = p[1] + Math.sin(t * 2.4) * (8 + t * 3);
      }
      p[0] = x; p[1] = z;
    }
  }
  const face = (x, z) => Math.atan2(-x, -z);
  const kinds = sites.map((_, i) => [0, 1, 0, 2, 1, 0, 1, 2, 0][i % 9]); // 0 snag, 1 pole, 2 fence run
  {
    // dead trees: four shapes, each with a long bare arm and a few broken boughs
    const snags = [0, 1, 2, 3].map((vi) => {
      const r = mulberry(900 + vi * 7), H = 9 + r() * 4, out = { ...buffers(), paths: [] }, pts = [];
      for (let k = 0; k <= 6; k++) pts.push(V((r() - 0.5) * 0.5, -0.6 + (k / 6) * (H + 0.6), (r() - 0.5) * 0.5));
      tube(out, pts, [0.72, 0.5, 0.43, 0.38, 0.32, 0.25, 0.09], 9);
      const perch = perchLimb(out, r, pts[5], vi * 1.7, 4.4 + r(), 0.24);
      for (let k = 0; k < 3; k++) limb(out, null, r, pts[2 + k], V(Math.cos(vi * 1.7 + 2 + k * 1.5), 0.6, Math.sin(vi * 1.7 + 2 + k * 1.5)), 2 + r() * 1.6, 0.16, 2, { depth: 3, boughs: 3, kink: 0.9, rise: 0.12, spread: 0.6, first: 0.7 });
      // the plain tubes set the collision bounds; the wood drawn is laid along the same paths
      const rough = geoOf(out); rough.computeBoundingBox(); const b = rough.boundingBox;
      const wood = { ...buffers(), col: [] };
      out.paths.forEach(([p, rad, sides], k) => {
        const collar = k === 0 ? 0 : k === 1 ? 0.3 : sides <= 5 ? rad[0] * 1.5 : 0.22;
        deadWood(wood, p, rad, sides, vi * 7 + (k % 11) + 0.37, collar, k === 1 ? perch : null, det);
      });
      const g = geoOf(wood); g.setAttribute('color', new THREE.Float32BufferAttribute(wood.col, 3));
      return { g, perch, az: vi * 1.7, crown: Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z), top: b.max.y, at: [] };
    });
    // pole: round post with a crossarm and two braces, the top left clear for feet
    const poleG = mergeGeometries([
      post(0.29, 0.42, -0.7, 6.7, 24, 3, 5, det),
      ...[weather(new THREE.CylinderGeometry(0.15, 0.17, 2.8, 8, 10), 0.6).rotateZ(Math.PI / 2 + 0.04).translate(0, 5.8, 0.36),
      // rusted straps and pegs
      new THREE.TorusGeometry(0.36, 0.035, 5, 16).rotateX(Math.PI / 2).translate(0, 5.8, 0),
      new THREE.TorusGeometry(0.43, 0.04, 5, 16).rotateX(Math.PI / 2).translate(0, 1.6, 0),
      new THREE.CylinderGeometry(0.035, 0.045, 0.3, 6).translate(1.15, 6.04, 0.36),
      new THREE.CylinderGeometry(0.035, 0.045, 0.3, 6).translate(-1.15, 6.04, 0.36),
      new THREE.CylinderGeometry(0.07, 0.08, 1.4, 6).rotateZ(-0.8).translate(0.55, 5.3, 0.36),
      new THREE.CylinderGeometry(0.07, 0.08, 1.4, 6).rotateZ(0.8).translate(-0.55, 5.3, 0.36)].map(white),
    ]);
    const poles = [], posts = [], wire = buffers();
    sites.forEach(([x, z], i) => {
      const y = heightAt(x, z);
      if (kinds[i] === 0) {
        const v = snags[i % 4], yaw = rnd() * 6.283, s = 0.92 + rnd() * 0.2;
        v.at.push({ x, y, z, yaw, s });
        const p = v.perch.clone().multiplyScalar(s).applyAxisAngle(UP, yaw).add(V(x, y, z));
        perches.push({ pos: p, yaw: across(v.az - yaw, x, z) });
        obstacles.push({ x, z, r: 0.7 * s, c: v.crown * s, top: y + v.top * s }); bare.push([x, z, 2]);
      } else if (kinds[i] === 1) {
        const h = 0.95 + rnd() * 0.2, yaw = face(x, z);
        poles.push({ x, y, z, yaw, h });
        perches.push({ pos: V(x, y + 6.7 * h, z), yaw });
        obstacles.push({ x, z, r: 0.42, c: 1.4, top: y + 6.7 * h }); bare.push([x, z, 1.4]);
      } else { // six posts running across the view from the centre, the tall corner post first
        const a = face(x, z) + Math.PI / 2;
        let prev = null;
        for (let k = 0; k < 6; k++) {
          const px = x + Math.sin(a) * k * 3.4, pz = z + Math.cos(a) * k * 3.4, py = heightAt(px, pz), h = k ? 1.05 + rnd() * 0.15 : 1.9;
          posts.push({ x: px, y: py, z: pz, yaw: rnd() * 6.3, h, w: k ? 1.5 : 3.2 });
          const at = [0.5, 0.92, 1.34].map((v) => V(px, py + v, pz));
          if (prev) for (let n = 0; n < 3; n++) tube(wire, [prev[n], prev[n].clone().lerp(at[n], 0.5).add(V(0, -0.05, 0)), at[n]], [0.009, 0.009, 0.009], 3);
          prev = at; bare.push([px, pz, 0.8]);
        }
        perches.push({ pos: V(x, heightAt(x, z) + 1.8 * 1.9, z), yaw: face(x, z) });
      }
    });
    const inst = (g, list, sx, sy) => {
      const m = new THREE.InstancedMesh(g, bleached, list.length); m.castShadow = m.receiveShadow = true; group.add(m);
      list.forEach((p, i) => setAt(m, i, P.set(p.x, p.y, p.z), 0, p.yaw, 0, sx(p), sy(p), sx(p)));
      m.computeBoundingSphere(); return m;
    };
    for (const v of snags) inst(v.g, v.at, (p) => p.s, (p) => p.s);
    inst(poleG, poles, () => 1, (p) => p.h);
    inst(post(0.077, 0.105, -0.3, 1.8, 14, 8, 0, det), posts, (p) => p.w, (p) => p.h);
    mesh(geoOf(wire), std({ color: 0x4a2a1a, roughness: 0.55, metalness: 0.6 }), false);
  }

  // ---- fence line: leaning posts and three strands of wire
  const fenceZ = (x) => -24 - x * 0.16 + Math.sin(x * 0.014) * 12;
  {
    const n = 92, postG = new THREE.CylinderGeometry(0.075, 0.105, 2.1, 7, 3).translate(0, 0.75, 0);
    { const p = postG.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + (fbm(p.getX(i) * 31, p.getY(i) * 3 + p.getZ(i) * 31) - 0.5) * 0.5; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } postG.computeVertexNormals(); }
    const posts = new THREE.InstancedMesh(postG, mats.dead, n); posts.castShadow = posts.receiveShadow = true; group.add(posts);
    const wire = { pos: [], nrm: [], uv: [], idx: [] }; let prev = null;
    for (let i = 0; i < n; i++) {
      const x = -175 + i * 3.8, z = fenceZ(x), y = heightAt(x, z), tall = 0.92 + rnd() * 0.12, lx = (rnd() - 0.5) * 0.24, lz = (rnd() - 0.5) * 0.3;
      setAt(posts, i, P.set(x, y, z), lx, rnd() * 6.3, lz, 1, tall, 1);
      const at = [0.5, 0.92, 1.34].map((h) => V(0, h * tall, 0).applyEuler(E).add(P));
      if (prev) for (let s = 0; s < 3; s++) {
        if (s === 0 && i % 19 === 0) continue; // a broken strand here and there
        const m = prev[s].clone().lerp(at[s], 0.5); m.y -= 0.05;
        tube(wire, [prev[s], m, at[s]], [0.006, 0.006, 0.006], 3);
      }
      prev = at;
    }
    mesh(geoOf(wire), std({ color: 0x4a2a1a, roughness: 0.55, metalness: 0.6 }), false);
  }

  // ---- hay bales
  {
    const straw = canvas(512, 512, (g) => {
      g.fillStyle = '#a87c2c'; g.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 4200; i++) { const x = rnd() * 512, y = rnd() * 512, a = (rnd() - 0.5) * 0.35, l = 8 + rnd() * 34; g.strokeStyle = `hsl(${32 + rnd() * 18},${55 + rnd() * 35}%,${22 + rnd() * 52}%)`; g.lineWidth = 0.7 + rnd() * 1.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
      g.fillStyle = 'rgba(60,35,10,.55)'; for (let i = 1; i < 6; i++) g.fillRect(0, i * 85 - 2, 512, 3);
    }, true);
    const end = canvas(256, 256, (g) => {
      g.fillStyle = '#8f6a26'; g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 2600; i++) { const r = rnd() * 126, a = rnd() * 6.3; g.strokeStyle = `hsl(${32 + rnd() * 18},${55 + rnd() * 35}%,${16 + rnd() * 52 * (0.4 + r / 200)}%)`; g.lineWidth = 0.8 + rnd() * 1.4; g.beginPath(); g.arc(128, 128, r, a, a + 0.1 + rnd() * 0.4); g.stroke(); }
    });
    const g = new THREE.CylinderGeometry(0.82, 0.82, 1.35, 24, 4);
    { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + (fbm(p.getX(i) * 4 + 9, p.getZ(i) * 4 + p.getY(i) * 5) - 0.5) * 0.14; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } g.computeVertexNormals(); }
    g.rotateZ(Math.PI / 2);
    const spots = [[34, -66], [47, -74], [29, -87], [-18, 26], [118, 138], [126, 130], [-132, -40], [-144, -52], [178, 24], [-58, 182], [-62, 190], [70, -150]];
    const bales = new THREE.InstancedMesh(g, [std({ map: straw, bumpMap: straw, bumpScale: 4 }), std({ map: end }), std({ map: end })], spots.length);
    bales.castShadow = bales.receiveShadow = true; group.add(bales);
    spots.forEach(([x, z], i) => { setAt(bales, i, P.set(x, heightAt(x, z) + 0.66, z), 0, rnd() * 3.1, 0, 1); obstacles.push({ x, z, r: 1, c: 1, top: heightAt(x, z) + 1.5 }); bare.push([x, z, 1.4]); });
  }

  // ---- derelict windmill pump and stock tank
  let wheel;
  {
    const x = -48, z = -92, y = heightAt(x, z), H = 10.5;
    const wood = std({ map: deadBark, color: 0xb9a08c }), rust = std({ color: 0x8a4a2a, roughness: 0.6, metalness: 0.55, map: oakBark });
    const beams = [];
    const beam = (a, b, r) => { const d = V().subVectors(b, a), l = d.length(); const g = new THREE.CylinderGeometry(r, r, l, 6); g.applyQuaternion(Q.setFromUnitVectors(UP, d.normalize())); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); beams.push(g); };
    const corner = (k, h) => { const w = lerp(1.9, 0.45, h / H); return V(x + (k === 1 || k === 2 ? w : -w), y + h, z + (k >= 2 ? w : -w)); };
    for (let k = 0; k < 4; k++) {
      beam(corner(k, -0.3), corner(k, H), 0.09);
      for (let s = 0; s < 4; s++) { beam(corner(k, s * 2.55), corner((k + 1) % 4, (s + 1) * 2.55), 0.035); if (s !== 2 || k !== 1) beam(corner(k, (s + 1) * 2.55), corner((k + 1) % 4, (s + 1) * 2.55), 0.045); }
    }
    for (let i = 0; i < 9; i++) if (i !== 5) beam(V(x - 0.85, y + H, z - 0.8 + i * 0.2), V(x + 0.85, y + H, z - 0.8 + i * 0.2), 0.07);
    beam(V(x, y - 0.2, z), V(x, y + H + 1.7, z), 0.05); // pump rod and mast
    beam(V(x, y + H + 1.6, z), V(x - 2.6, y + H + 1.75, z - 0.3), 0.05);
    mesh(mergeGeometries(beams), wood);
    const vane = new THREE.BoxGeometry(1.25, 0.8, 0.04).translate(x - 3, y + H + 1.75, z - 0.35); mesh(vane, rust);
    const parts = [new THREE.TorusGeometry(1.45, 0.028, 5, 40), new THREE.TorusGeometry(0.72, 0.025, 5, 24), new THREE.CylinderGeometry(0.14, 0.14, 0.3, 10).rotateX(Math.PI / 2)];
    for (let i = 0; i < 18; i++) {
      if (i === 4 || i === 5 || i === 11) continue; // missing sails
      const b = new THREE.PlaneGeometry(0.34, 0.95, 1, 3); b.rotateY(0.55).translate(0, 1.08, 0).rotateZ((i / 18) * Math.PI * 2); parts.push(b);
    }
    const wm = rust.clone(); wm.side = THREE.DoubleSide;
    wheel = mesh(mergeGeometries(parts.map((g) => g.index ? g.toNonIndexed() : g)), wm);
    wheel.position.set(x + 0.2, y + H + 1.65, z + 0.5);
    perches.push({ pos: V(x + 0.75, y + H + 0.07, z + 0.8), yaw: 0.4 }, { pos: V(x - 0.75, y + H + 0.07, z - 0.6), yaw: -2.4 });
    obstacles.push({ x, z, r: 2.1, c: 3, top: y + H + 3.2 }); bare.push([x, z, 3]);
    const tx = x + 4.2, tz = z + 1.6, ty = heightAt(tx, tz);
    mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.7, 28, 1, true).translate(tx, ty + 0.3, tz), wm);
    mesh(new THREE.TorusGeometry(1.5, 0.06, 6, 32).rotateX(Math.PI / 2).translate(tx, ty + 0.65, tz), wm);
    bare.push([tx, tz, 2.4]);
  }

  // ---- burrows: a spoil mound with a dark mouth
  {
    const prof = [[0.01, -0.35], [0.10, -0.24], [0.14, 0.02], [0.17, 0.15], [0.27, 0.19], [0.46, 0.12], [0.72, 0.035], [1.0, -0.08]].map((p) => new THREE.Vector2(...p));
    const g = new THREE.LatheGeometry(prof, 22);
    const p = g.attributes.position, col = [];
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z), n = fbm(x * 7 + 3, z * 7);
      p.setY(i, y * (0.75 + n * 0.55) + (n - 0.5) * 0.06);
      const dark = r < 0.15 ? 0.04 : r < 0.19 ? 0.35 : 1; col.push(dark * (0.75 + n * 0.5), dark * (0.75 + n * 0.5), dark * (0.75 + n * 0.5));
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    const dirt = canvas(256, 256, (c) => { c.fillStyle = '#7a4a28'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 2600; i++) { c.fillStyle = `hsl(${18 + rnd() * 18},${35 + rnd() * 35}%,${14 + rnd() * 44}%)`; c.beginPath(); c.arc(rnd() * 256, rnd() * 256, 0.6 + rnd() * rnd() * 5, 0, 7); c.fill(); } }, true);
    dirt.repeat.set(3, 2);
    const N = 46, m = new THREE.InstancedMesh(g, std({ map: dirt, bumpMap: dirt, bumpScale: 5, vertexColors: true, side: THREE.DoubleSide }), N); m.receiveShadow = true; group.add(m);
    for (let i = 0; i < N; i++) {
      const a = i * 2.39996 + 1.1, r = 16 + Math.sqrt(i / N) * 595 + rnd() * 25, x = Math.cos(a) * r, z = Math.sin(a) * r;
      setAt(m, i, P.set(x, heightAt(x, z) + 0.03, z), 0, rnd() * 6.3, 0, 0.75 + rnd() * 0.4);
      covers.push({ x, z, r: 0.9 }); bare.push([x, z, 1.25]);
    }
  }

  // ---- thickets: wild plum and sumac canes, red and wine-coloured leaves
  {
    const out = { pos: [], nrm: [], uv: [], idx: [] }, sites = [], r = mulberry(77);
    for (let i = 0; i < 26; i++) {
      const a = r() * 6.283, d = r() * 1.3, b = V(Math.cos(a) * d, -0.1, Math.sin(a) * d), mid = b.clone().add(V((r() - 0.5) * 0.6 + Math.cos(a) * 0.25, 0.55 + r() * 0.35, (r() - 0.5) * 0.6 + Math.sin(a) * 0.25)), tip = mid.clone().add(V((r() - 0.5) * 0.8, 0.25 + r() * 0.55, (r() - 0.5) * 0.8));
      tube(out, [b, mid, tip], [0.028, 0.018, 0.006], 3); sites.push(mid, tip);
    }
    const stemG = geoOf(out), N = 44;
    const tex = leafTex(texS / 2, rnd, false, [[350, 72, 28], [8, 82, 34], [328, 58, 24], [28, 85, 36], [78, 48, 24]]);
    const lm = leafMat(tex), stems = new THREE.InstancedMesh(stemG, mats.oak, N), per = Math.round(70 * (0.5 + 0.5 * q.density));
    const leaves = new THREE.InstancedMesh(card, lm, N * per);
    stems.castShadow = leaves.castShadow = true; stems.receiveShadow = leaves.receiveShadow = true; group.add(stems, leaves);
    for (let i = 0; i < N; i++) {
      rnd = mulberry(5000 + i);
      const a = i * 2.39996 + 4.2, rr = 24 + Math.sqrt(i / N) * 585 + rnd() * 30, x = Math.cos(a) * rr, z = Math.sin(a) * rr, y = heightAt(x, z), s = 0.85 + rnd() * 0.5, yaw = rnd() * 6.3;
      setAt(stems, i, P.set(x, y, z), 0, yaw, 0, s);
      for (let k = 0; k < per; k++) {
        const c = sites[(rnd() * sites.length) | 0], cs = Math.cos(yaw), sn = Math.sin(yaw);
        P.set(x + (c.x * cs + c.z * sn) * s + (rnd() - 0.5) * 0.45, y + c.y * s * (0.55 + rnd() * 0.45) + 0.1, z + (c.z * cs - c.x * sn) * s + (rnd() - 0.5) * 0.45);
        setAt(leaves, i * per + k, P, (rnd() - 0.5) * 2, rnd() * 6.3, (rnd() - 0.5) * 2, (0.3 + rnd() * 0.28) * s);
        leaves.setColorAt(i * per + k, C.setScalar(0.55 + rnd() * 0.6));
      }
      covers.push({ x, z, r: 1.6 * s }); bare.push([x, z, 0.9 * s]);
    }
    stems.computeBoundingSphere(); leaves.computeBoundingSphere();
  }

  // ---- pale limestone in the creek bed and on the crests
  {
    const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, v = V();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 0.7 + fbm(v.x * 2 + v.y, v.z * 2 - v.y) * 0.7; p.setXYZ(i, v.x * k, v.y * k * 0.55, v.z * k); }
    g.computeVertexNormals();
    const stone = canvas(256, 256, (c) => { c.fillStyle = '#a89478'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 3000; i++) { c.fillStyle = `hsl(${20 + rnd() * 40},${8 + rnd() * 30}%,${30 + rnd() * 50}%)`; c.beginPath(); c.arc(rnd() * 256, rnd() * 256, 0.5 + rnd() * rnd() * 7, 0, 7); c.fill(); } }, true);
    const N = Math.round(520 * (0.5 + 0.5 * q.density)), m = new THREE.InstancedMesh(g, std({ map: stone, bumpMap: stone, bumpScale: 6, flatShading: true }), N); m.receiveShadow = true; group.add(m);
    for (let i = 0; i < N; i++) {
      const x = -700 + rnd() * 1400, z = creekZ(x) + (rnd() - 0.5) * 9 * rnd(), s = 0.08 + rnd() * rnd() * rnd() * 0.75;
      setAt(m, i, P.set(x, heightAt(x, z) + s * 0.12, z), rnd() * 0.5, rnd() * 6.3, rnd() * 0.5, s);
    }
    m.computeBoundingSphere();
  }

  // far trees keep half their leaf cards
  const lod = (cx, cz) => { for (let i = 0; i < trees.length; i++) { const t = trees[i]; const d = Math.hypot(t.x - cx, t.z - cz); t.leaves.count = d > 350 ? t.full >> 2 : d > 150 ? t.full >> 1 : t.full; } };
  return { group, perches, obstacles, covers, bare, wheel, lod };
}
