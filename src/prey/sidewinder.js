// Sidewinder (Crotalus cerastes): small horned rattlesnake. The spine is placed from analytic curves every frame, one bone per station.
import * as THREE from 'three';
import { mulberry, fbm, clamp, lerp, smooth, damp } from '../lib/noise.js';
import { V, C, Builder, acquire, skinned } from './rig.js';

const LEN = 0.55, NECK = 0.030, END = 0.515, NB = 30, DS = (END - NECK) / (NB - 1);
const TONGUE = NB, RATTLE = NB + 1, HELD = 14;
const ST = Array.from({ length: NB }, (_, i) => NECK + i * DS);
const seeds = mulberry(341);

/** cross section along the body: [s from snout, half width, half height] */
const PROF = [
  [0, 0.0022, 0.0018], [0.0025, 0.0055, 0.0034], [0.007, 0.0080, 0.0048], [0.014, 0.0112, 0.0060], [0.021, 0.0128, 0.0064], [0.027, 0.0106, 0.0062], [0.034, 0.0074, 0.0062], [0.048, 0.0074, 0.0068],
  [0.10, 0.0102, 0.0090], [0.17, 0.0125, 0.0112], [0.26, 0.0130, 0.0118], [0.35, 0.0126, 0.0113], [0.43, 0.0103, 0.0095], [0.47, 0.0072, 0.0069], [0.50, 0.0055, 0.0054], [END, 0.0049, 0.0050],
];
function prof(s, k) {
  let i = 0; while (i < PROF.length - 2 && s > PROF[i + 1][0]) i++;
  return lerp(PROF[i][k], PROF[i + 1][k], clamp((s - PROF[i][0]) / (PROF[i + 1][0] - PROF[i][0])));
}
/** height of the body axis above the ground when resting on the belly */
const rest = (s) => prof(s, 2) * 0.80;
const RC = ST.map(rest);
/** point on the skin: a = 0 along the back, PI under the belly */
function surf(s, a, out, lift = 0) {
  const w = prof(s, 1), h = prof(s, 2), ca = Math.cos(a), sa = Math.sin(a);
  const head = smooth(0.036, 0.022, s);
  // flat belly; on the head a flat crown and a sharp jaw line
  let x = Math.sign(sa) * Math.pow(Math.abs(sa), lerp(0.95, 0.80, head)) * w, y = ca > 0 ? Math.pow(ca, lerp(0.95, 0.70, head)) * h : -Math.pow(-ca, 0.55) * h * 0.80;
  if (ca > 0.2) x *= 1 - head * 0.10 * smooth(0.2, 0.9, ca);
  return out.set(x + Math.sign(sa) * lift, y + ca * lift, -(s - NECK));
}
function weightsAt(s) {
  if (s <= NECK) return [[0, 1]];
  const f = clamp((s - NECK) / DS, 0, NB - 1), i = Math.min(NB - 2, Math.floor(f)), t = f - i;
  return [[i, 1 - t], [i + 1, t]];
}

// ---- skin textures: u = s along the body, v = around (0 back, 0.5 belly, 1 back) --
const rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const NV = 34; // scale rows around the body
function skinTextures(tw) {
  const th = tw / 4, col = new Uint8ClampedArray(tw * th * 4), hgt = new Float32Array(tw * th), nrm = new Uint8ClampedArray(tw * th * 4);
  const cream = rgb('#d9c59c'), sand = rgb('#bd9a68'), blot = rgb('#82603c'), rim = rgb('#5c432c'), belly = rgb('#e8ddc2'), stripe = rgb('#4a3322'), dk = rgb('#2e2117');
  const c = [0, 0, 0], mix = (d, t) => { if (t <= 0) return; const k = Math.min(1, t); c[0] += (d[0] - c[0]) * k; c[1] += (d[1] - c[1]) * k; c[2] += (d[2] - c[2]) * k; };
  const scaleLen = END / Math.round(END / 0.0046);
  for (let py = 0; py < th; py++) {
    const v = (py + 0.5) / th, a = v * Math.PI * 2, side = Math.min(v, 1 - v) * 2; // 0 back, 1 belly
    for (let px = 0; px < tw; px++) {
      const s = ((px + 0.5) / tw) * END, i = py * tw + px, head = smooth(0.040, 0.030, s);
      const n1 = fbm(s * 60 + 3, v * 14, 4), n2 = fbm(s * 320, v * 90 + 5, 3);
      c[0] = cream[0]; c[1] = cream[1]; c[2] = cream[2];
      mix(sand, smooth(0.34, 0.66, n1) * 0.9);
      // soft blotches down the back, smaller ones staggered along the flanks
      const bs = (s - 0.045) / 0.031, bi = Math.round(bs), dx = (bs - bi) * 0.031, jit = fbm(bi * 3.1, 2.2, 2) - 0.5;
      const back = Math.hypot(dx / (0.0105 + jit * 0.003), side / 0.33) + (n1 - 0.5) * 0.9;
      const tailK = smooth(0.43, 0.50, s);
      mix(rim, smooth(1.28, 1.02, back) * smooth(0.04, 0.06, s) * 0.55); mix(blot, smooth(1.08, 0.80, back) * smooth(0.04, 0.06, s));
      const fs = bs + 0.5, dx2 = (fs - Math.round(fs)) * 0.031;
      mix(blot, smooth(1.1, 0.6, Math.hypot(dx2 / 0.0062, (side - 0.56) / 0.11) + (n2 - 0.5) * 1.1) * 0.85 * smooth(0.05, 0.08, s));
      mix(dk, tailK * smooth(0.25, -0.1, Math.cos((s - 0.45) * 370)) * 0.85);
      // freckles
      mix(rim, smooth(0.64, 0.78, fbm(s * 520 + 11, v * 150, 2)) * 0.6 * smooth(0.006, 0.026, s));
      // head: dark stripe from the nostril through the eye to the jaw corner, pale lip line, two crown marks
      if (head > 0) {
        const sy = 0.20 + smooth(0.008, 0.034, s) * 0.17;
        mix(stripe, head * smooth(0.085, 0.045, Math.abs(side - sy) + (n2 - 0.5) * 0.06) * smooth(0.004, 0.007, s));
        mix(belly, head * smooth(0.40, 0.46, side - smooth(0.012, 0.034, s) * 0.10) * 0.9);
        mix(blot, head * smooth(1, 0.6, Math.hypot((s - 0.024) / 0.008, (side - 0.11) / 0.05)));
        mix(dk, smooth(0.0016, 0.0005, Math.abs(side - 0.50)) * 0 + smooth(0.020, 0.008, Math.abs(side - 0.50)) * smooth(0.030, 0.024, s) * 0.6);
      }
      mix(belly, smooth(0.62, 0.74, side + (n1 - 0.5) * 0.08));
      // scales: diamond rows with a keel along each one; broad plates under the belly
      const under = smooth(0.70, 0.74, side);
      let z = 0, tone = 1;
      const row = v * NV, sx = s / scaleLen;
      let best = 1e9, ex = 0, ey = 0, id = 0;
      for (let dr = -1; dr <= 1; dr++) {
        const rw = Math.floor(row) + dr, off = (((rw % 2) + 2) % 2) * 0.5, cl = Math.floor(sx - off + 0.5);
        const qx = sx - off - cl, qy = row - rw - 0.5, d = Math.abs(qx) * 0.92 + Math.abs(qy) * 0.66;
        if (d < best) { best = d; ex = qx; ey = qy; id = cl * 131 + rw * 7919; }
      }
      const jj = Math.sin(id * 12.9898) * 43758.5453, r = jj - Math.floor(jj);
      z = (1 - smooth(0.30, 0.56, best)) * 0.75 + smooth(0.20, 0.02, Math.abs(ey)) * smooth(0.55, 0.25, Math.abs(ex)) * 0.9 + ex * 0.25;
      tone = 1 + (r - 0.5) * 0.18 - smooth(0.42, 0.60, best) * 0.11 + smooth(0.16, 0.02, Math.abs(ey)) * smooth(0.45, 0.2, Math.abs(ex)) * 0.07;
      // the rows close up toward the snout: fade them out before they turn into streaks
      const nose = smooth(0.006, 0.022, s); z *= nose; tone = 1 + (tone - 1) * nose * lerp(1, 0.6, head);
      const plate = (s / (scaleLen * 1.5)) % 1;
      z = lerp(z, smooth(0, 0.14, plate) * (1 - plate * 0.5), under); tone = lerp(tone, 0.94 + plate * 0.08 - smooth(0.12, 0, plate) * 0.16, under);
      col[i * 4] = c[0] * tone; col[i * 4 + 1] = c[1] * tone; col[i * 4 + 2] = c[2] * tone; col[i * 4 + 3] = 255; hgt[i] = z * lerp(1, 0.7, head);
    }
  }
  const k = tw / 1024;
  for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) {
    const i = y * tw + x, dx = (hgt[y * tw + Math.min(tw - 1, x + 1)] - hgt[y * tw + Math.max(0, x - 1)]) * k, dy = (hgt[((y + 1) % th) * tw + x] - hgt[((y + th - 1) % th) * tw + x]) * k;
    const nx = -dx * 1.1, ny = -dy * 1.1, l = Math.hypot(nx, ny, 1);
    nrm[i * 4] = (nx / l) * 127.5 + 127.5; nrm[i * 4 + 1] = (ny / l) * 127.5 + 127.5; nrm[i * 4 + 2] = (1 / l) * 127.5 + 127.5; nrm[i * 4 + 3] = 255;
  }
  const tex = (data, srgb) => { const t = new THREE.DataTexture(data, tw, th, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  return { map: tex(col, true), normalMap: tex(nrm, false) };
}

function buildGeometry(q) {
  const body = new Builder(), hard = new Builder(), tongue = new Builder();
  const fine = { ultra: [220, 40], high: [180, 32], medium: [140, 24], low: [104, 16], mini: [88, 14] }[q.tier] || [150, 24];
  const [NS, NA] = fine, white = C('#ffffff'), p = V(), pa = V(), pb = V(), du = V(), dv = V(), n = V();
  // rings are closer on the head
  const sAt = (i) => { const k = Math.round(NS * 0.22); return i <= k ? (i / k) * 0.04 : 0.04 + ((i - k) / (NS - k)) * (END - 0.04); };
  body.grid(NS, NA, (i, j) => {
    const s = sAt(i), a = (j / NA) * Math.PI * 2;
    surf(s, a, p);
    surf(Math.min(END, s + 0.0012), a, pa); surf(Math.max(0, s - 0.0012), a, pb); du.subVectors(pa, pb); surf(s, a + 0.04, pa); surf(s, a - 0.04, pb); dv.subVectors(pa, pb);
    n.crossVectors(dv, du).normalize(); if (n.x * Math.sin(a) + n.y * Math.cos(a) < 0) n.negate();
    if (i === 0) n.set(0, 0, 1);
    return body.vert(p, n, white, weightsAt(s), 0, null, s / END, j / NA);
  });
  for (const [s, nz] of [[0, 1], [END, -1]]) {
    const c = surf(s, 0, V()).add(surf(s, Math.PI, V())).multiplyScalar(0.5);
    body.grid(1, NA, (i, j) => { surf(s, (j / NA) * Math.PI * 2, p); if (i) p.copy(c).z += nz * 0.0008; return body.vert(p, V(0, 0, nz), white, weightsAt(s), 0, null, s / END, j / NA); });
  }
  const headZ = (s) => NECK - s;
  for (const sx of [1, -1]) {
    // eye with a vertical slit pupil, under a raised scale horn
    const es = 0.0112, w = prof(es, 1), h = prof(es, 2), dir = V(sx, 0.34, 0.42).normalize();
    const c = V(sx * w * 0.80, h * 0.46, headZ(es)), t = V(0, 1, 0).cross(dir).normalize(), u = dir.clone().cross(t);
    const rot = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(t, u, dir));
    hard.blob(c, V(0.0031, 0.0031, 0.0028), 0, (d) => (d.z < 0.1 ? C('#6b5430') : Math.hypot(d.x / 0.20, d.y / 0.78) < 1 ? C('#050302') : Math.hypot(d.x, d.y) < 0.86 ? C('#c9a25a').lerp(C('#7a5524'), smooth(0, 0.8, d.y)) : C('#2a1d10')), rot, 28, 20);
    hard.blob(c.clone().addScaledVector(dir, 0.0027).addScaledVector(u, 0.0012).addScaledVector(t, -0.0007 * sx), V(0.00042, 0.00040, 0.0003), 0, C('#ffffff').multiplyScalar(1.8), null, 8, 6);
    const lid = Array.from({ length: 11 }, (_, i) => { const a = (-0.05 + (i / 10) * 1.1) * Math.PI; return c.clone().addScaledVector(t, Math.cos(a) * 0.0034).addScaledVector(u, Math.sin(a) * 0.0033).addScaledVector(dir, 0.0012); });
    hard.tube(lid, lid.map((_, i) => 0.0004 + 0.0007 * Math.sin((i / 10) * Math.PI)), 6, 0, () => C('#9c7d55'));
    // the horn: a flattened, pointed scale that leans up, out and back
    const base = c.clone().add(V(-sx * 0.0004, 0.0030, -0.0006));
    hard.tube([base, base.clone().add(V(sx * 0.0012, 0.0026, -0.0010)), base.clone().add(V(sx * 0.0024, 0.0045, -0.0030)), base.clone().add(V(sx * 0.0032, 0.0052, -0.0054))], [0.0019, 0.0013, 0.0007, 0.00008], 7, 0, (k) => C('#b3956a').lerp(C('#70553a'), k));
    // nostril and heat pit
    surf(0.0035, sx * 0.95, p, -0.0001); hard.blob(p, V(0.0006, 0.0006, 0.0008), 0, C('#140c06'), null, 8, 6);
    surf(0.0068, sx * 1.30, p, -0.0002); hard.blob(p, V(0.0006, 0.0008, 0.0011), 0, C('#20140a'), null, 8, 6);
    // mouth line
    const lip = [0.0012, 0.005, 0.010, 0.016, 0.022, 0.026].map((s, i) => surf(s, sx * (1.72 + 0.05 * Math.sin(i)), V(), -0.00015).clone());
    hard.tube(lip, [0.00025, 0.00038, 0.00042, 0.00042, 0.00035, 0.0002], 5, 0, () => C('#3c2617'));
  }
  // rattle: interlocking flattened segments
  const RL = [0.0046, 0.0050, 0.0050, 0.0047, 0.0043, 0.0036];
  let z = -(END - NECK) + 0.0022;
  RL.forEach((r, i) => {
    const q2 = [V(0, 0, z), V(0, 0, z - 0.0018), V(0, 0, z - 0.0044), V(0, 0, z - 0.0056)];
    hard.tube(q2, [r * 0.55, r, r * 0.86, r * 0.45], 12, RATTLE, (k) => C('#c4a878').lerp(C('#6a5236'), smooth(0.45, 1, k)).multiplyScalar(1 - i * 0.02), () => 0, 1.18);
    z -= 0.0050;
  });
  // forked tongue, rooted at the snout
  const tz = NECK - 0.001;
  const stem = [V(0, -0.0012, tz - 0.004), V(0, -0.0012, tz + 0.005), V(0, -0.0016, tz + 0.012)];
  tongue.tube(stem, [0.0006, 0.00055, 0.0005], 5, TONGUE, () => C('#2a1210'));
  for (const sx of [1, -1]) tongue.tube([stem[2], V(sx * 0.0016, -0.0019, tz + 0.017), V(sx * 0.0035, -0.0022, tz + 0.0215)], [0.00045, 0.00028, 0.00006], 4, TONGUE, () => C('#1c0b0a'));
  return { body, hard, tongue };
}

function build(q) {
  const { body, hard, tongue } = buildGeometry(q);
  const tw = { ultra: 2048, high: 2048, medium: 1024, low: 1024, mini: 512 }[q.tier] || 1024;
  const T = skinTextures(tw);
  const skin = new THREE.MeshStandardMaterial({ map: T.map, normalMap: T.normalMap, normalScale: new THREE.Vector2(0.9, 0.9), roughness: 0.55, metalness: 0, emissive: 0xffffff, emissiveMap: T.map, emissiveIntensity: 0.015 });
  // keels and scale edges flatten and the gloss dulls before they get small enough to sparkle
  const count = new THREE.Vector2(END / 0.0046, NV);
  skin.onBeforeCompile = (s) => {
    s.uniforms.uScales = { value: count };
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec2 uScales;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec2 sc = vNormalMapUv * uScales; float fade = smoothstep(0.22, 0.75, length(fwidth(sc)));
  normal = normalize(mix(normal, nonPerturbedNormal, fade)); roughnessFactor = mix(roughnessFactor, 0.82, fade); }`);
  };
  skin.customProgramCacheKey = () => 'sidewinder-skin';
  const hardM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3 });
  const tongueM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 });
  const res = { geo: { body: body.geometry(), hard: hard.geometry(), tongue: tongue.geometry() }, mat: { skin, hard: hardM, tongue: tongueM } };
  res.owned = [...Object.values(res.geo), ...Object.values(res.mat), ...Object.values(T)];
  return res;
}

// ---- motion -----------------------------------------------------------------
// Sidewinding: each station is set down for part of the cycle, stays put in the world, then lifts and moves ahead by one stride.
const LAMBDA = 0.31, UZ = 0.68, UX = Math.sqrt(1 - UZ * UZ), DUTY = 0.56, ROUND = 0.14, STRIDE = 2 * UZ * LAMBDA * (1 - DUTY), LIFT = 0.020;
/** forward offset over one cycle, in strides: a triangle wave with rounded corners (the rounding is done in the air) */
function stepZ(f) {
  const d = DUTY, w = ROUND, down = -1, up = d / (1 - d);
  if (f > 1 - w) f -= 1;
  if (f < w) { const x = f + w; return d / 2 - up * w + up * x + (down - up) * x * x / (4 * w); }
  if (f < d - w) return d / 2 - f;
  if (f < d + w) { const x = f - (d - w); return d / 2 - (d - w) + down * x + (up - down) * x * x / (4 * w); }
  return -d / 2 + up * (f - d);
}
function liftAt(f) {
  const a = DUTY - ROUND, len = 1 - a + ROUND; let x = f - a; if (x < 0) x += 1;
  return x < len ? Math.pow(Math.sin(Math.PI * x / len), 1.3) : 0;
}

export function createSidewinder(q) {
  const handle = acquire(`sidewinder-${q.tier}-${q.msaa}`, () => build(q)), r = handle.res;
  const group = new THREE.Group(), root = new THREE.Bone(), list = [];
  for (let i = 0; i < NB; i++) { const b = i ? new THREE.Bone() : root; b.name = 's' + i; b.userData.bind = V(0, 0, -(ST[i] - NECK)); list.push(b); }
  const tongueB = new THREE.Bone(), rattleB = new THREE.Bone(); tongueB.name = 'tongue'; rattleB.name = 'rattle';
  tongueB.userData.bind = V(0, -0.0012, NECK - 0.004); rattleB.userData.bind = V(0, 0, -(END - NECK)); list.push(tongueB, rattleB);
  // every bone hangs straight from the group and is placed in group space each frame
  for (const b of list) { group.add(b); b.position.copy(b.userData.bind); }
  group.updateMatrixWorld(true);
  const skel = new THREE.Skeleton(list);
  const make = (geo, mat, o) => { const m = skinned(geo, mat, skel, root, group, 0.6, o); m.boundingSphere.center.set(0, 0.03, 0); return m; };
  make(r.geo.body, r.mat.skin);
  const hardMesh = make(r.geo.hard, r.mat.hard);
  const tongueMesh = make(r.geo.tongue, r.mat.tongue, { solid: false, cast: false });

  const P = Array.from({ length: NB }, () => V()), W = Array.from({ length: NB }, () => V()), T = Array.from({ length: NB }, () => V()), U = Array.from({ length: NB }, () => V());
  const G = V(0, 0.020, 0);
  const headDir = V(), side = V(), up = V(), tmp = V(), mat = new THREE.Matrix4(), dirs = { wind: V(), coil: V(), held: V() };
  const weight = { wind: 0, coil: 0, held: 0 };
  const seed = seeds() * 40, hand = seeds() > 0.5 ? 1 : -1;
  let phase = seeds(), time = seed, turn = 0, ct = 0, strike = 0, hide = 0, spdS = 0, first = true, wasCaught = false, near = true;

  /** body axis while sidewinding. hand mirrors which side leads. */
  function wind(out, turnK) {
    for (let i = 0; i < NB; i++) {
      const s = ST[i] - LEN * 0.47; let f = (phase - ST[i] / LAMBDA) % 1; if (f < 0) f += 1;
      const lift = liftAt(f) * LIFT * smooth(0.0, 0.07, ST[i]) * smooth(LEN, LEN - 0.09, ST[i]);
      // head to tail runs along (UX, UZ) where planted, and the whole pattern leans by the stride per wavelength
      out[i].set(hand * UX * s + turnK * s * s * 0.8, RC[i] + lift, (UZ - STRIDE / LAMBDA) * s + STRIDE * stepZ(f));
    }
    // the head is carried just clear of the ground, the neck easing down behind it
    for (let i = 0; i < 6; i++) out[i].y += 0.011 * (1 - smooth(0, 5, i));
    headDir.set(-hand * 0.30 - turn * 0.10, 0.02, 1).normalize();
  }
  /** a coil walked out from the head: neck in an S, then one and a quarter loops, then the tail */
  function coil(out, alert, sink) {
    let x = 0, y = 0, z = 0, th = 0, prevS = NECK, cx = 0, cz = 0, n = 0, base = 0;
    const breathe = Math.sin(time * 1.7) * 0.02;
    out[0].set(0, 0, 0);
    for (let i = 0; i < NB; i++) {
      const s = ST[i], ds = s - prevS, m = prevS + ds / 2; prevS = s;
      // yaw of the headward direction: loose S in the neck, then steady turning into loops that widen toward the tail
      const loop = smooth(0.085, 0.15, m), R = lerp(0.030, 0.066, smooth(0.14, 0.45, m));
      th += ds * hand * (loop / R + alert * 34 * Math.sin((m - 0.03) / 0.13 * Math.PI * 2) * (1 - loop) + (1 - alert) * 9 * (1 - loop));
      // pitch of the headward direction: the raised neck climbs from the coil and levels off at the head
      const climb = alert * (1.20 * Math.sin(Math.PI * clamp((m - 0.040) / 0.105))) + (1 - alert) * 0.10 * Math.sin(Math.PI * clamp((m - 0.035) / 0.10));
      const c = Math.cos(climb), tailUp = alert * smooth(0.455, 0.505, m) * 0.85;
      x -= Math.sin(th) * c * ds; y -= Math.sin(climb) * ds; z -= Math.cos(th) * c * ds; y += Math.sin(tailUp) * ds;
      out[i].set(x, y, z);
      if (s > 0.13 && s < 0.46) { cx += x; cz += z; base += y; n++; }
    }
    cx /= n; cz /= n; base /= n;
    for (let i = 0; i < NB; i++) {
      const s = ST[i], p = out[i];
      p.x -= cx; p.z -= cz; p.y = p.y - base + RC[i] * (1 + breathe);
      // the neck never goes under the loop it lies across
      if (s < 0.13) p.y = Math.max(p.y, RC[i] + (1 - alert) * 0.014 * smooth(0.13, 0.08, s) + (1 - alert) * 0.004);
      if (sink > 0.001) {
        const wig = Math.sin(time * 17 - s * 60) * (1 - smooth(0.85, 1, sink)) * smooth(0, 0.25, sink);
        p.x += wig * 0.005; p.z += wig * 0.003;
        p.y -= sink * ((i < 4 ? RC[i] * 1.2 : RC[i] * 1.95 - 0.0016 * Math.sin(s * 31)) + (1 - alert) * (0.004 + 0.014 * smooth(0.13, 0.08, s)));
      }
    }
    headDir.set(0, alert * -0.06, 1).normalize();
  }
  /** held at mid-body: the held piece runs along +Z through G, both ends hang */
  function held(out) {
    const fight = Math.exp(-ct / 2.6) * (0.4 + 0.6 * smooth(-0.3, 0.5, Math.sin(ct * 3.3 + 1.1))), limp = smooth(1.0, 5.0, ct);
    out[HELD].copy(G);
    for (let dir = -1; dir <= 1; dir += 2) { // -1 toward the head, +1 toward the tail
      let x = G.x, y = G.y, z = G.z;
      const span = dir < 0 ? HELD : NB - 1 - HELD;
      for (let k = 1; k <= span; k++) {
        const i = HELD + dir * k, d = k * DS - DS / 2, free = smooth(0.020, 0.075, d);
        const droop = smooth(0.018, 0.13, d) * (1.42 - 0.75 * fight + 0.3 * fight * Math.sin(time * 6.5 + dir * 1.7));
        const pitch = -droop + free * (fight * 0.75 * Math.sin(time * 9.5 - d * 24 + dir) + limp * (0.22 * Math.sin(d * 31 + dir * 2.0) + 0.10 * Math.sin(time * 1.6 - d * 9 + dir)));
        const yaw = free * (fight * 1.25 * Math.sin(time * 11 - d * 21 + dir * 2.1) + (1 - limp) * 0.25 * Math.sin(time * 3 - d * 12) + limp * (0.95 * Math.sin(d * 24 + dir * 1.3) + 0.30 * Math.sin(time * 1.3 - d * 8 + dir)));
        const c = Math.cos(pitch);
        x += Math.sin(yaw) * c * DS; y += Math.sin(pitch) * DS; z += -dir * Math.cos(yaw) * c * DS;
        out[i].set(x, y, z);
      }
    }
    headDir.subVectors(out[0], out[1]).normalize();
    headDir.y += 0.25 * fight; headDir.normalize();
  }

  const add = (w, key) => { for (let i = 0; i < NB; i++) P[i].addScaledVector(W[i], w); dirs[key].copy(headDir); };
  const bez = (b, p, t, u) => { mat.makeBasis(side.crossVectors(u, t).normalize(), tmp.crossVectors(t, side).normalize(), t); b.quaternion.setFromRotationMatrix(mat); b.position.copy(p); };

  function update(dt, st) {
    time += dt; turn = damp(turn, clamp(st.turn || 0, -5, 5), 8, dt);
    const state = st.state || 'move', alert = st.alert || 0, spd = Math.max(0, st.speed || 0);
    const isHeld = state === 'caught'; if (isHeld) { ct = wasCaught ? ct + dt : 0; wasCaught = true; } else wasCaught = false;
    const moving = !isHeld && (state === 'move' || state === 'flee') && spd > 0.03;
    const k = first ? 1e3 : 7, sdt = first ? 1 : dt;
    weight.wind = damp(weight.wind, moving ? 1 : 0, k, sdt); weight.held = damp(weight.held, isHeld ? 1 : 0, first ? k : 14, sdt); weight.coil = Math.max(0, 1 - weight.wind - weight.held);
    strike = damp(strike, state === 'freeze' ? smooth(0.3, 0.65, alert) : 0, first ? 1e3 : 6, sdt);
    hide = damp(hide, state === 'hide' ? 1 : 0, first ? 1e3 : 2.6, sdt);
    spdS = damp(spdS, spd, 8, sdt);
    first = false;
    // the pattern advances one stride per cycle, which is what keeps the planted stations still
    if (moving) phase = (phase + dt * spd / STRIDE) % 1;

    for (let i = 0; i < NB; i++) P[i].set(0, 0, 0);
    let total = 0;
    if (weight.wind > 0.002) { wind(W, clamp(turn, -4, 4) * 0.22); add(weight.wind, 'wind'); total += weight.wind; }
    if (weight.coil > 0.002) { coil(W, strike * (1 - hide), hide); add(weight.coil, 'coil'); total += weight.coil; }
    if (weight.held > 0.002) { held(W); add(weight.held, 'held'); total += weight.held; }
    headDir.set(0, 0, 0);
    if (weight.wind > 0.002) headDir.addScaledVector(dirs.wind, weight.wind);
    if (weight.coil > 0.002) headDir.addScaledVector(dirs.coil, weight.coil);
    if (weight.held > 0.002) headDir.addScaledVector(dirs.held, weight.held);
    headDir.normalize();
    for (let i = 0; i < NB; i++) P[i].multiplyScalar(1 / total);

    // head movement on top: a slow look when resting, aim when coiled
    const look = weight.coil * (1 - hide) * (strike * 0.10 * Math.sin(time * 2.3) + (1 - strike) * 0.22 * Math.sin(time * 0.5 + seed));
    headDir.x += look; headDir.normalize();

    // frames: tangents toward the head, the up vector carried along the body from the middle so it cannot flip
    for (let i = 0; i < NB; i++) T[i].subVectors(P[Math.max(0, i - 1)], P[Math.min(NB - 1, i + 1)]).normalize();
    if (weight.held > 0.999) T[HELD].set(0, 0, 1);
    const roll = weight.held * Math.exp(-ct / 2.6) * 0.5 * Math.sin(time * 8);
    U[HELD].set(0, 1, 0).addScaledVector(T[HELD], -T[HELD].y).normalize();
    for (let i = HELD - 1; i >= 0; i--) U[i].copy(U[i + 1]).addScaledVector(T[i], -U[i + 1].dot(T[i])).normalize();
    for (let i = HELD + 1; i < NB; i++) U[i].copy(U[i - 1]).addScaledVector(T[i], -U[i - 1].dot(T[i])).normalize();
    for (let i = 1; i < NB; i++) {
      if (i !== HELD && roll) U[i].applyAxisAngle(T[i], roll * smooth(1, 9, Math.abs(i - HELD)) * Math.sign(HELD - i));
      bez(list[i], P[i], T[i], U[i]);
    }
    // the head keeps its own aim and stays upright
    up.set(0, 1, 0).lerp(U[0], weight.held).normalize();
    bez(list[0], P[0], headDir, up);

    // tongue flicks, faster when moving or threatened
    const rate = 0.42 + weight.wind * 0.5 + strike * 0.5, fc = (time * rate + seed) % 1, out = smooth(0.0, 0.05, fc) * smooth(0.26, 0.20, fc) * (1 - weight.held * smooth(1, 3, ct));
    tongueMesh.visible = near && out > 0.01;
    tongueB.quaternion.copy(list[0].quaternion);
    tongueB.position.set(0, -0.0012, NECK - 0.004).applyQuaternion(list[0].quaternion).add(list[0].position);
    tongueB.scale.set(1, 1, Math.max(0.02, out)); tongueB.rotateX(0.35 * Math.sin(time * 34) * out);
    // rattle rides the tail end and buzzes
    const buzz = Math.max(strike * (1 - hide), weight.held * Math.exp(-ct / 2.0));
    rattleB.position.copy(P[NB - 1]); rattleB.quaternion.copy(list[NB - 1].quaternion);
    if (buzz > 0.01) { rattleB.rotateY(buzz * 0.30 * Math.sin(time * 163)); rattleB.rotateX(buzz * 0.12 * Math.sin(time * 211)); rattleB.position.x += buzz * 0.0012 * Math.sin(time * 190); }
  }
  update(0, { speed: 0, state: 'move' });
  let dead = false;
  return {
    group, kind: 'sidewinder', length: LEN, update,
    lod(d) { near = d <= 9; if (!near) tongueMesh.visible = false; hardMesh.castShadow = d < 12; },
    dispose() { if (dead) return; dead = true; skel.dispose(); handle.release(); group.removeFromParent(); },
  };
}
