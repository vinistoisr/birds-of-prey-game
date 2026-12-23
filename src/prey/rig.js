// Shared tools for the prey models: implicit-surface meshing, skin weights, merged part builder, shell fur and the per-kind cache.
import * as THREE from 'three';
import { clamp } from '../lib/noise.js';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const C = (hex) => new THREE.Color(hex);

// ---- merged geometry builder ------------------------------------------------
export class Builder {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.uv = []; this.si = []; this.sw = []; this.fur = []; this.comb = []; this.idx = []; }
  get count() { return this.pos.length / 3; }
  vert(p, n, c, bones, fur = 0, comb = null, u = 0, v = 0) {
    this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.col.push(c.r, c.g, c.b); this.uv.push(u, v); this.fur.push(fur);
    this.comb.push(comb ? comb.x : 0, comb ? comb.y : 0, comb ? comb.z : 0);
    const b = typeof bones === 'number' ? [[bones, 1]] : bones; let sum = 0; for (let i = 0; i < Math.min(4, b.length); i++) sum += b[i][1];
    for (let i = 0; i < 4; i++) { this.si.push(b[i] ? b[i][0] : 0); this.sw.push(b[i] ? b[i][1] / sum : 0); }
    return this.count - 1;
  }
  tri(a, b, c) { this.idx.push(a, b, c); }
  /** rows x cols vertex grid, f(i,j) returns a vertex index */
  grid(rows, cols, f) {
    const ids = [], start = this.idx.length;
    for (let i = 0; i <= rows; i++) { ids[i] = []; for (let j = 0; j <= cols; j++) ids[i][j] = f(i, j); }
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      const a = ids[i][j], b = ids[i + 1][j], c = ids[i + 1][j + 1], d = ids[i][j + 1];
      this.tri(a, c, b); this.tri(a, d, c);
    }
    this.orient(start);
  }
  /** make the winding of the triangles added since `start` agree with their vertex normals */
  orient(start) {
    const P = this.pos, N = this.nor, I = this.idx; let sum = 0;
    for (let t = start; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      sum += (uy * vz - uz * vy) * (N[a] + N[b] + N[c]) + (uz * vx - ux * vz) * (N[a + 1] + N[b + 1] + N[c + 1]) + (ux * vy - uy * vx) * (N[a + 2] + N[b + 2] + N[c + 2]);
    }
    if (sum < 0) for (let t = start; t < I.length; t += 3) { const s = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = s; }
  }
  /** tapered tube along points; colorAt(t), furAt(t) */
  tube(points, radii, sides, bones, colorAt, furAt = () => 0, flat = 1) {
    const n = points.length - 1, t = V(), a = V(), b = V(), nn = V(), p = V();
    const frame = (i) => { t.subVectors(points[Math.min(n, i + 1)], points[Math.max(0, i - 1)]).normalize(); a.set(Math.abs(t.y) > 0.9 ? 1 : 0, Math.abs(t.y) > 0.9 ? 0 : 1, 0).cross(t).normalize(); b.crossVectors(t, a).normalize(); };
    this.grid(n + 2, sides, (i, j) => {
      const k = clamp(i - 1, 0, n), cap = i === 0 || i === n + 2; frame(k); const ang = (j / sides) * Math.PI * 2;
      nn.copy(a).multiplyScalar(Math.cos(ang)).addScaledVector(b, Math.sin(ang));
      p.copy(points[k]).addScaledVector(nn, cap ? 0 : radii[k]); if (flat !== 1) p.y = points[k].y + (p.y - points[k].y) * flat;
      if (i === 0) { p.addScaledVector(t, -radii[0] * 0.5); nn.copy(t).negate(); } else if (i === n + 2) { p.addScaledVector(t, radii[n] * 0.8); nn.copy(t); }
      const tt = k / n; return this.vert(p, nn, colorAt(tt), bones, furAt(tt), V().copy(t).multiplyScalar(furAt(tt) ? -0.9 : 0));
    });
  }
  /** ellipsoid / sphere with per-direction colour: color(dirLocal) */
  blob(center, radii, bones, color, quat = null, w = 16, h = 12) {
    const p = V(), n = V(), d = V();
    this.grid(h, w, (i, j) => {
      const ph = (i / h) * Math.PI, th = (j / w) * Math.PI * 2;
      d.set(Math.sin(ph) * Math.sin(th), Math.sin(ph) * Math.cos(th), Math.cos(ph));
      p.set(d.x * radii.x, d.y * radii.y, d.z * radii.z); n.set(d.x / radii.x, d.y / radii.y, d.z / radii.z).normalize();
      const c = typeof color === 'function' ? color(d) : color;
      if (quat) { p.applyQuaternion(quat); n.applyQuaternion(quat); }
      return this.vert(p.add(center), n, c, bones);
    });
  }
  scale(s, offset) {
    for (let i = 0; i < this.pos.length; i += 3) { this.pos[i] = this.pos[i] * s + offset.x; this.pos[i + 1] = this.pos[i + 1] * s + offset.y; this.pos[i + 2] = this.pos[i + 2] * s + offset.z; }
    for (let i = 0; i < this.fur.length; i++) this.fur[i] *= s;
  }
  /** drop triangles that carry no fur, for the shell copy */
  furred() { const I = [], f = this.fur; for (let i = 0; i < this.idx.length; i += 3) { const a = this.idx[i], b = this.idx[i + 1], c = this.idx[i + 2]; if (f[a] > 4e-4 || f[b] > 4e-4 || f[c] > 4e-4) I.push(a, b, c); } this.idx = I; return this; }
  geometry(withFur = false, shells = 0) {
    const g = new THREE.BufferGeometry(), n = this.count, copies = shells || 1;
    const rep = (arr, size, Type = Float32Array) => { const out = new Type(n * size * copies); for (let k = 0; k < copies; k++) out.set(arr, k * n * size); return new THREE.BufferAttribute(out, size); };
    g.setAttribute('position', rep(this.pos, 3)); g.setAttribute('normal', rep(this.nor, 3)); g.setAttribute('color', rep(this.col, 3)); g.setAttribute('uv', rep(this.uv, 2));
    g.setAttribute('skinIndex', rep(this.si, 4, Uint16Array)); g.setAttribute('skinWeight', rep(this.sw, 4));
    g.setAttribute('aThin', new THREE.BufferAttribute(rep(this.uv, 2).array.filter((_, i) => !(i & 1)), 1));
    if (withFur) { g.setAttribute('aFur', rep(this.fur, 1)); g.setAttribute('aComb', rep(this.comb, 3)); }
    if (shells) { const sh = new Float32Array(n * shells); for (let k = 0; k < shells; k++) sh.fill((k + 1) / shells, k * n, (k + 1) * n); g.setAttribute('aShell', new THREE.BufferAttribute(sh, 1)); }
    // odd numbered layers first (the outermost is among them), so the first half of the index is an evenly spaced half set
    const idx = new Uint32Array(this.idx.length * copies), order = [];
    for (let k = copies - 1; k >= 0; k -= 2) order.unshift(k); for (let k = copies - 2; k >= 0; k -= 2) order.push(k);
    order.forEach((k, at) => { for (let i = 0; i < this.idx.length; i++) idx[at * this.idx.length + i] = this.idx[i] + k * n; });
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    return g;
  }
}

// ---- implicit surface -------------------------------------------------------
// prims: {a, b, ra, rb, bone, k} tapered capsule, or {c, r, bone, k} ellipsoid
export function primDist(q, x, y, z) {
  if (q.c) {
    const px = x - q.c.x, py = y - q.c.y, pz = z - q.c.z, k0 = Math.hypot(px / q.r.x, py / q.r.y, pz / q.r.z), k1 = Math.hypot(px / (q.r.x * q.r.x), py / (q.r.y * q.r.y), pz / (q.r.z * q.r.z));
    return k1 ? (k0 * (k0 - 1)) / k1 : -Math.min(q.r.x, q.r.y, q.r.z);
  }
  const bx = q.b.x - q.a.x, by = q.b.y - q.a.y, bz = q.b.z - q.a.z, px = x - q.a.x, py = y - q.a.y, pz = z - q.a.z;
  const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz));
  return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (q.ra + (q.rb - q.ra) * t);
}
export const field = (prims) => (x, y, z) => {
  let d = 1e9;
  for (const q of prims) { const e = primDist(q, x, y, z), k = q.k; const h = Math.max(0, k - Math.abs(d - e)) / k; d = Math.min(d, e) - h * h * k * 0.25; }
  return d;
};
export function gradient(f, p, out, e = 4e-4) {
  return out.set(f(p.x + e, p.y, p.z) - f(p.x - e, p.y, p.z), f(p.x, p.y + e, p.z) - f(p.x, p.y - e, p.z), f(p.x, p.y, p.z + e) - f(p.x, p.y, p.z - e)).normalize();
}
/** march from an inside point along dir to the surface */
export function onSurface(f, from, dir, out = V()) {
  const d = V().copy(dir).normalize(); out.copy(from);
  for (let i = 0; i < 800 && f(out.x, out.y, out.z) < 0; i++) out.addScaledVector(d, 2e-4);
  return out;
}
/** surface nets */
export function surfaceNets(f, min, max, cell) {
  const nx = Math.ceil((max.x - min.x) / cell) + 1, ny = Math.ceil((max.y - min.y) / cell) + 1, nz = Math.ceil((max.z - min.z) / cell) + 1;
  const val = new Float32Array(nx * ny * nz), at = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) val[at(i, j, k)] = f(min.x + i * cell, min.y + j * cell, min.z + k * cell);
  const vid = new Int32Array(nx * ny * nz).fill(-1), verts = [], quads = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (let e = 0; e < 12; e++) {
      const ax = e >> 2, u = e & 1, w = (e >> 1) & 1;
      const a = ax === 0 ? [0, u, w] : ax === 1 ? [u, 0, w] : [u, w, 0], b = a.slice(); b[ax] = 1;
      const va = val[at(i + a[0], j + a[1], k + a[2])], vb = val[at(i + b[0], j + b[1], k + b[2])];
      if (va < 0 === vb < 0) continue;
      const t = va / (va - vb); sx += a[0] + (b[0] - a[0]) * t; sy += a[1] + (b[1] - a[1]) * t; sz += a[2] + (b[2] - a[2]) * t; n++;
    }
    if (!n) continue;
    vid[at(i, j, k)] = verts.length; verts.push(V(min.x + (i + sx / n) * cell, min.y + (j + sy / n) * cell, min.z + (k + sz / n) * cell));
  }
  const d = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) for (let ax = 0; ax < 3; ax++) {
    const a = val[at(i, j, k)] < 0, b = val[at(i + d[ax][0], j + d[ax][1], k + d[ax][2])] < 0; if (a === b) continue;
    const u = d[(ax + 1) % 3], w = d[(ax + 2) % 3];
    const q = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([s, t]) => vid[at(i - u[0] * (1 - s) - w[0] * (1 - t), j - u[1] * (1 - s) - w[1] * (1 - t), k - u[2] * (1 - s) - w[2] * (1 - t))]);
    if (a) quads.push(q[0], q[1], q[2], q[0], q[2], q[3]); else quads.push(q[0], q[2], q[1], q[0], q[3], q[2]);
  }
  return { verts, tris: quads };
}
/** skin weights from distance to each bone's primitives */
export function weights(prims, p, soft) {
  const best = new Map(); let lo = 1e9;
  for (const q of prims) { if (q.bone == null) continue; const d = primDist(q, p.x, p.y, p.z); if (!best.has(q.bone) || d < best.get(q.bone)) best.set(q.bone, d); if (d < lo) lo = d; }
  const out = []; for (const [b, d] of best) { const w = Math.exp(-(d - lo) / soft); if (w > 0.02) out.push([b, w]); }
  return out.sort((a, b) => b[1] - a[1]).slice(0, 4);
}

// ---- skeleton ---------------------------------------------------------------
/** defs: [name, parentName|null, worldPos] */
export function makeBones(defs) {
  const bones = [], by = {};
  for (const [name, parent, pos] of defs) {
    const b = new THREE.Bone(); b.name = name; b.userData.bind = pos;
    if (parent) { b.position.subVectors(pos, by[parent].userData.bind); by[parent].add(b); } else b.position.copy(pos);
    by[name] = b; bones.push(b);
  }
  return { bones, by, root: bones[0] };
}

// ---- shell fur --------------------------------------------------------------
/** strand: spacing of hairs in metres. The shell copies are pushed out along the bind normal, before skinning. */
export function furMaterial({ strand, a2c, rough = 0.9, tipLift = 1.18, rootDark = 0.5, speckle = 0.3, glow = 0, fleck = 0 }) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: 0, alphaToCoverage: a2c });
  const u = { uStrand: { value: strand }, uTip: { value: tipLift }, uRoot: { value: rootDark }, uSpeck: { value: speckle }, uGlow: { value: glow }, uFleck: { value: fleck } };
  m.userData.uniforms = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aFur; attribute float aShell; attribute vec3 aComb;\nvarying float vShell; varying float vFur; varying vec3 vBind; varying vec3 vBindN; varying vec3 vCombD;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvShell=aShell; vFur=aFur; vBind=position; vBindN=normal; vCombD=aComb;\ntransformed += normal*aFur*aShell*(1.0-0.35*length(aComb)) + aComb*aFur*aShell*(0.35+0.9*aShell);');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uStrand,uTip,uRoot,uSpeck,uGlow,uFleck; varying float vShell; varying float vFur; varying vec3 vBind; varying vec3 vBindN; varying vec3 vCombD;
vec3 fh33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
if(vFur<0.0004) discard;
{
  vec3 n=normalize(vBindN), p=vBind/uStrand, base=floor(p-0.5);
  float alpha=0.0, tone=0.0, dark=0.0;
  float fw=fwidth(p.x)+fwidth(p.y)+fwidth(p.z);
  for(int i=0;i<8;i++){
    vec3 cell=base+vec3(float(i&1),float((i>>1)&1),float((i>>2)&1));
    vec3 h=fh33(cell+71.3), d=p-(cell+0.06+0.88*h);
    d-=n*dot(n,d);
    float hgt=0.55+0.45*h.x; if(vShell>hgt) continue;
    float rad=0.66*(1.0-0.72*vShell/hgt);
    float aw=max(fw,1e-4)*0.4;
    float a=clamp((rad-length(d))/aw+0.5,0.0,1.0);
    if(a>alpha){alpha=a; tone=h.y; dark=h.z;}
  }
  float foot=fw*0.33;
  alpha=mix(alpha, clamp(1.05-vShell*1.1,0.0,1.0), smoothstep(0.7,1.8,foot));
  if(alpha<${a2c ? '0.04' : '0.5'}) discard;
  diffuseColor.a=alpha;
  float t=mix(tone,0.5,smoothstep(0.6,1.5,foot));
  // guard hairs with brown or grey tips, mostly on the back
  float fk=uFleck*smoothstep(-0.1,0.75,n.y)*(1.0-smoothstep(0.7,1.8,foot));
  if(dark<fk) diffuseColor.rgb*=dark<fk*0.6 ? vec3(0.50,0.38,0.27) : vec3(0.46,0.46,0.50);
  diffuseColor.rgb*=mix(uRoot,uTip,pow(vShell,0.7))*(1.0+(t-0.5)*uSpeck*2.0*smoothstep(0.2,0.8,vShell));
}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{ float rim=pow(1.0-clamp(dot(normal,normalize(vViewPosition)),0.0,1.0),2.0); totalEmissiveRadiance+=diffuseColor.rgb*(uGlow+rim*vShell*0.14); }`);
  };
  m.customProgramCacheKey = () => `preyfur-${a2c}`;
  return m;
}

// ---- thin and bare skin -----------------------------------------------------
/** light through thin parts (amount from the aThin attribute, or a constant) and fine granular skin. Vertex positions are not touched. */
export function skinDetail(m, { thin = null, grain = 0, cell = 0.001, tint = [1.0, 0.55, 0.42] } = {}) {
  const u = { uGrain: { value: grain }, uCell: { value: cell }, uThrough: { value: new THREE.Color(...tint) }, uThin: { value: thin ?? 0 } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${thin == null ? 'attribute float aThin;' : ''} varying float vThin; varying vec3 vSkin;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvThin=${thin == null ? 'aThin' : '1.0'}; vSkin=position;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uGrain,uCell,uThin; uniform vec3 uThrough; varying float vThin; varying vec3 vSkin;
float skH(vec3 p){p=fract(p*0.3183099+0.1);p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float skN(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.0-2.0*f);return mix(mix(mix(skH(i),skH(i+vec3(1,0,0)),f.x),mix(skH(i+vec3(0,1,0)),skH(i+vec3(1,1,0)),f.x),f.y),mix(mix(skH(i+vec3(0,0,1)),skH(i+vec3(1,0,1)),f.x),mix(skH(i+vec3(0,1,1)),skH(i+vec3(1,1,1)),f.x),f.y),f.z);}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
if(uGrain>0.0){ vec3 gp=vSkin/uCell; float g=skN(gp)*0.65+skN(gp*2.7)*0.35; diffuseColor.rgb*=1.0+(g-0.5)*uGrain*(1.0-smoothstep(0.5,1.6,fwidth(gp.x)+fwidth(gp.y))); }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
{ float t = ${thin == null ? 'vThin' : 'uThin'}; float back = pow(clamp(dot(-geometryViewDir, directionalLights[0].direction)*0.5+0.5, 0.0, 1.0), 3.0);
  totalEmissiveRadiance += diffuseColor.rgb * uThrough * directionalLights[0].color * t * (0.02 + 0.30*back); }
#endif`);
  };
  m.customProgramCacheKey = () => `preyskin-${thin == null ? 'a' : 'c'}`;
  return m;
}

// ---- cache ------------------------------------------------------------------
const cache = new Map();
/** shared geometry and materials per kind and tier, freed when the last instance is disposed */
export function acquire(key, build) {
  let e = cache.get(key);
  if (!e) { e = { refs: 0, res: build() }; cache.set(key, e); }
  e.refs++;
  return {
    res: e.res,
    release() {
      if (--e.refs > 0) return;
      cache.delete(key);
      for (const o of e.res.owned) o.dispose();
    },
  };
}

export function skinned(geo, mat, skeleton, root, parent, radius, { solid = true, cast = solid } = {}) {
  const m = new THREE.SkinnedMesh(geo, mat);
  if (!root.parent) parent.add(root);
  parent.add(m); m.bind(skeleton, m.matrixWorld);
  m.boundingSphere = new THREE.Sphere(V(), radius);
  if (solid) m.layers.enable(1);
  m.castShadow = cast; m.receiveShadow = true;
  return m;
}
