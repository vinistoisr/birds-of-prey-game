// Canvas textures for the owl's forest: needle atlas, far-tree silhouettes, bark, twigs, animal tracks.
import * as THREE from 'three';
import { mulberry, lerp } from '../lib/noise.js';

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
function tex(c, srgb = true, wrap = false) {
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
const rgb = (r, g, b) => `rgb(${r | 0},${g | 0},${b | 0})`;

/** A clump of snow: shaded from blue underside to white top, lumpy outline. */
function snowBlob(g, R, x, y, rx, ry, ang = 0) {
  g.save(); g.translate(x, y); g.rotate(ang);
  const gr = g.createRadialGradient(-rx * 0.2, -ry * 0.35, 1, 0, 0, Math.max(rx, ry));
  gr.addColorStop(0, '#f6f9ff'); gr.addColorStop(0.65, '#d5e1f6'); gr.addColorStop(1, '#93abd6');
  g.fillStyle = gr; g.beginPath();
  for (let i = 0; i <= 16; i++) { const a = (i / 16) * 6.283, k = 0.8 + R() * 0.32; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rx * k, Math.sin(a) * ry * k); }
  g.closePath(); g.fill(); g.restore();
}

function needles(g, R, x0, y0, x1, y1, len, step, light) {
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
  g.strokeStyle = '#2b2018'; g.lineWidth = 3; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  g.lineWidth = 2.6;
  for (let s = 0; s < L; s += step) for (const side of [-1, 1]) {
    const px = x0 + (dx * s) / L, py = y0 + (dy * s) / L, b = a + side * (0.7 + R() * 0.5), l = len * (0.65 + R() * 0.55) * (1 - (s / L) * 0.35), k = R() * light;
    g.strokeStyle = rgb(14 + k * 40, 40 + k * 70, 36 + k * 56);
    g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(b) * l, py + Math.sin(b) * l); g.stroke();
  }
}

/** One bough seen from above, base at the left, filling a w x h cell. */
function bough(g, R, ox, oy, w, h, snow) {
  g.save(); g.translate(ox, oy); const mid = h / 2;
  const twigs = [];
  for (let i = 0; i < 17; i++) {
    const s = 0.03 + (i / 17) * 0.9, side = i & 1 ? 1 : -1, l = h * 0.46 * (1 - s * s * 0.72) * (0.75 + R() * 0.3), a = side * (0.95 - s * 0.35 + R() * 0.2);
    const x = s * w * 0.9, y = mid + (R() - 0.5) * 12; twigs.push([x, y, x + Math.cos(a) * l * 1.05, y + Math.sin(a) * l * 0.93]);
  }
  for (const t of twigs) needles(g, R, ...t, 30, 5, 0.55);
  needles(g, R, 0, mid, w * 0.95, mid, 36, 4, 0.8);
  for (const t of twigs) needles(g, R, t[0], t[1], lerp(t[0], t[2], 0.7), lerp(t[1], t[3], 0.7), 20, 6, 1);
  for (let i = 0; i < 60 * snow; i++) {
    const t = twigs[(R() * twigs.length) | 0], u = R() * 0.72;
    snowBlob(g, R, lerp(t[0], t[2], u), lerp(t[1], t[3], u), 12 + R() * 26 * (1 - u), 9 + R() * 17 * (1 - u), R() * 3);
  }
  for (let i = 0; i < 24 * snow; i++) { const u = R(); snowBlob(g, R, w * (0.04 + u * 0.82), mid + (R() - 0.5) * 24, 18 + R() * 26 * (1 - u * 0.6), 13 + R() * 20 * (1 - u * 0.6)); }
  g.restore();
}

/** Atlas: bough heavy snow (top left), bough light (top right), hanging fringe (bottom left), snow pillow and bark (bottom right). */
export function needleAtlas() {
  const [c, g] = canvas(1024, 1024), R = mulberry(5); g.lineCap = 'round';
  bough(g, R, 4, 4, 504, 504, 1); bough(g, R, 516, 4, 504, 504, 0.45);
  g.save(); g.translate(0, 512);
  for (let x = 14; x < 500; x += 13) { const l = 110 + R() * 260 * (0.4 + 0.6 * Math.sin((x / 512) * 3.14)); needles(g, R, x, 6, x + (R() - 0.5) * 60, 6 + l, 26, 5, 0.6); }
  needles(g, R, 0, 14, 506, 14, 30, 4, 0.9);
  g.restore();
  // snow pillow
  g.save(); g.translate(768, 640);
  for (let i = 0; i < 46; i++) { const a = R() * 6.283, d = Math.sqrt(R()); snowBlob(g, R, Math.cos(a) * d * 170, Math.sin(a) * d * 70, 26 + R() * 44 * (1 - d * 0.6), 20 + R() * 30 * (1 - d * 0.6)); }
  g.restore();
  // bark strip
  g.fillStyle = '#453529'; g.fillRect(512, 768, 512, 256);
  for (let i = 0; i < 1500; i++) { const k = R(); g.fillStyle = rgb(30 + k * 90, 24 + k * 72, 20 + k * 60); g.fillRect(512 + R() * 508, 768 + R() * 240, 3 + R() * 7, 8 + R() * 30); }
  for (let i = 0; i < 520; i++) { const u = R(); g.fillStyle = `rgba(${190 + R() * 50},${210 + R() * 40},255,${0.35 + R() * 0.55})`; g.beginPath(); g.ellipse(580 + u * u * 120, 772 + R() * 236, 2 + R() * 7 * (1 - u), 3 + R() * 9, 0, 0, 6.3); g.fill(); }
  return tex(c);
}

/** Four whole-tree silhouettes side by side for distant LOD. */
export function farAtlas(variants) {
  const [c, g] = canvas(1024, 512), R = mulberry(9);
  variants.forEach((v, i) => {
    const cx = i * 256 + 128, W = 122;
    g.fillStyle = '#1d1712'; g.fillRect(cx - 6, 120, 12, 390);
    const n = v.n;
    for (let k = 0; k < n; k++) {
      const t = k / n, y = lerp(478, 30, t), w = W * Math.pow(1 - t, 0.8) * (0.62 + R() * 0.48) + 9, th = (450 / n) * 1.8;
      for (const s of [-1, 1]) {
        const ww = w * (0.85 + R() * 0.25);
        g.fillStyle = rgb(10 + R() * 8, 30 + R() * 14, 32 + R() * 12);
        g.beginPath(); g.moveTo(cx, y - th * 0.75);
        g.quadraticCurveTo(cx + s * ww * 0.5, y - th * 0.3, cx + s * ww, y + th * 0.34);
        for (let j = 1; j <= 7; j++) g.lineTo(cx + s * ww * (1 - j / 7), y + th * 0.18 + (j & 1 ? th * 0.36 : 0) * R() + th * 0.1);
        g.closePath(); g.fill();
        for (let j = 0; j < 7 * v.snow; j++) { const u = R(), x = cx + s * ww * u * 0.95; snowBlob(g, R, x, y - th * 0.62 * (1 - u) + th * 0.14 * u, 7 + R() * 13 * (1 - u * 0.5), 3 + R() * 6, s * 0.45); }
      }
    }
    snowBlob(g, R, cx, 34, 6, 14);
  });
  return tex(c);
}

export function barkTexture(seed, base, spread) {
  const [c, g] = canvas(256, 512), R = mulberry(seed);
  g.fillStyle = rgb(...base); g.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 2600; i++) { const k = (R() - 0.5) * 2; g.fillStyle = rgb(base[0] + k * spread, base[1] + k * spread, base[2] + k * spread * 0.9); const x = R() * 256, y = R() * 512; g.beginPath(); g.ellipse(x, y, 1 + R() * 3, 4 + R() * 19, (R() - 0.5) * 0.45, 0, 6.3); g.fill(); }
  g.strokeStyle = 'rgba(8,6,6,.75)';
  for (let i = 0; i < 90; i++) { let x = R() * 256, y = R() * 512; g.lineWidth = 1 + R() * 3; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 6; j++) { x += (R() - 0.5) * 9; y += 8 + R() * 16; g.lineTo(x, y); } g.stroke(); }
  // soft knots and pale lichen break up the grain
  const spot = (x, y, rx, ry, col) => { g.save(); g.translate(x, y); g.scale(rx, ry); const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(-1, -1, 2, 2); g.restore(); };
  for (let i = 0; i < 26; i++) spot(R() * 256, R() * 512, 6 + R() * 10, 10 + R() * 18, 'rgba(10,7,6,.85)');
  for (let i = 0; i < 90; i++) spot(R() * 256, R() * 512, 6 + R() * 18, 6 + R() * 22, `rgba(${160 + R() * 40},${178 + R() * 30},${160 + R() * 30},${0.2 + R() * 0.3})`);
  return tex(c, true, true);
}

export function birchTexture() {
  const [c, g] = canvas(256, 1024), R = mulberry(33);
  g.fillStyle = '#d6d5cf'; g.fillRect(0, 0, 256, 1024);
  for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${150 + R() * 100},${140 + R() * 95},${125 + R() * 90},.35)`; g.fillRect(R() * 256, R() * 1024, 10 + R() * 60, 2 + R() * 14); }
  for (let i = 0; i < 520; i++) { g.fillStyle = `rgba(28,24,24,${0.45 + R() * 0.5})`; const x = R() * 256, y = R() * 1024, w = 6 + R() * R() * 46; g.beginPath(); g.ellipse(x, y, w / 2, 1 + R() * 2.2, 0, 0, 6.3); g.fill(); }
  for (let i = 0; i < 26; i++) { const x = R() * 256, y = R() * 1024; g.fillStyle = 'rgba(14,12,12,.93)'; g.beginPath(); g.moveTo(x, y - 14 - R() * 26); g.quadraticCurveTo(x + 10 + R() * 20, y, x + 28 + R() * 26, y + 16); g.quadraticCurveTo(x, y + 4, x - 28 - R() * 26, y + 16); g.quadraticCurveTo(x - 10, y, x, y - 14 - R() * 26); g.fill(); }
  g.strokeStyle = 'rgba(255,255,250,.5)'; for (let i = 0; i < 80; i++) { const x = R() * 256, y = R() * 1024; g.lineWidth = 1 + R(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + 8 + R() * 30, y + (R() - 0.5) * 5); g.stroke(); }
  return tex(c, true, true);
}

/** Fine bare birch twigs on a transparent card, base at bottom centre. */
export function twigTexture() {
  const [c, g] = canvas(512, 512), R = mulberry(17); g.lineCap = 'round';
  const grow = (x, y, a, len, w, depth) => {
    const mx = x + Math.cos(a) * len * 0.5 + (R() - 0.5) * 12, my = y + Math.sin(a) * len * 0.5 + (R() - 0.5) * 12, ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len;
    g.strokeStyle = depth > 2 ? '#3a2b26' : '#4c3530'; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(mx, my, ex, ey); g.stroke();
    if (depth > 1) for (let i = 0; i < 4; i++) { const t = 0.3 + i * 0.22; grow(x + (ex - x) * t, y + (ey - y) * t, a + (i & 1 ? 1 : -1) * (0.45 + R() * 0.5), len * (0.42 + R() * 0.18), w * 0.6, depth - 1); }
    else if (R() < 0.3) { g.fillStyle = 'rgba(225,235,255,.9)'; g.beginPath(); g.ellipse(mx, my - 2, 6, 3, a, 0, 6.3); g.fill(); }
  };
  for (const a of [-1.57, -2.25, -0.9]) grow(256, 510, a + (R() - 0.5) * 0.2, a === -1.57 ? 260 : 190, 9, 4);
  return tex(c);
}

/** Animal tracks as a depth map, a 192 m tile repeated over the open ground. */
export const TRACK_SIZE = 192;
export function trackTexture() {
  const S = 2048, k = S / TRACK_SIZE, [c, g] = canvas(S, S), R = mulberry(41);
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
  const wrap = (v) => (((v % TRACK_SIZE) + TRACK_SIZE) % TRACK_SIZE) * k;
  const print = (x, z, a, lx, ly, d) => { g.save(); g.translate(wrap(x + TRACK_SIZE / 2), wrap(z + TRACK_SIZE / 2)); g.rotate(a); const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1); gr.addColorStop(0, `rgba(255,255,255,${d})`); gr.addColorStop(0.6, `rgba(255,255,255,${d * 0.85})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.scale(lx * k, ly * k); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 1, 0, 6.3); g.fill(); g.restore(); };
  const trail = (x, z, a, n, hare) => {
    for (let i = 0; i < n; i++) {
      a += (R() - 0.5) * (hare ? 0.55 : 0.2); const step = hare ? 0.9 + R() * 0.7 : 0.42; x += Math.cos(a) * step; z += Math.sin(a) * step;
      const c1 = Math.cos(a), s1 = Math.sin(a), at = (f, s, lx, ly, d) => print(x + c1 * f - s1 * s, z + s1 * f + c1 * s, a, lx, ly, d);
      if (hare) { at(0.18, 0.17, 0.3, 0.13, 1); at(0.18, -0.17, 0.3, 0.13, 1); at(-0.16, 0.03, 0.14, 0.12, 0.9); at(-0.36, -0.03, 0.14, 0.12, 0.9); }
      else at(0, i & 1 ? 0.09 : -0.09, 0.17, 0.13, 0.95);
    }
  };
  for (let i = 0; i < 26; i++) trail(4 + (R() - 0.5) * 60, -16 + (R() - 0.5) * 70, R() * 6.28, 22 + R() * 40, true);
  for (let i = 0; i < 18; i++) trail((R() - 0.5) * 170, (R() - 0.5) * 170, R() * 6.28, 30, true);
  trail(-20, 30, -1.1, 170, false); trail(50, -10, 2.7, 190, false);
  const t = tex(c, false, true); t.flipY = false; return t;
}
