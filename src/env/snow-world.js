// Layout of the owl's forest: creek, the open network of clearings and lanes, heightfield.
import * as THREE from 'three';
import { mulberry, vnoise, fbm, clamp, lerp, smooth } from '../lib/noise.js';

export const RADIUS = 720;              // playable radius
export const TREE_RADIUS = 950;         // forest runs on past the playable edge
const HALF = 1150, N = 300, K = 0.34, CHUNKS = 4; // terrain half size, grid cells per side, centre density
const LANE = 20;                        // half width of the lanes between clearings

export const creekX = (z) => -34 + 15 * Math.sin(z * 0.017) + 6 * Math.sin(z * 0.047 + 1.3);
export const GLSL_CREEK = /* glsl */`float creekX(float z){ return -34.+15.*sin(z*.017)+6.*sin(z*.047+1.3); }`;

function rawHeight(x, z) {
  const r = Math.hypot(x, z);
  let h = (fbm(x * 0.006 + 3.1, z * 0.006 - 1.7) - 0.5) * 22 * smooth(40, 280, r);
  h += (fbm(x * 0.022, z * 0.022, 3) - 0.5) * 3.2 * smooth(6, 55, r);
  const creek = smooth(8, 2.4, Math.abs(x - creekX(z)));
  const drift = (fbm(x * 0.07 + 5, z * 0.11, 3) - 0.5) * 1.25 + Math.pow(Math.max(0, vnoise(x * 0.23, z * 0.23) - 0.55), 1.5) * 2.4 + (vnoise(x * 0.5 + 9, z * 0.5) - 0.5) * 0.12;
  h = lerp(h + drift, h - 1.15, creek);
  return h - Math.max(0, r - 1050) * 0.14;
}

export function makeHeightfield() {
  const c = new Float64Array(N + 1), W = N + 1;
  for (let i = 0; i <= N; i++) { const u = (i / N) * 2 - 1; c[i] = HALF * (K * u + (1 - K) * u * u * u); }
  const H = new Float32Array(W * W);
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) H[j * W + i] = rawHeight(c[i], c[j]);
  const find = (v) => { let a = 0, b = N; while (b - a > 1) { const m = (a + b) >> 1; if (c[m] <= v) a = m; else b = m; } return a; };
  // Same triangles as the mesh: diagonal from (i+1,j) to (i,j+1).
  const heightAt = (x, z) => {
    x = clamp(x, -HALF, HALF); z = clamp(z, -HALF, HALF);
    const i = find(x), j = find(z), u = (x - c[i]) / (c[i + 1] - c[i]), v = (z - c[j]) / (c[j + 1] - c[j]), k = j * W + i;
    return u + v <= 1 ? H[k] + (H[k + 1] - H[k]) * u + (H[k + W] - H[k]) * v
      : H[k + W + 1] + (H[k + W] - H[k + W + 1]) * (1 - u) + (H[k + 1] - H[k + W + 1]) * (1 - v);
  };
  // Square tiles so the renderer can cull what is behind the camera. Normals come from the whole grid, so no seams.
  const geometries = () => {
    const nor = new Float32Array(W * W * 3);
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const a = Math.max(0, i - 1), b = Math.min(N, i + 1), d = Math.max(0, j - 1), e = Math.min(N, j + 1);
      const nx = -(H[j * W + b] - H[j * W + a]) / (c[b] - c[a]), nz = -(H[e * W + i] - H[d * W + i]) / (c[e] - c[d]), l = Math.hypot(nx, 1, nz);
      nor.set([nx / l, 1 / l, nz / l], (j * W + i) * 3);
    }
    const n = N / CHUNKS, m = n + 1, idx = new Uint16Array(n * n * 6), out = [];
    for (let j = 0, p = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * m + i, b = a + 1, d = a + m, e = d + 1; idx.set([a, d, b, b, d, e], p); p += 6; }
    const index = new THREE.BufferAttribute(idx, 1);
    for (let cj = 0; cj < CHUNKS; cj++) for (let ci = 0; ci < CHUNKS; ci++) {
      const pos = new Float32Array(m * m * 3), nn = new Float32Array(m * m * 3);
      for (let j = 0, p = 0; j < m; j++) for (let i = 0; i < m; i++, p += 3) { const x = ci * n + i, z = cj * n + j, k = z * W + x; pos[p] = c[x]; pos[p + 1] = H[k]; pos[p + 2] = c[z]; nn[p] = nor[k * 3]; nn[p + 1] = nor[k * 3 + 1]; nn[p + 2] = nor[k * 3 + 2]; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); g.setIndex(index); g.computeBoundingSphere(); out.push(g);
    }
    return out;
  };
  return { heightAt, geometries };
}

/**
 * Open ground: large clearings joined by lanes. The first clearing is the hero's.
 * sdf(x,z) is positive inside open ground and is the one source for forest, prey, obstacles and perches.
 */
export function makeLayout() {
  const R = mulberry(71), clearings = [{ x: 4, z: 14, r: 68 }], lanes = [];
  const ring = (n, d, off) => {
    const first = clearings.length;
    for (let i = 0; i < n; i++) { const a = off + (i / n) * 6.2831853 + (R() - 0.5) * 0.16, dd = d + (R() - 0.5) * 40; clearings.push({ x: Math.cos(a) * dd, z: Math.sin(a) * dd, r: 47 + R() * 31 }); }
    return first;
  };
  const a = ring(6, 245, 0.3), b = ring(12, 525, 0.12);
  const link = (i, j) => { const p = clearings[i], q = clearings[j], dx = q.x - p.x, dz = q.z - p.z; lanes.push({ x: p.x, z: p.z, dx, dz, l2: dx * dx + dz * dz }); };
  for (let i = 0; i < 6; i++) { link(0, a + i); link(a + i, a + ((i + 1) % 6)); }
  for (let i = 0; i < 12; i++) { link(b + i, a + (Math.floor(i / 2) % 6)); link(b + i, b + ((i + 1) % 12)); }
  const sdf = (x, z) => {
    let s = -1e9;
    for (const c of clearings) { const d = c.r - Math.hypot(x - c.x, z - c.z); if (d > s) s = d; }
    for (const l of lanes) { let t = ((x - l.x) * l.dx + (z - l.z) * l.dz) / l.l2; t = t < 0 ? 0 : t > 1 ? 1 : t; const d = LANE - Math.hypot(x - l.x - l.dx * t, z - l.z - l.dz * t); if (d > s) s = d; }
    return s;
  };
  return { clearings, lanes, sdf };
}

/** 0 = open snow, 1 = closed forest. open = layout.sdf(x,z) */
export function forestAt(x, z, open) {
  const wob = (vnoise(x * 0.07, z * 0.07) - 0.5) * 11;
  return smooth(-3, 6, -(open + wob)) * smooth(0, 2, -open) * smooth(4.5, 9, Math.abs(x - creekX(z)));
}
