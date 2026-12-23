// Eyes with nictitating membranes, lofted hooked beak, brow ridges and the owl's facial disc and ear tufts.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { coatBuilder } from './feathers.js';
import { surfaceX } from './species.js';
import { eyeCentres } from './body.js';
import { clamp, lerp, smooth } from '../lib/noise.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const cat = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
function path(pts, u, k) { const f = clamp(u) * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)), g = (j) => pts[clamp(j, 0, pts.length - 1)][k]; return cat(g(i - 1), g(i), g(i + 1), g(i + 2), f - i); }

/** rings of points -> indexed geometry with vertex colours. ring(u, v, outPos, outColor) */
function loft(nu, nv, ring) {
  const pos = [], col = [], uv = [], idx = [], p = V(), c = new THREE.Color();
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    ring(i / nu, j / nv, p, c); pos.push(p.x, p.y, p.z); col.push(c.r, c.g, c.b); uv.push(j / nv, i / nu);
    if (i < nu && j < nv) { const k = i * (nv + 1) + j; idx.push(k, k + 1, k + nv + 1, k + 1, k + nv + 2, k + nv + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** tapered tube along points [[x,y,z,radius]] */
function tube(pts, color, flat = 1) {
  const t = V(), n = V(), b = V(), p = V(), up = V(0, 1, 0);
  return loft(20, 8, (u, v, out, c) => {
    p.set(path(pts, u, 0), path(pts, u, 1), path(pts, u, 2));
    t.set(path(pts, Math.min(1, u + 0.02), 0) - path(pts, Math.max(0, u - 0.02), 0), path(pts, Math.min(1, u + 0.02), 1) - path(pts, Math.max(0, u - 0.02), 1), path(pts, Math.min(1, u + 0.02), 2) - path(pts, Math.max(0, u - 0.02), 2)).normalize();
    n.crossVectors(up, t).normalize(); b.crossVectors(t, n);
    const r = Math.max(0.0001, path(pts, u, 3)), a = v * Math.PI * 2; out.copy(p).addScaledVector(n, Math.cos(a) * r).addScaledVector(b, Math.sin(a) * r * flat); c.copy(color);
  });
}

function irisTexture(S, rnd) {
  const E = S.eye, N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d'), cx = N / 2;
  g.fillStyle = E.iris2; g.fillRect(0, 0, N, N); const gr = g.createRadialGradient(cx, cx, N * 0.1, cx, cx, N * 0.5); gr.addColorStop(0, E.iris); gr.addColorStop(0.7, E.iris); gr.addColorStop(1, E.iris2); g.fillStyle = gr; g.beginPath(); g.arc(cx, cx, N * 0.5, 0, 7); g.fill();
  for (let i = 0; i < 420; i++) { const a = rnd() * 7, r0 = N * (0.5 * E.pupil + rnd() * 0.06), r1 = N * (0.34 + rnd() * 0.15); g.strokeStyle = rnd() > 0.5 ? 'rgba(255,255,235,.24)' : 'rgba(70,30,0,.22)'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cx + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * r1, cx + Math.sin(a) * r1); g.stroke(); }
  g.fillStyle = '#020203'; g.beginPath(); g.arc(cx, cx, N * 0.5 * E.pupil, 0, 7); g.fill(); g.strokeStyle = '#0c0805'; g.lineWidth = N * 0.045; g.beginPath(); g.arc(cx, cx, N * 0.487, 0, 7); g.stroke();
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; return map;
}

export function createHead(S, rnd, head, pivot, coatMat, keep) {
  const E = S.eye, B = S.beak, owl = E.x !== undefined;
  const local = (v) => v.clone().sub(pivot);
  const add = (parent, geo, mat, cast = true) => { const m = new THREE.Mesh(keep(geo), mat); m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m; };
  const soft = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }));
  // ---- eyes
  const map = keep(irisTexture(S, rnd));
  const eyeMat = keep(new THREE.MeshPhysicalMaterial({ map, roughness: 0.10, clearcoat: 1, clearcoatRoughness: 0.02, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: E.glow }));
  const eg = keep(new THREE.SphereGeometry(1, 32, 22, 0, Math.PI * 2, 0, Math.PI * 0.55)); eg.rotateX(Math.PI / 2);
  { const p = eg.attributes.position, uv = eg.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) * 0.5, 0.5 + p.getY(i) * 0.5); }
  const lidMat = keep(new THREE.MeshStandardMaterial({ color: owl ? 0x6d5a48 : 0xbfc6cc, roughness: 0.4, transparent: !owl, opacity: owl ? 1 : 0.85 }));
  const upper = keep(new THREE.SphereGeometry(1, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2));
  const eyes = [], lids = [], rims = [], brow = coatBuilder(false);
  eyeCentres(S).forEach((c, i) => {
    const s = i ? -1 : 1, e = new THREE.Group(); e.position.copy(local(c)); e.rotation.y = E.yaw * s; head.add(e); eyes.push(e);
    const ball = new THREE.Mesh(eg, eyeMat); ball.scale.set(E.r, E.r, E.r * 0.72); e.add(ball);
    const lid = new THREE.Mesh(owl ? upper : eg, lidMat); lids.push(lid);
    if (owl) { const hood = new THREE.Group(); hood.scale.set(E.r * 1.05, E.r * 1.05, E.r * 0.80); e.add(hood); hood.add(lid); } // the lid turns in unit space, so it slides over the flattened eye
    else { lid.scale.set(E.r * 1.04, E.r * 1.04, E.r * 0.78); lid.visible = false; e.add(lid); }
    e.updateMatrix();
    const col = E.ring, ring = new THREE.TorusGeometry(E.r * 1.02, E.r * (owl ? 0.15 : 0.09), 8, 32); ring.translate(0, 0, E.r * 0.10);
    const cs = new Float32Array(ring.attributes.position.count * 3); for (let k = 0; k < cs.length; k += 3) { cs[k] = col.r; cs[k + 1] = col.g; cs[k + 2] = col.b; }
    ring.setAttribute('color', new THREE.BufferAttribute(cs, 3)); ring.applyMatrix4(e.matrix); rims.push(ring);
    if (!owl) { // heavy brow shelf from the cere back past the eye, feathered like the head. eye local: forward is -s on X
      const r = E.r, paint = { c: new THREE.Color(), fx: new THREE.Vector4() }; S.paint(c.x, c.y + r * 1.6, c.z, 0.8, 0.5, paint.c, paint.fx); paint.fx.set(0, 0.1, 0.2, 0);
      // [z along the head from the eye, height above it, proud of the skull, radius], all in eye radii
      const pts = [[1.35, 0.55, -0.30, 0.08], [0.8, 0.86, 0.32, 0.40], [0, 0.94, 0.52, 0.52], [-1.1, 0.84, 0.22, 0.42], [-2.3, 0.55, -0.40, 0.06]].map(([dz, dy, proud, rad]) => {
        const z = c.z + dz * r, y = c.y + dy * r; return [s * (surfaceX(S.profile, z, y) + E.brow * 0.5 + proud * r), y, z, rad * r];
      });
      const t = V(), n = V(), bn = V(), upv = V(0, 1, 0), fwd = V();
      const ridge = { at: (u, a, out) => {
        const q = clamp(u); t.set(path(pts, Math.min(1, q + 0.03), 0) - path(pts, Math.max(0, q - 0.03), 0), path(pts, Math.min(1, q + 0.03), 1) - path(pts, Math.max(0, q - 0.03), 1), path(pts, Math.min(1, q + 0.03), 2) - path(pts, Math.max(0, q - 0.03), 2)).normalize();
        n.crossVectors(upv, t).normalize(); bn.crossVectors(t, n); const rr = Math.max(0.0002, path(pts, q, 3));
        out.set(path(pts, q, 0), path(pts, q, 1), path(pts, q, 2)).addScaledVector(n, Math.cos(a) * rr).addScaledVector(bn, Math.sin(a) * rr * 0.7); return out.sub(pivot);
      }, flip: false, h: 0.01, k: 0.05 };
      ridge.at(0.5, 0, fwd); ridge.at(0.5, Math.PI, n); // orient normals away from the tube axis
      { const A = V(), B2 = V(), C2 = V(), D2 = V(), P0 = V(), mid = fwd.clone().add(n).multiplyScalar(0.5); ridge.at(0.5, 1.2, P0); ridge.at(0.51, 1.2, A); ridge.at(0.49, 1.2, B2); ridge.at(0.5, 1.25, C2); ridge.at(0.5, 1.15, D2); ridge.flip = C2.sub(D2).cross(A.sub(B2)).dot(P0.sub(mid)) < 0; }
      brow.shell(ridge, 0, 1, 16, 0, Math.PI * 2, 10, -0.0002, paint);
      for (let row = 0; row < 16; row++) for (let j = 0; j < 9; j++) {
        const u = (row + rnd() * 0.5) / 18, a = ((j + (row % 2) * 0.5) / 9) * Math.PI * 2; const g = 0.9 + rnd() * 0.15; const col = paint.c.clone(); paint.c.multiplyScalar(g);
        brow.feather(ridge, u, a, 0.2 + rnd() * 0.08, (rnd() - 0.5) * 0.2, 0, 0.95, 0.0001, 0.0007, 0.0003, paint, 2); paint.c.copy(col);
      }
    }
  });
  add(head, mergeGeometries(rims), soft, false); rims.forEach((g) => g.dispose());
  if (!owl) add(head, brow.build(), coatMat);
  // ---- beak
  const beak = new THREE.Group(); beak.position.copy(local(V(...B.pos))); beak.rotation.x = B.down; head.add(beak);
  const bm = keep(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.36, clearcoat: 0.45, clearcoatRoughness: 0.28, side: THREE.DoubleSide }));
  const widthAt = (u) => path(B.wid.map((w) => [w]), u, 0) * B.W;
  const section = (out, v, zt, yt, zc, yc, w, flatBottom) => {
    const a = v * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), zm = (zt + zc) / 2, ym = (yt + yc) / 2;
    const k = ca >= 0 ? Math.pow(ca, 0.9) : Math.pow(-ca, flatBottom), z = ca >= 0 ? zt : zc, y = ca >= 0 ? yt : yc;
    out.set(Math.sign(sa) * Math.pow(Math.abs(sa), 0.78) * w * (1 - 0.22 * Math.max(0, ca)), ym + (y - ym) * k, zm + (z - zm) * k);
  };
  const dark = new THREE.Color('#1a1206'), upperParts = [];
  upperParts.push(loft(30, 24, (u, v, p, c) => {
    const cere = u < B.cere; section(p, v, path(B.top, u, 0) * B.L, path(B.top, u, 1) * B.D, path(B.cut, u, 0) * B.L, path(B.cut, u, 1) * B.D, Math.max(0.0002, widthAt(u)) * (cere ? 1.05 : 1), 0.5);
    if (cere) c.copy(B.base); else c.copy(B.mid).lerp(B.tip, smooth(B.cere + 0.08, 0.88, u));
    const ca = Math.cos(v * Math.PI * 2); c.multiplyScalar(0.88 + 0.12 * ca); if (ca < -0.62) c.lerp(dark, 0.35); if (Math.abs(u - B.cere) < 0.022 && ca > -0.3) c.multiplyScalar(0.72);
  }));
  if (B.nostril) for (const s of [1, -1]) {
    const n = loft(8, 10, (u, v, p, c) => { const a = u * Math.PI, b = v * Math.PI * 2; p.set(Math.sin(a) * Math.cos(b) * B.W * 0.035, Math.cos(a) * B.D * 0.085, Math.sin(a) * Math.sin(b) * B.L * 0.052); c.copy(dark); });
    n.rotateX(0.75); n.translate(s * widthAt(0.2) * 0.90, B.D * 0.22, B.L * 0.19); upperParts.push(n);
  }
  add(beak, mergeGeometries(upperParts), bm); upperParts.forEach((g) => g.dispose());
  const jaw = new THREE.Group(); beak.add(jaw);
  const cutY = (z) => { let u = 0; while (u < 1 && path(B.cut, u, 0) * B.L < z) u += 0.02; return path(B.cut, u, 1) * B.D; };
  add(jaw, loft(20, 18, (u, v, p, c) => {
    const z = path(B.low, u, 0) * B.L, yl = path(B.low, u, 1) * B.D, w = Math.max(0.0002, B.W * 0.43 * Math.pow(1 - u, 0.55));
    section(p, v, z, cutY(z) + B.D * 0.05, z, yl, w, 0.85); c.copy(B.base).lerp(B.mid, 0.5).lerp(B.tip, smooth(0.45, 1, u) * 0.7).multiplyScalar(0.84);
  }), bm);
  if (owl) createFace(S, rnd, head, pivot, coatMat, add);
  return { eyes, lids, jaw, owl };
}

function createFace(S, rnd, head, pivot, coatMat, add) {
  const E = S.eye, coat = coatBuilder(false), paint = { c: new THREE.Color(), fx: new THREE.Vector4() };
  const ex = E.x, ey = E.y, front = S.profile[0][0];
  const zAt = (x, y) => front + 0.0050 - 3.4 * x * x - 4.0 * (y - ey + 0.006) ** 2 + 0.0035 * Math.exp(-(x * x) / 0.00005);
  const disc = { at: (x, y, out) => out.set(x - pivot.x, y - pivot.y, zAt(x, y) - pivot.z), flip: true, h: 0.001, k: 0.001 };
  const set = (hex, fx = 0, w = 0, e = 0.25) => { paint.c.set(hex); paint.fx.set(fx, w, e, 0); return paint; };
  const tone = (a, b, t) => { paint.c.set(a).lerp(new THREE.Color(b), clamp(t)); paint.fx.set(0, 0.3, 0.2, 0); return paint; };
  const R = (th, s) => 0.0415 + 0.004 * Math.max(0, Math.cos(th) * s) - 0.004 * Math.max(0, -Math.sin(th)); // disc radius
  for (const s of [1, -1]) {
    const polar = { at: (r, th, out) => { const x = s * Math.max(0.0001, s * (s * ex + Math.cos(th) * r)), y = ey - 0.003 + Math.sin(th) * r * 1.02; return out.set(x - pivot.x, y - pivot.y, zAt(x, y) - 0.0015 - pivot.z); }, flip: false, h: 0.001, k: 0.02 };
    tone('#8a5a36', '#8a5a36', 0); coat.shell(polar, E.r * 0.9, 0.040, 6, 0, Math.PI * 2, 36, 0, paint);
    for (let ring = 6; ring >= 0; ring--) {
      const cnt = 34 + ring * 7;
      for (let j = 0; j < cnt; j++) {
        const th = ((j + rnd() * 0.6) / cnt) * Math.PI * 2 + ring * 0.13, c = Math.cos(th), sn = Math.sin(th), l = 0.009 + ring * 0.0008 + rnd() * 0.004;
        const r = lerp(E.r * 1.04, R(th, s) - l * 0.75, ring / 6) + (rnd() - 0.5) * 0.002, x = s * ex + c * r, y = ey - 0.003 + sn * r * 1.02;
        if (s * (x + c * l) < 0.001 || s * x < 0.001) continue;
        if (ring < 2) tone('#cdb694', '#efe4cf', rnd() - Math.min(0, sn) * 0.6); else if (sn < -0.55) tone('#b7895c', '#e2cba6', rnd()); else tone('#9a5f36', '#c98d55', rnd() * 0.9);
        if (ring === 6) paint.c.multiplyScalar(0.62);
        coat.feather(disc, x, y, c * l, sn * l * 1.02, -sn * l * 0.28, c * l * 0.28, 0.0016 - ring * 0.00018, 0.0026 - ring * 0.00018, 0.0004, paint, 2);
      }
    }
    for (let j = 0; j < 52; j++) { // black rim, strongest down the side of the face
      const th = (s > 0 ? -1.55 : Math.PI - 1.45) + (j / 52) * 3.0, c = Math.cos(th), sn = Math.sin(th), r = R(th, s) - 0.0045 + (rnd() - 0.5) * 0.0016, x = s * ex + c * r, y = ey - 0.003 + sn * r * 1.02, l = 0.0085 + rnd() * 0.004;
      set(rnd() > 0.85 ? '#3a2416' : '#0f0a07', 0, 0, 0.05); coat.feather(disc, x, y, c * l * 0.8, sn * l * 0.8, -sn * 0.0052, c * 0.0052, 0.0022, 0.0038, 0.0004, paint, 2);
    }
    for (let j = 0; j < 46; j++) { // white brows that meet over the bill in a V
      const t = (j + rnd()) / 46, x = s * lerp(0.0035, 0.040, t), y = ey - 0.001 + lerp(0.002, 0.030, Math.pow(t, 0.85)) + (rnd() - 0.5) * 0.005 + (t < 0.25 ? 0 : 0.003), l = 0.010 + 0.009 * Math.sin(t * 3) + rnd() * 0.004;
      set(rnd() > 0.82 ? '#b9a58a' : '#f7f2e8', 0, 0.12, 0.2); coat.feather(disc, x, y, s * l * 0.62, l * 0.74, l * 0.13, -s * l * 0.10, 0.0026, 0.0048, 0.0004, paint, 2);
    }
  }
  for (let j = 0; j < 70; j++) { // grey brown forehead between the eyes
    const t = rnd(), x = (rnd() - 0.5) * (0.008 + t * 0.026), y = ey - 0.002 + t * 0.040, l = 0.009 + rnd() * 0.007;
    tone('#4f4034', '#b09b80', rnd() * 0.8); coat.feather(disc, x, y, x * 0.35, l, l * 0.34, 0, 0.0018, 0.0034, 0.0005, paint, 2);
  }
  const by = S.beak.pos[1];
  for (let j = 0; j < 90; j++) { // stiff bristles that bury most of the bill
    const s = j % 2 ? 1 : -1, t = rnd(), x = s * (0.0035 + t * 0.012), y = by + 0.006 - rnd() * 0.012, l = 0.012 + rnd() * 0.015, a = -Math.PI / 2 + s * (0.15 + t * 0.9 + (rnd() - 0.5) * 0.4);
    tone('#e9e1d1', '#a8977e', rnd()); coat.feather(disc, x, y, Math.cos(a) * l, Math.sin(a) * l, 0.0022, 0, 0.0022, 0.0075 + rnd() * 0.004 - t * 0.006, 0.0003, paint, 2);
  }
  for (const s of [1, -1]) { // ear tufts
    const o = V(s * 0.040, S.head.c[1] + 0.043, S.head.c[2] + 0.010), up = V(s * 0.46, 1, -0.16).normalize(), across = V(1, -s * 0.46, 0).normalize();
    const tuft = { at: (h, a, out) => out.copy(o).sub(pivot).addScaledVector(up, h).addScaledVector(across, a).addScaledVector(V(0, 0, 1), -h * h * 3), flip: false, h: 0.001, k: 0.001 };
    for (let j = 0; j < 22; j++) {
      const t = j / 21, a = (t - 0.5) * 0.024 * -s + (rnd() - 0.5) * 0.004, l = 0.028 + 0.026 * Math.sin(clamp(t * 0.85 + 0.1) * Math.PI) + rnd() * 0.008;
      if (j % 4 === 1) set('#b5763f', 0.3, 0.4, 0.3); else if (j % 7 === 3) set('#d8c3a0', 0.3, 0.4, 0.3); else set('#1b130e', 0, 0.2, 0.3);
      coat.feather(tuft, -0.004 + rnd() * 0.01, a, l, (t - 0.5) * -s * 0.008, 0, 0.0090, (rnd() - 0.5) * 0.004, (rnd() - 0.5) * 0.006, 0.001, paint);
    }
  }
  add(head, coat.build(), coatMat);
}
