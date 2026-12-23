// Shared build and skeleton work for the two furred animals: body from an implicit surface, ears and toes as tubes, IK legs.
import * as THREE from 'three';
import { mulberry, fbm, clamp, lerp, smooth, damp } from '../lib/noise.js';
import { V, C, Builder, field, gradient, onSurface, surfaceNets, weights, makeBones, furMaterial, skinDetail, acquire, skinned } from './rig.js';

const SHELLS = { ultra: 18, high: 14, medium: 10, low: 5, mini: 4 };

/** a tapered capsule or ellipsoid primitive; bone is a bone index */
export const cap = (a, b, ra, rb, bone, k) => ({ a: V(...a), b: V(...b), ra, rb, bone, k });
export const ell = (c, r, bone, k) => ({ c: V(...c), r: V(...r), bone, k });

/**
 * spec: { seed, length, cell, soft, strand, bonesList:[[name,parent,[x,y,z]]], prims(b) , paint(p,n,ctx)->{color,fur}, details(ctx), eye, fur }
 */
export function buildMammal(spec, q) {
  const names = spec.bones.map((b) => b[0]), bi = (n) => names.indexOf(n);
  const prims = spec.prims(bi), f = field(prims), rnd = mulberry(spec.seed);
  const min = V(1e9, 1e9, 1e9), max = V(-1e9, -1e9, -1e9);
  for (const p of prims) { const pts = p.c ? [[p.c, p.r.x, p.r.y, p.r.z]] : [[p.a, p.ra, p.ra, p.ra], [p.b, p.rb, p.rb, p.rb]]; for (const [c, x, y, z] of pts) { min.min(V(c.x - x, c.y - y, c.z - z)); max.max(V(c.x + x, c.y + y, c.z + z)); } }
  min.addScalar(-spec.cell * 3); max.addScalar(spec.cell * 3);
  const body = new Builder(), hard = new Builder(), hair = new Builder(), coat = new Builder();
  const n = V(), comb = V(), tmp = V();
  // the skin is meshed finely; the fur shells sit on a coarser copy because they repeat it many times
  const mesh = (into, cell) => { const net = surfaceNets(f, min, max, cell); for (const p of net.verts) {
    for (let i = 0; i < 2; i++) { gradient(f, p, n); p.addScaledVector(n, -f(p.x, p.y, p.z)); }
    gradient(f, p, n);
    const { color, fur } = spec.paint(p, n);
    comb.set(0, -0.35, -1).addScaledVector(n, -tmp.set(0, -0.35, -1).dot(n)).normalize().multiplyScalar(spec.comb ?? 0.75);
    into.vert(p, n, color, weights(prims, p, spec.soft), fur, comb);
  }
  for (let i = 0; i < net.tris.length; i += 3) into.tri(net.tris[i], net.tris[i + 1], net.tris[i + 2]); };
  mesh(body, spec.cell); mesh(coat, spec.cell * (spec.coatCell ?? 1.55));
  spec.details({ body, hard, hair, f, bi, rnd, prims });
  spec.details({ body: coat, hard: new Builder(), hair: new Builder(), f, bi, rnd: mulberry(spec.seed), prims });
  coat.furred();

  // fit to the requested length and stand on the ground
  let zmin = 1e9, zmax = -1e9, ymin = 1e9;
  for (let i = 0; i < body.pos.length; i += 3) { const fl = body.fur[i / 3] * 0.6; zmin = Math.min(zmin, body.pos[i + 2] - fl); zmax = Math.max(zmax, body.pos[i + 2] + fl * 0.3); ymin = Math.min(ymin, body.pos[i + 1]); }
  const s = spec.length / (zmax - zmin), off = V(0, -ymin * s, -(spec.originZ ?? (zmax + zmin) / 2) * s); // originZ: bind z that sits on the group origin
  for (const b of [body, hard, hair, coat]) b.scale(s, off);
  const bones = spec.bones.map(([name, parent, p]) => [name, parent, V(...p).multiplyScalar(s).add(off)]);

  const a2c = (q.msaa ?? 4) > 0, shells = SHELLS[q.tier] || 14;
  const skinMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: spec.skinRough ?? 0.85 });
  skinDetail(skinMat, { grain: spec.grain ?? 0.3, cell: (spec.grainCell ?? 0.0011) * s });
  const hardMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.1, metalness: 0 });
  const hairMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide, emissive: spec.hairGlow ?? 0x000000 });
  const fur = furMaterial({ strand: spec.strand * s, a2c, ...spec.fur });
  const res = { bones, s, off, geo: { body: body.geometry(), shell: coat.geometry(true, shells), hard: hard.geometry(), hair: hair.geometry() }, mat: { skin: skinMat, hard: hardMat, hair: hairMat, fur } };
  // same buffers, half the layers, for middle distance
  const half = new THREE.BufferGeometry(); for (const k in res.geo.shell.attributes) half.setAttribute(k, res.geo.shell.attributes[k]);
  half.setIndex(res.geo.shell.index); half.setDrawRange(0, (res.geo.shell.index.count / shells) * Math.ceil(shells / 2)); res.geo.half = half;
  res.owned = [...Object.values(res.geo), ...Object.values(res.mat)];
  return res;
}

export function mammalInstance(key, spec, q) {
  const handle = acquire(`${key}-${q.tier}-${q.msaa}`, () => buildMammal(spec, q)), r = handle.res;
  const group = new THREE.Group(), rig = makeBones(r.bones);
  group.add(rig.root); group.updateMatrixWorld(true);
  const skel = new THREE.Skeleton(rig.bones), R = spec.radius ?? spec.length * 1.1;
  skinned(r.geo.body, r.mat.skin, skel, rig.root, group, R);
  const shell = skinned(r.geo.shell, r.mat.fur, skel, rig.root, group, R, { solid: false });
  skinned(r.geo.hard, r.mat.hard, skel, rig.root, group, R);
  const hair = skinned(r.geo.hair, r.mat.hair, skel, rig.root, group, R, { solid: false });
  let dead = false;
  return {
    group, rig, s: r.s,
    lod(d) { shell.visible = d <= 25; shell.geometry = d > 7 ? r.geo.half : r.geo.shell; hair.visible = d <= 14; },
    dispose() { if (dead) return; dead = true; skel.dispose(); handle.release(); group.removeFromParent(); },
  };
}

// ---- legs -------------------------------------------------------------------
const _a = V(), _b = V(), _t = V();
const ang = (y, z) => Math.atan2(z, y);
/**
 * Planar two-bone IK plus a foot segment. chain = [upper, lower, foot] bones, tipBind = bind position of the toe.
 * Targets are given in animal space; `bend` keeps the middle joint folding the same way as in the bind pose.
 */
export function makeLeg(rig, names, tip, s, off) {
  const [u, l, ft] = names.map((n) => rig.by[n]); const tipW = V(...tip).multiplyScalar(s).add(off);
  const a = V().subVectors(l.userData.bind, u.userData.bind), b = V().subVectors(ft.userData.bind, l.userData.bind), c = V().subVectors(tipW, ft.userData.bind);
  const la = Math.hypot(a.y, a.z), lb = Math.hypot(b.y, b.z), phiA = ang(a.y, a.z), phiB = ang(b.y, b.z), phiC = ang(c.y, c.z);
  const cross = Math.sin(phiB - phiA);
  return {
    home: tipW.clone(), footLen: Math.hypot(c.y, c.z), footAng: phiC, upper: u, lower: l, foot: ft,
    /** tx,ty,tz toe target in animal space, footPitch = change of the foot angle from bind (animal space), splay = outward roll */
    solve(tx, ty, tz, footPitch = 0, splay = 0) {
      const foot = phiC + footPitch, lc = this.footLen;
      _t.set(tx, ty - Math.cos(foot) * lc, tz - Math.sin(foot) * lc); // ankle target, animal space
      const parent = u.parent; parent.updateWorldMatrix(true, false);
      const root = rig.root.parent; _a.copy(_t).applyMatrix4(root.matrixWorld); parent.worldToLocal(_a).sub(u.position);
      // parent pitch relative to the animal, needed to keep the foot angle in animal space
      const e = parent.matrixWorld.elements, g = root.matrixWorld.elements;
      _b.set(g[4], g[5], g[6]).normalize(); const pitch = Math.atan2(e[4] * g[8] + e[5] * g[9] + e[6] * g[10], e[4] * g[4] + e[5] * g[5] + e[6] * g[6]);
      const d = clamp(Math.hypot(_a.y, _a.z), Math.abs(la - lb) * 1.05 + 1e-4, (la + lb) * 0.995), base = ang(_a.y, _a.z);
      const k = Math.acos(clamp((la * la + d * d - lb * lb) / (2 * la * d), -1, 1));
      const upA = base - Math.sign(cross) * k;
      const ky = Math.cos(upA) * la, kz = Math.sin(upA) * la; const lowA = ang(Math.cos(base) * d - ky, Math.sin(base) * d - kz);
      u.rotation.set(upA - phiA, 0, splay);
      l.rotation.set(lowA - phiB - (upA - phiA), 0, 0);
      ft.rotation.set(footPitch - pitch - (lowA - phiB), 0, 0);
    },
  };
}

/**
 * One foot of a gait. t = cycle phase minus this foot's touchdown, duty = share of the cycle on the ground, half = half the stance travel.
 * On the ground the foot moves back at exactly speed = 2 * half * freq / duty, so it does not slide. Writes {z, v (swing 0..1, or -1), u}.
 */
export function footStep(out, t, duty, half) {
  t = ((t % 1) + 1) % 1;
  if (t < duty) { out.u = t / duty; out.v = -1; out.z = half * (1 - 2 * out.u); return out; }
  const v = (t - duty) / (1 - duty); out.u = 0; out.v = v; out.z = half * (2 * smooth(0, 1, v) - 1); return out;
}
/** hold a point of the trunk (the talon grip) still in animal space while the body struggles; G = point, set by calling ref() in the mean pose */
export function makePin(group, root, bone, G) {
  const local = V(), now = V(), target = V(...G);
  return {
    ref() { group.updateMatrixWorld(true); bone.worldToLocal(local.copy(target).applyMatrix4(group.matrixWorld)); },
    hold(k) { group.updateMatrixWorld(true); group.worldToLocal(bone.localToWorld(now.copy(local))); root.position.addScaledVector(now.sub(target), -k); },
  };
}

/** damped blend weights toward the current state */
export function makeBlend(keys, rate = 9) {
  const w = Object.fromEntries(keys.map((k) => [k, 0])); let first = true;
  return { w, step(dt, target) { for (const k of keys) w[k] = first ? (target[k] || 0) : damp(w[k], target[k] || 0, rate, dt); first = false; return w; } };
}
/** cyclic Catmull-Rom over equally spaced keys */
export function cyc(keys, t) {
  const n = keys.length, f = ((t % 1) + 1) % 1 * n, i = Math.floor(f), u = f - i;
  const a = keys[(i + n - 1) % n], b = keys[i % n], c = keys[(i + 1) % n], d = keys[(i + 2) % n];
  return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u);
}
export { V, C, onSurface, gradient, mulberry, fbm, clamp, lerp, smooth, damp };
