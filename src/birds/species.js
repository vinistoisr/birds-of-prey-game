// Proportions in metres and plumage rules. Forward is +Z, up is +Y, the bird's left is +X.
import { Color } from 'three';
import { vnoise, smooth, clamp, lerp } from '../lib/noise.js';
const C = (h) => new Color(h);
const mix = (a, b, t) => a.clone().lerp(b, clamp(t));
const set = (c, a, b, t) => c.copy(a).lerp(b, clamp(t));

// ---- eagle palette
const E = { brown: C('#24170f'), brown2: C('#503722'), white: C('#f7f4ec'), white2: C('#ddd5c4') };
// ---- hawk palette
const H = { back: C('#43291a'), back2: C('#80593a'), scap: C('#e4d3b2'), cream: C('#f4e7cc'), cream2: C('#d9b584'), rufous: C('#a5623a'), band: C('#43281a'), head: C('#543620'), head2: C('#8d6340'), malar: C('#2a1a10'), white: C('#f5ecda') };
// ---- owl palette
const O = { front: C('#e6dccb'), front2: C('#b99a74'), back: C('#493d33'), back2: C('#94836e'), bib: C('#fbf8f0'), head: C('#5f5043'), head2: C('#a18d75'), rust: C('#a96f41') };

export const SPEC = {
  eagle: {
    seed: 11, lengthFront: 0.25, comp: 0.96, dihedral: 0.03, hunch: 0.034,
    // z, yCentre, halfWidth, halfUp, halfDown: one outline from face to tail base
    profile: [[0.378, 0.064, 0.008, 0.012, 0.014], [0.368, 0.067, 0.019, 0.023, 0.024], [0.350, 0.069, 0.034, 0.032, 0.033], [0.325, 0.069, 0.045, 0.038, 0.041], [0.298, 0.064, 0.048, 0.040, 0.051], [0.268, 0.053, 0.053, 0.048, 0.063], [0.232, 0.037, 0.067, 0.059, 0.075], [0.180, 0.019, 0.083, 0.069, 0.087], [0.100, 0.006, 0.105, 0.081, 0.106], [0.000, 0.000, 0.108, 0.080, 0.104], [-0.100, 0.003, 0.094, 0.069, 0.084], [-0.190, 0.010, 0.068, 0.049, 0.056], [-0.265, 0.015, 0.043, 0.029, 0.033], [-0.322, 0.017, 0.022, 0.013, 0.015]],
    head: { c: [0, 0.066, 0.318], neck: [0.215, 0.262], tufts: false },
    // z, feather length, width, tip lift
    coat: [[0.378, 0.008, 0.0045, 0.0005], [0.345, 0.012, 0.0062, 0.0007], [0.310, 0.022, 0.0090, 0.0012], [0.275, 0.040, 0.0110, 0.0030], [0.235, 0.060, 0.0145, 0.0065], [0.190, 0.055, 0.027, 0.0035], [0.090, 0.070, 0.040, 0.0030], [-0.120, 0.078, 0.042, 0.0030], [-0.320, 0.062, 0.026, 0.0040]],
    hackle: [0.205, 0.272],
    eye: { r: 0.0118, z: 0.3465, y: 0.0785, yaw: 1.02, inset: 0.0012, iris: '#fbeb8c', iris2: '#c8a02a', pupil: 0.40, ring: C('#c8912a'), brow: 0.0062, glow: 0.16 },
    beak: {
      pos: [0, 0.0655, 0.357], L: 0.065, D: 0.046, W: 0.033, down: 0.08, cere: 0.34, base: C('#f8b814'), mid: C('#f5ac10'), tip: C('#dd9812'), nostril: true, gape: C('#e89a10'),
      top: [[0, 0.56], [0.18, 0.56], [0.36, 0.55], [0.55, 0.50], [0.72, 0.40], [0.86, 0.22], [0.96, -0.05], [1.0, -0.40], [0.975, -0.72]],
      cut: [[0, -0.14], [0.18, -0.16], [0.36, -0.16], [0.54, -0.13], [0.67, -0.17], [0.77, -0.15], [0.83, -0.24], [0.88, -0.44], [0.975, -0.72]],
      wid: [0.50, 0.47, 0.43, 0.38, 0.33, 0.27, 0.21, 0.13, 0.0],
      low: [[0, -0.56], [0.14, -0.52], [0.28, -0.47], [0.42, -0.41], [0.56, -0.35], [0.68, -0.30], [0.75, -0.26]],
    },
    wing: { S: [0.070, 0.045, 0.115], hum: 0.205, ulna: 0.250, hand: 0.150, prim: 0.560, primW: 0.078, sec: 0.345, secW: 0.076, nSec: 16, slot: 1, lead: 0.030 },
    tail: { n: 12, len: 0.300, w: 0.070, spread: 0.62, base: [0, 0.018, -0.285], round: 0.10, cov: [C('#f7f4ec'), C('#f1ece0')] },
    leg: { hip: [0.050, -0.040, -0.008], thigh: 0.108, thighR: 0.046, tarsus: 0.092, tr: 0.0112, toe: 0.070, claw: 0.036, skin: C('#f2ab17'), feathered: false },
    paint(x, y, z, up, n, c, fx) {
      const nz = vnoise(x * 90 + 7, z * 110) - 0.5; const hood = smooth(0.205, 0.245, z + nz * 0.030 + (n - 0.5) * 0.007 + Math.min(0, y) * 0.16);
      const tail = smooth(-0.205, -0.245, z + (n - 0.5) * 0.02);
      set(c, E.brown, E.brown2, n * 0.75 + up * 0.15); const w = Math.max(hood, tail); if (w > 0.5) set(c, E.white, E.white2, n * 0.45 + (up < -0.5 ? 0.15 : 0));
      fx.set(0, w > 0.5 ? 0 : 0.12, w > 0.5 ? 0 : 0.55, 0);
    },
    covert(row, v, under, n, c, fx) {
      if (under) { set(c, C('#382416'), C('#6a4d34'), n * 0.85 + (row === 3 ? 0.15 : 0)); fx.set(0, 0.12, 0.6, 0); return; }
      set(c, C('#2b1c11'), C('#80603f'), n * 0.6 + [0.34, 0.24, 0.10, -0.12][row]); fx.set(0, 0.16, row === 3 ? 0.62 : 0.8, 0.25);
    },
    prim: { base: '#191310', edge: '#2d231b', bars: 0, pale: '#57483a', under: 1.7, notch: 0.42 }, sec: { base: '#231811', edge: '#3f2f22', bars: 0, pale: '#4b3a2b', under: 1.6, notch: 0 },
    tailF: { base: '#f6f2e8', edge: '#ffffff', bars: 0, pale: '#d8cfbd', under: 1.15, notch: 0 }, legColor: C('#2a1b10'), barFreq: 500,
  },
  hawk: {
    seed: 23, lengthFront: 0.15, comp: 1.0, dihedral: 0.14, hunch: 0.012,
    profile: [[0.228, 0.045, 0.008, 0.009, 0.012], [0.221, 0.047, 0.018, 0.017, 0.019], [0.209, 0.049, 0.027, 0.023, 0.026], [0.192, 0.049, 0.032, 0.027, 0.030], [0.172, 0.045, 0.031, 0.028, 0.033], [0.152, 0.036, 0.032, 0.031, 0.039], [0.128, 0.025, 0.042, 0.039, 0.048], [0.095, 0.012, 0.058, 0.050, 0.062], [0.045, 0.002, 0.071, 0.057, 0.073], [-0.020, 0.000, 0.070, 0.054, 0.069], [-0.080, 0.003, 0.058, 0.044, 0.052], [-0.130, 0.008, 0.041, 0.030, 0.034], [-0.170, 0.010, 0.027, 0.018, 0.020], [-0.205, 0.012, 0.013, 0.008, 0.009]],
    head: { c: [0, 0.046, 0.192], neck: [0.118, 0.152], tufts: false },
    coat: [[0.228, 0.0055, 0.0032, 0.0004], [0.205, 0.0085, 0.0045, 0.0005], [0.180, 0.016, 0.0065, 0.0009], [0.155, 0.028, 0.0085, 0.0022], [0.125, 0.038, 0.0110, 0.0036], [0.095, 0.036, 0.019, 0.0024], [0.040, 0.045, 0.026, 0.0020], [-0.080, 0.050, 0.028, 0.0020], [-0.200, 0.040, 0.018, 0.0026]],
    hackle: [0.112, 0.158],
    eye: { r: 0.0092, z: 0.2100, y: 0.0560, yaw: 1.05, inset: 0.0010, iris: '#c0712a', iris2: '#4f240a', pupil: 0.50, ring: C('#d8aa2e'), brow: 0.0042, glow: 0.14 },
    beak: {
      pos: [0, 0.0445, 0.2185], L: 0.031, D: 0.0225, W: 0.0195, down: 0.24, cere: 0.36, base: C('#efc32a'), mid: C('#6a727e'), tip: C('#101116'), nostril: true, gape: C('#e2b22a'),
      top: [[0, 0.58], [0.2, 0.58], [0.38, 0.55], [0.56, 0.47], [0.73, 0.32], [0.87, 0.10], [0.96, -0.18], [1.0, -0.55], [0.93, -0.98]],
      cut: [[0, -0.16], [0.2, -0.18], [0.38, -0.18], [0.54, -0.14], [0.66, -0.20], [0.76, -0.18], [0.82, -0.32], [0.87, -0.62], [0.93, -0.98]],
      wid: [0.50, 0.47, 0.41, 0.34, 0.27, 0.21, 0.15, 0.09, 0.0],
      low: [[0, -0.58], [0.14, -0.54], [0.28, -0.48], [0.42, -0.42], [0.54, -0.36], [0.66, -0.30], [0.73, -0.22]],
    },
    wing: { S: [0.046, 0.030, 0.072], hum: 0.108, ulna: 0.128, hand: 0.082, prim: 0.315, primW: 0.052, sec: 0.212, secW: 0.050, nSec: 14, slot: 0.75, lead: 0.019 },
    tail: { n: 12, len: 0.222, w: 0.050, spread: 0.70, base: [0, 0.012, -0.172], round: 0.05, cov: [C('#d8a877'), C('#e8d3b0')] },
    leg: { hip: [0.033, -0.034, -0.003], thigh: 0.064, thighR: 0.027, tarsus: 0.072, tr: 0.0062, toe: 0.040, claw: 0.021, skin: C('#e8bd2c'), feathered: false },
    paint(x, y, z, up, n, c, fx) {
      const upn = up + (n - 0.5) * 0.3 + (vnoise(x * 70, z * 70) - 0.5) * 0.4;
      if (z > 0.148) { // head: brown cap and cheeks, dark malar stripe, pale throat
        set(c, H.head, H.head2, n); fx.set(0, 0.1, 0.2, 0);
        const throat = smooth(0.040, 0.026, y + (n - 0.5) * 0.006); if (throat > 0) c.lerp(H.white, throat);
        const mz = (z - 0.205) + (y - 0.036) * 0.55; const malar = smooth(0.0100, 0.0050, Math.abs(mz)) * smooth(0.0500, 0.0445, y) * smooth(0.020, 0.028, y) * smooth(0.006, 0.014, Math.abs(x)); c.lerp(H.malar, malar);
        if (throat > 0.5 && malar < 0.3) fx.set(0, 0, 0, 0.45);
        return;
      }
      if (upn > -0.05) { // back and mantle, pale scapular patches
        set(c, H.back, H.back2, n * 0.8); const sc = smooth(0.55, 0.85, vnoise(x * 75 + 3, z * 60)) * smooth(0.03, 0.06, z + 0.04) * smooth(0.11, 0.07, z) * smooth(0.012, 0.028, Math.abs(x)); c.lerp(H.scap, sc * 0.5);
        fx.set(0, 0.35, 0.5, 0); return;
      }
      set(c, H.cream, H.cream2, n * 0.6); c.lerp(H.rufous, smooth(0.08, 0.13, z) * 0.5);
      const band = smooth(-0.075, -0.03, z) * smooth(0.055, 0.01, z) ; c.lerp(H.band, band * (0.12 + smooth(0.3, 1.0, n) * 0.3));
      fx.set(0, 0, 0, band * 1.0 + smooth(0.06, 0.1, z) * 0.35); if (z < -0.11) { c.lerp(H.white, 0.6); fx.set(0, 0, 0, 0); }
    },
    covert(row, v, under, n, c, fx) {
      if (under) {
        set(c, H.cream, H.cream2, n * 0.8); fx.set(0, 0.18, 0, 0.25);
        const patagial = (row === 0 || (row === 1 && n > 0.6)) && v > 0.15 && v < 2.05, comma = row >= 2 && v > 1.95 && v < 2.45; if (patagial || comma) { set(c, H.band, H.back, n); fx.set(0, 0.3, 0.3, 0); }
        return;
      }
      set(c, H.back, H.back2, n * 0.75 + [0.25, 0.15, 0.05, -0.1][row]); if (n > 0.8 && row > 1 && v < 0.9) c.lerp(H.scap, 0.15); fx.set(row === 3 ? 0.35 : 0, 0.3, 0.8, 0.2);
    },
    prim: { base: '#4a3626', edge: '#2a1c13', bars: 7, bar: '#221710', pale: '#efe4d0', under: 1.65, notch: 0.34, darkTip: 0.62 }, sec: { base: '#5b4330', edge: '#2e1f15', bars: 7, bar: '#2a1c13', pale: '#e9dcc4', under: 2.0, notch: 0, darkTip: 0.86 },
    tailF: { base: '#9c431f', edge: '#b85c30', bars: 0, pale: '#df8a50', under: 1.3, notch: 0, band: '#2a130a', tip: '#f0e0c8' }, legColor: C('#d9b98d'), barFreq: 600,
  },
  owl: {
    seed: 37, lengthFront: 0.135, comp: 1.2, dihedral: 0.05, hunch: 0.014,
    profile: [[0.2340, 0.046, 0.012, 0.012, 0.012], [0.2325, 0.049, 0.040, 0.037, 0.036], [0.2260, 0.052, 0.058, 0.053, 0.048], [0.212, 0.054, 0.068, 0.061, 0.055], [0.188, 0.052, 0.070, 0.063, 0.058], [0.162, 0.044, 0.064, 0.058, 0.060], [0.136, 0.030, 0.063, 0.057, 0.065], [0.100, 0.012, 0.080, 0.069, 0.080], [0.045, 0.000, 0.092, 0.074, 0.092], [-0.020, -0.002, 0.089, 0.070, 0.089], [-0.080, 0.000, 0.075, 0.058, 0.072], [-0.135, 0.006, 0.053, 0.040, 0.047], [-0.180, 0.010, 0.033, 0.022, 0.026], [-0.214, 0.011, 0.015, 0.009, 0.011]],
    head: { c: [0, 0.052, 0.187], neck: [0.098, 0.140], tufts: true },
    coat: [[0.234, 0.012, 0.0065, 0.0008], [0.200, 0.019, 0.0095, 0.0014], [0.160, 0.028, 0.0125, 0.0022], [0.120, 0.042, 0.019, 0.0030], [0.060, 0.056, 0.030, 0.0030], [-0.080, 0.062, 0.033, 0.0030], [-0.210, 0.050, 0.022, 0.0040]],
    hackle: [0.10, 0.16],
    eye: { r: 0.0172, z: 0.2310, y: 0.0600, x: 0.0272, yaw: 0.17, inset: 0, iris: '#ffc21a', iris2: '#e06a00', pupil: 0.56, ring: C('#17100b'), brow: 0, glow: 0.34 },
    beak: {
      pos: [0, 0.0455, 0.2355], L: 0.027, D: 0.019, W: 0.016, down: 0.85, cere: 0.22, base: C('#6a665e'), mid: C('#3c3b3c'), tip: C('#0c0c0e'), nostril: false, gape: null,
      top: [[0, 0.55], [0.2, 0.58], [0.38, 0.56], [0.56, 0.48], [0.73, 0.32], [0.87, 0.08], [0.96, -0.2], [0.99, -0.55], [0.93, -0.95]],
      cut: [[0, -0.16], [0.2, -0.18], [0.38, -0.18], [0.54, -0.16], [0.66, -0.2], [0.76, -0.2], [0.82, -0.34], [0.87, -0.62], [0.93, -0.95]],
      wid: [0.50, 0.46, 0.40, 0.33, 0.26, 0.20, 0.14, 0.08, 0.0],
      low: [[0, -0.55], [0.14, -0.52], [0.28, -0.46], [0.42, -0.40], [0.54, -0.34], [0.66, -0.28], [0.72, -0.2]],
    },
    wing: { S: [0.062, 0.034, 0.066], hum: 0.120, ulna: 0.140, hand: 0.085, prim: 0.330, primW: 0.066, sec: 0.235, secW: 0.062, nSec: 13, slot: 0.25, lead: 0.022 },
    tail: { n: 12, len: 0.190, w: 0.055, spread: 0.55, base: [0, 0.012, -0.182], round: 0.12, cov: [C('#8d7a64'), C('#d5c6ad')] },
    leg: { hip: [0.040, -0.030, -0.004], thigh: 0.060, thighR: 0.033, tarsus: 0.060, tr: 0.0125, toe: 0.046, claw: 0.027, skin: C('#d6c4a2'), feathered: true },
    paint(x, y, z, up, n, c, fx) {
      const upn = up + (vnoise(x * 60, z * 60) - 0.5) * 0.5;
      const bib = smooth(0.012, 0.003, Math.abs(z - 0.166 + x * x * 7) - 0.022) * smooth(0.25, -0.3, up) * smooth(0.060, 0.044, Math.abs(x)) * smooth(0.044, 0.030, y);
      if (z > 0.152 && upn > -0.35) { set(c, O.head, O.head2, n); fx.set(0, 0.55, 0.2, 0.15); }
      else if (upn > 0.05) { set(c, O.back, O.back2, n * 0.8); fx.set(0.25, 0.75, 0.3, 0.15); }
      else { set(c, O.front, O.front2, n * 0.55 + smooth(0.06, 0.13, z) * 0.35 + smooth(-0.55, 0.05, upn) * 0.3); fx.set(0.85, 0.12, 0, smooth(0.03, 0.11, z) * 0.55); }
      if (bib > 0) { c.lerp(O.bib, bib); fx.multiplyScalar(1 - bib); }
    },
    covert(row, v, under, n, c, fx) {
      if (under) { set(c, C('#efe6d4'), C('#bda88a'), n * 0.8); fx.set(0.6, 0.15, 0, 0); return; }
      set(c, O.back, O.back2, n * 0.9 + [0.05, 0, 0.05, 0.2][row]); if (n > 0.86 && row > 0) c.lerp(O.front, 0.6); fx.set(0.45, 0.8, 0.25, 0.1);
    },
    prim: { base: '#705e4b', edge: '#483a2d', bars: 7, bar: '#332820', pale: '#b7a286', under: 1.12, notch: 0.10, soft: 1 }, sec: { base: '#6e5c49', edge: '#473a2d', bars: 6, bar: '#362b22', pale: '#b09b80', under: 1.12, notch: 0, soft: 1 },
    tailF: { base: '#a08c72', edge: '#6b5a48', bars: 7, bar: '#352b21', pale: '#e2d4bd', under: 1.3, notch: 0, soft: 1 }, legColor: C('#d9cbb4'), barFreq: 520, rust: O.rust,
  },
};

// ---- Harris's hawk: the red-tail's build with a longer tail and legs and broad paddle wings. Chocolate body, chestnut shoulders and thighs, black and white tail
const R = { choc: C('#21130b'), choc2: C('#553420'), chest: C('#542c17'), chest2: C('#8a5432'), white: C('#f6f0e2'), white2: C('#dccfb8'), lore: C('#d9a71f') };
SPEC.harris = {
  ...SPEC.hawk, seed: 53, dihedral: 0.10, hunch: 0.016,
  eye: { ...SPEC.hawk.eye, iris: '#6b3514', iris2: '#2a1006', pupil: 0.54, ring: C('#e0ac24'), brow: 0.0046, glow: 0.13 },
  beak: { ...SPEC.hawk.beak, L: 0.033, D: 0.0235, base: C('#f0bd22'), mid: C('#7d8794'), tip: C('#0e0f13'), gape: C('#ecb322') },
  wing: { ...SPEC.hawk.wing, hum: 0.112, ulna: 0.132, prim: 0.288, primW: 0.056, sec: 0.226, secW: 0.054, slot: 0.9 },
  tail: { ...SPEC.hawk.tail, len: 0.262, w: 0.052, spread: 0.62, round: 0.08, cov: [C('#f3ecdc'), C('#fffaf0')] },
  leg: { ...SPEC.hawk.leg, thigh: 0.070, thighR: 0.028, tarsus: 0.086, tr: 0.0066, toe: 0.043, claw: 0.024, skin: C('#f0b91c') },
  paint(x, y, z, up, n, c, fx) {
    const nz = vnoise(x * 80 + 5, z * 80) - 0.5;
    if (z > 0.214 - Math.abs(y - 0.0455) * 1.2 && Math.abs(x) > 0.005 && y > 0.038 && y < 0.053) { set(c, R.lore, C('#e8c45a'), n); fx.set(0, 0, 0, 0); return; } // bare yellow face in front of the eye
    if (z < -0.118 + nz * 0.02) { set(c, R.white, R.white2, n * 0.6); fx.set(0, 0, 0, 0); return; } // white rump and vent
    set(c, R.choc, R.choc2, n * 0.7 + clamp(up) * 0.18 + nz * 0.2);
    const flank = smooth(0.2, -0.35, up) * smooth(0.05, -0.02, z) * smooth(-0.13, -0.06, z); c.lerp(mix(R.chest, R.chest2, n), flank * 0.55); // rust seeping into the belly and flanks
    fx.set(0, 0.10, 0.35, 0.10);
  },
  covert(row, v, under, n, c, fx) {
    if (under) { set(c, R.chest, R.chest2, n * 0.9); if (row === 3) c.lerp(R.choc2, 0.55); fx.set(0, 0.12, 0.3, 0); return; }
    if (row < 2) { set(c, R.chest, R.chest2, n * 0.85 + (row ? 0 : 0.18)); if (row === 1) c.lerp(R.choc2, smooth(0.55, 0.95, n) * 0.6); fx.set(0, 0.14, 0.55, 0); return; }
    set(c, R.choc, R.choc2, n * 0.8 + (row === 2 ? 0.15 : -0.05)); if (row === 2 && n > 0.75) c.lerp(R.chest, 0.6); fx.set(0, 0.14, 0.7, 0.15);
  },
  prim: { base: '#1b1411', edge: '#2e211a', bars: 0, pale: '#5a473a', under: 1.8, notch: 0.36 }, sec: { base: '#251a14', edge: '#3d2c22', bars: 6, bar: '#17100c', pale: '#5e4838', under: 1.7, notch: 0 },
  tailF: { base: '#14100e', edge: '#2a211c', bars: 0, pale: '#3a2f28', under: 1.5, notch: 0, tip: '#f8f2e6', tipAt: 0.90, root: '#f8f2e6', rootTo: 0.36 }, legColor: C('#66361d'), barFreq: 600,
};

/** interpolate the outline at z (clamped): {y, w, up, dn} */
export function outlineAt(profile, z, out = {}) {
  let i = 0; while (i < profile.length - 2 && profile[i + 1][0] > z) i++;
  const a = profile[i], b = profile[i + 1], t = clamp((a[0] - z) / (a[0] - b[0] || 1));
  out.y = lerp(a[1], b[1], t); out.w = lerp(a[2], b[2], t); out.up = lerp(a[3], b[3], t); out.dn = lerp(a[4], b[4], t); return out;
}
/** half width of the body surface at height y and station z */
export function surfaceX(profile, z, y) { const o = outlineAt(profile, z), k = clamp(Math.abs(y - o.y) / (y > o.y ? o.up : o.dn)); return o.w * Math.sqrt(1 - k * k); }
