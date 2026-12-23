// Prey behaviour: feed, notice, freeze, flee, hide, dodge. Harder every day.
import * as THREE from 'three';
import { createPrey } from '../prey/models.js';
import { clamp, damp, lerp, smooth } from '../lib/noise.js';
import { LAYER_MARK } from './pipeline.js';

const K = {
  salmon: { scale: 1.45, walk: 1.1, run: 6.0, notice: 42, burst: 5.0 },
  vole: { scale: 1.9, walk: 1.0, run: 4.6, notice: 34, burst: 4.0 },
  hare: { scale: 1.4, walk: 1.2, run: 6.4, notice: 30, burst: 4.8 },
  krat: { scale: 1.55, walk: 1.2, run: 6.0, notice: 32, burst: 5.2 },
  sidewinder: { scale: 1.45, walk: 0.55, run: 2.3, notice: 24, burst: 2.8 },
};
const TRACKS = { vole: 1, sidewinder: 1 }; // these leave marks the player can follow
const GROUNDS = 4, SPREAD = 15; const TRAIL = 26; const _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _s = new THREE.Vector3();
export class Herd {
  /** prey: one kind, or a list of kinds dealt out in turn */
  constructor(env, prey, count, q, onEvent) {
    const mix = [].concat(prey), kind = mix[0]; this.env = env; this.kind = kind; this.on = onEvent || (() => {}); this.level = 1; this.list = []; this.sources = []; this.grounds = [];
    this.moteGeo = new THREE.SphereGeometry(1, 8, 6); this.moteMat = new THREE.MeshBasicMaterial();
    for (let i = 0; i < count; i++) { const kd = mix[i % mix.length], k = K[kd], o = createPrey(kd, q); const rare = i === count - 1 && count > 8, sc = k.scale * (rare ? 1.32 : 1); o.group.scale.setScalar(sc); o.group.rotation.order = 'YXZ'; env.scene.add(o.group);
      const mote = new THREE.Mesh(this.moteGeo, this.moteMat); mote.layers.set(LAYER_MARK); mote.userData.glow = 0; env.scene.add(mote);
      if (rare) this.rareKind = kd; this.list.push({ id: i, kind: kd, k, o, mote, rare, sc, g: null, back: 0, pos: new THREE.Vector3(), yaw: 0, turn: 0, speed: 0, want: 0, state: 'move', timer: 0, alert: 0, off: 0, offWant: 0, glow: 0, hidden: false, noise: 0, ping: 0, jink: 0, jinkYaw: 0, cover: null, caught: false, gone: 0, step: 0, tr: 0, leapV: 0 }); }
    this.rareKind ||= kind; if (mix.some((x) => TRACKS[x])) { this.marks = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 7).rotateX(-Math.PI / 2), this.moteMat, count * TRAIL); this.marks.layers.set(LAYER_MARK); this.marks.userData = { glow: 0, mark: 0.3 }; this.marks.frustumCulled = false; this.age = new Float32Array(count * TRAIL).fill(99); this.markYaw = new Float32Array(count * TRAIL).fill(9); this.markPos = Array.from({ length: count * TRAIL }, () => new THREE.Vector3(0, -999, 0)); env.scene.add(this.marks); }
  }
  /** head up and watching, or for a salmon down deep: the wrong moment to dive */
  looking(p) { return this.kind === 'salmon' ? p.off < -0.95 && p.state !== 'leap' : p.state === 'freeze'; }
  surface(p) { return this.kind === 'salmon' ? this.env.waterLevel : this.env.heightAt(p.x, p.z); }
  spawn(p, c, near = 35, far = 170, dir = null) {
    for (let tries = 0; tries < 60; tries++) { const a = dir !== null && tries < 25 ? dir + (Math.random() - 0.5) * 1.9 : Math.random() * 6.283, r = near + Math.random() * (far - near); p.pos.set(c.x + Math.sin(a) * r, 0, c.z + Math.cos(a) * r); if (this.env.preyField(p.pos.x, p.pos.z).inside > 2.5 && Math.hypot(p.pos.x, p.pos.z) < this.env.radius) break; }
    Object.assign(p, { state: 'move', shy: 0, timer: 1 + Math.random() * 4, alert: 0, caught: false, hidden: false, gone: 0, speed: 0, jink: 0, cover: null, ping: 0, leapV: 0, yaw: Math.random() * 6.283 }); p.offWant = p.off = this.kind === 'salmon' ? -0.35 - Math.random() * 0.5 : 0; p.o.group.visible = true;
  }
  // ---- feeding grounds: prey live in a few small groups with open country between them, so finding the next group is part of the hunt
  spawnAll(c, dir) {
    this.grounds = Array.from({ length: GROUNDS }, (_, id) => ({ id, x: 1e6, z: 1e6, spent: false }));
    this.grounds.forEach((G, i) => this.settle(G, c, i ? (this.wary ? 220 : 70) + i * 35 : 55, i ? (this.wary ? 310 : 125) + i * 40 : 80, i < 2 ? dir : null));
    this.list.forEach((p, i) => { p.back = 0; p.g = this.grounds[p.rare ? GROUNDS - 1 : i % GROUNDS]; this.spawn(p, p.g, 2, SPREAD); });
  }
  settle(G, c, near, far, dir) {
    let best = -1e9, bx = c.x, bz = c.z; const far0 = this.wary ? 250 : 80, need = this.kind === 'salmon' ? 3 : 9;
    for (let i = 0; i < 90; i++) {
      const a = dir !== null && i < 45 ? dir + (Math.random() - 0.5) * 2 : Math.random() * 6.283, r = near + Math.random() * (far - near), x = c.x + Math.sin(a) * r, z = c.z + Math.cos(a) * r;
      if (Math.hypot(x, z) > this.env.radius * 0.82) continue; let gap = 1e9; for (const o of this.grounds) if (o !== G) gap = Math.min(gap, Math.hypot(o.x - x, o.z - z));
      const s = Math.min(need, this.env.preyField(x, z).inside) * 20 + Math.min(gap, far0); if (s > best) { best = s; bx = x; bz = z; } if (s >= need * 20 + far0) break;
    }
    G.x = bx; G.z = bz; G.spent = false;
  }
  /** the closest group that has not just been raided */
  nextGround(pos) { let b = null, bd = 1e9; for (const G of this.grounds) { if (G.spent) continue; const d = Math.hypot(G.x - pos.x, G.z - pos.z); if (d < bd) { bd = d; b = G; } } if (b) { b.d = bd; b.rare = this.list.some((p) => p.rare && p.g === b && !p.caught); } return b; }
  farGround(pos) { let b = this.grounds[0], bd = -1; for (const G of this.grounds) { const d = Math.hypot(G.x - pos.x, G.z - pos.z); if (d > bd) { bd = d; b = G; } } return b; }
  /** an eaten animal: another takes its place in a far group. The big one stays away until the next day. */
  release(p, pos) { p.o.group.visible = false; if (p.rare && !p.back) { p.caught = true; p.back = this.level + 1; return; } p.back = 0; p.g = this.farGround(pos); this.spawn(p, p.g, 2, SPREAD); }
  /** a strike scares the whole group; with wary set (desktop) they stay hidden long enough that the next hunt is somewhere else */
  raid(p, caught) { if (p.g && caught) { p.g.spent = true; if (this.wary) for (const o of this.list) if (o !== p && o.g === p.g && !o.caught) o.shy = 30; } for (const o of this.list) if (o !== p && !o.caught && o.pos.distanceTo(p.pos) < 32) o.alert = Math.max(o.alert, !this.wary ? 0.6 : caught ? 1 : 0.85); }
  roam(dt, ctx) {
    for (const G of this.grounds) {
      const d = Math.hypot(G.x - ctx.pos.x, G.z - ctx.pos.z); if (this.kind === 'salmon') { const F = this.env.preyField(G.x, G.z); G.x += F.dx * 0.45 * dt; G.z += F.dz * 0.45 * dt; }
      if (!(G.spent ? d > (this.wary ? 90 : 60) : d > (this.wary ? 640 : 300)) || (ctx.target && ctx.target.g === G)) continue;
      this.settle(G, ctx.pos, this.wary ? 270 : 80, this.wary ? 400 : 150, ctx.yaw); for (const p of this.list) if (p.g === G && !p.caught) this.spawn(p, G, 2, SPREAD);
    }
  }
  /** hero framing for the picker panels */
  place(at) { this.list.forEach((p, i) => { this.spawn(p, at, 0.5 + i * 0.7, 2 + i * 2.2); p.alert = -99; }); }
  startJink(p, side) { const k = p.k; p.jink = 0.16 + Math.random() * 0.08; p.jinkYaw = p.yaw + side * (0.9 + Math.random() * 0.9); p.speed = k.burst * (0.85 + 0.06 * Math.min(12, this.level)); p.state = 'flee'; p.timer = 2; }
  nearestCover(p, max) { let b = null, bd = max; for (const c of this.env.covers) { const d = Math.hypot(c.x - p.pos.x, c.z - p.pos.z); if (d < bd) { bd = d; b = c; } } return b; }
  update(dt, t, ctx) { // ctx: {pos, speed, cruise, perched, diving, target, stats, sunBehind, freezeAI, camera}
    const { env, kind } = this, lv = this.level - 1, spd = 1 + Math.min(0.9, lv * 0.075), nK = (1 + Math.min(1.2, lv * 0.07)) * ctx.stats.detect; const night = kind === 'hare';
    if (this.grounds.length) this.roam(dt, ctx);
    for (const p of this.list) {
      if (p.caught) { p.gone += dt; if (p.back && this.level >= p.back) this.release(p, ctx.pos); continue; }
      const k = p.k, nR = k.notice * nK, d = p.pos.distanceTo(ctx.pos); p.dist = d;
      // noticing
      if (p.alert > -10) { const near = clamp(1 - d / nR); let rate = near * near * (0.35 + 0.9 * ctx.speed / ctx.cruise) * 1.5; rate *= (this.looking(p) ? (this.wary ? 1.7 : 1) : 0.6) * (p.rare ? 1.25 : 1); if (ctx.perched) rate *= 0.08; if (p === ctx.target && ctx.diving) rate *= ctx.stats.warn * (ctx.sunBehind && ctx.stats.sun ? 0.5 : 1) * 0.8; if (p.hidden) rate = 0; p.alert = clamp(p.alert + (rate > 0.02 ? rate : -0.14) * dt, 0, 1); }
      p.timer -= dt; const F = env.preyField(p.pos.x, p.pos.z);
      if (p.shy > 0) { p.shy -= dt; if (p.state !== 'flee' && p.state !== 'hide') { p.state = 'hide'; p.timer = p.shy; p.offWant = kind === 'salmon' ? -1.7 : night ? -0.3 : 0; } }
      if (p.alert >= 1 && !['flee', 'hide'].includes(p.state) && !(p === ctx.target && ctx.slow)) { p.state = 'flee'; p.timer = 3 + Math.random() * 2; p.cover = this.nearestCover(p, 45 + lv * 3); this.on('alarm', p); if (night && Math.random() < 0.35) p.offWant = -0.3; }
      let want = 0, yawT = p.yaw;
      switch (p.state) {
        case 'move': want = k.walk * (kind === 'salmon' ? 1 : 1.25); p.step += dt; if (kind === 'salmon') { yawT = Math.atan2(F.dx, F.dz) + Math.sin(t * 0.35 + p.id * 2.1) * 0.7; if (p.g) { const ah = (p.pos.x - p.g.x) * F.dx + (p.pos.z - p.g.z) * F.dz; want *= clamp(1 - ah / 14, 0.3, 1.6); } } else { p.tr -= dt; if (p.tr <= 0) { p.tr = 0.5 + Math.random() * 1.2; p.wander = p.g && Math.hypot(p.g.x - p.pos.x, p.g.z - p.pos.z) > SPREAD ? Math.atan2(p.g.x - p.pos.x, p.g.z - p.pos.z) + (Math.random() - 0.5) : p.yaw + (Math.random() - 0.5) * 2.4; } yawT = p.wander ?? p.yaw; }
          if (p.timer <= 0) { const r = Math.random(); if (kind === 'salmon') { p.timer = 3 + Math.random() * 5; p.offWant = r < 0.55 + 0.02 * lv * -1 ? -0.28 - Math.random() * 0.3 : -1.1 - Math.random() * 0.8; if (r > 0.80 && p.off > -0.8) { p.state = 'leap'; p.leapV = 3.6 + Math.random() * 1.6; p.off = -0.1; this.on('leap', p); } else if (r < 0.10 + lv * 0.015) { p.cover = this.nearestCover(p, 60); if (p.cover) { p.state = 'seek'; p.timer = 9; } } }
            else { p.state = 'freeze'; p.timer = 1 + Math.random() * (1.5 + lv * 0.16); if (night) p.offWant = Math.random() < 0.42 + Math.min(0.3, lv * 0.03) ? -0.24 : 0; if (r < 0.06 + lv * 0.012) { p.cover = this.nearestCover(p, 40); if (p.cover) { p.state = 'seek'; p.timer = 10; } } } } break;
        case 'freeze': want = 0; if (p.timer <= 0 && p.alert < 0.75) { p.state = 'move'; p.timer = 1.8 + Math.random() * 3; } break;
        case 'leap': want = k.walk * 2.4; p.leapV -= 9.8 * dt; p.off += p.leapV * dt; if (p.off < -0.3 && p.leapV < 0) { p.state = 'move'; p.timer = 3; p.offWant = -0.4; this.on('land', p); } break;
        case 'seek': case 'flee': want = (p.state === 'flee' ? k.run : k.walk * 1.8) * (p.state === 'flee' ? 0.8 : 1); if (kind === 'salmon' && p.state === 'flee') p.offWant = -1.5; if (p.cover) { yawT = Math.atan2(p.cover.x - p.pos.x, p.cover.z - p.pos.z); if (p.state === 'flee' && kind !== 'salmon') yawT += Math.sin(t * 5 + p.id) * 0.7; if (Math.hypot(p.cover.x - p.pos.x, p.cover.z - p.pos.z) < Math.max(0.6, p.cover.r * 0.55)) { p.state = 'hide'; p.timer = 4 + Math.random() * (4 + lv * 0.5); } } else { yawT = Math.atan2(p.pos.x - ctx.pos.x, p.pos.z - ctx.pos.z) + Math.sin(t * 4 + p.id) * 0.9; } if (p.timer <= 0 && p.state !== 'hide') { p.state = 'move'; p.timer = 3; p.alert = Math.min(p.alert, 0.35); p.cover = null; p.offWant = kind === 'salmon' ? -0.5 : 0; } break;
        case 'hide': want = 0; p.hidden = true; if (p.timer <= 0) { p.hidden = false; p.state = 'move'; p.timer = 4; p.alert = 0.2; p.cover = null; p.offWant = kind === 'salmon' ? -0.45 : 0; if (F.inside < 1) p.yaw += 3; } break;
      }
      if (p.state !== 'hide') p.hidden = false;
      if (p.jink > 0) { p.jink -= dt; yawT = p.jinkYaw; want = k.burst * spd; }
      if (F.inside < 2.5 && p.state !== 'hide') { const e = 1.5, gx = env.preyField(p.pos.x + e, p.pos.z).inside - env.preyField(p.pos.x - e, p.pos.z).inside, gz = env.preyField(p.pos.x, p.pos.z + e).inside - env.preyField(p.pos.x, p.pos.z - e).inside; if (gx || gz) yawT = Math.atan2(gx, gz); }
      let dy = yawT - p.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); const tr = clamp(dy * 6, -7, 7) * (p.jink > 0 ? 2.4 : p.state === 'flee' ? 1 : 0.45); p.turn = tr; p.yaw += tr * dt; p.speed = damp(p.speed, want * (p.state === 'freeze' || p.state === 'hide' ? 1 : spd), p.jink > 0 ? 40 : 7, dt);
      p.pos.x += Math.sin(p.yaw) * p.speed * dt; p.pos.z += Math.cos(p.yaw) * p.speed * dt; if (p.state !== 'leap') p.off = damp(p.off, p.offWant, 2.2, dt);
      const surf = this.surface(p.pos); if (kind === 'salmon') { const bed = env.heightAt(p.pos.x, p.pos.z); p.pos.y = Math.max(surf + p.off, Math.min(surf - 0.12, bed + 0.22)); if (p.state === 'leap') p.pos.y = surf + p.off; } else p.pos.y = surf + p.off;
      this.pose(p, dt, t);
      // how brightly this animal stands out: motion for eyes, noise for ears
      const mv = clamp(p.speed / (k.walk * 1.5)); let g = night ? 0.05 + 0.95 * mv : kind !== 'salmon' ? 0.12 + 0.88 * mv : 0.42 + 0.58 * mv; if (kind === 'salmon') g *= lerp(1, 0.45, clamp((-p.off - 0.6) / 1.2)); if (p.state === 'leap') g = 1.5; if (p.hidden) g = ctx.stats.cover ? 0.16 : 0; if (p.ping > 0) { p.ping -= dt * 0.36; g = Math.max(g, p.ping); } if (p === ctx.target) g = Math.max(g, 0.5) * 1.3;
      g *= 1 - smooth(ctx.stats.range * 0.8, ctx.stats.range * 1.12, d); p.glow = damp(p.glow, g, g > p.glow ? 9 : 3.5, dt); p.noise = night ? p.glow : 0;
      if (this.marks && TRACKS[p.kind]) { p.markT = (p.markT || 0) + p.speed * dt; if (p.markT > (p.kind === 'sidewinder' ? 0.34 : 0.55)) { p.markT = 0; const j = p.id * TRAIL + ((p.mi = ((p.mi || 0) + 1) % TRAIL)); this.age[j] = 0; this.markPos[j].copy(p.pos); this.markYaw[j] = p.kind === 'sidewinder' ? p.yaw + 0.95 : 9; this.markPos[j].y += 0.03; } }
      this.show(p, ctx.camera);
    }
    if (this.marks) { for (let i = 0; i < this.age.length; i++) { this.age[i] += dt; const a = this.age[i], s = a < 14 ? 0.10 * (1 - a / 14) + 0.02 : 0; const y = this.markYaw[i]; if (y === 9) _m.makeScale(s, s, s).setPosition(this.markPos[i]); else _m.compose(this.markPos[i], _q.setFromEuler(_e.set(0, y, 0)), _s.set(s * 0.35, 1, s * 2.7)); // a snake leaves a ladder of slanted bars
  this.marks.setMatrixAt(i, _m); } this.marks.instanceMatrix.needsUpdate = true; }
    this.sources.length = 0; if (night) { const L = this.list.filter((p) => !p.caught && p.glow > 0.08).sort((a, b) => a.dist - b.dist); for (let i = 0; i < Math.min(8, L.length); i++) { const s = (this._src ||= Array.from({ length: 8 }, () => new THREE.Vector4()))[i]; s.set(L[i].pos.x, this.surface(L[i].pos), L[i].pos.z, Math.min(1, L[i].glow)); this.sources.push(s); } }
  }
  pose(p, dt, t) {
    const g = p.o.group; g.position.copy(p.pos); let pitch = 0; if (this.kind === 'salmon') pitch = p.state === 'leap' ? clamp(-p.leapV * 0.22, -0.9, 0.9) : 0; else { const e = 0.2, h1 = this.env.heightAt(p.pos.x + Math.sin(p.yaw) * e, p.pos.z + Math.cos(p.yaw) * e), h0 = this.env.heightAt(p.pos.x - Math.sin(p.yaw) * e, p.pos.z - Math.cos(p.yaw) * e); pitch = -Math.atan2(h1 - h0, 2 * e); } _e.set(pitch, p.yaw, 0); g.quaternion.setFromEuler(_e);
    const st = p.state === 'seek' ? 'move' : p.state; if (p.dist === undefined || p.dist < 120) p.o.update(dt, { speed: p.speed / p.sc, turn: p.turn, alert: clamp(p.alert), state: st, t: t + p.id * 3.7 });
  }
  show(p, camera) { const d = camera ? p.pos.distanceTo(camera.position) : p.dist || 10; const fov = camera ? Math.tan(camera.fov * 0.00873) : 0.5; p.o.lod?.(d * fov * 2); p.o.group.userData.glow = p.glow; const s = d * fov * 0.0055, on = s > p.o.length * p.sc * 0.22 && p.glow > 0.02 && !p.caught; p.mote.visible = on; if (on) { p.mote.position.copy(p.pos); p.mote.position.y += 0.05; p.mote.scale.set(s * 0.75, s * 0.7, s * 1.9); p.mote.rotation.y = p.yaw; p.mote.userData.glow = p.glow; } }
  pingAll(origin, r0, r1) { for (const p of this.list) { if (p.caught) continue; const d = p.pos.distanceTo(origin); if (d >= r0 && d < r1) p.ping = 1.35; } }
  setVisible(v) { this.list.forEach((p) => { p.o.group.visible = v && !(p.caught && p.gone > 0); p.mote.visible = false; }); }
  dispose() { this.list.forEach((p) => { this.env.scene.remove(p.o.group, p.mote); p.o.dispose?.(); }); if (this.marks) { this.env.scene.remove(this.marks); this.marks.geometry.dispose(); this.marks.dispose(); } this.moteGeo.dispose(); this.moteMat.dispose(); }
}
