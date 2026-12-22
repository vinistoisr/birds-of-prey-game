// Legs: feathered trousers, scaled (or feathered) tarsus, four toes of three joints and hooked talons.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { coatBuilder } from './feathers.js';
import { clamp, lerp } from '../lib/noise.js';

const RATIO = 2.45; // toe segment length in radii, as modelled

export function createLegs(S, q, body, coatMat, rnd, keep) {
  const L = S.leg, legColor = S.legColor, owned = (o) => keep(o);
  const scales = (() => { const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128; const g = cv.getContext('2d'); g.fillStyle = '#888'; g.fillRect(0, 0, 64, 128); for (let y = 0; y < 128; y += 8) for (let x = 0; x < 64; x += 16) { g.fillStyle = '#e4e4e4'; g.beginPath(); g.ellipse(x + (y % 16 ? 8 : 0), y + 4, 7, 3.4, 0, 0, 7); g.fill(); } const t = owned(new THREE.CanvasTexture(cv)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 1.5); return t; })();
  const skinMat = owned(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.48, bumpMap: scales, bumpScale: 1.6 }));
  const footMat = owned(new THREE.MeshStandardMaterial({ color: L.skin, roughness: 0.48, bumpMap: scales, bumpScale: 1.6 }));
  const clawMat = owned(new THREE.MeshPhysicalMaterial({ color: 0x0c0b0d, roughness: 0.22, clearcoat: 0.8 }));
  const paint = { c: new THREE.Color(), fx: new THREE.Vector4() };

  /** feathered sleeve in the joint's own space, running down -Y */
  const sleeve = (length, radius, n, flen, fwid, col, depth = 1.15, shift = 0) => {
    const coat = coatBuilder(false);
    const surf = { at: (s, a, out) => { const r = radius(clamp(s / length)); return out.set(Math.sin(a) * r, -s + 0.012, Math.cos(a) * r * depth + shift); }, flip: true, h: 0.002, k: 0.05 };
    paint.c.copy(col).multiplyScalar(0.85); paint.fx.set(S.eye.x !== undefined ? 0.4 : 0, 0.12, 0, 0); coat.shell(surf, 0, length, 12, 0, Math.PI * 2, 18, 0, paint);
    const rows = Math.ceil(length / (flen * 0.3));
    for (let i = 0; i < rows; i++) for (let j = 0; j < n; j++) {
      const s = (i / rows) * (length - flen * 0.45), a = ((j + (i % 2) * 0.5 + (rnd() - 0.5) * 0.4) / n) * Math.PI * 2, r = Math.max(0.004, radius(clamp(s / length)));
      paint.c.copy(col).multiplyScalar(0.75 + rnd() * 0.55); paint.fx.set(S.eye.x !== undefined ? 0.4 : 0, 0.12, 0.35, 0);
      coat.feather(surf, s, a, flen * (0.75 + rnd() * 0.65), 0, 0, (fwid * (0.9 + rnd() * 0.3)) / r, 0.0004, flen * 0.11 * (0.4 + rnd()), 0.0008, paint);
    }
    const m = new THREE.Mesh(owned(coat.build()), coatMat); m.castShadow = m.receiveShadow = true; return m;
  };

  // ---- shared foot parts
  const r0 = L.tr * 0.85, soleH = r0 * 1.25, radii = [r0, L.tr * 0.75, L.tr * 0.65];
  const segGeo = (() => { const c = new THREE.CapsuleGeometry(1, RATIO, 4, 12); c.rotateX(Math.PI / 2); c.translate(0, 0, RATIO / 2); const pad = new THREE.SphereGeometry(0.92, 12, 8); pad.translate(0, -0.33, RATIO * 0.6); let g = mergeGeometries([c, pad]); c.dispose(); pad.dispose();
    if (L.feathered) { // down over the top and sides, the soles stay bare
      const coat = coatBuilder(false), surf = { at: (s, a, out) => out.set(Math.sin(a) * 1.02, Math.cos(a) * 1.02, s), flip: true, h: 0.05, k: 0.05 };
      paint.c.setRGB(1, 1, 1); paint.fx.set(0, 0, 0.15, 0);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 9; j++) coat.feather(surf, i * RATIO * 0.24, -2.0 + (j + (i % 2) * 0.5) / 8.5 * 4.0, 1.35 + rnd() * 0.7, (rnd() - 0.5) * 0.4, 0, 0.62, 0.05, 0.25 + rnd() * 0.4, 0.06, paint, 2);
      const fur = coat.build(); const base = g; base.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(base.attributes.position.count * 3).fill(0.9), 3));
      base.setAttribute('aFx', new THREE.Float32BufferAttribute(new Float32Array(base.attributes.position.count * 4), 4)); base.setAttribute('aRest', base.attributes.position.clone());
      const uv = base.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.3, 0.3);
      g = mergeGeometries([base, fur]); base.dispose(); fur.dispose();
    }
    return owned(g); })();
  const clawGeo = owned((() => {
    const g = new THREE.CylinderGeometry(1, 1, 1, 8, 12, true); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const t = clamp(0.5 - p.getY(i)), x = p.getX(i), z = p.getZ(i), a = t * 1.75, rad = 0.19 * Math.pow(1 - t, 0.8);
      const cy = -(1 - Math.cos(a)) * 0.5, cz = Math.sin(a) * 0.75; // hooked centre line
      p.setXYZ(i, x * rad * 0.72, cy + z * rad * Math.cos(a * 0.7), cz + z * rad * Math.sin(a * 0.7));
    }
    g.computeVertexNormals(); return g;
  })());
  const claws = [1.06, 1, 1, 1.22].map((ck) => L.claw * ck);
  const clawPerch = claws.map((cs) => Math.asin(clamp((radii[2] * 1.25) / (cs * 0.946))) - 0.675);

  const M = new THREE.Matrix4(), T = new THREE.Matrix4(), out = new THREE.Matrix4(), v = new THREE.Vector3();
  const legs = [1, -1].map((s) => {
    const hip = new THREE.Group(); hip.position.set(L.hip[0] * s, L.hip[1], L.hip[2]); body.add(hip);
    const col = legColor;
    hip.add(sleeve(L.thigh + 0.024, (u) => L.thighR * (u < 0.25 ? lerp(0.75, 1.06, u / 0.25) : lerp(1.06, (L.feathered ? 1.35 : 1.12) * L.tr / L.thighR, Math.pow((u - 0.25) / 0.75, 0.85))), 13, S.coat.at(-2)[1] * 0.72, S.coat.at(-2)[2] * 0.5, col, 1.25));
    const ank = new THREE.Group(); ank.position.y = -L.thigh; hip.add(ank);
    { const shaft = new THREE.CylinderGeometry(L.tr * 0.98, L.tr * 0.86, L.tarsus, 14, 6); shaft.translate(0, -L.tarsus / 2, 0); const knee = new THREE.SphereGeometry(L.tr * 1.05, 14, 10), ball = new THREE.SphereGeometry(L.tr, 14, 10); ball.scale(1.08, 0.9, 1.15); ball.translate(0, -L.tarsus, 0);
      const g = mergeGeometries([shaft, knee, ball]); shaft.dispose(); knee.dispose(); ball.dispose(); const m = new THREE.Mesh(owned(g), footMat); m.castShadow = m.receiveShadow = true; ank.add(m); }
    if (L.feathered) ank.add(sleeve(L.tarsus + 0.010, (u) => L.tr * lerp(1.5, 1.2, u), 10, 0.022, 0.0075, col, 1));
    else ank.add(sleeve(L.tarsus * 0.42, (u) => L.tr * lerp(1.45, 1.0, u), 10, L.tarsus * 0.24, L.tr * 0.7, col, 1));
    const foot = new THREE.Group(); foot.position.y = -L.tarsus; ank.add(foot);
    const toeMesh = new THREE.InstancedMesh(segGeo, L.feathered ? coatMat : skinMat, 12), clawMesh = new THREE.InstancedMesh(clawGeo, clawMat, 4); toeMesh.name = 'toe'; clawMesh.name = 'claw';
    for (const m of [toeMesh, clawMesh]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); foot.add(m); owned(m); }
    for (let i = 0; i < 12; i++) toeMesh.setColorAt(i, L.feathered ? legColor.clone().multiplyScalar(i % 3 < 2 ? 0.85 : 0.68) : L.skin);
    return { s, hip, ank, foot, toeMesh, clawMesh, key: [1e9, 0, 0] };
  });
  // inner, front, outer toe, then the hallux: yaw (negative is outward), length factor
  const TOES = [[0.52, 0.86], [0.0, 1.0], [-0.52, 0.94], [Math.PI, 0.72]]; const CK = [1, 0, 2, 3];

  /** curl: joint flex (positive closes), spread: toe fan, perch: 0..1 */
  function poseFoot(l, curl, spread, perch) {
    if (Math.abs(curl - l.key[0]) + Math.abs(spread - l.key[1]) + Math.abs(perch - l.key[2]) < 1e-4) return; l.key[0] = curl; l.key[1] = spread; l.key[2] = perch;
    for (let t = 0; t < 4; t++) {
      const yaw0 = TOES[t][0], k = TOES[t][1];
      const yaw = S.eye.x !== undefined && t === 2 ? lerp(yaw0, -2.3, perch) : t === 3 ? yaw0 : yaw0 * spread; // owls swing the outer toe back to perch
      const sl = (L.toe * k) / 3; M.makeRotationY(-yaw * l.s);
      for (let i = 0; i < 3; i++) {
        M.multiply(T.makeRotationX(curl * (i ? 0.8 : 0.3) - (1 - perch) * (i ? 0 : 0.08)));
        const r = radii[i]; out.copy(M).multiply(T.makeTranslation(0, -(soleH - r * 1.25), 0)).multiply(T.makeScale(r, r, sl / RATIO)); l.toeMesh.setMatrixAt(t * 3 + i, out);
        if (i === 2) M.multiply(T.makeTranslation(0, -(soleH - r * 1.25), 0));
        M.multiply(T.makeTranslation(0, 0, sl));
      }
      const c = CK[t]; const cs = claws[c === 3 ? 3 : c]; out.copy(M).multiply(T.makeRotationX(lerp(0.15 + Math.max(0, curl) * 0.35, clawPerch[c === 3 ? 3 : c], perch))).multiply(T.makeScale(cs, cs, cs)); l.clawMesh.setMatrixAt(t, out);
    }
    l.toeMesh.instanceMatrix.needsUpdate = l.clawMesh.instanceMatrix.needsUpdate = true;
  }
  return { legs, poseFoot, soleH };
}
