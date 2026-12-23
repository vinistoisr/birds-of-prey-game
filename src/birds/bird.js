// Feather-level bird rig. Flight feathers hang off wing bones; body, neck and head share one skinned coat.
import * as THREE from 'three';
import { SPEC } from './species.js';
import { featherTexture, contourTexture, featherGeometry, featherMaterial, coatBuilder } from './feathers.js';
import { createPlumage } from './body.js';
import { createHead } from './head.js';
import { createWing } from './wings.js';
import { createLegs } from './legs.js';
import { mulberry, clamp, lerp, damp } from '../lib/noise.js';

const D = Math.PI / 180;
/** piecewise linear through legs = 0 (tucked), 0.3 (carrying), 1 (thrown forward) */
const key = (l, a, b, c) => (l < 0.3 ? lerp(a, b, l / 0.3) : lerp(b, c, (l - 0.3) / 0.7)) * D;

export function createBird(id, q = {}) {
  const S = SPEC[id], rnd = mulberry(S.seed); const group = new THREE.Group(); group.name = id;
  const body = new THREE.Group(); group.add(body); const a2c = (q.msaa ?? 4) > 0; const texH = (q.tex || 2048) >= 2048 ? 512 : 256;
  const owned = []; const keep = (o) => { owned.push(o); return o; };
  // ---- shared materials
  const cTex = contourTexture(5, texH / 4, (texH * 3) / 8); keep(cTex.map); keep(cTex.bump);
  const coatMat = keep(featherMaterial(cTex, { under: 0.9, rough: 0.82, trans: 0.22, a2c, sheen: 0.9, pattern: true, barFreq: S.barFreq, cut: 0.34 }));
  const fMat = (p, seed, n) => { const t = featherTexture(p, seed, texH / 4, texH); keep(t.map); keep(t.bump); return keep(featherMaterial(t, { under: p.under, rough: 0.6, trans: id === 'eagle' ? 0.26 : 0.5, a2c, sheen: 0.8, flight: n })); };
  const flightGeo = keep(featherGeometry(4, 9, 0.10, 0.02));
  // ---- coat, head, wings, legs
  const coat = createPlumage(S, q, coatMat, rnd, body); keep(coat.geo); keep(coat.skeleton);
  const head = coat.head, headRest = head.position.clone();
  const face = createHead(S, rnd, head, coat.pivot, coatMat, keep);
  const wingMats = { flightGeo, primMat: fMat(S.prim, 71, 9), secMat: fMat(S.sec, 72, 40), covMat: coatMat, rnd, keep };
  const wings = [1, -1].map((s) => { const w = createWing(S, q, s, wingMats); body.add(w.group); return w; });
  // ---- tail
  const T = S.tail, tailMat = fMat(S.tailF, 73, T.n), tail = new THREE.Group(); tail.position.set(...T.base); body.add(tail);
  const tIn = new THREE.InstancedMesh(flightGeo, tailMat, T.n); tIn.castShadow = tIn.receiveShadow = true; tIn.frustumCulled = false; tail.add(tIn); keep(tIn);
  const covers = [-1, 1].map((under) => { // upper and under tail coverts, fanning with the tail
    const c = coatBuilder(false), paint = { c: new THREE.Color(), fx: new THREE.Vector4() };
    const surf = { at: (s, x, out) => out.set(x * (1 - s * 0.4), under * (-0.009 + x * x * 2 + s * 0.012) + 0.002, 0.050 - s), flip: under < 0, h: 0.002, k: 0.002 };
    for (let row = 0; row < 4; row++) for (let j = 0; j < 9; j++) {
      const k = ((j + (row % 2) * 0.5) / 8.5) * 2 - 1, len = T.len * (0.24 + row * 0.06) * (1 - k * k * 0.35) * (0.9 + rnd() * 0.2);
      paint.c.copy(T.cov[0]).lerp(T.cov[1], rnd()); paint.fx.set(id === 'owl' ? 0.6 : 0, id === 'eagle' ? 0 : 0.2, 0, 0);
      c.feather(surf, 0.004 * row, k * T.w * 0.55, len, k * len * 0.12, 0, T.w * 0.46, 0.002 - row * 0.0005, 0.005 - row * 0.0009, 0.0008, paint);
    }
    const m = new THREE.Mesh(keep(c.build()), coatMat); m.castShadow = m.receiveShadow = true; tail.add(m); return m;
  });
  const P = new THREE.Vector3(), dr = new THREE.Vector3(), nr = new THREE.Vector3(), x = new THREE.Vector3(), y = new THREE.Vector3(), scl = new THREE.Vector3(), m4 = new THREE.Matrix4(); let lastSpread = -1;
  function poseTail(spread) {
    if (Math.abs(spread - lastSpread) < 1e-4) return; lastSpread = spread;
    for (let i = 0; i < T.n; i++) {
      const k = (i / (T.n - 1)) * 2 - 1, a = k * lerp(0.05, T.spread, spread); P.set(k * 0.020, 0.002 - Math.abs(k) * 0.007, 0); dr.set(Math.sin(a), 0, -Math.cos(a)); nr.set(-k * 0.08, 1, 0);
      x.crossVectors(nr, dr).normalize(); y.crossVectors(dr, x); const l = T.len * (1 - T.round * k * k); m4.makeBasis(x, y, dr).scale(scl.set(T.w, l, l)).setPosition(P); tIn.setMatrixAt(i, m4);
    }
    covers[0].scale.x = covers[1].scale.x = lerp(0.75, 1.7, spread); tIn.instanceMatrix.needsUpdate = true;
  }
  // ---- legs
  const { legs, poseFoot, soleH } = createLegs(S, q, body, coatMat, rnd, keep);
  const talonAnchor = new THREE.Object3D(); body.add(talonAnchor);

  // ---- pose
  const pose = { flapPhase: 0, flapAmp: 0, fold: 0, sweep: 0, tailSpread: 0.35, tailPitch: 0, tailRoll: 0, legs: 0, talons: 0, headYaw: 0, headPitch: 0, headRoll: 0, perch: 0, brake: 0, bank: 0, jaw: 0, ruffle: 0, grip: 0 };
  let t = rnd() * 10, blinkAt = t + 1.5 + rnd() * 3, perchZ = 0;
  const wa = [0, 1].map(() => ({ fold: 0, e0: 0, e1: 0, e2: 0, twist: 0, sweep: 0, flex: 0 }));
  // perched birds are never still: a shake that settles the feathers, a wing shrug, a tilted look, a bob to judge distance, a tail wag
  const idle = { at: t + 2, t0: -1, len: 1, kind: '', shake: 0, shrug: 0, tilt: 0, bob: 0, side: 0, wag: 0, look: 0 }, ACTS = id === 'owl' ? ['bob', 'tilt', 'shake', 'shrug', 'bob', 'look'] : ['look', 'shake', 'shrug', 'wag', 'tilt', 'look'], LEN = { shake: 1.5, shrug: 1.3, tilt: 2.2, bob: 2.4, wag: 1.0, look: 1.8 }; let sideSign = 1, was = 0;
  function idles(k) {
    idle.shake = idle.shrug = idle.tilt = idle.bob = idle.side = idle.wag = idle.look = 0; if (k < 0.95) { was = 0; return; }
    if (!was) { was = 1; idle.kind = 'shrug'; idle.t0 = t + 0.25; idle.len = LEN.shrug; idle.at = t + 4; } // settle the wings after landing
    if (t > idle.at) { idle.kind = ACTS[Math.floor(rnd() * ACTS.length)]; idle.t0 = t; idle.len = LEN[idle.kind]; idle.at = t + idle.len + 1.6 + rnd() * 4.5; sideSign = rnd() < 0.5 ? -1 : 1; }
    const u = (t - idle.t0) / idle.len; if (u < 0 || u > 1) return; const env = Math.sin(Math.PI * u), hold = Math.min(1, Math.min(u, 1 - u) * 5), h = hold * hold * (3 - 2 * hold);
    if (idle.kind === 'shake') { idle.shake = Math.sin(t * 46) * env * env; idle.shrug = env * 0.5; } else if (idle.kind === 'shrug') idle.shrug = env + Math.sin(u * 18) * env * 0.15; else if (idle.kind === 'tilt') idle.tilt = h * sideSign; else if (idle.kind === 'bob') { idle.bob = Math.sin(u * 12.6) * h; idle.side = Math.sin(u * 6.3) * h; } else if (idle.kind === 'wag') idle.wag = Math.sin(u * 25) * env; else idle.look = h * sideSign;
  }
  const anchor = new THREE.Vector3(), sole = new THREE.Vector3();
  function update(dt = 0) {
    t += dt; const p = pose; idles(p.perch); const ph = p.flapPhase + 0.24 * Math.sin(p.flapPhase), amp = p.flapAmp * (1 - p.perch); const br = p.brake;
    const down = Math.sin(ph), vel = Math.cos(ph); // vel<0 on the downstroke
    const up = Math.max(0, vel) * amp, push = Math.max(0, -vel) * amp, spread = 1 - Math.max(p.fold, p.perch); const breathe = Math.sin(t * 1.9) * 0.004; const dihedral = S.dihedral;
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, a = wa[i], free = (1 - p.perch) * (1 - p.fold) * (1 - amp * 0.6), tuck = clamp(-p.bank * s) * free, // the inner wing draws in on a turn, and gusts reach each wing at its own time
        g1 = (Math.sin(t * 1.9 + i * 2.1) * 0.6 + Math.sin(t * 4.3 + i * 4.4) * 0.4) * free, g2 = (Math.sin(t * 2.7 + i * 1.3) * 0.5 + Math.sin(t * 6.1 + i * 2.9) * 0.5) * free, bankLift = p.bank * s * 0.10, lag = Math.sin(ph - 0.55), lag2 = Math.sin(ph - 1.05), live = 1 - p.perch;
      a.fold = clamp(Math.max(p.fold, p.perch) + up * 0.20 + tuck * 0.16 - idle.shrug * 0.13 - Math.abs(idle.shake) * 0.03, 0, 1); a.sweep = p.sweep * -0.6 - up * 0.34 + push * 0.10 + br * 0.28;
      a.e0 = dihedral + (down * 0.62 + 0.07) * amp + bankLift + br * 0.35 + g1 * 0.018; a.e1 = dihedral * 0.5 + lag * amp * 0.62 + bankLift * 1.2 - up * 0.35 + br * 0.45 + g1 * 0.022; a.e2 = g2 * 0.035 + -0.02 + lag2 * amp * 0.60 + bankLift * 1.5 - up * 0.55 + br * 0.45 + breathe * live;
      a.twist = g2 * 0.045 - vel * amp * 0.24 + br * 0.75 - p.bank * s * 0.06; a.flex = 0.30 - vel * amp * 0.22 + br * 0.22 + Math.sin(t * 7 + i) * 0.015 * live * (1 - p.fold);
      wings[i].update(a);
      if (!i) wingMats.primMat.userData.trans.value = wingMats.secMat.userData.trans.value = 0.75 * (1 - 0.85 * a.fold);
    }
    wingMats.primMat.userData.bend.value.set(0.03 * spread, (0.13 + push * 0.30 - up * 0.26 + br * 0.24) * spread, 0.012 * spread * (1 - p.perch) * (1 + p.fold * 3), t); wingMats.secMat.userData.bend.value.set((-0.02 + push * 0.05 + br * 0.08) * spread, (-0.02 + push * 0.03 + br * 0.06) * spread, 0.008 * spread, t); tailMat.userData.bend.value.set(-0.04 + br * 0.16, -0.04 + br * 0.16, 0.008 * (1 - p.perch), t); // load curls the tips up on the downstroke and trails them on the way back
    poseTail(clamp(Math.max(p.tailSpread, br) * (1 - p.perch * 0.8))); { const free = (1 - p.perch) * (1 - p.fold); tail.rotation.set(p.tailPitch - br * 0.55 - 0.10 * p.perch + vel * amp * 0.05 + Math.sin(t * 2.3) * 0.02 * free, 0, p.tailRoll + Math.sin(t * 1.3 + 0.7) * 0.05 * free + idle.shake * 0.10); tail.rotation.y = idle.wag * 0.16 + idle.shake * 0.05; }
    const comp = S.comp * p.perch;
    body.rotation.set(-comp - br * 0.72 * (1 - p.perch) + (vel * 0.045 - 0.02) * amp, 0, idle.shake * 0.035); body.position.set(0, -down * amp * S.wing.prim * 0.13, perchZ * p.perch);
    const level = -body.rotation.x * lerp(0.55, 1, p.perch); // the neck keeps the eyes level
    coat.neck1.rotation.set(level * 0.12, p.headYaw * 0.18, 0); coat.neck2.rotation.set(level * 0.36 + p.headPitch * 0.3, p.headYaw * 0.34, p.headRoll * 0.3); head.rotation.set(level * 0.52 + p.headPitch * 0.7, p.headYaw * 0.48, p.headRoll * 0.7);
    if (p.perch > 0.95) { head.rotation.z += idle.tilt * 0.55 + idle.shake * 0.42; coat.neck2.rotation.z += idle.tilt * 0.18 + idle.shake * 0.14; head.rotation.y += idle.look * 0.5; coat.neck2.rotation.y += idle.look * 0.3; coat.neck1.rotation.z += idle.side * 0.16; head.rotation.z -= idle.side * 0.16; coat.neck1.rotation.x += idle.bob * 0.14; head.rotation.x -= idle.bob * 0.14; }
    face.jaw.rotation.x = p.jaw * 0.5;
    head.position.copy(headRest); head.position.z -= S.hunch * p.perch; head.position.y -= S.hunch * 0.3 * p.perch; // perched birds pull the head in
    // blink: the nictitating membrane sweeps across every few seconds
    if (t > blinkAt + 0.18) blinkAt = t + 2.5 + rnd() * 4;
    const bl = t > blinkAt ? Math.sin(((t - blinkAt) / 0.18) * Math.PI) : 0;
    for (let i = 0; i < face.lids.length; i++) { const l = face.lids[i]; l.visible = face.owl || bl > 0.05; if (face.owl) l.rotation.x = lerp(-0.62, 1.3, bl); /* owls keep a heavy upper lid */ else l.rotation.y = (i ? 1 : -1) * -(1 - bl) * 1.5; }
    // legs: angles are swings forward from straight down; the foot angle is pitch from flat
    const lg = clamp(p.legs), thighW = key(lg, -74, -8, 48), shinW = key(lg, -88, -18, 40), footW = key(lg, 165, 6, -62);
    anchor.set(0, 0, 0);
    for (const l of legs) {
      const hipX = lerp(-thighW, -16 * D - body.rotation.x, p.perch), ankX = lerp(thighW - shinW, 16 * D, p.perch), footX = lerp(footW - hipX - ankX, -body.rotation.x - hipX - ankX, p.perch);
      const held = clamp(p.grip * 40), inward = -Math.asin(clamp((Math.abs(l.hip.position.x) - p.grip) / (S.leg.thigh + S.leg.tarsus), 0, 0.8)); // feet close on what they carry
      l.hip.rotation.set(hipX, 0, l.s * lerp(lerp(0.02, 0.16, lg), inward, held) * (1 - p.perch)); l.ank.rotation.x = ankX; l.foot.rotation.set(footX, 0, -l.hip.rotation.z);
      poseFoot(l, lerp(key(lg, 40, 25, -6) , 0, p.perch) + p.talons * lerp(0.85, 0.3, p.perch) + clamp(p.grip * 40) * 0.25 * (1 - p.perch), 1 + 0.4 * lg * (1 - p.talons * 0.7) * (1 - p.perch), p.perch);
      l.foot.updateMatrix(); l.ank.updateMatrix(); l.hip.updateMatrix();
      sole.set(0, -soleH - S.leg.toe * 0.22, S.leg.toe * 0.18).applyMatrix4(l.foot.matrix).applyMatrix4(l.ank.matrix).applyMatrix4(l.hip.matrix); anchor.add(sole);
    }
    talonAnchor.position.copy(anchor.multiplyScalar(0.5));
  }
  // measure where the soles land when standing, so dims.stand and the perch offset are exact
  pose.perch = 1; update(0);
  const foot = new THREE.Vector3(); group.updateMatrixWorld(true); legs[0].foot.getWorldPosition(foot);
  const stand = -(foot.y - soleH); perchZ = -(foot.z + S.leg.toe * 0.14);
  pose.perch = 0; update(0);
  const W = S.wing;
  return { id, group, body, head, pose, update, talonAnchor, eyes: face.eyes, damp, dims: { span: 2 * (W.S[0] + W.hum + W.ulna + W.hand + W.prim * 0.8), length: S.lengthFront + T.len + 0.35, stand },
    dispose() { owned.forEach((o) => o.dispose?.()); } };
}
