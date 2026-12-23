// Planting: perches first, then tall plants at flying spacings, then scrub, stone and burrows. Two detail levels per kind.
import * as THREE from 'three';
import { mulberry, fbm } from '../lib/noise.js';
import { HILLS, washZ } from './desert-field.js';
import * as G from './desert-geo.js';
import { plantMaterial, wrapMaterial } from './desert-shaders.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
export const HERO = [-62, -30];
const yieldFrame = () => new Promise((r) => setTimeout(r));

export async function createPlants(q, U, heightAt, step) {
  const group = new THREE.Group();
  const perches = [], obstacles = [], covers = [], stands = [];
  const lite = q.tier === 'low' || q.tier === 'mini';
  const mat = plantMaterial(U), leafMat = plantMaterial(U, THREE.DoubleSide);
  const kinds = [];
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = V(), P = V();
  const C = new THREE.Color();

  /** a kind of plant: near geometry, far geometry, the distance where one hands over to the other */
  const kind = (near, far, o = {}) => { const k = { near, far, max: 1e4, dist: 90, cast: true, farCast: false, mat, list: [], col: [], ...o }; kinds.push(k); return k; };
  const put = (k, x, y, z, yaw, s, tilt = 0, sy = s, tint = 1) => {
    M.compose(P.set(x, y, z), Q.setFromEuler(E.set(tilt, yaw, tilt * 0.6, 'YXZ')), S.set(s, sy, s));
    for (const v of M.elements) k.list.push(v);
    k.col.push(tint, tint * (0.96 + 0.08 * ((x * 7.13) % 1)), tint * 0.98);
  };

  const two = (make, lv) => { const far = make(1); return [lv === 1 ? far : make(lv), far]; };
  // ---- saguaro shapes. a = azimuth, height fraction, reach, rise, radius factor
  const A = (...v) => v;
  const free = [
    { h: 9.5, r: 0.36, arms: [], holes: 3, flowers: 12 },
    { h: 11, r: 0.4, arms: [A(0.2, 0.5, 1.15, 2.6, 0.7), A(3.5, 0.58, 1.0, 1.7, 0.66)], holes: 2, flowers: 8 },
    { h: 13.5, r: 0.45, arms: [A(1.1, 0.46, 1.3, 3.4, 0.7), A(3.0, 0.52, 1.2, 2.4, 0.66), A(5.1, 0.6, 1.0, 2.2, 0.6), A(0.1, 0.68, 0.85, 1.2, 0.5)], holes: 4, flowers: 10 },
    { h: 7.5, r: 0.34, arms: [A(2.2, 0.55, 0.9, 1.4, 0.7)], holes: 0, flowers: 7 },
    { h: 12, r: 0.42, arms: [A(0.7, 0.55, 1.1, 2.9, 0.68), A(2.7, 0.42, 1.35, 2.0, 0.66), A(4.6, 0.63, 0.9, 1.9, 0.6)], holes: 2, flowers: 0 },
  ];
  // perch shapes: a flat crown with every arm well below it, or a flat arm top standing clear of a short trunk
  const crownShapes = [
    { flowers: 0, h: 11, r: 0.33, arms: [A(4.95, 0.6, 0.95, 2.2, 0.66), A(1.8, 0.5, 1.05, 1.5, 0.62)], holes: 2, flat: 'crown' },
    { flowers: 9, h: 13, r: 0.44, arms: [A(2.0, 0.38, 1.3, 2.6, 0.68), A(5.0, 0.5, 1.1, 1.8, 0.62), A(0.3, 0.44, 0.9, 1.2, 0.5)], holes: 3, flat: 'crown' },
    { flowers: 8, h: 8.5, r: 0.4, arms: [A(0.9, 0.42, 1.0, 1.0, 0.66)], holes: 1, flat: 'crown' },
  ];
  const armShapes = [
    { h: 8.5, r: 0.4, arms: [A(0, 0.55, 2.3, 5.0, 0.72), A(3.3, 0.48, 1.0, 1.4, 0.6)], holes: 2, flowers: 8, flat: 0 },
    { h: 7.5, r: 0.38, arms: [A(0, 0.6, 2.1, 4.2, 0.74)], holes: 1, flowers: 6, flat: 0 },
  ];
  const sag = async (specs, o) => { const out = []; for (let i = 0; i < specs.length; i++) { out.push(kind(...two((l) => G.saguaro(specs[i], 40 + i * 7, l), lite ? 1 : 0), { farCast: true, ...o })); } return out; };
  // phones keep the ribbed model only for perches, drawn close up
  const freeK = await sag(free, { dist: 100 });
  const crownK = [], armK = [];
  for (let i = 0; i < 3; i++) crownK.push(kind(G.saguaro(crownShapes[i], 300 + i, 0), G.saguaro(crownShapes[i], 300 + i, 1), { dist: lite ? 40 : 110, farCast: true }));
  for (let i = 0; i < 2; i++) armK.push(kind(G.saguaro(armShapes[i], 400 + i, 0), G.saguaro(armShapes[i], 400 + i, 1), { dist: lite ? 40 : 110, farCast: true }));
  const deadK = [0, 1].map((i) => kind(G.deadIronwood(500 + i, 7.2 + i * 1.8, 0), G.deadIronwood(500 + i, 7.2 + i * 1.8, 1), { dist: 110, farCast: true }));

  // ---- perches: identical on every tier
  let rnd = mulberry(2207);
  const nearHill = (x, z, m = 1) => HILLS.some((h) => Math.hypot(x - h[0], z - h[1]) < h[2] * m);
  const inWash = (x, z, m = 14) => Math.abs(z - washZ[0](x)) < m || Math.abs(z - washZ[1](x)) < m;
  const taken = []; // x, z, clear radius
  const clear = (x, z, r) => taken.every(([tx, tz, tr]) => Math.hypot(x - tx, z - tz) >= Math.max(r, tr));
  const reserve = (x, z, r) => taken.push([x, z, r]);

  const perchSaguaro = (x, z, variant, arm, yawS, s) => {
    const k = arm ? armK[variant] : crownK[variant], u = k.near.userData, y = heightAt(x, z);
    put(k, x, y, z, yawS, s);
    const local = arm ? u.tips[0] : u.crown;
    const p = local.clone().multiplyScalar(s).applyAxisAngle(UP, yawS).add(V(x, y, z));
    const face = Math.atan2(-x, -z); // toward the middle of the map
    perches.push({ pos: p, yaw: face, kind: arm ? 'arm' : 'crown' });
    obstacles.push({ x, z, r: u.r * s, c: arm ? 3 : 2.2, top: arm ? y + u.h * s + 0.4 : p.y - 0.02 });
    reserve(x, z, 20);
    return p;
  };
  const heroPerch = perchSaguaro(HERO[0], HERO[1], 0, false, 2.3, 1);

  // boulder hill summits: a flat-topped granite block
  const summit = [kind(G.boulder(11, 3, 0.55), G.boulder(11, 2, 0.55), { dist: 130, farCast: true }), kind(G.boulder(23, 3, 0.55), G.boulder(23, 2, 0.55), { dist: 130, farCast: true })];
  const hillPerch = (hi, i) => {
    const h = HILLS[hi];
    let bx = h[0], bz = h[1], by = -1e9;
    for (let x = -0.45; x <= 0.45; x += 0.06) for (let z = -0.45; z <= 0.45; z += 0.06) { const y = heightAt(h[0] + x * h[2], h[1] + z * h[2]); if (y > by) { by = y; bx = h[0] + x * h[2]; bz = h[1] + z * h[2]; } }
    const s = 2.8 + (i % 3) * 0.4, top = by + 7.3 + (i % 3) * 0.5;
    // a granite tor: rounded blocks stacked, widest at the foot, the seat on the highest
    const seat = top - 0.55 * 2.4;
    put(summit[i % 2], bx, seat, bz, i * 1.7, s * 0.62, 0, 2.4);
    put(summit[(i + 1) % 2], bx + 0.3, by + (seat - by) * 0.55, bz - 0.2, i * 2.9, s * 0.9, 0.12, 2.6, 0.9);
    put(summit[i % 2], bx - 0.4, by + 1, bz + 0.3, i * 0.8, s * 1.3, -0.1, 3.0, 1.05);
    for (let k = 0; k < 3; k++) { const a = i + k * 2.1, x = bx + Math.cos(a) * s * 1.5, z = bz + Math.sin(a) * s * 1.5; put(summit[(i + k + 1) % 2], x, heightAt(x, z) + 0.5, z, a * 2, s * (0.45 + k * 0.1), 0.25, s * (0.5 + k * 0.2)); }
    obstacles.push({ x: bx, z: bz, r: s * 1.1, c: s * 1.6, top: top - 0.05 });
    perches.push({ pos: V(bx, top, bz), yaw: Math.atan2(-bx, -bz), kind: 'rock' });
    // fallen blocks against its foot break the outline
    for (let k = 0; k < 3; k++) { const a = i + k * 2.1, x = bx + Math.cos(a) * s * 0.95, z = bz + Math.sin(a) * s * 0.95; put(summit[(i + k + 1) % 2], x, heightAt(x, z) + 0.8, z, a * 2, s * (0.55 + k * 0.08), 0.25, s * (0.8 + k * 0.35)); }
    reserve(bx, bz, 14);
  };
  for (let i = 0; i < 5; i++) hillPerch([0, 1, 3, 2, 4][i], i);

  // the rest on an even spread over the disc
  const order = [1, 0, 2, 1, 2, 0, 0, 2, 1, 0, 2, 1, 0, 2]; // 0 crown, 1 arm, 2 dead ironwood
  for (let i = 0, n = 0; n < 42 && i < 200; i++) {
    const rr = 90 + 540 * Math.sqrt(((i % 56) + 0.5) / 56), a = i * 2.39996 + 0.7;
    const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    if (rr > 660 || nearHill(x, z, 1.05) || inWash(x, z, 16) || !clear(x, z, 62)) continue;
    const t = order[n % order.length];
    if (t < 2) perchSaguaro(x, z, t ? n % 2 : n % 3, t === 1, rnd() * 6.283, 0.95 + rnd() * 0.12);
    else {
      const k = deadK[n % 2], s = 0.96 + rnd() * 0.12, yaw = rnd() * 6.283, y = heightAt(x, z);
      put(k, x, y, z, yaw, s);
      const p = k.near.userData.perch.clone().multiplyScalar(s).applyAxisAngle(UP, yaw).add(V(x, y, z));
      // the bird sits across the limb, which runs along local +x
      let face = yaw + 0; if (Math.sin(face) * -x + Math.cos(face) * -z < 0) face += Math.PI;
      perches.push({ pos: p, yaw: face, kind: 'limb' });
      obstacles.push({ x, z, r: 0.6 * s, c: 3.5 * s, top: y + (p.y - y) - 0.3 });
      reserve(x, z, 20);
    }
    n++;
  }
  await step(0.3);

  // ---- tall plants: at least 15 m apart, and clear of the spawn lane and the portrait view
  rnd = mulberry(911);
  const lane = (x, z) => Math.abs(x + z * -0.087) < 9 && z < 20 && z > -160;
  const heroView = (x, z) => { const dx = x - HERO[0], dz = z - HERO[1], f = dx * -0.47 + dz * -0.88, s = dx * 0.88 - dz * 0.47; return f > -20 && f < 45 && Math.abs(s) < 9 + f * 0.25; };
  const tall = []; const cell = new Map();
  const tallFree = (x, z, d) => {
    const i = Math.floor(x / 20), j = Math.floor(z / 20);
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) for (const o of cell.get(a * 999 + b) || []) if (Math.hypot(x - o[0], z - o[1]) < d) return false;
    return true;
  };
  const addTall = (x, z) => { const k = Math.floor(x / 20) * 999 + Math.floor(z / 20); if (!cell.has(k)) cell.set(k, []); cell.get(k).push([x, z]); tall.push([x, z]); };
  for (const o of obstacles) addTall(o.x, o.z);
  const spot = (R = 840) => { const a = rnd() * 6.283, r = Math.sqrt(rnd()) * R; return [Math.cos(a) * r, Math.sin(a) * r]; };

  // palo verde and ironwood trees, and the free-standing saguaros
  const pv = [0, 1, 2].map((i) => kind(...two((l) => G.paloVerde(60 + i, l), lite ? 1 : 0), { dist: 85, mat: leafMat }));
  const iw = [0, 1].map((i) => kind(...two((l) => G.ironwood(70 + i, l), lite ? 1 : 0), { dist: 85, mat: leafMat }));
  const tree = (k, x, z, s, c, h, r) => { const y = heightAt(x, z); put(k, x, y, z, rnd() * 6.283, s); obstacles.push({ x, z, r: r * s, c: c * s, top: y + h * s }); addTall(x, z); };
  // a hero-side group and a lit saguaro line that frames the first flight
  const composed = [[-24, -112, 2], [26, -64, 1], [-44, -150, 4], [34, -142, 0], [-20, -196, 1], [52, -100, 3], [-84, -112, 1], [-112, -74, 2], [-72, -190, 0], [14, -232, 2], [-44, 18, 3], [30, 30, 4]];
  for (const [x, z, v] of composed) if (tallFree(x, z, 15)) tree(freeK[v], x, z, 1, 2.0, free[v].h, free[v].r);
  for (let t = 0, n = 0; t < 6000 && n < 400; t++) {
    const [x, z] = spot();
    // saguaros favour the gravel slopes, in loose groves
    const dense = fbm(x * 0.011 + 3, z * 0.011 + 8, 3);
    if (rnd() > (dense > 0.52 || nearHill(x, z, 1.25) ? 0.9 : 0.14)) continue;
    if (!clear(x, z, 0) || !tallFree(x, z, 15) || inWash(x, z) || lane(x, z) || heroView(x, z)) continue;
    const v = (rnd() * free.length) | 0, s = 0.75 + rnd() * 0.4;
    tree(freeK[v], x, z, s, 2.0, free[v].h, free[v].r); n++;
  }
  // trees line the washes
  for (let t = 0, n = 0; t < 2000 && n < 130; t++) {
    const w = washZ[t % 2], x = (rnd() - 0.5) * 1600, z = w(x) + (rnd() < 0.5 ? -1 : 1) * (12 + rnd() * 16);
    if (rnd() < 0.3) continue;
    if (!clear(x, z, 0) || !tallFree(x, z, 14) || nearHill(x, z, 0.8) || lane(x, z) || heroView(x, z)) continue;
    const iron = rnd() < 0.3, k = iron ? iw[n % 2] : pv[n % 3];
    tree(k, x, z, 0.75 + rnd() * 0.45, iron ? 3.6 : 3.2, iron ? 6 : 5.2, 0.45); n++;
  }
  // scattered trees on the flats
  for (let t = 0, n = 0; t < 2000 && n < 90; t++) {
    const [x, z] = spot(800);
    if (!clear(x, z, 0) || !tallFree(x, z, 18) || inWash(x, z) || lane(x, z) || heroView(x, z)) continue;
    tree(pv[n % 3], x, z, 0.7 + rnd() * 0.45, 3.2, 5.2, 0.45); n++;
  }
  await step(0.55);

  // ---- shrubs and small cacti. Cover sites come from a separate sequence so they match on every tier
  const creo = [0, 1].map((i) => kind(...two((l) => G.shrub(0, 80 + i, l), lite ? 2 : 0), { dist: 58, mat: leafMat, cast: true, max: 620 }));
  const burs = [kind(...two((l) => G.shrub(1, 90, l), lite ? 2 : 0), { dist: 42, mat: leafMat, max: 420 })];
  const burrowG = G.burrow(5), burrowK = kind(burrowG, burrowG, { cast: false });
  const stone = [0, 1].map((i) => kind(G.stones(120 + i, 0), G.stones(120 + i, 1), { dist: 55 }));
  const open = (x, z) => !nearHill(x, z, 0.9) && !inWash(x, z, 8) && taken.every(([tx, tz]) => Math.hypot(x - tx, z - tz) > 4) && tallFree(x, z, 3.5);

  // burrow mounds, each at the foot of a creosote
  rnd = mulberry(3131);
  for (let t = 0, n = 0; t < 2000 && n < 130; t++) {
    const a = t * 2.39996, r = 14 + Math.sqrt((t % 150) / 150) * 620 + rnd() * 20, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (!open(x, z)) continue;
    const y = heightAt(x, z), s = 0.8 + rnd() * 0.4;
    put(burrowK, x, y + 0.02, z, rnd() * 6.283, s);
    const b = rnd() * 6.283;
    put(creo[n % 2], x + Math.cos(b) * 1.5, heightAt(x + Math.cos(b) * 1.5, z + Math.sin(b) * 1.5), z + Math.sin(b) * 1.5, rnd() * 6.283, 0.85 + rnd() * 0.45);
    covers.push({ x, z, r: 1.0 * s }); n++;
  }
  for (let t = 0, n = 0; t < 900 && n < 60; t++) {
    const [x, z] = spot(620);
    if (!open(x, z)) continue;
    const s = 0.8 + rnd() * 0.7;
    put(stone[n % 2], x, heightAt(x, z), z, rnd() * 6.283, s);
    covers.push({ x, z, r: 0.9 * s }); n++;
  }

  // scrub over the whole floor; counts follow the tier, positions come from their own sequence
  const scatter = (k, seed, count, place) => {
    const r = mulberry(seed);
    for (let t = 0, n = 0; t < count * 4 && n < count; t++) {
      const a = r() * 6.283, d = Math.sqrt(r()) * 860, x = Math.cos(a) * d, z = Math.sin(a) * d;
      const s = place(x, z, r);
      if (!s) continue;
      put(k[n % k.length], x, heightAt(x, z) - 0.04, z, r() * 6.283, s, 0, s * (0.85 + r() * 0.3), 0.85 + r() * 0.3); n++;
    }
  };
  const amt = 0.35 + 0.65 * q.density;
  scatter(creo, 41, Math.round(6000 * amt), (x, z, r) => !inWash(x, z, 7) && !(lane(x, z) && r() < 0.5) && (fbm(x * 0.02, z * 0.02, 3) > 0.45 || r() < 0.15) && 1.0 + r() * r() * 1.3);
  scatter(burs, 42, Math.round(6500 * amt), (x, z, r) => !inWash(x, z, 6) && (fbm(x * 0.035 + 9, z * 0.035, 3) > 0.47 || r() < 0.12) && 0.9 + r() * 1.1);

  const barK = [kind(...two((l) => G.barrel(1, l), lite ? 1 : 0), { dist: 40, max: 300 }), kind(...two((l) => G.barrel(2, l), lite ? 1 : 0), { dist: 40, max: 300 })];
  const chol = [0, 1].map((i) => kind(...two((l) => G.cholla(14 + i, l), lite ? 1 : 0), { dist: 55 }));
  const pearK = [0, 1].map((i) => kind(...two((l) => G.pear(24 + i, l), lite ? 1 : 0), { dist: 50, mat: leafMat, max: 500 }));
  const oco = [0, 1].map((i) => kind(...two((l) => G.ocotillo(34 + i, l), lite ? 1 : 0), { dist: 70, mat: leafMat }));
  await step(0.75);
  const cactusFree = (x, z) => !inWash(x, z, 8) && taken.every(([tx, tz]) => Math.hypot(x - tx, z - tz) > 4) && !lane(x, z);
  scatter(barK, 51, Math.round(850 * amt), (x, z, r) => cactusFree(x, z) && (nearHill(x, z, 1.4) || r() < 0.3) && 0.7 + r() * 0.8);
  scatter(oco, 52, Math.round(420 * amt), (x, z, r) => cactusFree(x, z) && !heroView(x, z) && (nearHill(x, z, 1.3) || fbm(x * 0.012 + 40, z * 0.012, 3) > 0.55 || r() < 0.08) && 0.7 + r() * 0.5);
  scatter(pearK, 53, Math.round(520 * amt), (x, z, r) => cactusFree(x, z) && (fbm(x * 0.018 + 60, z * 0.018, 3) > 0.52 || r() < 0.1) && 1.1 + r() * 1.0);
  scatter(chol, 54, Math.round(300 * amt), (x, z, r) => cactusFree(x, z) && r() < 0.25 && 0.7 + r() * 0.7);
  // jumping cholla stands: thick enough that prey and hunter keep out
  rnd = mulberry(6006);
  for (let t = 0, n = 0; t < 200 && n < 9; t++) {
    const [x, z] = spot(560);
    if (!cactusFree(x, z) || !tallFree(x, z, 10) || Math.hypot(x, z) < 90) continue;
    stands.push({ x, z, r: 9 });
    for (let i = 0; i < 60; i++) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * 9, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; put(chol[i % 2], px, heightAt(px, pz), pz, rnd() * 6.3, 0.8 + rnd() * 0.8); }
    n++;
  }
  scatter(stone, 55, Math.round(1100 * amt), (x, z, r) => (nearHill(x, z, 1.3) || inWash(x, z, 12) || r() < 0.12) && 0.3 + r() * r() * 1.3);

  // granite boulders heaped on the hills
  const bld = [31, 32, 33].map((s) => kind(G.boulder(s, lite ? 2 : 3), G.boulder(s, 1), { dist: 120 }));
  rnd = mulberry(771);
  for (let hi = 0; hi < HILLS.length; hi++) {
    const h = HILLS[hi];
    for (let i = 0; i < 90; i++) {
      const a = rnd() * 6.283, d = Math.sqrt(rnd()) * h[2] * 0.85, x = h[0] + Math.cos(a) * d, z = h[1] + Math.sin(a) * d;
      const s = 0.6 + rnd() * rnd() * 3.6 * (1 - d / h[2] * 0.5), y = heightAt(x, z);
      if (perches.some((p) => Math.hypot(x - p.pos.x, z - p.pos.z) < 3.5 + s * 1.3)) continue;
      put(bld[i % 3], x, y + s * 0.15, z, rnd() * 6.283, s, (rnd() - 0.5) * 0.5, s * (0.6 + rnd() * 0.7), 0.8 + rnd() * 0.4);
      if (s > 1.6) obstacles.push({ x, z, r: s * 0.9, c: s, top: y + s * 1.1 });
    }
  }

  // cactus skeletons
  const skel = [0, 1].map((i) => kind(G.skeleton(140 + i, 0), G.skeleton(140 + i, 1), { dist: 70 }));
  rnd = mulberry(444);
  for (let t = 0, n = 0; t < 600 && n < 26; t++) {
    const [x, z] = n ? spot(600) : [-38, -96];
    if (!clear(x, z, 0) || !tallFree(x, z, 14) || inWash(x, z)) continue;
    put(skel[n % 2], x, heightAt(x, z), z, rnd() * 6.3, 0.8 + rnd() * 0.5, (rnd() - 0.5) * 0.2);
    obstacles.push({ x, z, r: 0.4, c: 1, top: heightAt(x, z) + 3.5 }); addTall(x, z); n++;
  }

  // ---- instanced meshes
  for (const k of kinds) {
    const n = k.list.length / 16;
    k.m = new Float32Array(k.list); k.c = new Float32Array(k.col); k.n = n; k.list = k.col = null;
    const make = (geo, cast) => {
      const im = new THREE.InstancedMesh(geo, k.mat, Math.max(1, n));
      im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n) * 3), 3);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.instanceColor.setUsage(THREE.DynamicDrawUsage);
      im.castShadow = cast; im.receiveShadow = true; im.frustumCulled = false; im.count = 0; group.add(im); return im;
    };
    k.a = make(k.near, k.cast); k.b = make(k.far, k.farCast);
  }
  // copy each instance into the near or far mesh; no allocation
  let lx = 1e9, lz = 1e9, lfx = 0, lfz = 0;
  const lod = (cx, cz, fx, fz) => {
    const fl = Math.hypot(fx, fz); if (fl > 0.2) { fx /= fl; fz /= fl; } else { fx = fz = 0; } // looking straight down keeps everything
    if ((cx - lx) * (cx - lx) + (cz - lz) * (cz - lz) < 36 && (fx - lfx) * (fx - lfx) + (fz - lfz) * (fz - lfz) < 0.02) return;
    lx = cx; lz = cz; lfx = fx; lfz = fz;
    for (let i = 0; i < kinds.length; i++) {
      const k = kinds[i], src = k.m, col = k.c, d2 = k.dist * k.dist * (lite ? 0.45 : q.tier === 'medium' ? 0.7 : 1);
      let na = 0, nb = 0;
      for (let j = 0; j < k.n; j++) {
        const dx = src[j * 16 + 12] - cx, dz = src[j * 16 + 14] - cz, r2 = dx * dx + dz * dz, near = r2 < d2;
        // behind or well to the side of the view: only what could throw a shadow into it is kept
        if (r2 > 6400) { const ahead = dx * fx + dz * fz; if ((fx || fz) && ahead < (k.farCast ? -0.3 : 0.3) * Math.sqrt(r2)) continue; if (r2 > k.max * k.max) continue; }
        const im = near ? k.a : k.b, at = near ? na++ : nb++;
        const dm = im.instanceMatrix.array, dc = im.instanceColor.array;
        for (let e = 0; e < 16; e++) dm[at * 16 + e] = src[j * 16 + e];
        for (let e = 0; e < 3; e++) dc[at * 3 + e] = col[j * 3 + e];
      }
      k.a.count = na; k.b.count = nb;
      k.a.instanceMatrix.needsUpdate = k.a.instanceColor.needsUpdate = k.b.instanceMatrix.needsUpdate = k.b.instanceColor.needsUpdate = true;
    }
  };

  // ---- tufts and pebbles that travel with the view
  const wraps = [];
  const wrap = (geo, N, size, stoneK) => {
    const g = new THREE.InstancedBufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(geo.index); g.instanceCount = N * N;
    const m = new THREE.Mesh(g, wrapMaterial(U, N, size / N, stoneK)); m.frustumCulled = false; m.receiveShadow = true; group.add(m); wraps.push(m);
  };
  const sd = Math.sqrt(q.density);
  wrap(G.tuft(3), Math.round(64 * sd), 70, 0);
  wrap(G.pebble(8), Math.round(52 * sd), 40, 1);

  return { group, perches, obstacles, covers, stands, lod, heroPerch, tall, taken };
}
