// The bird under player control: flight, perching, target lock, dive, slow-motion strike.
import * as THREE from 'three';
import { clamp, damp, lerp, smooth } from '../lib/noise.js';
import { stats, SPECIES } from './skills.js';
import { HIGH, taskFor } from './tasks.js';

const V = () => new THREE.Vector3(); const _a = V(), _b = V(), _c = V(), _d = V(), _e = new THREE.Euler(0, 0, 0, 'YXZ'); const UP = new THREE.Vector3(0, 1, 0);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const SLOW_T = 0.42; // sim seconds covered by the strike
const TREELINE = { eagle: -78, hawk: -1e9, owl: -34, harris: -1e9 };
const VIEW = -0.36; // resting look angle in flight: well below the horizon, where the prey is
// how each animal hangs: down and fore are shares of its length from the soles
const GRIP = { salmon: { down: 0.082, fore: 0.05, tilt: -0.05, yaw: 0, half: 0.03 }, vole: { down: 0.27, fore: 0.0, tilt: 0.12, yaw: 0, half: 0.046 }, hare: { down: 0.43, fore: -0.06, tilt: 0.24, yaw: 0, half: 0.058 }, krat: { down: 0.194, fore: 0.0, tilt: 0.14, yaw: 0, half: 0.042 }, sidewinder: { down: 0.036, fore: 0.0, tilt: 0, yaw: 1.3, half: 0.019 } };
export class Player {
  constructor(bird, env, herd, save, on) { this.bird = bird; this.env = env; this.herd = herd; this.save = save; this.on = on; this.id = bird.id; this.pos = V(); this.vel = V(); this.fwd = V(); this.look = V(); this.quat = new THREE.Quaternion(); this.reset(); }
  refresh() { const f = this.st ? this.energy / this.st.energyMax : 1; this.st = stats(this.id, this.save.owned); this.energy = f * this.st.energyMax; }
  reset() {
    this.st = stats(this.id, this.save.owned); const s = this.env.spawn; this.pos.copy(s.pos); this.yaw = s.yaw; this.pitch = 0; this.roll = 0; this.speed = this.st.cruise; this.mode = 'fly'; this.energy = this.st.energyMax; this.stamina = 1; this.target = null; this.focus = 0; this.flapT = 0; this.flapAmp = 0; this.t = 0; this.catches = 0; this.streak = 0; this.perfects = 0; this.misses = 0; this.scale = 1; this.lookYaw = 0; this.lookPitch = -0.1; this.ability = 1; this.pulseR = -1; this.pulseI = 0; this.pulseAt = V(); this.carry = null; this.carryT = 0; this.hurt = 0; this.launchLock = 0; this.legs = 0; this.talons = 0; this.brake = 0; this.perchK = 0; this.fold = 0; this.dive = null; this.near = null; this.flash = 0; this.shake = 0; this.dead = false; this.headY = 0; this.headP = 0; this.level = 1; this.flapped = false; this.view = VIEW; this.lift = 0; this.sinking = false; this.agl = 30; this.low = false; this.skim = 0; this.rise = 0; this.flow = 0; this.tip = 0; this.tipV = 0; this.swing = 0; this.swingV = 0; this.scan = 0; this.scanP = 0.2; this.scanT = 0; this.task = taskFor(this.id, this.herd.rareKind, 1); this.taskDay = 1; this.pos.y = Math.max(this.pos.y, this.env.heightAt(s.pos.x, s.pos.z) + 34);
  }
  /** progress toward today's goal; row counts are absolute, the rest add up */
  progress(key, n, set) { const T = this.task; if (T.key !== key || T.done) return; T.n = Math.min(T.of, set ? n : T.n + n); if (T.n >= T.of) { T.done = true; this.on('task', T); } }
  /** flow grows from flying well; a full meter pays a skill point and a second wind */
  addFlow(x) { this.flow += x; if (this.flow >= 1) { this.flow = 0; this.stamina = 1; this.on('flow'); } }
  get day() { return 1 + Math.floor(this.catches / 3); }
  forward(out) { return out.set(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch)); }
  aim(p, out) { return out.set(p.pos.x, Math.max(p.pos.y, this.herd.surface(p.pos)) + 0.05, p.pos.z); }

  /** dt is real time; returns the sim dt used */
  update(rdt, inp, cam) {
    const st = this.st, slowMode = this.mode === 'slow'; const wantScale = slowMode ? 0.15 / st.slow : this.mode === 'recover' ? lerp(0.24, 1, smooth(0.25, 1.1, this.recT)) : this.focus > 0.5 && this.mode === 'fly' ? 0.62 : 1; this.scale = damp(this.scale, wantScale, slowMode ? 16 : 7, rdt); const dt = rdt * this.scale; this.t += dt; this.level = this.day; this.herd.level = this.day; if (this.taskDay !== this.day && this.mode === 'fly') { this.taskDay = this.day; this.task = taskFor(this.id, this.herd.rareKind, this.day); }
    this.flash = damp(this.flash, 0, 7, rdt); this.shake = damp(this.shake, 0, 5, rdt); this.hurt = damp(this.hurt, 0, 2, rdt);
    // survival
    const perched = this.mode === 'perch'; const lv = this.day - 1; let drain = 0.78 * (1 + Math.min(this.touch ? 1.9 : 2.2, lv * 0.13)) * st.drain; if (perched) drain *= 0.3; else if (this.rise > 0.3) drain *= 0.4; else if (this.skim > 0.5) drain *= 0.6; if (this.flapAmp > 0.8 && this.mode === 'fly') drain *= 1.6; if (!['slow', 'recover', 'dive'].includes(this.mode)) this.energy -= drain * rdt; if (this.energy <= 0 && !this.dead) { this.energy = 0; this.dead = true; this.on('starve'); }
    this.stamina = clamp(this.stamina + (perched ? 0.30 : inp.flap ? -0.075 : this.rise > 0.3 ? 0.16 : this.skim > 0.5 ? 0.09 : 0.055) * st.staminaRegen * (inp.flap && !perched ? 1 / st.staminaRegen : 1) * rdt);
    this.ability = Math.min(1, this.ability + rdt / 7);
    // focus
    const canFocus = inp.focus && this.stamina > 0.02 && ['fly', 'perch'].includes(this.mode); if (canFocus && !this._f) this.on('focus'); this._f = canFocus; this.focus = damp(this.focus, canFocus ? 1 : this.mode === 'dive' ? 0.55 : slowMode ? 0.8 : 0, 6, rdt); if (canFocus) this.stamina = clamp(this.stamina - 0.085 * st.focusDrain * rdt * (perched ? 1.6 : 1));
    if (inp.ability && this.ability >= 1 && !slowMode) { this.ability = 0; this.pulseR = 0; this.pulseAt.copy(this.pos); this.on('pulse'); } inp.ability = false;
    if (this.pulseR >= 0) { const r0 = this.pulseR; this.pulseR += rdt * 52; this.pulseI = 1 - smooth(70, 150, this.pulseR); this.herd.pingAll(this.pulseAt, r0, this.pulseR); if (this.pulseR > 150) { this.pulseR = -1; this.pulseI = 0; } }
    if (inp.call) { inp.call = false; this.callT = 1.1; this.on('call'); } this.callT = Math.max(0, (this.callT || 0) - rdt);
    this.flapped = false; this[this.mode === 'dive' ? 'stoop' : this.mode](dt, rdt, inp, cam);
    this.animate(dt, rdt);
    if (this.carry) this.holdPrey(dt, rdt, perched);
    return dt;
  }
  dropCarry() { const p = this.carry; this.carry = null; if (p) this.herd.release(p, this.pos); }

  /** prey locked in the talons: its back sits against the soles and the toes close round its sides */
  holdPrey(dt, rdt, perched) {
    const p = this.carry, st = this.st, g = p.o.group, H = GRIP[p.kind], L = p.o.length * p.sc; this.carryT += rdt;
    // the load lags behind turns and swings a little under the feet
    const push = clamp((this.roll - (this._pr ?? this.roll)) / Math.max(rdt, 0.004), -4, 4) * -0.5; this._pr = this.roll; this.swingV += (push - this.swing * 42 - this.swingV * 3.2 + (this.flapAmp > 0.4 ? Math.sin(this.flapT) * 2.2 : 0)) * rdt; this.swing = clamp(this.swing + this.swingV * rdt, -0.2, 0.2);
    this.bird.group.updateMatrixWorld(true); this.bird.talonAnchor.getWorldPosition(_a); _b.set(0, 1, 0).applyQuaternion(this.quat); _c.set(0, 0, 1).applyQuaternion(this.quat);
    _e.set(-this.pitch * 0.6 - this.lift * 0.3 + H.tilt, this.yaw + H.yaw + this.swing * 0.5, this.roll * 0.7 + this.swing); g.quaternion.setFromEuler(_e); g.position.copy(_a).addScaledVector(_b, -L * H.down).addScaledVector(_c, L * H.fore); if (this.perchK > 0) g.position.addScaledVector(_b, L * (H.down * 0.7) * this.perchK).addScaledVector(_c, L * 0.4 * this.perchK); p.pos.copy(_a);
    p.o.update(dt, { speed: 1, turn: 0, alert: 1, state: 'caught', t: this.t }); g.userData.glow = 0; p.glow = 0;
    const eatAt = perched ? 1.6 : 13; if (perched && !this.ate) { this.ate = 1; this.carryT = 0; } if (this.carryT > eatAt) { if (perched) { this.energy = Math.min(st.energyMax, this.energy + 14); this.on('fed'); this.progress('feed', 1); } this.dropCarry(); }
  }

  /** The stick looks first and flies second: small up and down moves only tilt the view, the last third of travel climbs or sinks. */
  steer(dt, rdt, inp, k = 1, climb = null) {
    const st = this.st, tight = 1 + Math.abs(inp.bank) * 0.5; const x = clamp(inp.x + inp.bank * 0.9, -1.5, 1.5) * lerp(1, 0.42, this.focus) * k; const rate = 1.12 * st.turn * tight * clamp(1.25 - (this.speed / st.cruise - 1) * 0.35, 0.6, 1.25);
    this.yaw -= x * rate * rdt * Math.max(this.scale, 0.75); this.roll = damp(this.roll, clamp(x, -1.4, 1.4) * 0.92, 4.5, rdt);
    const y = clamp(inp.y, -1, 1), hard = Math.sign(y) * Math.max(0, Math.abs(y) - 0.62) / 0.38; this.pitch = damp(this.pitch, climb ?? hard * (hard < 0 ? 0.7 : 0.6), 3.4, rdt); this.sinking = hard < -0.05;
    this.view = damp(this.view, VIEW + (this.low ? 0.2 : 0) + y * (y < 0 ? 0.62 : 0.5), 5, rdt);
  }
  fly(dt, rdt, inp, cam) {
    const st = this.st, flap = inp.flap && this.stamina > 0.01;
    // pushing down close to the ground settles into a skim that holds itself until the player looks up, flaps or the ground gets in the way
    this.agl = this.pos.y - Math.max(this.env.heightAt(this.pos.x, this.pos.z), this.env.waterLevel ?? -1e9); if (this.agl < 7 && this.sinking) this.low = true; if (this.low && (flap || inp.y > 0.35 || this.agl > 14 || (inp.focus && this.target))) this.low = false;
    const skimming = this.agl < 5.4 && this.speed > st.cruise * 0.85 && !inp.brake && !flap; this.skim = damp(this.skim, skimming ? 1 : 0, skimming ? 3 : 6, rdt); if (skimming && this.skim > 0.5) { this.addFlow(rdt / 30); this.progress('skim', rdt); }
    this.steer(dt, rdt, inp, 1, this.low ? clamp((2.9 - this.agl) * 0.13, -0.3, 0.2) : null);
    this.speed += (-Math.sin(this.pitch) * 9.2 + (flap ? 3.2 * st.flap : 0) + this.skim * (st.cruise * 1.6 - this.speed) * 2.2 - (inp.brake ? 11 : 0) + (st.cruise * 0.9 - this.speed) * 0.6 - Math.max(0, this.speed - st.cruise * 1.3) * 0.4) * dt; this.speed = clamp(this.speed, inp.brake ? 4 : 5, st.cruise * 1.9); this.brake = damp(this.brake, inp.brake ? 0.7 : 0, 6, rdt);
    this.forward(this.fwd); this.vel.copy(this.fwd).multiplyScalar(this.speed); this.vel.y += flap ? 4.6 * st.flap : -0.22 * st.sink; const th = this.id === 'owl' ? 0 : this.thermal(); this.rise = damp(this.rise, th, 4, rdt); this.vel.y += th * 5.5; if (this.rise > 0.3) { this.addFlow(rdt / 32); this.progress('rise', this.vel.y * dt); } this.clearance(dt, rdt, this.low ? 2.4 : this.sinking ? 2.5 : 15); this.pos.addScaledVector(this.vel, dt);
    this.lazy = (this.lazy ?? 3) - dt; const climbing = this.pitch > 0.12 || this.lift > 0.12 || this.speed < st.cruise * 0.75; if (this.lazy < -1.3) this.lazy = 2.5 + Math.random() * 4; this.flapAmp = damp(this.flapAmp, flap ? 1 : climbing ? 0.72 : this.carry && this.carryT < 5 ? 0.8 : this.rise > 0.3 ? 0 : this.lazy < 0 ? 0.6 : 0, 5, rdt);
    this.world(dt); this.lockTarget(cam, rdt); this.findPerch();
    if (inp.perch) { inp.perch = false; if (this.near) this.startPerch(this.near); else this.on('noperch'); }
    if (inp.dive) { inp.dive = false; this.tryDive(); }
  }
  /** height of the tallest tree near a point, from a coarse grid built once per world */
  canopy(x, z) {
    let G = this.env._grid; if (!G) { G = this.env._grid = new Map(); for (const o of this.env.obstacles) { const R = (o.c || 3) + 2, a0 = Math.floor((o.x - R) / 6), a1 = Math.floor((o.x + R) / 6), b0 = Math.floor((o.z - R) / 6), b1 = Math.floor((o.z + R) / 6); for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) { const k = a * 4096 + b; if (!(G.get(k) > o.top)) G.set(k, o.top); } } }
    return G.get(Math.floor(x / 6) * 4096 + Math.floor(z / 6)) ?? -1e9;
  }
  /** rises over trees and ground ahead, and keeps a comfortable height unless the player pushes down */
  clearance(dt, rdt, keep) {
    const env = this.env, wl = env.waterLevel ?? -1e9; let want = 0; const sx = Math.sin(this.yaw), sz = Math.cos(this.yaw);
    for (let i = 0; i <= 6; i++) { const t = i * 0.5, x = this.pos.x + sx * this.speed * t, z = this.pos.z + sz * this.speed * t, need = Math.max(Math.max(env.heightAt(x, z), wl) + (i < 2 ? keep : keep * 0.6), this.canopy(x, z) + 2.5, env.preyField(x, z).inside < TREELINE[this.id] ? env.heightAt(x, z) + 30 : -1e9); // deep forest is not listed tree by tree
      if (need > this.pos.y) want = Math.max(want, (need - this.pos.y) / Math.max(0.7, t)); }
    this.lift = damp(this.lift, clamp(want, 0, 11) / 11, 5, rdt); this.vel.y = Math.max(this.vel.y, -99) + this.lift * 11 * ((this.sinking || this.low) && want < 4 ? 0.6 : 1);
  }
  thermal() { let l = 0; for (const c of this.thermals || []) { const d = Math.hypot(this.pos.x - c.x, this.pos.z - c.z); l = Math.max(l, smooth(c.r, c.r * 0.3, d)); } return l * smooth(130, 90, this.pos.y); }
  world(dt) { // ground, trunks, edge of the territory
    const env = this.env, g = Math.max(env.heightAt(this.pos.x, this.pos.z), env.waterLevel ?? -1e9), floor = g + 1.15; const ahead = Math.max(env.heightAt(this.pos.x + this.fwd.x * 9, this.pos.z + this.fwd.z * 9), env.waterLevel ?? -1e9) + 1.6; if (this.pos.y < Math.max(floor, ahead - 2)) this.pitch = Math.max(this.pitch, damp(this.pitch, 0.35, 9, dt)); if (this.pos.y < floor) { this.pos.y = damp(this.pos.y, floor, 14, dt); if (this.pos.y < g + 0.5) this.pos.y = g + 0.5; } if (this.pos.y > 165) this.pitch = damp(this.pitch, -0.2, 3, dt);
    for (const o of env.obstacles) { const dx = this.pos.x - o.x, dz = this.pos.z - o.z, d2 = dx * dx + dz * dz, R = o.r + 0.95; if (d2 < R * R && this.pos.y < o.top) { const d = Math.sqrt(d2) || 1; this.pos.x = o.x + (dx / d) * R; this.pos.z = o.z + (dz / d) * R; const side = Math.sign(dx * Math.cos(this.yaw) - dz * Math.sin(this.yaw)) || 1; this.yaw += side * 2.6 * dt; if (this.speed > 7 && !(this.t - this.left < 3)) { this.speed *= 0.93; this.shake = Math.max(this.shake, 0.25); if (!this._bump || this.t - this._bump > 1) { this._bump = this.t; this.on('bump'); } } } }
    const r = Math.hypot(this.pos.x, this.pos.z), R = env.radius * 0.95; if (r > R) { const home = Math.atan2(-this.pos.x, -this.pos.z); this.yaw += clamp(wrap(home - this.yaw), -1, 1) * 1.6 * dt * Math.min(2, (r - R) / 20 + 0.4); if (!this._edge) { this._edge = true; this.on('edge'); } } else if (r < R - 30) this._edge = false;
  }
  lockTarget(cam, rdt) {
    const perched = this.mode === 'perch'; cam.getWorldDirection(this.look); let best = null, bs = 1e9; const lim = (this.focus > 0.5 ? 0.30 : 0.42) * (this.touch ? 1.25 : 1);
    for (const p of this.herd.list) { if (p.caught || p.glow < 0.05 || (p.hidden && !this.st.cover)) continue; _a.subVectors(p.pos, cam.position); const d = _a.length(); if (d > this.st.range || d < 5) continue; const ang = Math.acos(clamp(_a.dot(this.look) / d, -1, 1)); if (ang > lim) continue; const s = ang + d * 0.0011 - p.glow * 0.08 - (p === this.target ? 0.10 : 0) + (p.hidden ? 0.3 : 0); if (s < bs) { bs = s; best = p; } }
    if (best) { this._lost = 0; if (best !== this.target) { this.target = best; this.on('lock', best); } } else if (this.target && (this._lost = (this._lost || 0) + rdt) > 0.5) this.target = null;
  }
  tryDive() { const p = this.target; if (!p) return this.on('nolock'); if (p.hidden) return this.on('hiddenprey'); if (this.stamina < 0.12) return this.on('tired'); const d = p.pos.distanceTo(this.pos); if (d < 9) return this.on('tooclose'); if (d > this.reach) return this.on('toofar'); if (this.carry) this.dropCarry(); this.stamina -= 0.1; this.mode = 'dive'; this.low = false; this.skim = 0; this.rise = 0; const side = Math.sign(wrap(Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z) - this.yaw)) || 1; this.tipV = 0; this.dive = { side, perch: this.left === this.t, bonus: [], p, t: 0, t0: this.t, d0: d, h0: this.pos.y - p.pos.y, aim: V(), pressed: false, jinks: 0, grade: null }; this.near = null; this.perchK = 0; if (this.speed < 8) this.speed = 8; _a.subVectors(p.pos, this.pos).normalize(); this.vel.copy(this.fwd).lerp(_a, 0.5).normalize().multiplyScalar(this.speed); this.on('dive', p); }
  get reach() { return this.st.range * 0.62; }
  /** the lock circle is green when this is true */
  get canDive() { const p = this.target; if (!p || p.hidden || this.stamina < 0.12 || !['fly', 'perch'].includes(this.mode)) return false; const d = p.pos.distanceTo(this.pos); return d >= 9 && d <= this.reach; }
  get drop() { return this.bird.dims.stand * 0.92; }
  goal(p, out) { this.aim(p, out); out.y += this.drop; return out; }
  turnTo(dt, rate, goal) { _b.subVectors(goal, this.pos).normalize(); _c.copy(this.vel).normalize(); const a = Math.acos(clamp(_c.dot(_b), -1, 1)); if (a > 1e-4) _c.lerp(_b, Math.min(1, (rate * dt) / a)).normalize(); this.vel.copy(_c).multiplyScalar(this.speed); this.pitch = Math.asin(clamp(_c.y, -1, 1)); const y = Math.atan2(_c.x, _c.z), dy = wrap(y - this.yaw); this.yaw = y; this.roll = damp(this.roll, clamp(-dy / Math.max(dt, 0.001) * 0.25, -1.1, 1.1), 6, dt); this.fwd.copy(_c); }
  recover(dt, rdt, inp, cam) { this.recT += rdt; this.steer(dt, rdt, inp, 0.6, lerp(0.5, 0.12, smooth(0, 1.6, this.recT))); this.speed = damp(this.speed, this.st.cruise * 1.05, 2.4, dt); this.forward(this.fwd); this.vel.copy(this.fwd).multiplyScalar(this.speed); if (this.recT > 0.5) this.clearance(dt, rdt, 12 * smooth(0.5, 1.5, this.recT)); this.pos.addScaledVector(this.vel, dt); this.flapAmp = damp(this.flapAmp, 1, 8, rdt); this.fold = damp(this.fold, 0, 10, rdt); this.world(dt); inp.dive = false; if (this.recT > 1.5) { this.mode = 'fly'; this.lazy = 2; this.on('recovered'); } }
  slow(dt, rdt, inp, cam) {
    const D = this.dive, p = D.p, st = this.st, lv = this.day - 1; D.t += dt; D.rt = (D.rt || 0) + rdt;
    // player moves the strike point over the ground; prey keeps dodging
    cam.getWorldDirection(_a); _a.y = 0; _a.normalize(); _b.set(-_a.z, 0, _a.x); const rate = 1.75 * st.steer * (1 + lv * 0.02), easy = this.touch; if (!D.grade) { D.aim.addScaledVector(_b, clamp(inp.x + inp.bank, -1, 1) * rate * rdt).addScaledVector(_a, clamp(inp.y, -1, 1) * rate * rdt); const help = easy ? Math.max(0.3, 1.7 - lv * 0.12) * 1.5 : Math.max(0.15, 1.35 - lv * 0.16); D.aim.x = damp(D.aim.x, p.pos.x, help, rdt); D.aim.z = damp(D.aim.z, p.pos.z, help, rdt); } else if (D.grade !== 'Missed') { D.aim.x = damp(D.aim.x, p.pos.x, 12, rdt); D.aim.z = damp(D.aim.z, p.pos.z, 12, rdt); }
    D.aim.y = Math.max(this.herd.surface(D.aim), p.pos.y) + 0.05; _d.copy(D.aim); _d.y += this.drop; const dist = _d.distanceTo(this.pos); D.ring = clamp(dist / this.speed / SLOW_T, 0, 1.2); D.err = Math.hypot(D.aim.x - p.pos.x, D.aim.z - p.pos.z) / st.radius;
    if (D.jinks > 0 && D.ring < D.nextJink) { D.jinks--; D.nextJink -= 0.24; this.herd.startJink(p, Math.random() < 0.5 ? -1 : 1); this.on('jink', p); }
    // hold to open the talons, let go in the green. Letting go far too soon just closes them again.
    if (inp.hold) D.armed = true; else if (D.armed && !D.pressed) {
      const r = D.ring; if (r > Math.max(0.6, D.window + 0.12)) D.armed = false; else { D.pressed = true; D.timing = r; if (r > D.window) D.grade = 'Missed', (D.why = 'Too early'); else if (D.err > 1.5) D.grade = 'Missed', (D.why = 'Off target'); else D.grade = r < D.perfect && D.err < 0.6 && !D.late ? 'Perfect' : D.err < 1.1 && !(D.late > 0.15) ? 'Clean' : 'Grazed'; D.off = D.err * st.radius; this.on('strike', D); }
    } inp.dive = false;
    this.legs = damp(this.legs, D.pressed ? 1 : D.armed ? 0.85 : 0.35 * smooth(0.9, 0.2, D.ring), D.pressed ? 22 : 8, rdt); this.brake = damp(this.brake, D.pressed ? 0.62 : 0.34 * smooth(0.5, 0.12, D.ring), 12, rdt); this.fold = damp(this.fold, D.pressed ? 0 : lerp(0.06, 0.6, smooth(0.1, 1, D.ring)), 9, rdt);
    const step = this.speed * dt; this.turnTo(dt, 60, _d);
    if (dist <= step + 0.05) { this.pos.copy(_d); if (!D.pressed && D.armed && (D.late = (D.late || 0) + rdt) < 0.32) return; if (!D.pressed) { D.grade = 'Missed'; D.why = D.armed ? 'Too late' : 'No strike'; } this.impact(D); return; }
    this.pos.addScaledVector(_c.copy(this.vel).normalize(), step);
  }
  impact(D) {
    const p = D.p; const hit = D.grade !== 'Missed'; this.mode = 'recover'; this.recT = 0; this.tip = 0; this.tipV = hit ? 0 : 7 * D.side; this.swing = 0; this.swingV = 0; D.t1 = this.t; this.shake = hit ? 1 : 0.6; this.pitch = 0.1; this.speed *= 0.5; this.fold = 0.2; this.talons = hit ? 1 : 0.4;
    if (hit) { p.caught = true; p.o.lod?.(1); p.gone = 0; p.mote.visible = false; this.carry = p; this.carryT = 0; this.ate = 0; this.catches++; this.streak++; if (D.grade === 'Perfect') { this.perfects++; if (this.st.apex) this.stamina = 1; } this.flash = D.grade === 'Perfect' ? 0.5 : 0.22; const gain = { Perfect: 42, Clean: 32, Grazed: 22 }[D.grade] * (p.rare ? 1.4 : 1); const before = this.energy; this.energy = Math.min(this.st.energyMax, this.energy + gain); D.gain = Math.round(this.energy - before); D.points = D.grade === 'Perfect' ? 2 : 1; if (this.streak % 5 === 0) D.points++;
      const bonus = (t, n) => { D.bonus.push(`${t} +${n}`); D.points += n; }; if (p.rare) bonus('Big one', 2); if (D.h0 >= HIGH[this.id]) { bonus('Long stoop', 1); this.progress('high', 1); } if (D.unseen) { bonus('Unseen', 1); this.progress('unseen', 1); }
      if (D.perch) this.progress('perch', 1); if (p.rare) this.progress('big', 1); if (D.grade === 'Perfect') this.progress('perfect', 1); this.progress('row', this.streak, true); this.addFlow(D.grade === 'Perfect' ? 0.25 : 0.1); this.herd.raid(p, true); this.on('catch', D); } else { this.streak = 0; this.misses++; this.energy = Math.max(1, this.energy - 4); this.hurt = 0.8; p.alert = 1; p.state = 'flee'; p.timer = 3; p.cover = this.herd.nearestCover(p, 70); if (this.herd.kind === 'salmon') p.offWant = -1.6; this.progress('row', 0, true); this.herd.raid(p, false); this.on('miss', D); }
    this.target = null; this.legsHold = 1.2;
  }
  findPerch() { this.near = null; let bd = 120; for (const q of this.env.perches) { _a.subVectors(q.pos, this.pos); const d = _a.length(); if (d < bd && (d < 14 || _a.dot(this.fwd) / d > 0.35)) { bd = d; this.near = q; } } }
  startPerch(q) { this.mode = 'land'; const s = { q, t: 0, p0: this.pos.clone(), v0: this.vel.clone(), p1: q.pos.clone() }; s.p1.y += this.bird.dims.stand; const d = s.p0.distanceTo(s.p1); s.dur = clamp((d / this.st.cruise) * 0.82, 1.1, 6); s.yaw0 = this.yaw; s.yaw1 = Math.atan2(s.p1.x - s.p0.x, s.p1.z - s.p0.z); this.L = s; this.target = null; }
  land(dt, rdt, inp) {
    const L = this.L; L.t += dt / L.dur; const t = clamp(L.t), t2 = t * t, t3 = t2 * t; const h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2; const px = this.pos.x, py = this.pos.y, pz = this.pos.z; this.pos.set(0, 0, 0).addScaledVector(L.p0, h00).addScaledVector(L.v0, h10 * L.dur).addScaledVector(L.p1, h01); this.pos.y -= Math.sin(t * Math.PI) * Math.min(3, L.p0.distanceTo(L.p1) * 0.10); // raptors swoop up into a perch
    this.vel.set(this.pos.x - px, this.pos.y - py, this.pos.z - pz).divideScalar(Math.max(dt, 1e-3)); this.speed = this.vel.length(); this.yaw += wrap(L.yaw1 - this.yaw) * Math.min(1, rdt * 4); this.pitch = damp(this.pitch, lerp(clamp(this.vel.y / 12, -0.6, 0.6), 0, smooth(0.7, 1, t)), 6, rdt); this.roll = damp(this.roll, 0, 5, rdt); this.brake = smooth(0.45, 0.78, t) * (1 - smooth(0.93, 1, t)); this.legs = smooth(0.5, 0.85, t); this.flapAmp = damp(this.flapAmp, t > 0.55 ? 0.7 : 0.1, 6, rdt); this.perchK = smooth(0.86, 1, t); this.forward(this.fwd); inp.dive = false;
    if (t >= 1) { this.mode = 'perch'; this.pos.copy(L.p1); this.speed = 0; this.vel.set(0, 0, 0); this.lookYaw = this.yaw; this.lookPitch = -0.16; this.on('perch'); }
  }
  perch(dt, rdt, inp, cam) {
    this.perchK = damp(this.perchK, 1, 8, rdt); this.brake = damp(this.brake, 0, 8, rdt); this.flapAmp = damp(this.flapAmp, 0, 9, rdt); this.legs = 1; this.roll = damp(this.roll, 0, 6, rdt); this.pitch = damp(this.pitch, 0, 6, rdt); const k = lerp(1, 0.32, this.focus); this.lookYaw -= clamp(inp.x + inp.bank, -1.3, 1.3) * 1.7 * k * rdt; this.lookPitch = clamp(this.lookPitch + inp.y * 1.0 * k * rdt, -1.15, 0.7);
    const d = wrap(this.lookYaw - this.yaw), lim = this.id === 'owl' ? 2.2 : 1.35; if (Math.abs(d) > lim) this.yaw += (d - Math.sign(d) * lim) * Math.min(1, rdt * 5); this.headY = damp(this.headY, clamp(d, -lim, lim), 12, rdt); this.headP = damp(this.headP, -this.lookPitch * 0.6, 10, rdt); this.lockTarget(cam, rdt); this.fwd.set(Math.sin(this.lookYaw), 0, Math.cos(this.lookYaw));
    const go = inp.perch || (inp.flap && !this._pf); this._pf = inp.flap; if (inp.dive && this.target && !this.target.hidden) { inp.dive = false; this.leave(0); this.tryDive(); } else if (go || inp.dive) { inp.dive = false; this.leave(0.12); } inp.perch = false;
  }
  leave(p) { this.mode = 'fly'; this.low = false; this.left = this.t; this.yaw = this.lookYaw; this.pitch = p; this.speed = 8; this.pos.y += 0.25; this.forward(this.fwd); this.vel.copy(this.fwd).multiplyScalar(8); this.flapAmp = 1; this.lazy = -0.2; this.headY = 0; this.headP = 0; this.on('launch'); }

  animate(dt, rdt) {
    const P = this.bird.pose, m = this.mode, freq = { eagle: 14, hawk: 19, owl: 18, harris: 19 }[this.id]; const flying = m !== 'perch'; if (flying) { const a = this.flapT; this.flapT += dt * freq * lerp(0.72, 1, this.flapAmp); if (this.flapAmp > 0.35 && Math.floor((a - 1.4) / 6.2832) !== Math.floor((this.flapT - 1.4) / 6.2832)) { this.flapped = true; this.on('flap'); } }
    if (m === 'fly') { this.legsHold = Math.max(0, (this.legsHold || 0) - rdt); this.legs = damp(this.legs, this.carry ? 0.55 : this.brake * 0.3, 4, rdt); this.talons = damp(this.talons, this.carry ? 1 : 0.35, 5, rdt); this.perchK = damp(this.perchK, 0, 9, rdt); this.fold = damp(this.fold, clamp((this.speed / this.st.cruise - 1.15) * 0.45, 0, 0.45), 5, rdt); if (this.target) { _a.subVectors(this.target.pos, this.pos); this.headP = damp(this.headP, clamp(Math.atan2(-_a.y, Math.hypot(_a.x, _a.z)) + this.pitch, -0.4, 0.8), 4, rdt); this.headY = damp(this.headY, clamp(wrap(Math.atan2(_a.x, _a.z) - this.yaw), -0.7, 0.7), 5, rdt); } else { // nothing in sight: quick looks from side to side with a pause at each, the way hunting raptors search the ground
        this.scanT -= rdt; if (this.scanT < 0) { this.scanT = 0.45 + Math.random() * 0.9; const s = this.scan > 0 ? -1 : 1; this.scan = Math.random() < 0.2 ? 0 : s * (0.35 + Math.random() * 0.75); this.scanP = 0.1 + Math.random() * 0.4; }
        this.headY = damp(this.headY, this.scan - this.roll * 0.35, 13, rdt); this.headP = damp(this.headP, this.scanP, 11, rdt); } } if (m === 'recover') { this.legs = damp(this.legs, this.carry ? 0.55 : 0.4, 3, rdt); this.brake = damp(this.brake, 0, 3, rdt); }
    P.flapPhase = this.flapT; P.flapAmp = this.flapAmp; P.fold = this.fold; P.sweep = m === 'dive' ? 0.35 : 0; P.brake = this.brake; P.legs = this.legs; P.talons = this.talons; this.grip = damp(this.grip || 0, this.carry ? GRIP[this.carry.kind].half : 0, 30, rdt); P.grip = this.grip; P.perch = this.perchK; P.bank = this.roll; P.tailSpread = clamp(0.25 + this.brake + Math.abs(this.roll) * 0.35 - (m === 'dive' ? 0.3 : 0)); P.tailRoll = -this.roll * 0.25; P.headYaw = this.headY; P.headPitch = this.headP; P.headRoll = m === 'fly' || m === 'recover' ? -this.roll * 0.85 : 0; P.jaw = this.callT > 0 ? Math.abs(Math.sin(this.callT * 14)) * 0.8 : m === 'slow' ? 0.35 : 0;
    // extra roll on top of steering: a wingover into the stoop, a wobble after a miss
    if (m === 'dive') { const k = clamp(this.dive.t / 0.75); this.tip = damp(this.tip, -this.dive.side * Math.sin(k * Math.PI) * 1.25, 18, dt); } else { this.tipV += (-this.tip * 95 - this.tipV * 5) * dt; this.tip = clamp(this.tip + this.tipV * dt, -0.9, 0.9); }
    _e.set(-this.pitch - this.lift * 0.45, this.yaw, this.roll + this.tip); this.quat.setFromEuler(_e); this.bird.group.position.copy(this.pos); this.bird.group.quaternion.copy(this.quat); this.bird.update(dt);
  }
}
/** the stoop itself: fold, fall, home in, then hand over to slow motion */
Player.prototype.stoop = function (dt, rdt, inp) {
  const D = this.dive, p = D.p, st = this.st, lv = this.day - 1; D.t += dt; this.goal(p, _d); const dist = _d.distanceTo(this.pos), tti = dist / Math.max(this.speed, 1); _d.x += Math.sin(p.yaw) * p.speed * tti * 0.85; _d.z += Math.cos(p.yaw) * p.speed * tti * 0.85;
  this.speed = Math.min(st.dive, this.speed + (24 + st.dive * 0.3) * dt); this.fold = damp(this.fold, D.t < 0.3 ? 0.12 : 0.62 + 0.05 * Math.sin(D.t * 31) * clamp((this.speed - 18) / 20), D.t < 0.3 ? 6 : 8, rdt); this.flapAmp = damp(this.flapAmp, D.t < 0.4 ? 1 : 0, 9, rdt); this.legs = damp(this.legs, 0, 6, rdt); this.brake = damp(this.brake, 0, 8, rdt); this.turnTo(dt, 2.6 + D.t * 3.4, _d); this.pos.addScaledVector(this.vel, dt); const g = Math.max(this.env.heightAt(this.pos.x, this.pos.z), this.env.waterLevel ?? -1e9) + 0.7; if (this.pos.y < g) this.pos.y = g; this.headP = damp(this.headP, 0, 8, rdt);
  if (p.hidden || inp.brake || D.t > 9) { this.mode = 'recover'; this.recT = 0.4; this.on(p.hidden ? 'lostprey' : 'pullout'); return; }
  if (dist < this.speed * SLOW_T) { this.mode = 'slow'; D.aim.copy(p.pos).addScaledVector(_a.set(Math.sin(p.yaw), 0, Math.cos(p.yaw)), p.speed * SLOW_T * 0.6); const easy = this.touch, seen = p.alert > 0.3 || p.state === 'flee', deep = this.herd.kind === 'salmon' && this.herd.looking(p); D.unseen = !seen && !this.herd.looking(p); D.window = (easy ? Math.max(0.15, 0.36 - lv * 0.022) : Math.max(0.13, 0.34 - lv * 0.026)) * (deep && !easy ? 0.8 : 1); D.perfect = easy ? Math.max(0.07, 0.135 - lv * 0.006) : Math.max(0.06, 0.125 - lv * 0.007); D.jinks = Math.max(0, Math.min(4, Math.floor((lv + 1) / 2) + (Math.random() < 0.4 ? 1 : 0) + (seen && !easy ? 1 : 0)) - st.fewerJinks); D.nextJink = 0.86; D.ring = 1; D.err = 0; D.slowAt = this.t; this.on('slow', D); }
  inp.dive = false;
};
export { SPECIES };
