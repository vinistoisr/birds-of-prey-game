// Catch and wake effects. CPU integrates and every effect is driven by the dt passed in, so slow motion and replay just change dt.
import * as THREE from 'three';
import { mulberry } from '../lib/noise.js';
import { createShared, lightShared } from './fx-common.js';
import { createBits, BIT } from './fx-bits.js';
import { createPuffs } from './fx-puffs.js';
import { createWater } from './fx-water.js';

const GRASS = ['#ecc878', '#b9c06a', '#d9954e', '#ffeeb8', '#e8bc6a'];
const TAU = Math.PI * 2;
// colour strings are parsed once, not per particle
const parsed = new Map();
const tint = (c) => { let v = parsed.get(c); if (!v) parsed.set(c, (v = new THREE.Color(c))); return v; };

export class Particles {
  constructor(scene, env, q) {
    this.env = env; this.q = env.q || q || { density: 1 };
    this.k = Math.max(0.3, this.q.density);
    const rnd = (this.rnd = mulberry(7321));
    this.U = createShared(env);
    this.water = createWater(scene, this.U, rnd);
    this.puffs = createPuffs(scene, this.U, rnd);
    this.bits = createBits(scene, this.U, env, rnd);
    // water running off the bird after the strike
    this.drip = { left: 0, acc: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, fresh: true };
  }
  /** single particle, used by the skim wake; kind: drop|snow|grass|down|ring. For ring, vx is growth rate and s is radius */
  add(kind, x, y, z, vx, vy, vz, s, life, color) {
    if (kind === 'ring') { this.water.ripple(x, y, z, s * 1.2, vx * 1.6, life * 1.4, 0.7, 0); return; }
    if (kind === 'snow' && s > 0.25) { const p = this.puffs.add(x, y, z, vx, vy * 0.6, vz, s * 0.9, life, 0.6, tint(color)); p.ground = y - 0.25; return; }
    if (kind === 'drop') { this.bits.add(BIT.drop, x, y, z, vx, vy, vz, s * 0.55, life, tint(color)).floor = this.env.waterLevel ?? -1e9; return; }
    if (kind === 'snow') { this.bits.add(BIT.crystal, x, y, z, vx, vy, vz, s * 0.9, life, tint(color)).floor = y - 0.2; return; }
    if (kind === 'grass') { this.bits.add(this.rnd() < 0.7 ? BIT.blade : BIT.chaff, x, y, z, vx, vy, vz, s * 1.1, life, tint(color)).floor = y - 0.6; return; }
    this.bits.add(BIT.down, x, y, z, vx, vy, vz, s, life, tint(color));
  }
  /** event burst; type: splash|snow|grass|leap|down. dir = travel direction of the bird */
  burst(type, pos, power = 1, dir = null) {
    // pos is often a live or scratch vector: read it now, never keep it
    const x = pos.x, y = pos.y, z = pos.z, dx = dir ? dir.x : 0, dz = dir ? dir.z : 0;
    if (type === 'splash') this._splash(x, y, z, dx, dz, power);
    else if (type === 'leap') this._leap(x, y, z, power);
    else if (type === 'grass') this._grass(x, y, z, dx, dz, power);
    else if (type === 'snow') this._snow(x, y, z, dx, dz, power);
    else if (type === 'sand') this._sand(x, y, z, dx, dz, power);
    else if (type === 'down') this._down(x, y, z, dx, dz, power);
  }
  // droplet thrown from a ring around the strike, started a little way along its path so the first frame already has shape
  _drop(x, y, z, vx, vy, vz, s, life, t) {
    this.bits.add(BIT.drop, x + vx * t, y + vy * t - 4.9 * t * t, z + vz * t, vx, vy - 9.8 * t, vz, s, life, tint('#e4f4ff')).floor = this.env.waterLevel ?? y;
  }
  _splash(x, y, z, dx, dz, power) {
    const R = this.rnd, p = Math.sqrt(power), k = this.k, W = this.water;
    W.crown(x, y - 0.03, z, dx, dz, 0.62 * p, 0.72 * p, 1, 0.5, 0.07, 0);
    W.crown(x + dx * 0.25, y - 0.03, z + dz * 0.25, dx, dz, 0.34 * p, 0.55 * p, 0.7, 0.8, 0.02, 0.06);
    for (let i = 0, n = (760 * power * k) | 0; i < n; i++) {
      const a = R() * TAU, c = Math.cos(a), s = Math.sin(a), rim = i % 4 !== 0;
      const sp = (rim ? 1.2 + R() * 2.8 : 0.4 + R() * 1.6) * p, up = (rim ? 1.6 + R() * R() * 4 : 2 + R() * 3.6) * p;
      const r0 = (rim ? 0.45 + R() * 0.2 : 0.25 + R() * 0.3) * p, big = R();
      this._drop(x + c * r0, y + R() * 0.12, z + s * r0, c * sp + dx * 3.2 * R(), up, s * sp + dz * 3.2 * R(), 0.0025 + big * big * big * big * 0.012, 0.55 + R() * 0.9, 0.04 + R() * 0.1);
    }
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU + R() * 0.3, c = Math.cos(a), s = Math.sin(a), r0 = (0.6 + R() * 0.35) * p;
      const m = this.puffs.add(x + c * r0, y + 0.12 + R() * 0.2, z + s * r0, c * (0.8 + R()) + dx * 1.5 * R(), 0.35 + R() * 0.8, s * (0.8 + R()) + dz * 1.5 * R(), 0.22 + R() * 0.24, 0.8 + R() * 0.9, 0.17, tint('#cfdde8'));
      m.ground = y - 0.05; m.squash = 0.7;
    }
    W.ripple(x, y - 0.015, z, 1.0 * p, 1.1, 2.4, 0.52, 1);
    W.ripple(x + dx * 1.3, y - 0.012, z + dz * 1.3, 0.65 * p, 0.7, 1.8, 0.36, 1, 0.08);
    W.ripple(x, y - 0.008, z, 1.05 * p, 2.6, 2.0, 0.85, 0);
    W.ripple(x, y - 0.006, z, 0.7 * p, 2.0, 2.4, 0.7, 0, 0.12);
    W.ripple(x, y - 0.004, z, 0.5 * p, 1.5, 2.8, 0.55, 0, 0.3);
    if (power >= 0.9) { const d = this.drip; d.left = 1.15; d.acc = 0; d.fresh = true; d.x = x; d.y = y + 0.8; d.z = z; d.vx = dx * 17; d.vz = dz * 17; d.vy = 1; }
  }
  _leap(x, y, z, power) {
    const R = this.rnd, p = Math.sqrt(power), W = this.water;
    W.crown(x, y - 0.03, z, 0, 1, 0.24 * p, 0.62 * p, 0.9, 0, 0.06, 0);
    for (let i = 0, n = (80 * power * this.k) | 0; i < n; i++) {
      const a = R() * TAU, c = Math.cos(a), s = Math.sin(a), sp = 0.3 + R() * 1.3, big = R();
      this._drop(x + c * 0.14, y + R() * 0.1, z + s * 0.14, c * sp, (1.4 + R() * R() * 3.4) * p, s * sp, 0.004 + big * big * 0.022, 0.5 + R() * 0.6, R() * 0.06);
    }
    W.ripple(x, y - 0.012, z, 0.35 * p, 0.5, 1.6, 0.7, 1);
    W.ripple(x, y - 0.008, z, 0.3 * p, 1.2, 1.7, 0.75, 0);
    W.ripple(x, y - 0.004, z, 0.2 * p, 0.85, 2.0, 0.55, 0, 0.18);
  }
  _grass(x, y, z, dx, dz, power) {
    const R = this.rnd, k = this.k, p = Math.sqrt(power), floor = y - 0.02;
    const bit = (kind, n, s0, s1, up0, up1, out, life, lift) => {
      for (let i = 0; i < n; i++) {
        const a = R() * TAU, c = Math.cos(a), s = Math.sin(a), r0 = (0.45 + R() * 0.55) * p, sp = (0.5 + R() * out) * p, t = 0.04 + R() * 0.08;
        const vx = c * sp + dx * 3 * R(), vy = (up0 + R() * up1) * p, vz = s * sp + dz * 3 * R();
        const col = kind === BIT.chaff ? (R() < 0.6 ? '#fff0b8' : '#ffc060') : kind === BIT.seed ? '#ffe2a0' : GRASS[(R() * GRASS.length) | 0];
        this.bits.add(kind, x + c * r0 + vx * t, y + lift + R() * 0.3 + vy * t, z + s * r0 + vz * t, vx, vy, vz, s0 + R() * s1, life * (0.6 + R() * 0.8), tint(col)).floor = floor;
      }
    };
    bit(BIT.blade, (230 * power * k) | 0, 0.07, 0.12, 1.8, 3.8, 2.4, 1.5, 0.4);
    bit(BIT.seed, (54 * power * k) | 0, 0.08, 0.09, 2.2, 3.4, 2, 1.8, 0.55);
    bit(BIT.chaff, (520 * power * k) | 0, 0.011, 0.022, 1.6, 3.6, 3.2, 1.6, 0.5);
    // dust: a low ring of many small billows rolling outwards, open in the middle
    for (let i = 0, n = 34; i < n; i++) {
      const a = (i / n) * TAU + R() * 0.4, c = Math.cos(a), s = Math.sin(a), r0 = (0.55 + R() * 0.5) * p, sp = (1.1 + R() * 1.9) * p;
      const m = this.puffs.add(x + c * r0, y + 0.3 + R() * 0.4, z + s * r0, c * sp + dx * 1.6 * R(), 0.1 + R() * 0.7, s * sp + dz * 1.6 * R(), 0.2 + R() * 0.26, 1.1 + R() * 1.1, 0.42 * (0.5 + 0.5 * power), tint(i % 3 ? '#b08455' : '#cfa26a'));
      m.ground = y - 0.12; m.squash = 0.75; m.g = 0.15;
    }
  }
  _snow(x, y, z, dx, dz, power) {
    const R = this.rnd, k = this.k, p = Math.sqrt(power), floor = y - 0.02;
    // low rolling skirt
    for (let i = 0, n = 40; i < n; i++) {
      const a = (i / n) * TAU + R() * 0.3, c = Math.cos(a), s = Math.sin(a), r0 = (0.5 + R() * 0.3) * p, sp = (2 + R() * 2.2) * p;
      const m = this.puffs.add(x + c * r0, y + 0.1 + R() * 0.12, z + s * r0, c * sp + dx * 1.8 * R(), 0.15 + R() * 0.4, s * sp + dz * 1.8 * R(), 0.24 + R() * 0.2, 1.1 + R() * 0.9, 0.7, tint('#e4edff'));
      m.ground = floor - 0.05; m.squash = 0.6; m.drag = 2.4;
    }
    // powder thrown up in separate clumps round the edge; each breaks apart into a head and a tail
    for (let i = 0, n = 22; i < n; i++) {
      const a = (i / n) * TAU + R() * 0.6, c = Math.cos(a), s = Math.sin(a), r0 = (0.5 + R() * 0.4) * p;
      const sp = (0.7 + R() * 1.6) * p, up = (1.4 + R() * 2.8) * p * (1 + 0.3 * (c * dx + s * dz)), vx = c * sp + dx * 2.4 * R(), vz = s * sp + dz * 2.4 * R();
      for (let j = 0; j < 4; j++) {
        const f = 1 - j * 0.2, t = 0.05 + 0.04 * f;
        const m = this.puffs.add(x + c * r0 + vx * f * t + (R() - 0.5) * 0.34, y + 0.1 + up * f * t + (R() - 0.5) * 0.2, z + s * r0 + vz * f * t + (R() - 0.5) * 0.34, vx * f + (R() - 0.5) * 0.7, up * f * (0.8 + R() * 0.4), vz * f + (R() - 0.5) * 0.7, 0.07 + (1 - f) * 0.15 + R() * R() * 0.16, 0.8 + R() * 0.8, 0.8 - j * 0.1, tint('#f0f5ff'));
        m.ground = floor - 0.05; m.g = 3.4; m.drag = 1.8; m.grow = m.s * 1.4;
      }
      // hard little lumps that fly ahead of each clump
      for (let j = 0; j < 7 * k; j++) this.bits.add(BIT.crystal, x + c * r0, y + 0.15 + R() * 0.2, z + s * r0, vx * (0.9 + R() * 0.5) + (R() - 0.5), up * (0.9 + R() * 0.6), vz * (0.9 + R() * 0.5) + (R() - 0.5), 0.012 + R() * 0.016, 0.7 + R() * 0.7, tint('#e8f0ff')).floor = floor;
    }
    // fine crystals hanging in the air
    for (let i = 0, n = (620 * power * k) | 0; i < n; i++) {
      const a = R() * TAU, c = Math.cos(a), s = Math.sin(a), r0 = (0.2 + R() * 0.9) * p, sp = R() * 3 * p, up = (0.4 + R() * R() * 4.6) * p, t = 0.03 + R() * 0.12;
      const vx = c * sp + dx * 2.4 * R(), vz = s * sp + dz * 2.4 * R();
      this.bits.add(BIT.crystal, x + c * r0 + vx * t, y + 0.05 + up * t, z + s * r0 + vz * t, vx, up, vz, 0.004 + R() * R() * 0.01, 1 + R() * 1.6, tint('#cfe0ff')).floor = floor;
    }
  }
  _sand(x, y, z, dx, dz, power) {
    const R = this.rnd, k = this.k, p = Math.sqrt(power), floor = y - 0.02, SAND = ['#d8b07a', '#c4935c', '#e9cb9a', '#a8764a'];
    // a skirt of dust that rolls out over the ground and hangs behind the strike
    for (let i = 0, n = 44; i < n; i++) {
      const a = (i / n) * TAU + R() * 0.35, c = Math.cos(a), s = Math.sin(a), r0 = (0.5 + R() * 0.4) * p, sp = (1.5 + R() * 2.4) * p;
      const m = this.puffs.add(x + c * r0, y + 0.12 + R() * 0.25, z + s * r0, c * sp + dx * 2 * R(), 0.15 + R() * 0.8, s * sp + dz * 2 * R(), 0.18 + R() * 0.24, 1.3 + R() * 1.4, 0.5 * (0.5 + 0.5 * power), tint(i % 3 ? '#c39a69' : '#dcb988'));
      m.ground = floor - 0.05; m.squash = 0.7; m.g = 0.2; m.drag = 2;
    }
    // sheets of sand kicked up in arcs
    for (let i = 0, n = (900 * power * k) | 0; i < n; i++) {
      const j = i % 9, a = (j / 9) * TAU + (R() - 0.5) * 0.5 + 0.3 * Math.sin(j * 5.1), c = Math.cos(a), s = Math.sin(a), f = Math.sqrt(R()), r0 = (0.35 + R() * 0.35) * p, t = 0.03 + R() * 0.1;
      const sp = (0.8 + 2.8 * f) * p, up = (1 + 3.4 * f * (0.6 + 0.4 * Math.sin(j * 2.7))) * p, vx = c * sp + dx * 3 * R(), vz = s * sp + dz * 3 * R();
      this.bits.add(BIT.crystal, x + c * r0 + vx * t, y + 0.04 + up * t, z + s * r0 + vz * t, vx, up, vz, 0.004 + R() * R() * 0.011, 0.7 + R() * 0.8, tint(SAND[i & 3])).floor = floor;
    }
    // a few dry stems
    for (let i = 0, n = (36 * power * k) | 0; i < n; i++) {
      const a = R() * TAU, c = Math.cos(a), s = Math.sin(a), sp = (0.6 + R() * 2) * p;
      this.bits.add(BIT.blade, x + c * 0.5, y + 0.15 + R() * 0.2, z + s * 0.5, c * sp + dx * 2.6 * R(), (1.4 + R() * 3) * p, s * sp + dz * 2.6 * R(), 0.05 + R() * 0.09, 1 + R(), tint('#b79a68')).floor = floor;
    }
  }
  _down(x, y, z, dx, dz, power) {
    const R = this.rnd, floor = Math.max(this.env.heightAt(x, z), this.env.waterLevel ?? -1e9) + 0.03;
    for (let i = 0, n = Math.max(3, Math.round(15 * power * Math.max(0.5, this.k))); i < n; i++) {
      const vx = (R() - 0.5) * 2.8 + dx * 3.5 * R(), vy = -0.2 + R() * 1.6, vz = (R() - 0.5) * 2.8 + dz * 3.5 * R(), t = 0.05 + R() * 0.08;
      const small = i % 3 !== 0;
      this.bits.add(BIT.down, x + (R() - 0.5) * 0.8 + vx * t, y - 0.1 + (R() - 0.5) * 0.3 + vy * t, z + (R() - 0.5) * 0.8 + vz * t, vx, vy, vz, small ? 0.025 + R() * 0.035 : 0.07 + R() * 0.055, 2.6 + R() * 2, tint(i % 4 === 1 ? '#a5896a' : '#f4efe6')).floor = floor;
    }
  }
  _stream(dt) {
    const d = this.drip, R = this.rnd, bp = this.env.uniforms?.uBirdPos?.value;
    let bx = d.x + d.vx * dt, by = d.y + d.vy * dt, bz = d.z + d.vz * dt;
    // follow the bird the world is being drawn around, if that point is believable
    if (bp && Math.hypot(bp.x - bx, bp.y - by, bp.z - bz) < (d.fresh ? 5 : 3)) {
      if (!d.fresh) { const a = Math.min(1, dt * 14); d.vx += ((bp.x - d.x) / dt - d.vx) * a; d.vy += ((bp.y - d.y) / dt - d.vy) * a; d.vz += ((bp.z - d.z) / dt - d.vz) * a; }
      bx = bp.x; by = bp.y; bz = bp.z; d.fresh = false;
    }
    d.x = bx; d.y = by; d.z = bz; d.left -= dt;
    const strength = Math.min(1, d.left / 0.8);
    d.acc += dt * 340 * this.k * strength;
    const l = Math.hypot(d.vx, d.vz) || 1, sx = -d.vz / l, sz = d.vx / l;
    while (d.acc >= 1) {
      d.acc -= 1;
      // mostly from the talons and fish, some from the trailing edges
      const wing = R() < 0.3, off = wing ? (R() < 0.5 ? -1 : 1) * (0.35 + R() * 0.65) : (R() - 0.5) * 0.28, low = wing ? -0.02 : -0.25 - R() * 0.2, lag = R() * dt;
      const share = 0.45 + R() * 0.25, big = R();
      this.bits.add(BIT.drop, bx + sx * off - d.vx * lag, by + low, bz + sz * off - d.vz * lag, d.vx * share + (R() - 0.5) * 0.7, d.vy * 0.5 - R() * 1.4, d.vz * share + (R() - 0.5) * 0.7, 0.004 + big * big * 0.012, 0.45 + R() * 0.6, tint('#e4f4ff')).floor = this.env.waterLevel ?? -1e9;
    }
  }
  clear() { this.bits.clear(); this.puffs.clear(); this.water.clear(); this.drip.left = 0; }
  update(dt) {
    lightShared(this.U, this.env);
    if (dt > 0 && this.drip.left > 0) this._stream(dt);
    this.water.update(dt); this.puffs.update(dt); this.bits.update(dt);
  }
  dispose() { this.bits.dispose(); this.puffs.dispose(); this.water.dispose(); this.U.uNoise.value.dispose(); }
}
