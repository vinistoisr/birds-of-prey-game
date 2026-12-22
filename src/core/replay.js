// Records bird and target transforms while diving; plays them back with film cameras and free speed.
import * as THREE from 'three';
import { clamp, damp, lerp, smooth } from '../lib/noise.js';
const PK = ['flapPhase', 'flapAmp', 'fold', 'sweep', 'brake', 'legs', 'talons', 'perch', 'bank', 'tailSpread', 'tailRoll', 'headYaw', 'headPitch', 'headRoll', 'jaw', 'grip'];
const ST = ['move', 'flee', 'freeze', 'hide', 'leap', 'caught', 'seek']; const N = 1 + 7 + PK.length + 12; const V = () => new THREE.Vector3();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _a = V(), _b = V(), _c = V(), UP = new THREE.Vector3(0, 1, 0);
export class Replay {
  constructor() { this.buf = []; this.free = []; this.events = []; this.clip = null; this.active = false; this.B = V(); this.T = V(); this.drag = { a: 0.8, b: 0.25 }; }
  reset() { this.buf.length = 0; this.events.length = 0; this.clip = null; this.active = false; }
  record(t, bird, prey) {
    const last = this.buf[this.buf.length - 1]; if (last && t - last[0] < 0.004) return; const f = this.free.pop() || new Float32Array(N); let i = 0; f[i++] = t; const g = bird.group; f[i++] = g.position.x; f[i++] = g.position.y; f[i++] = g.position.z; f[i++] = g.quaternion.x; f[i++] = g.quaternion.y; f[i++] = g.quaternion.z; f[i++] = g.quaternion.w; for (const k of PK) f[i++] = bird.pose[k];
    if (prey) { const o = prey.o.group; f[i++] = o.position.x; f[i++] = o.position.y; f[i++] = o.position.z; f[i++] = o.quaternion.x; f[i++] = o.quaternion.y; f[i++] = o.quaternion.z; f[i++] = o.quaternion.w; f[i++] = prey.speed; f[i++] = prey.turn; f[i++] = Math.max(0, prey.alert); f[i++] = Math.max(0, ST.indexOf(prey.caught ? 'caught' : prey.state)); f[i++] = 1; } else for (let k = 0; k < 12; k++) f[i++] = 0;
    this.buf.push(f); while (this.buf.length > 2 && t - this.buf[0][0] > 14) this.free.push(this.buf.shift()); while (this.events.length && t - this.events[0].t > 14) this.events.shift();
  }
  event(t, type, pos, power, dir) { this.events.push({ t, type, pos: pos.clone(), power, dir: dir ? dir.clone() : null }); }
  /** freeze the last dive into a clip */
  cut(tDive, tImpact, prey, impactPos, dir) { const a = Math.max(tDive - 0.7, tImpact - 4.2), b = tImpact + 1.35; this.pending = { a, b, ti: tImpact, prey, I: impactPos.clone(), dir: dir.clone().setY(0).normalize() }; }
  finish(t) { const p = this.pending; if (!p || t < p.b) return false; this.pending = null; const fr = this.buf.filter((f) => f[0] >= p.a && f[0] <= p.b).map((f) => Float32Array.from(f)); if (fr.length < 12) return false; this.clip = { ...p, fr, t0: fr[0][0], t1: fr[fr.length - 1][0], ev: this.events.filter((e) => e.t >= p.a && e.t <= p.b).map((e) => ({ ...e })) }; return true; }
  start() { const c = this.clip; if (!c) return false; this.active = true; this.t = c.t0; this.playing = true; this.rate = null; this.cam = 'Director'; this.vision = false; this.hold = 0; this.cur = 0.5; this.snap = true; this.shot = -1; this.preyWasVisible = c.prey.o.group.visible; return true; }
  get duration() { return this.clip.t1 - this.clip.t0; }
  get impact() { return (this.clip.ti - this.clip.t0) / this.duration; }
  get p() { return clamp((this.t - this.clip.t0) / this.duration); }
  seek(p) { this.t = this.clip.t0 + p * this.duration; this.snap = true; this.hold = 0; this.onSeek?.(); }
  apply(bird, prey, dt) {
    const fr = this.clip.fr; let lo = 0, hi = fr.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; fr[m][0] <= this.t ? (lo = m) : (hi = m); } const A = fr[lo], B = fr[hi], k = clamp((this.t - A[0]) / Math.max(1e-5, B[0] - A[0])); let i = 1; const L = (j) => lerp(A[j], B[j], k);
    this.B.set(L(1), L(2), L(3)); bird.group.position.copy(this.B); _q.set(A[4], A[5], A[6], A[7]); _q2.set(B[4], B[5], B[6], B[7]); bird.group.quaternion.copy(_q).slerp(_q2, k); i = 8; for (const key of PK) { bird.pose[key] = L(i); i++; } bird.update(dt);
    const g = prey.o.group; g.visible = true; this.T.set(L(i), L(i + 1), L(i + 2)); g.position.copy(this.T); _q.set(A[i + 3], A[i + 4], A[i + 5], A[i + 6]); _q2.set(B[i + 3], B[i + 4], B[i + 5], B[i + 6]); g.quaternion.copy(_q).slerp(_q2, k); prey.o.update(dt, { speed: L(i + 7) / prey.o.group.scale.x, turn: L(i + 8), alert: L(i + 9), state: ST[A[i + 10]] === 'seek' ? 'move' : ST[A[i + 10]], t: this.t }); prey.o.lod?.(1);
  }
  /** advances playback; returns the scaled dt used for world and particles */
  update(rdt, bird, camera, env, emit) {
    const c = this.clip, near = Math.abs(this.t - c.ti - 0.03), auto = lerp(0.07, 0.62, smooth(0.05, 0.75, near)); const want = this.playing ? this.rate ?? auto : 0; this.cur = this.rate === null ? damp(this.cur, want, 9, rdt) : want; const dt = rdt * this.cur, t0 = this.t; this.t += dt; if (this.t >= c.t1) { this.t = c.t1; this.hold += rdt; if (this.hold > 0.9 && this.playing) { this.seek(0); this.shot = -1; } }
    for (const e of c.ev) if (e.t > t0 && e.t <= this.t) emit(e, this.cur);
    this.apply(bird, c.prey, dt); this.camera(camera, env, rdt, bird); return dt;
  }
  camera(cam, env, rdt, bird) {
    const c = this.clip, span = bird.dims.span, d = c.dir, side = _c.crossVectors(UP, d).normalize(); const pos = (this._p ||= V()), look = (this._l ||= V()); let fov = 38, shot = 0, k = 5; const pre = clamp((this.t - c.t0) / (c.ti - c.t0)), post = this.t - c.ti; const mode = this.cam;
    const orbit = (at, r, a, h) => { pos.set(at.x + Math.sin(a) * r, at.y + h, at.z + Math.cos(a) * r); look.copy(at); };
    const base = Math.atan2(d.x, d.z);
    if (mode === 'Orbit') { orbit(this.B, span * 1.35, this.drag.a, Math.sin(this.drag.b) * span * 1.35); shot = 10; k = 14; }
    else if (mode === 'Chase') { pos.copy(this.B).addScaledVector(d, -span * 1.25); pos.y += span * 0.42; look.copy(this.B).addScaledVector(d, span); look.y -= span * 0.25; fov = 58; shot = 11; k = 12; }
    else if (mode === 'Prey') { pos.copy(this.T).addScaledVector(d, span * 0.65).addScaledVector(side, span * 0.22); pos.y += 0.22; look.copy(this.B); fov = 46; shot = 12; k = 16; }
    else if (mode === 'Talons') { bird.group.updateMatrixWorld(true); bird.talonAnchor.getWorldPosition(_a); pos.copy(_a).addScaledVector(d, -span * 0.16).addScaledVector(side, span * 0.34); pos.y += span * 0.06; look.copy(_a).lerp(this.T, 0.35); fov = 50; shot = 13; k = 30; }
    else if (mode === 'Side') { pos.copy(this.B).addScaledVector(side, span * 1.7).addScaledVector(d, span * 0.35); pos.y += 0.1; look.copy(this.B); shot = 14; k = 14; }
    else if (pre < 0.42) { pos.copy(this.B).addScaledVector(side, span * lerp(1.7, 1.05, pre / 0.42)).addScaledVector(d, span * lerp(0.9, 0.35, pre / 0.42)); pos.y += span * 0.16; look.copy(this.B).addScaledVector(d, 0.1); fov = 36; shot = 1; k = 16; }
    else if (pre < 0.86) { pos.copy(c.I).addScaledVector(d, span * 1.25).addScaledVector(side, -span * 0.42); pos.y += 0.42; look.copy(this.B).lerp(c.I, 0.10); const dd = pos.distanceTo(this.B); look.copy(this.B); look.y -= Math.min(dd * 0.05, span * 0.25); fov = clamp((Math.atan(span * lerp(0.27, 0.95, smooth(0.6, 0.86, pre)) / dd) * 2) / 0.01745, 1.6, 52); shot = 2; k = 20; }
    else if (post < 0.34) { const a = base + 1.25 + (post + 0.4) * 0.9; orbit(c.I, span * 1.08, a, span * 0.24); look.copy(this.B).lerp(this.T, 0.4); fov = 38; shot = 3; k = 14; }
    else { pos.copy(this.B).addScaledVector(d, span * 1.35).addScaledVector(side, span * 0.55); pos.y -= span * 0.10; look.copy(this.B); look.y -= span * 0.05; fov = 36; shot = 4; k = 14; }
    const g = Math.max(env.heightAt(pos.x, pos.z) + 0.22, (env.waterLevel ?? -1e9) + 0.16); if (pos.y < g) pos.y = g;
    const ride = shot === 1 || shot === 4 || shot >= 10; _a.subVectors(this.B, (this.pB ||= V())); this.pB.copy(this.B); if (ride && this.lk) { cam.position.add(_a); this.lk.add(_a); } // moving shots travel with the bird
    if (shot !== this.shot || this.snap) { this.shot = shot; this.snap = false; cam.position.copy(pos); (this.lk ||= V()).copy(look); cam.fov = fov; } else { cam.position.lerp(pos, 1 - Math.exp(-k * rdt)); this.lk.lerp(look, 1 - Math.exp(-(k + 6) * rdt)); cam.fov = damp(cam.fov, fov, shot === 2 ? 16 : 5, rdt); } cam.up.set(0, 1, 0); cam.lookAt(this.lk); this.focusDist = cam.position.distanceTo(this.lk);
  }
  stop() { this.active = false; }
}
