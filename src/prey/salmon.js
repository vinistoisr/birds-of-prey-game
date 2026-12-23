// Spawning male sockeye salmon (Oncorhynchus nerka): humped crimson body, olive green head, hooked kype, golden eye.
import * as THREE from 'three';
import { mulberry, fbm, vnoise, clamp, lerp, smooth, damp } from '../lib/noise.js';
import { V, C, Builder, makeBones, skinDetail, acquire, skinned } from './rig.js';

const LEN = 0.75, NOSE = 0.375;
const seeds = mulberry(77), PECS = [['pecL', 1], ['pecR', -1]];
const NB = 13, ZB = Array.from({ length: NB }, (_, i) => 0.30 - (i / (NB - 1)) * 0.63); // spine bone stations, head to tail
/** linear blend between the two nearest spine bones */
function spineW(z) {
  const f = clamp((ZB[0] - z) / (ZB[0] - ZB[NB - 1])) * (NB - 1), i = Math.min(NB - 2, Math.floor(f)), t = f - i;
  return [[i, 1 - t], [i + 1, t]].filter((w) => w[1] > 0.001);
}
const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
/** s = metres back from the snout tip: [s, top, bottom, halfWidth] */
const PROF = [
  [0.000, -0.004, -0.017, 0.002], [0.010, 0.012, -0.017, 0.0085], [0.028, 0.022, -0.013, 0.0125], [0.060, 0.034, -0.016, 0.019], [0.100, 0.050, -0.043, 0.028],
  [0.150, 0.071, -0.064, 0.035], [0.190, 0.096, -0.076, 0.039], [0.235, 0.115, -0.083, 0.041], [0.300, 0.112, -0.083, 0.041], [0.370, 0.092, -0.076, 0.038],
  [0.440, 0.072, -0.064, 0.032], [0.520, 0.050, -0.045, 0.023], [0.590, 0.031, -0.030, 0.013], [0.625, 0.028, -0.028, 0.0085], [0.652, 0.022, -0.022, 0.0016],
];
const SEND = PROF[PROF.length - 1][0];
function prof(s) {
  let i = 0; while (i < PROF.length - 2 && s > PROF[i + 1][0]) i++;
  const t = clamp((s - PROF[i][0]) / (PROF[i + 1][0] - PROF[i][0])), g = (k) => PROF[clamp(k, 0, PROF.length - 1)];
  return [1, 2, 3].map((j) => cr(g(i - 1)[j], g(i)[j], g(i + 1)[j], g(i + 2)[j], t));
}
/** gill cover trailing edge: distance from snout as a function of v (0 back, 1 belly) */
const opercle = (v) => 0.158 + 0.030 * Math.sin(clamp((v - 0.18) / 0.78) * Math.PI) - 0.02 * smooth(0.8, 1, v);
const EYE_S = 0.064, EYE_Y = 0.013;
// bones after the spine: jaw, pectorals, gill covers, dorsal and tail fin membranes
const JAW = NB, PEC_L = NB + 1, OP_L = NB + 3, DORSAL = NB + 5, TAIL = NB + 6;
const GRIP_Z = -0.0375; // where the talons hold, in body space
/** point on the body surface: s from snout, a around (0 top, PI belly), sculpted gill cover, jaw and eye socket */
function surf(s, a, out, lift = 0) {
  const [top, bot, w] = prof(s), cy = (top + bot) / 2, hh = (top - bot) / 2, ca = Math.cos(a), sa = Math.sin(a), v = a <= Math.PI ? a / Math.PI : 2 - a / Math.PI;
  const sh = lerp(0.86, 0.78, smooth(0.15, 0.3, s)); // flank flatness
  let x = Math.sign(sa) * Math.pow(Math.abs(sa), sh) * w * 1.16, y = cy + Math.sign(ca) * Math.pow(Math.abs(ca), 0.95) * hh;
  let k = 1;
  const op = opercle(v), inOp = smooth(0.14, 0.2, v) * smooth(0.99, 0.9, v);
  if (s < op) k += 0.075 * inOp * smooth(op - 0.05, op - 0.002, s); else k -= 0.02 * inOp * smooth(op + 0.014, op + 0.001, s);
  const de = Math.hypot(s - EYE_S, y - EYE_Y); k -= 0.10 * smooth(0.017, 0.006, de) - 0.06 * smooth(0.019, 0.011, de) * smooth(0.008, 0.013, de);
  return out.set(x * k + Math.sign(sa) * lift, y + ca * lift, NOSE - s);
}

// ---- skin textures, painted in body coordinates (u = s, v = back to belly) --
function skinTextures(tw) {
  const th = tw / 2, col = new Uint8ClampedArray(tw * th * 4), rm = new Uint8ClampedArray(tw * th * 4), hgt = new Float32Array(tw * th), nrm = new Uint8ClampedArray(tw * th * 4);
  const rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const red = rgb('#a82a22'), deep = rgb('#4e1a20'), bright = rgb('#c94a2c'), pink = rgb('#b8786a'), olive = rgb('#5c7040'), dolive = rgb('#1f2e1e'), jaw = rgb('#c6c2ae'), lime = rgb('#86905a'), dusk = rgb('#3f3f2c'), brick = rgb('#80241c'), rose = rgb('#b4574e'), slate = rgb('#2c2a22');
  const mix = (c, d, t) => { if (t <= 0) return; const k = Math.min(1, t); c[0] += (d[0] - c[0]) * k; c[1] += (d[1] - c[1]) * k; c[2] += (d[2] - c[2]) * k; };
  const rnd = mulberry(7), c = [0, 0, 0];
  for (let py = 0; py < th; py++) {
    const v = (py + 0.5) / th;
    for (let px = 0; px < tw; px++) {
      const s = ((px + 0.5) / tw) * SEND, i = py * tw + px, [top, bot] = prof(s), arc = v * (top - bot) * 1.35;
      const n1 = fbm(s * 40, v * 9, 4), n2 = fbm(s * 190 + 7, v * 46, 3);
      c[0] = red[0]; c[1] = red[1]; c[2] = red[2];
      const n3 = fbm(s * 13 + 4, v * 3.2 + 2, 4), n4 = fbm(s * 75 + 1, v * 21, 3);
      mix(c, brick, smooth(0.42, 0.66, n3)); mix(c, rose, smooth(0.52, 0.72, fbm(s * 19 + 40, v * 5.5, 4)) * 0.7 * smooth(0.3, 0.6, v));
      mix(c, deep, smooth(0.40, 0.08, v) * 0.85 + (n1 - 0.5) * 1.2); mix(c, bright, smooth(0.45, 0.62, v) * smooth(0.9, 0.7, v) * 0.5 + (fbm(s * 22 + 9, v * 6, 3) - 0.55) * 1.6); mix(c, slate, smooth(0.22, 0.02, v + (n4 - 0.5) * 0.14) * 0.8);
      mix(c, pink, smooth(0.76, 0.97, v + (n4 - 0.5) * 0.18) * 0.9); mix(c, dusk, smooth(0.54, 0.64, s + (n4 - 0.5) * 0.05) * 0.8); mix(c, dolive, smooth(0.13, 0.0, v) * 0.55);
      // head
      const edge = opercle(v) + (n1 - 0.5) * 0.04, head = smooth(edge + 0.045, edge - 0.018, s + (n4 - 0.5) * 0.035);
      if (head > 0) {
        const h = olive.slice(); mix(h, dolive, smooth(0.34, 0.12, v) + (n1 - 0.55) * 1.8); mix(h, lime, smooth(0.35, 0.55, v) * smooth(0.8, 0.6, v) * 0.55);
        mix(h, jaw, smooth(0.66, 0.84, v + (n2 - 0.5) * 0.12)); mix(h, jaw, smooth(0.022, 0.004, s) * 0.3); mix(h, red, smooth(0.11, 0.19, s) * smooth(0.45, 0.65, v) * smooth(0.82, 0.7, v) * 0.5);
        mix(c, h, head);
      }
      const k = 0.86 + n2 * 0.28; c[0] *= k; c[1] *= k; c[2] *= k;
      // scales: overlapping rows, none on the head
      let z = 0, rough = 0.34, metal = 0.2;
      const sc = 0.0064, row = Math.floor(arc / (sc * 0.8)), sx = s / sc + (row & 1) * 0.5;
      let best = -1, id = 0, rr = 0;
      for (let dc = -1; dc <= 1; dc++) for (let dr = -1; dr <= 1; dr++) {
        const rw = row + dr, col0 = Math.floor(s / sc + (rw & 1) * 0.5) + dc, cx = col0 + 0.5 - (rw & 1) * 0.5, cy = (rw + 0.5) * 0.8;
        const ex = s / sc - cx, ey = (arc / sc - cy) * 1.05, d2 = ex * ex + ey * ey;
        if (d2 < 0.5476 && (best < 0 || cx < best)) { best = cx; id = col0 * 131 + rw * 7919; rr = Math.sqrt(d2) / 0.74; }
      }
      const scaled = (1 - head) * smooth(0.62, 0.585, s);
      if (best >= 0 && scaled > 0) {
        const j = vnoise(id * 0.37, id * 0.11);
        z = scaled * (1.25 * (s / sc - best + 0.75) - smooth(0.74, 1, rr) * 0.9);
        const tone = 1 + scaled * ((j - 0.5) * 0.34 - smooth(0.72, 1, rr) * 0.22 + smooth(0.6, 0.1, rr) * 0.06); c[0] *= tone; c[1] *= tone; c[2] *= tone;
        rough += (j - 0.5) * 0.3; metal += (j - 0.4) * 0.35;
        const glint = scaled * smooth(0.72, 0.95, vnoise(id * 1.7, id * 0.53)) * smooth(0.85, 0.3, rr) * smooth(0.2, 0.45, v);
        if (glint > 0) { c[0] += (228 - c[0]) * glint * 0.3; c[1] += (170 - c[1]) * glint * 0.3; c[2] += (150 - c[2]) * glint * 0.3; rough -= glint * 0.16; metal += glint * 0.3; }
      }
      // lateral line
      const ll = v - (0.46 - 0.05 * smooth(0.16, 0.45, s) + 0.06 * smooth(0.45, 0.62, s));
      if (head < 0.5 && Math.abs(ll) < 0.012) { const dot = smooth(0.012, 0.003, Math.abs(ll)) * (0.55 + 0.45 * Math.sin((s / sc) * 6.283)); c[0] *= 1 - dot * 0.22; c[1] *= 1 - dot * 0.28; c[2] *= 1 - dot * 0.22; z += dot * 0.8; }
      // head detail: gill cover rim and striations, mouth line, pores
      if (s < 0.22) {
        const d = s - opercle(v), on = smooth(0.14, 0.2, v) * smooth(0.99, 0.9, v);
        const groove = smooth(0.0045, 0.0, Math.abs(d - 0.002)) * on; c[0] *= 1 - groove * 0.38; c[1] *= 1 - groove * 0.42; c[2] *= 1 - groove * 0.4; z -= groove * 2.5;
        const pre = smooth(0.0022, 0.0, Math.abs(s - (opercle(v) - 0.036 + 0.012 * v))) * smooth(0.25, 0.4, v) * smooth(0.86, 0.7, v); c[0] *= 1 - pre * 0.35; c[1] *= 1 - pre * 0.35; c[2] *= 1 - pre * 0.35; z -= pre * 1.2;
        z += head * on * Math.sin(Math.hypot(s - 0.11, (v - 0.45) * 0.14) * 1300) * 0.18 * smooth(0.11, 0.15, s);
        const mouth = smooth(0.0024, 0.0, Math.abs(prof(s)[1] + (1 - Math.cos(v * Math.PI)) * 0.5 * (prof(s)[0] - prof(s)[1]) - (-0.008 - 0.20 * s))) * smooth(0.11, 0.10, s);
        c[0] *= 1 - mouth * 0.75; c[1] *= 1 - mouth * 0.75; c[2] *= 1 - mouth * 0.75; z -= mouth * 2;
        if (head > 0.5) { z += (n2 - 0.5) * 0.5; rough += 0.04; metal *= 0.6; }
      }
      // spots on the back and crown, a few down the flank
      { const f = 1 - 0.75 * smooth(0.66, 0.80, vnoise(s * 165, v * 44)) * smooth(0.40, 0.14, v) - 0.35 * smooth(0.80, 0.90, vnoise(s * 300 + 5, v * 90)) * smooth(0.75, 0.4, v); c[0] *= f; c[1] *= f; c[2] *= f; }
      col[i * 4] = c[0]; col[i * 4 + 1] = c[1]; col[i * 4 + 2] = c[2]; col[i * 4 + 3] = 255; hgt[i] = z;
      rm[i * 4] = 0; rm[i * 4 + 1] = clamp(rough) * 255; rm[i * 4 + 2] = clamp(metal) * 255; rm[i * 4 + 3] = 255;
    }
  }
  const k = tw / 1024;
  for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) {
    const i = y * tw + x, dx = (hgt[y * tw + Math.min(tw - 1, x + 1)] - hgt[y * tw + Math.max(0, x - 1)]) * 0.5 * k, dy = (hgt[Math.min(th - 1, y + 1) * tw + x] - hgt[Math.max(0, y - 1) * tw + x]) * 0.5 * k;
    const nx = -dx * 0.9, ny = -dy * 0.9, l = Math.hypot(nx, ny, 1);
    nrm[i * 4] = (nx / l) * 127.5 + 127.5; nrm[i * 4 + 1] = (ny / l) * 127.5 + 127.5; nrm[i * 4 + 2] = (1 / l) * 127.5 + 127.5; nrm[i * 4 + 3] = 255;
  }
  const tex = (data, srgb) => { const t = new THREE.DataTexture(data, tw, th, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  return { map: tex(col, true), normalMap: tex(nrm, false), rm: tex(rm, false) };
}

/** fin atlas: membrane with branching rays; u across the rays, v from root to edge */
function finTexture(size) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size; const g = cv.getContext('2d'), rnd = mulberry(19); const N = 512; g.scale(size / N, size / N);
  const gr = g.createLinearGradient(0, N, 0, 0); gr.addColorStop(0, 'rgba(142,42,30,.96)'); gr.addColorStop(0.45, 'rgba(150,46,32,.58)'); gr.addColorStop(1, 'rgba(70,44,34,.42)'); g.fillStyle = gr; g.fillRect(0, 0, N, N);
  for (let i = 0; i < 17; i++) {
    const x = ((i + 0.5) / 17) * N + (rnd() - 0.5) * 5;
    const ray = (x0, y0, x1, y1, w) => { g.lineCap = 'round'; g.strokeStyle = 'rgba(50,14,10,.9)'; g.lineWidth = w + 1.6; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.strokeStyle = 'rgba(226,132,86,.97)'; g.lineWidth = w * 0.55; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
    ray(x, N, x, N * 0.5, 8); ray(x, N * 0.5, x - 7, N * 0.24, 4.6); ray(x, N * 0.5, x + 7, N * 0.24, 4.6); for (const d of [-11, -4, 4, 11]) ray(x + Math.sign(d) * 7, N * 0.24, x + d, 0, 2.6);
    g.fillStyle = 'rgba(40,10,8,.45)'; for (let k = 1; k < 16; k++) g.fillRect(x - 5, N - (k * N) / 16, 10, 1.6);
  }
  for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(35,24,14,${0.2 + rnd() * 0.4})`; g.beginPath(); g.arc(rnd() * N, rnd() * N * 0.7, 0.8 + rnd() * 2.2, 0, 7); g.fill(); }
  // ragged outer edge
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000';
  for (let i = 0; i < 17; i++) { const x = ((i + 1) / 17) * N; g.beginPath(); g.moveTo(x - 13, 0); g.quadraticCurveTo(x, 26 + rnd() * 34, x + 13, 0); g.fill(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

function buildGeometry() {
  const body = new Builder(), hard = new Builder(), fins = new Builder(), rnd = mulberry(5);
  const white = C('#ffffff'), NS = 150, NA = 72;
  const sAt = (i) => { const t = i / NS; return SEND * (0.55 * t + 0.45 * t * t * (3 - 2 * t)); };
  const p = V(), pa = V(), pb = V(), n = V(), du = V(), dv = V();
  body.grid(NS, NA, (i, j) => {
    const s = sAt(i), a = (j / NA) * Math.PI * 2;
    surf(s, a, p);
    surf(Math.min(SEND, s + 0.002), a, pa); surf(Math.max(0, s - 0.002), a, pb); du.subVectors(pa, pb); surf(s, a + 0.03, pa); surf(s, a - 0.03, pb); dv.subVectors(pa, pb);
    n.crossVectors(du, dv).normalize(); if (n.x * Math.sin(a) + n.y * Math.cos(a) < 0) n.negate();
    if (i === 0) n.set(0, 0, 1);
    const v = a <= Math.PI ? a / Math.PI : 2 - a / Math.PI, op = opercle(v);
    let w = spineW(p.z);
    const g = s < op + 0.001 && a > 0 && a < Math.PI * 2 ? smooth(0.105, op - 0.012, s) * smooth(0.18, 0.4, v) * smooth(0.97, 0.8, v) : 0;
    if (g > 0.01) w = [[OP_L + (Math.sin(a) > 0 ? 0 : 1), g], ...w.map((q) => [q[0], q[1] * (1 - g)])];
    return body.vert(p, n, white, w, 0, null, s / SEND, v);
  });
  // nose and tail caps
  for (const [s, nz] of [[0, 1], [SEND, -1]]) {
    const c = surf(s, 0, V()).add(surf(s, Math.PI, V())).multiplyScalar(0.5);
    body.grid(1, NA, (i, j) => { surf(s, (j / NA) * Math.PI * 2, p); if (i) p.copy(c).z += nz * 0.001; return body.vert(p, V(0, 0, nz), white, spineW(p.z), 0, null, s / SEND, j / NA < 0.5 ? (j / NA) * 2 : 2 - (j / NA) * 2); });
  }
  // lower jaw with the upturned kype
  { const L = [[0.135, -0.032, 0.020, 0.024], [0.100, -0.030, 0.017, 0.020], [0.065, -0.027, 0.0125, 0.0140], [0.036, -0.028, 0.0092, 0.0092], [0.018, -0.027, 0.0076, 0.0074], [0.009, -0.021, 0.0062, 0.0058], [0.006, -0.013, 0.0030, 0.0030]];
    const M = 30, pts = (t) => { const f = t * (L.length - 1), i = Math.min(L.length - 2, Math.floor(f)), u = f - i, g = (k) => L[clamp(k, 0, L.length - 1)]; return [0, 1, 2, 3].map((j) => cr(g(i - 1)[j], g(i)[j], g(i + 1)[j], g(i + 2)[j], u)); };
    body.grid(M + 1, 28, (i, j) => {
      const t = Math.min(1, i / M), [s, y, hh, w] = pts(t), [s2, y2] = pts(Math.min(1, t + 0.02)), [s1, y1] = pts(Math.max(0, t - 0.02));
      const d = V(0, y2 - y1, s1 - s2).normalize(), side = V(1, 0, 0), up = d.clone().cross(side).normalize(); if (up.y < 0 && up.z > 0) up.negate();
      const a = (j / 28) * Math.PI * 2, k = i > M ? 0.02 : 1, ca = Math.cos(a), sa = Math.sin(a);
      p.set(0, y, NOSE - s).addScaledVector(side, sa * w * k).addScaledVector(up, ca * hh * (ca > 0 ? 0.55 : 1) * k);
      n.copy(side).multiplyScalar(sa / w).addScaledVector(up, ca / hh).normalize(); if (i > M) n.copy(d);
      const v = lerp(0.66, 0.98, clamp(0.5 - ca * 0.5 + (t > 0.75 ? -0.2 : 0)));
      return body.vert(p, n, ca > 0.55 ? C('#7a5548') : white, [[JAW, 1]], 0, null, clamp(s + 0.004, 0, SEND) / SEND, v);
    });
    // teeth: hooked, larger at the front of both jaws
    const tooth = (base, dir, len, r, bone) => hard.tube([base, base.clone().addScaledVector(dir, len * 0.6), base.clone().addScaledVector(dir, len).add(V(0, 0, -len * 0.35))], [r, r * 0.6, r * 0.08], 6, bone, (t) => C('#c9b48c').lerp(C('#f4ecd8'), t));
    for (const sx of [1, -1]) {
      for (let i = 0; i < 11; i++) {
        const t = 0.30 + (i / 10) * 0.60, [s, y, hh, w] = pts(t), big = smooth(0.55, 0.85, t);
        tooth(V(sx * w * 0.66, y + hh * 0.40, NOSE - s), V(sx * 0.35, 1, -0.1).normalize(), 0.0028 + big * 0.0040 + rnd() * 0.0012, 0.0008 + big * 0.0006, JAW);
      }
      for (let i = 0; i < 10; i++) {
        const s = 0.012 + i * 0.0085, [, bot, w] = prof(s), big = smooth(0.05, 0.015, s);
        tooth(V(sx * w * 0.62, bot + 0.004, NOSE - s), V(sx * 0.3, -1, -0.05).normalize(), 0.0034 + big * 0.0042 + rnd() * 0.001, 0.0008 + big * 0.0005, spineW(NOSE - s)[0][0]);
      }
    }
    // mouth lining: a web from the upper lip to the lower jaw, deepest at the corner
    for (const sx of [1, -1]) body.grid(14, 3, (i, j) => {
      const t = i / 14, k = j / 3, s = lerp(0.108, 0.062, t), [, bot, w] = prof(s), [, y, hh, lw] = pts(t * 0.40);
      const top = bot + 0.006, low = Math.min(bot, y + hh * 0.25);
      p.set(sx * lerp(w * 0.52, lw * 0.55, k), lerp(top, low, k), NOSE - s);
      return body.vert(p, V(sx, 0, 0), C('#4a1c18').lerp(C('#24100e'), t), k < 0.5 ? spineW(p.z) : [[JAW, 1]], 0, null, s / SEND, 0.74);
    });
  }
  // eyes: golden iris, black pupil, set in the socket
  for (const sx of [1, -1]) {
    const [, , w] = prof(EYE_S), nrm = V(sx, 0.12, 0.26).normalize(); let lo = 0, hi = Math.PI; for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; surf(EYE_S, m, p); if (p.y > EYE_Y) lo = m; else hi = m; }
    surf(EYE_S, sx > 0 ? lo : Math.PI * 2 - lo, p);
    const c = p.clone().addScaledVector(nrm, -0.0035), t = V(0, 1, 0).cross(nrm).normalize(), u = nrm.clone().cross(t);
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(t, u, nrm));
    hard.blob(c, V(0.0094, 0.0094, 0.0078), 0, (d) => {
      const r = Math.hypot(d.x, d.y), a = Math.atan2(d.y, d.x);
      if (d.z < 0) return C('#3a3418');
      if (r < 0.40) return C('#030303');
      if (r < 0.48) return C('#ffe27a');
      if (r < 0.80) return C('#c99a1c').lerp(C('#6e4e08'), clamp(vnoise(a * 9, r * 14) * 1.2 - 0.2 + smooth(0.1, 0.8, d.y) * 0.5));
      return C('#1a1a0c');
    }, q, 40, 30);
  }
  // fins: root curve and edge curve, rays run from root to edge
  const lineAt = (pts, t, out) => { const f = t * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)), u = f - i, g = (k) => pts[clamp(k, 0, pts.length - 1)], a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2); return out.set(cr(a.x, b.x, c.x, d.x, u), cr(a.y, b.y, c.y, d.y, u), cr(a.z, b.z, c.z, d.z, u)); };
  const fin = (root, edge, bones, { u0 = 0, u1 = 1, tint = '#ffffff', nx = V(1, 0, 0), thick = 0.0012, flap = null } = {}) => {
    const R = root.map((q) => V(...q)), E = edge.map((q) => V(...q)), col = C(tint), a = V(), b = V();
    fins.grid(10, 30, (i, j) => {
      const t = j / 30, k = i / 10; lineAt(R, t, a); lineAt(E, t, b); p.lerpVectors(a, b, k);
      p.addScaledVector(nx, (Math.sin(t * 40) * thick + Math.sin(k * 2.4 + t * 3) * 0.0035) * k);
      let w = bones ? bones(p, k) : spineW(p.z);
      if (flap != null && k > 0) w = [[flap, k], ...w.map((q) => [q[0], q[1] * (1 - k)])];
      return fins.vert(p, nx, col, w, 0, null, lerp(u0, u1, t), k);
    });
  };
  const top = (s) => prof(s)[0] - 0.006, bot = (s) => prof(s)[1] + 0.006, Z = (s) => NOSE - s;
  // dorsal
  fin([[0, top(0.30), Z(0.30)], [0, top(0.345), Z(0.345)], [0, top(0.39), Z(0.39)]], [[0, 0.140, Z(0.314)], [0, 0.171, Z(0.340)], [0, 0.160, Z(0.366)], [0, 0.130, Z(0.392)], [0, 0.112, Z(0.428)]], null, { flap: DORSAL });
  // adipose: small fleshy lobe
  fin([[0, top(0.515), Z(0.515)], [0, top(0.545), Z(0.545)]], [[0, 0.048, Z(0.522)], [0, 0.061, Z(0.540)], [0, 0.068, Z(0.558)], [0, 0.064, Z(0.571)], [0, 0.050, Z(0.566)], [0, 0.040, Z(0.556)]], null, { u0: 0.02, u1: 0.06, tint: '#c07060', thick: 0 });
  // anal
  fin([[0, bot(0.465), Z(0.465)], [0, bot(0.53), Z(0.53)]], [[0, -0.086, Z(0.478)], [0, -0.108, Z(0.500)], [0, -0.094, Z(0.522)], [0, -0.072, Z(0.543)], [0, -0.060, Z(0.565)]], null, { u0: 0.1, u1: 0.75 });
  // caudal: forked, both lobes in one sweep
  fin([[0, 0.028, Z(0.625)], [0, 0.010, Z(0.650)], [0, -0.010, Z(0.650)], [0, -0.028, Z(0.625)]],
    [[0, 0.108, Z(0.742)], [0, 0.072, Z(0.738)], [0, 0.032, Z(0.710)], [0, 0.000, Z(0.697)], [0, -0.030, Z(0.710)], [0, -0.068, Z(0.738)], [0, -0.096, Z(0.750)]], null, { thick: 0.0018, flap: TAIL });
  // pelvic pair with axillary process
  for (const sx of [1, -1]) fin([[0.016 * sx, -0.070, Z(0.345)], [0.013 * sx, -0.068, Z(0.375)]], [[0.033 * sx, -0.100, Z(0.375)], [0.044 * sx, -0.115, Z(0.405)], [0.035 * sx, -0.103, Z(0.422)], [0.018 * sx, -0.078, Z(0.412)]], null, { u0: 0.15, u1: 0.6, nx: V(0.75 * sx, 0.66, 0) });
  // pectorals on their own bones
  for (const [sx, bone] of [[1, PEC_L], [-1, PEC_L + 1]]) fin([[0.031 * sx, -0.043, Z(0.175)], [0.030 * sx, -0.063, Z(0.195)]], [[0.060 * sx, -0.054, Z(0.222)], [0.078 * sx, -0.070, Z(0.262)], [0.070 * sx, -0.087, Z(0.272)], [0.052 * sx, -0.087, Z(0.252)], [0.033 * sx, -0.074, Z(0.222)]], () => [[bone, 1]], { u0: 0.1, u1: 0.8, nx: V(0.8 * sx, 0.3, 0.5).normalize() });
  return { body, hard, fins };
}

function build(q) {
  const { body, hard, fins } = buildGeometry();
  const tw = { ultra: 2048, high: 1536, medium: 1024, low: 768, mini: 512 }[q.tier] || 1024, small = q.tier === 'low' || q.tier === 'mini';
  const T = skinTextures(tw), finTex = finTexture(small ? 256 : 512), a2c = (q.msaa ?? 4) > 0;
  const skin = new THREE.MeshPhysicalMaterial({ map: T.map, normalMap: T.normalMap, normalScale: new THREE.Vector2(1.25, -1.25), roughnessMap: T.rm, metalnessMap: T.rm, roughness: 1, metalness: 1, vertexColors: true, clearcoat: 0.8, clearcoatRoughness: 0.11, iridescence: 0.34, iridescenceIOR: 1.35, iridescenceThicknessMinimum: 220, iridescenceThicknessMaximum: 420, emissive: 0x160201, side: THREE.DoubleSide });
  const hardM = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.03 });
  const finM = skinDetail(new THREE.MeshStandardMaterial({ map: finTex, vertexColors: true, roughness: 0.28, side: THREE.DoubleSide, transparent: true, alphaTest: 0.08, emissive: 0xffffff, emissiveMap: finTex, emissiveIntensity: 0.05, forceSinglePass: true }), { thin: 1, tint: [1.0, 0.6, 0.4] });
  const res = { geo: { body: body.geometry(), hard: hard.geometry(), fins: fins.geometry() }, mat: { skin, hard: hardM, fins: finM } };
  res.owned = [...Object.values(res.geo), ...Object.values(res.mat), ...Object.values(T), finTex];
  return res;
}

export function createSalmon(q) {
  const handle = acquire(`salmon-${q.tier}-${q.msaa}`, () => build(q)), r = handle.res;
  const defs = [['s0', null, V(0, 0, ZB[0])]];
  for (let i = 1; i < NB; i++) defs.push(['s' + i, 's0', V(0, 0, ZB[i])]);
  const top = (z) => prof(NOSE - z)[0];
  defs.push(['jaw', 's0', V(0, -0.026, NOSE - 0.13)], ['pecL', 's0', V(0.031, -0.052, NOSE - 0.185)], ['pecR', 's0', V(-0.031, -0.052, NOSE - 0.185)],
    ['opL', 's0', V(0.030, 0, NOSE - 0.108)], ['opR', 's0', V(-0.030, 0, NOSE - 0.108)], ['dorsal', 's0', V(0, top(NOSE - 0.345) - 0.006, NOSE - 0.345)], ['tailfin', 's0', V(0, 0, NOSE - 0.645)]);
  const rig = makeBones(defs), group = new THREE.Group(), pivot = new THREE.Group(); group.add(pivot); pivot.add(rig.root);
  // every bone is placed directly in body space each frame, so hang them all from the pivot
  for (const b of rig.bones) { pivot.add(b); b.position.copy(b.userData.bind); }
  group.updateMatrixWorld(true);
  const skel = new THREE.Skeleton(rig.bones);
  skinned(r.geo.body, r.mat.skin, skel, rig.root, pivot, LEN);
  skinned(r.geo.hard, r.mat.hard, skel, rig.root, pivot, LEN);
  const finMesh = skinned(r.geo.fins, r.mat.fins, skel, rig.root, pivot, LEN, { solid: false, cast: true });

  const x = new Float32Array(NB), y = new Float32Array(NB), B = rig.by;
  const off = new THREE.Vector3(), off2 = new THREE.Vector3();
  /** carry a bone on a spine bone, keeping its bind offset from it */
  // the same blend of two spine bones that the skin around it uses, so nothing pokes through when the body bends
  const ride = (b) => {
    const w = b.userData.w, h = rig.bones[w[0][0]], n = rig.bones[w[1] ? w[1][0] : w[0][0]], t = w[1] ? w[1][1] : 0;
    off.copy(b.userData.bind); off.z -= ZB[w[0][0]]; off.applyQuaternion(h.quaternion).add(h.position);
    off2.copy(b.userData.bind); off2.z -= ZB[w[1] ? w[1][0] : w[0][0]]; off2.applyQuaternion(n.quaternion).add(n.position);
    b.position.lerpVectors(off, off2, t); b.quaternion.slerpQuaternions(h.quaternion, n.quaternion, t); return b;
  };
  for (const b of [B.jaw, B.pecL, B.pecR, B.opL, B.opR, B.dorsal, B.tailfin]) b.userData.w = spineW(b.userData.bind.z);
  B.jaw.userData.w = [[0, 1]];
  let phase = seeds() * 6, time = seeds() * 30, spd = 0.5, turn = 0, leap = 0, still = 0, flee = 0, ct = 0, lt = 0, caught = 0, held = false, leaping = false, dead = false;
  let fight = 0, limp = 0, arc = 0, hang = 0, sway = 0;
  /** side to side offset of the spine: a wave that starts small behind the head and grows to the tail */
  const wave = (z, amp, k) => { const u = clamp((NOSE - z) / LEN); return Math.sin(u * k - phase) * (0.0035 - 0.014 * u + 0.098 * u * u) * amp * LEN; };
  /** slow bend from turning or struggling (side to side), and the arch or hang (up and down) */
  const curve = (z) => turn * 0.24 * z * z + caught * (fight * 0.9 * Math.sin(time * 12) + limp * 0.14 * sway) * z * z;
  const lift = (z) => (arc - hang) * z * z + fight * 0.012 * Math.sin((NOSE - z) * 7 - time * 17) * ((NOSE - z) / LEN);
  function update(dt, st) {
    time += dt; const state = st.state || 'move';
    // both clocks restart on entry only, so the pose eases out instead of jumping when the state ends
    const isHeld = state === 'caught', isLeap = state === 'leap';
    ct = isHeld && !held ? 0 : ct + dt; lt = isLeap && !leaping ? 0 : lt + dt; held = isHeld; leaping = isLeap;
    caught = dt > 0 ? damp(caught, isHeld ? 1 : 0, 12, dt) : isHeld ? 1 : 0;
    spd = damp(spd, st.speed || 0, 6, dt); turn = damp(turn, clamp(st.turn || 0, -4, 4), 7, dt);
    leap = damp(leap, state === 'leap' ? 1 : 0, 9, dt); still = damp(still, state === 'freeze' || state === 'hide' ? 1 : 0, 5, dt); flee = damp(flee, state === 'flee' ? 1 : 0, 6, dt);
    // held: it thrashes in bouts that get weaker, then hangs
    fight = caught * Math.exp(-ct / 2.6) * smooth(-0.25, 0.45, Math.sin(ct * 3.1 + 1.0)); limp = caught * smooth(1.5, 5.0, ct);
    const freq = lerp(clamp(0.7 + spd * 1.45 + flee * 1.2, 0.7, 8) * (1 - still * 0.65), 1.2 + fight * 5.5 - limp * 0.7, caught);
    phase = (phase + dt * freq * Math.PI * 2) % (Math.PI * 2);
    const amp = lerp(clamp(0.55 + spd * 0.28, 0.55, 1.35) * (1 - flee * 0.18) * (1 - still * 0.7) * (1 - leap * 0.35), 0.12 + fight * 2.1, caught);
    const k = 5.6 + flee * 1.6;
    // leap: the tail whips on the way up, then the whole body arches over the top
    arc = leap * (0.45 * Math.max(0, 1 - lt * 4) - 1.5 * smooth(0.05, 0.4, lt) * (1 - 0.55 * smooth(0.6, 1.0, lt)));
    sway = Math.sin(time * 1.9); hang = limp * (0.55 + 0.12 * Math.sin(time * 1.3));
    // when held, the station under the talons stays where it is
    const G = GRIP_Z, e = 0.02;
    const x0 = wave(G, amp, k) + curve(G), xs = (wave(G + e, amp, k) + curve(G + e) - wave(G - e, amp, k) - curve(G - e)) / (2 * e);
    const y0 = lift(G), ys = (lift(G + e) - lift(G - e)) / (2 * e);
    for (let i = 0; i < NB; i++) {
      const z = ZB[i];
      x[i] = wave(z, amp, k) + curve(z) - caught * (x0 + xs * (z - G));
      y[i] = lift(z) - caught * (y0 + ys * (z - G)) - (1 - caught) * (arc - hang) * 0.028;
    }
    for (let i = 0; i < NB; i++) {
      const a = Math.max(0, i - 1), b = Math.min(NB - 1, i + 1), dz = ZB[a] - ZB[b], bone = rig.bones[i];
      bone.position.set(x[i], y[i], ZB[i]); bone.rotation.set(-Math.atan((y[a] - y[b]) / dz), Math.atan((x[a] - x[b]) / dz), fight * 0.22 * Math.sin(time * 13 - i * 0.3) * smooth(1, 5, Math.abs(i - 7)));
    }
    // breathing: the mouth opens a little and the gill covers follow half a beat later
    const rate = 5.5 + flee * 5 + caught * 3, b0 = Math.sin(time * rate), b1 = Math.sin(time * rate - 1.6), gasp = caught * (1 - limp * 0.75);
    ride(B.jaw).rotateX(-0.075 + 0.028 * b0 * (1 - gasp) + gasp * (0.14 + 0.13 * Math.sin(time * 8)) + limp * 0.07);
    for (let n = 0; n < 2; n++) { const sx = n ? -1 : 1; ride(n ? B.opR : B.opL).rotateY(-sx * (0.008 + 0.038 * (0.5 + 0.5 * b1) * (1 - limp * 0.6) + gasp * 0.05)); }
    for (const [n, sx] of PECS) {
      const b = ride(B[n]);
      const scull = Math.sin(time * 6.5 + (sx > 0 ? 0 : 1.4)) * (still * 0.3 + 0.16 * clamp(1.3 - spd) * (1 - caught)) + fight * 0.45 * Math.sin(time * 15 + sx);
      b.rotateY(sx * (scull - smooth(0.6, 2.5, spd) * 0.42 * (1 - caught) - limp * 0.2) + turn * 0.16); b.rotateZ(sx * (scull * 0.7 + 0.05 * Math.sin(time * 11 + sx) - turn * sx * 0.1));
    }
    ride(B.dorsal).rotateZ(0.10 * Math.sin(time * 9 + phase * 0.5) * (1 - flee * 0.7) * (1 - limp) - turn * 0.07 + limp * 0.2);
    // the tail fin trails behind the beat of the spine
    ride(B.tailfin).rotateY(Math.cos(phase - k) * 0.20 * Math.min(1.3, amp) + fight * 0.1 * Math.sin(time * 19));
    // recoil of the whole body against the tail beat, and a bank into turns
    pivot.rotation.set(0, Math.sin(phase) * 0.016 * amp * (1 - caught), -turn * 0.15 * (1 - caught));
  }
  update(0, { speed: 0.5, state: 'move' });
  return {
    group, kind: 'salmon', length: LEN, update,
    lod(d) { finMesh.castShadow = d < 25; },
    dispose() { if (dead) return; dead = true; skel.dispose(); handle.release(); group.removeFromParent(); },
  };
}
