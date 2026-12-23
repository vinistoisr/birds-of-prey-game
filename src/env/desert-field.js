// Sonoran desert heightfield and fixed layout: granite hills, dry washes, low dunes, sun and storm directions.
import * as THREE from 'three';
import { vnoise, fbm, clamp, smooth } from '../lib/noise.js';

export const GRID = 601, CELL = 3, HALF = 900;
// azimuths are measured from -Z toward -X. The storm stands ahead of the spawn, the low sun comes from behind and to the right
const azDir = (deg, el = 0) => { const a = (deg * Math.PI) / 180, e = (el * Math.PI) / 180; return new THREE.Vector3(-Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); };
export const SUN_DIR = azDir(245, 14);
export const STORM_DIR = azDir(28);
export { azDir };

// granite boulder hills: x, z, radius, height
export const HILLS = [[-250, -215, 80, 17], [235, -330, 95, 19], [345, 105, 70, 14], [-390, 150, 100, 20], [95, 385, 75, 15], [-95, -505, 90, 18], [520, -130, 85, 16]];

const washZ = [(x) => 118 + 52 * Math.sin(x * 0.0081 + 0.6) + 19 * Math.sin(x * 0.027), (x) => -168 - x * 0.22 + 46 * Math.sin(x * 0.0103 + 2.1) + 14 * Math.sin(x * 0.031 + 1)];
export { washZ };

export const hillK = (x, z) => {
  let k = 0;
  for (let i = 0; i < HILLS.length; i++) {
    const h = HILLS[i], dx = x - h[0], dz = z - h[1];
    if (dx > h[2] * 1.4 || dx < -h[2] * 1.4 || dz > h[2] * 1.4 || dz < -h[2] * 1.4) continue;
    const d = Math.hypot(dx, dz) / (h[2] * (0.72 + 0.6 * fbm(x * 0.02 + i, z * 0.02, 3)));
    if (d < 1) k = Math.max(k, (1 - d * d) * (1 - d * d) * h[3]);
  }
  return k;
};

// broad noise fields are sampled every fourth point and interpolated, which keeps the build short
const STEP = 4, CN = (GRID - 1) / STEP + 1;
function coarse(fn) {
  const a = new Float32Array(CN * CN);
  for (let j = 0; j < CN; j++) for (let i = 0; i < CN; i++) a[j * CN + i] = fn(i * STEP * CELL - HALF, j * STEP * CELL - HALF);
  return (i, j) => {
    const ci = Math.min(CN - 2, (i / STEP) | 0), cj = Math.min(CN - 2, (j / STEP) | 0), u = i / STEP - ci, v = j / STEP - cj, o = cj * CN + ci;
    const p = a[o] + (a[o + 1] - a[o]) * u, r = a[o + CN] + (a[o + CN + 1] - a[o + CN]) * u;
    return p + (r - p) * v;
  };
}

/** heights and surface masks in one pass. M: wash bed, desert pavement, granite per point */
export async function makeField(step) {
  const H = new Float32Array(GRID * GRID), M = new Uint8Array(GRID * GRID * 3);
  const base = coarse((x, z) => (fbm(x * 0.005 + 1.3, z * 0.005 + 4.2, 3) - 0.5) * 7);
  const sand = coarse((x, z) => smooth(0.46, 0.66, fbm(x * 0.0042 + 5, z * 0.0042 + 11, 3)));
  const stony = coarse((x, z) => smooth(0.54, 0.68, fbm(x * 0.013 + 31, z * 0.013 + 7, 3)));
  const w0 = new Float64Array(GRID), w1 = new Float64Array(GRID);
  for (let i = 0; i < GRID; i++) { w0[i] = washZ[0](i * CELL - HALF); w1[i] = washZ[1](i * CELL - HALF); }
  for (let j = 0; j < GRID; j++) {
    const z = j * CELL - HALF;
    for (let i = 0; i < GRID; i++) {
      const x = i * CELL - HALF, o = j * GRID + i;
      const d = Math.min(Math.abs(z - w0[i]) * 0.88, Math.abs(z - w1[i]) * 0.86), flat = smooth(6, 30, d), field = sand(i, j), hk = hillK(x, z);
      let h = base(i, j) + (vnoise(x * 0.09, z * 0.09) - 0.5) * 0.35 * flat - 1.9 * (1 - smooth(5, 13, d));
      // low dunes: sharp-crested ridges across the wind, strongest in a few sand fields
      if (field > 0.001) {
        const along = x * 0.82 + z * 0.57, across = -x * 0.57 + z * 0.82;
        const r = 1 - Math.abs(Math.sin(along * 0.085 + fbm(across * 0.016, along * 0.01, 3) * 7));
        h += field * r * r * 2.1 * flat;
      }
      if (hk > 0) h += hk * (0.82 + 0.36 * fbm(x * 0.075, z * 0.075, 3)) + (vnoise(x * 0.19, z * 0.19) - 0.5) * Math.min(2.4, hk * 0.4);
      const edge = x * x + z * z > 680 * 680 ? smooth(680, 880, Math.hypot(x, z)) : 0;
      if (edge > 0) h += edge * 24 * fbm(x * 0.008 + 9, z * 0.008, 4);
      H[o] = h;
      const bed = d < 15 ? 1 - smooth(5, 11, d + (vnoise(x * 0.11, z * 0.11) - 0.5) * 6) : 0;
      M[o * 3] = bed * 255; M[o * 3 + 1] = stony(i, j) * (1 - bed) * 255; M[o * 3 + 2] = smooth(0.4, 3.5, hk) * 255;
    }
    if (j === 300) await step(0.5);
  }
  // the same triangle split as the terrain mesh, so the value equals the drawn surface
  const heightAt = (x, z) => {
    const fx = clamp((x + HALF) / CELL, 0, GRID - 1.001), fz = clamp((z + HALF) / CELL, 0, GRID - 1.001);
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, o = j * GRID + i;
    if (u + v <= 1) return H[o] + (H[o + 1] - H[o]) * u + (H[o + GRID] - H[o]) * v;
    const d = H[o + GRID + 1];
    return d + (H[o + GRID] - d) * (1 - u) + (H[o + 1] - d) * (1 - v);
  };
  return { H, M, heightAt };
}
