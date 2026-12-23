// Vegetation and river furniture: conifers, black cottonwoods, ferns, shrubs, snags, logs and wet boulders.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry, vnoise, fbm, lerp, smooth, clamp } from '../lib/noise.js';
import { ATMOS } from './river-sky.js';
import { cx, dcx, halfWidth, bankDist, gravelWidth, forestEdge } from './river-terrain.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2, UP = V(0, 1, 0);
const hsl = (h, s, l) => `hsl(${h} ${s}% ${l}%)`;

// ---------------------------------------------------------------- textures
/** canvas -> mipmapped DataTexture; transparent texels take the cell's mean colour so mips do not darken */
function cutoutTexture(canvas, cells) {
  const w = canvas.width, h = canvas.height, src = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data, data = new Uint8Array(src.length);
  data.set(src);
  for (const [x0, y0, cw, ch] of cells) {
    let r = 0, g = 0, b = 0, n = 0;
    for (let y = y0; y < y0 + ch; y++) for (let x = x0; x < x0 + cw; x++) { const k = (y * w + x) * 4; if (src[k + 3] > 200) { r += src[k]; g += src[k + 1]; b += src[k + 2]; n++; } }
    if (!n) continue; r /= n; g /= n; b /= n;
    for (let y = y0; y < y0 + ch; y++) for (let x = x0; x < x0 + cw; x++) { const k = (y * w + x) * 4, a = data[k + 3] / 255; if (a < 1) { const t = smooth(0, 0.8, a); data[k] = lerp(r, data[k], t); data[k + 1] = lerp(g, data[k + 1], t); data[k + 2] = lerp(b, data[k + 2], t); } }
  }
  const t = new THREE.DataTexture(data, w, h); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
function stroke(g, x0, y0, x1, y1, w, col) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
/** a bough seen from above: base at y=0, tip at y=H */
function bough(g, rnd, W, H, kind) {
  const [hue, sat, light, step, nl, nw] = [[96, 48, 21, 15, 17, 4.6], [112, 40, 17, 12, 21, 3.4], [152, 30, 19, 11, 16, 3.2]][kind];
  g.lineCap = 'round'; const mid = W / 2;
  stroke(g, mid, 0, mid, H * 0.9, 9, hsl(22, 40, 14));
  const sprig = (x, y, ang, len, wdt) => {
    const ex = x + Math.sin(ang) * len, ey = y + Math.cos(ang) * len;
    stroke(g, x, y, ex, ey, wdt, hsl(26, 36, 15));
    for (let d = 3; d < len; d += 5.5) {
      const t = d / len, px = x + (ex - x) * t, py = y + (ey - y) * t, l = nl * (1 - t * 0.45) * (0.75 + rnd() * 0.5);
      for (const s of [-1, 1]) {
        const a = ang + s * (kind === 0 ? 0.62 : 1.0) + (rnd() - 0.5) * 0.35;
        stroke(g, px, py, px + Math.sin(a) * l, py + Math.cos(a) * l, nw, hsl(hue + (rnd() - 0.5) * 16 - t * 14, sat + rnd() * 14, light * (0.55 + t * 0.6 + rnd() * 0.55)));
      }
    }
    stroke(g, ex, ey, ex + Math.sin(ang) * 10, ey + Math.cos(ang) * 10, nw, hsl(hue - 30, sat + 15, light * 1.8));
  };
  for (let y = 12; y < H * 0.93; y += step * (0.8 + rnd() * 0.5)) {
    const t = y / H, len = W * 0.55 * (1 - t * 0.72) * (0.75 + rnd() * 0.35);
    for (const s of [-1, 1]) sprig(mid, y, s * (0.95 - t * 0.35) + (rnd() - 0.5) * 0.25, len, 2.6);
  }
  sprig(mid, H * 0.82, 0, H * 0.14, 4);
}
function bark(g, rnd, x0, W, H, dead) {
  g.fillStyle = dead ? '#8d857b' : '#4a3426'; g.fillRect(x0, 0, W, H); g.save(); g.beginPath(); g.rect(x0, 0, W, H); g.clip(); g.lineCap = 'round';
  for (let i = 0; i < 900; i++) {
    const x = x0 + rnd() * W, y = rnd() * H, l = 12 + rnd() * (dead ? 90 : 50);
    stroke(g, x, y, x + (rnd() - 0.5) * 7, y + l, 1 + rnd() * (dead ? 2.5 : 5), dead ? hsl(30 + rnd() * 20, 6 + rnd() * 10, 18 + rnd() * 58) : hsl(16 + rnd() * 18, 25 + rnd() * 20, 7 + rnd() * 30));
  }
  if (!dead) for (let i = 0; i < 70; i++) { g.fillStyle = hsl(70 + rnd() * 40, 45, 20 + rnd() * 25); g.globalAlpha = 0.5; g.beginPath(); g.ellipse(x0 + rnd() * W, rnd() * H, 3 + rnd() * 10, 5 + rnd() * 16, 0, 0, TAU); g.fill(); g.globalAlpha = 1; }
  g.restore();
}
function leaf(g, x, y, a, r, col) { g.fillStyle = col; g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, -r); g.quadraticCurveTo(r * 0.85, -r * 0.3, 0, r); g.quadraticCurveTo(-r * 0.85, -r * 0.3, 0, -r); g.fill(); g.restore(); }
function leafCluster(g, rnd, x0, y0, W, H, n, r, cols) {
  g.lineCap = 'round';
  for (let i = 0; i < 9; i++) stroke(g, x0 + W / 2, y0 + H / 2, x0 + W * (0.2 + rnd() * 0.6), y0 + H * (0.2 + rnd() * 0.6), 2.5, '#4a3020');
  for (let i = 0; i < n; i++) {
    const a = rnd() * TAU, d = Math.pow(rnd(), 0.6) * 0.45, c = cols[(rnd() * cols.length) | 0];
    leaf(g, x0 + W / 2 + Math.cos(a) * d * W, y0 + H / 2 + Math.sin(a) * d * H, rnd() * TAU, r * (0.7 + rnd() * 0.6), hsl(c[0] + rnd() * 9, c[1], c[2] * (0.7 + rnd() * 0.6)));
  }
}
const GOLD = [[46, 92, 52], [40, 90, 47], [32, 85, 42], [52, 85, 55], [62, 62, 40]];

/** atlas 1024x512: three boughs and bark (conifers) */
function coniferAtlas() {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512; const g = cv.getContext('2d', { willReadFrequently: true }), rnd = mulberry(211);
  for (let k = 0; k < 3; k++) { g.save(); g.translate(k * 256, 0); g.beginPath(); g.rect(0, 0, 256, 512); g.clip(); bough(g, rnd, 256, 512, k); g.restore(); }
  bark(g, rnd, 768, 256, 512, false);
  return cutoutTexture(cv, [[0, 0, 256, 512], [256, 0, 256, 512], [512, 0, 256, 512], [768, 0, 256, 512]]);
}
/** atlas 1024x512: gold leaf clusters, red-gold shrub leaves, fern frond, pale bark */
function broadAtlas() {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512; const g = cv.getContext('2d', { willReadFrequently: true }), rnd = mulberry(223);
  leafCluster(g, rnd, 0, 0, 256, 256, 210, 17, GOLD);
  leafCluster(g, rnd, 0, 256, 256, 256, 190, 18, [[14, 82, 40], [6, 75, 36], [30, 88, 46], [46, 85, 48], [80, 50, 30]]);
  g.save(); g.translate(256, 0); g.lineCap = 'round'; stroke(g, 128, 0, 128, 490, 7, '#6b5a24');
  for (let y = 18; y < 485; y += 17) { const t = y / 512, len = 116 * Math.sin(Math.min(1, t * 1.25 + 0.12) * Math.PI * 0.86) * (0.85 + rnd() * 0.3); for (const s of [-1, 1]) { const ex = 128 + s * len, ey = y + len * 0.42; stroke(g, 128, y, ex, ey, 3, '#4e6b1e'); for (let d = 0.08; d < 1; d += 0.085) { const px = 128 + s * len * d, py = y + len * 0.42 * d; for (const u of [-1, 1]) leaf(g, px, py + u * 8 * (1 - d * 0.6), u > 0 ? -s * 0.5 : Math.PI + s * 0.5, 9.5 * (1 - d * 0.55), hsl(78 + rnd() * 20 - d * 22, 62, 22 + d * 18 + rnd() * 12)); } } }
  g.restore();
  for (let i = 0; i < 150; i++) { const x = 640 + (rnd() - 0.5) * 120, h = 180 + rnd() * 310, lean = (rnd() - 0.5) * 150, col = rnd() < 0.55 ? hsl(72 + rnd() * 24, 55, 24 + rnd() * 22) : hsl(38 + rnd() * 14, 70, 38 + rnd() * 24);
    g.strokeStyle = col; g.lineWidth = 3 + rnd() * 4; g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x + lean * 0.25, h * 0.6, clamp(x + lean, 516, 764), h); g.stroke(); }
  bark(g, rnd, 768, 256, 512, false);
  g.globalAlpha = 0.45; g.fillStyle = '#b9ae9a'; g.fillRect(768, 0, 256, 512); g.globalAlpha = 1;
  for (let i = 0; i < 300; i++) stroke(g, 772 + rnd() * 248, rnd() * 512, 772 + rnd() * 248, rnd() * 512 * 0.02 + rnd() * 500, 1.5, 'rgba(40,28,18,.25)');
  return cutoutTexture(cv, [[0, 0, 256, 256], [0, 256, 256, 256], [256, 0, 256, 512], [512, 0, 256, 512], [768, 0, 256, 512]]);
}
/** atlas 1024x512: whole-tree silhouettes for distant cards. 3 conifers and a gold cottonwood. Top of canvas is the tree top. */
function farAtlas() {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512; const g = cv.getContext('2d', { willReadFrequently: true }), rnd = mulberry(227);
  g.lineCap = 'round';
  const styles = [[102, 46, 16, 0.43, 1.0], [128, 40, 13, 0.34, 0.7], [164, 32, 16, 0.30, 0.85]];
  styles.forEach(([hue, sat, light, spread, droop], k) => {
    const mid = k * 256 + 128; stroke(g, mid, 130, mid, 510, 9, '#2a1a10');
    for (let y = 14; y < 470; y += 10 + rnd() * 9) {
      const t = y / 512, len = Math.min(122, 256 * spread * Math.pow(t, 0.62) * (0.5 + rnd() * 0.85) + 13);
      for (let b = 0; b < 4; b++) {
        const s = b % 2 ? 1 : -1, L = len * (b < 2 ? 1 : 0.35 + rnd() * 0.5), ex = mid + s * L, ey = y + L * 0.38 * droop + rnd() * 6;
        stroke(g, mid, y - 6, ex, ey, 5, hsl(hue, sat, light * (0.55 + rnd() * 0.5)));
        for (let d = 0.15; d <= 1.02; d += 0.11) { const px = mid + (ex - mid) * d, py = y - 6 + (ey - y + 6) * d; for (let n = 0; n < 3; n++) stroke(g, px, py, px + (rnd() - 0.4) * s * 17, py + rnd() * 17, 4, hsl(hue + (rnd() - 0.5) * 20 - d * 12, sat + rnd() * 12, light * (0.55 + d * 0.65 + rnd() * 0.6))); }
      }
    }
  });
  { const mid = 896; stroke(g, mid, 150, mid - 5, 512, 12, '#8c8272');
    const clumps = [[0, 62, 38], [-30, 118, 46], [34, 140, 44], [-62, 196, 42], [8, 190, 50], [64, 222, 40], [-34, 262, 46], [42, 298, 46], [-64, 326, 34], [-6, 340, 38], [30, 92, 30], [78, 168, 26], [-86, 240, 24]];
    for (const [ox, y] of clumps) stroke(g, mid - 3, Math.min(470, y + 90), mid + ox * 0.9, y + 8, 3.5, '#7a6c5a');
    for (const [ox, cy, R] of clumps) for (let i = 0; i < R * 4.6; i++) { const a = rnd() * TAU, d = Math.pow(rnd(), 0.62), x = mid + ox + Math.cos(a) * d * R, y = cy + Math.sin(a) * d * R * 1.05; const lit = clamp(0.55 + (x - mid - ox) / (R * 3) - (y - cy) / (R * 1.7)), c = GOLD[(rnd() * GOLD.length) | 0]; leaf(g, x, y, rnd() * TAU, 4.5 + rnd() * 4, hsl(c[0], c[1], c[2] * (0.34 + lit * 0.95 + rnd() * 0.2))); } }
  return cutoutTexture(cv, [[0, 0, 256, 512], [256, 0, 256, 512], [512, 0, 256, 512], [768, 0, 256, 512]]);
}

// ---------------------------------------------------------------- materials
/** cut-out foliage on the standard material: two-sided without normal flipping, wind sway, backlight and haze */
function foliageMaterial(U, q, map, { sway = 1, trans = 1, far = false, height = 20 } = {}) {
  // matte on purpose: a low sun puts a glaring grazing sheen on standard materials
  const mat = new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide, vertexColors: true, alphaTest: 0.34, alphaToCoverage: q.msaa > 0 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: U.uTime, uSunDir: U.uSunDir }, far ? { uLodC: U.uLodC, uLodR: U.uLodR, uLodF: U.uLodF } : {});
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
uniform float uTime; varying vec3 vW; varying float vLeaf;
${far ? 'attribute float aVar; uniform vec2 uLodC; uniform float uLodR; uniform vec3 uLodF, uSunDir;' : ''}`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>
${far ? 'vMapUv.x=(vMapUv.x+aVar)*.25;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
 { vec3 ip=vec3(instanceMatrix[3]); float hk=clamp(position.y/${height.toFixed(1)},0.,1.); float w=sin(uTime*1.15+ip.x*.13+ip.z*.11)+.45*sin(uTime*2.7+ip.x*.4+position.y*.5);
   transformed.x+=w*hk*hk*${(0.16 * sway).toFixed(3)}; transformed.z+=w*hk*hk*${(0.09 * sway).toFixed(3)};
   transformed.y+=sin(uTime*3.1+position.x*3.+position.z*2.+ip.x)*hk*${(0.025 * sway).toFixed(3)}*step(.6,length(position.xz)); }`)
      .replace('#include <project_vertex>', `#include <project_vertex>
 vW=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz; vLeaf=1.;
${far ? '{ vec2 d=vec2(instanceMatrix[3].x,instanceMatrix[3].z)-uLodC; float l=length(d); if(l<uLodR && (l<=min(uLodR,34.) || dot(d,uLodF.xy)>=l*uLodF.z || dot(d,normalize(uSunDir.xz))>=l*.7)) gl_Position=vec4(0.,0.,2.,1.); }' : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform vec3 uSunDir; varying vec3 vW;
${ATMOS}`)
      // alpha grows with mip level so distant foliage keeps its coverage
      .replace('#include <map_fragment>', `vec4 tc=texture2D(map,vMapUv);
 { vec2 tx=vMapUv*vec2(1024.,512.); float l=max(0.,.5*log2(max(dot(dFdx(tx),dFdx(tx)),dot(dFdy(tx),dFdy(tx))))); tc.a*=1.+l*${far ? '.14' : '.3'}; }
 ${far ? '{ vec3 fn=normalize(cross(dFdx(vW),dFdy(vW))), vd=normalize(vW-cameraPosition); tc.a*=smoothstep(.16,.42,abs(dot(fn,vd))); if(abs(fn.y)>.55) tc.a*=smoothstep(.22,.45,-vd.y); }' : ''}
 diffuseColor*=tc;`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
 normal=normalize(vNormal); nonPerturbedNormal=normal;`)
      .replace('#include <opaque_fragment>', `
 { vec3 v=vW-cameraPosition; vec3 vd=normalize(v); float b=max(dot(vd,uSunDir),0.);
   outgoingLight+=diffuseColor.rgb*vec3(1.5,.82,.30)*(pow(b,5.)*${(1.5 * trans).toFixed(2)}+.10*${trans.toFixed(2)});
   outgoingLight=haze(outgoingLight,v); }
#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => `fol${sway}-${trans}-${far}-${height}-${q.msaa}`;
  return mat;
}
/** bark, snags, logs, rocks: standard material with haze; rock adds wet and moss by height and facing */
function solidMaterial(U, o = {}, rock = false) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, ...o });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uSunDir: U.uSunDir, tNoise: U.tNoise });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vWN;')
      .replace('#include <project_vertex>', `#include <project_vertex>
 #ifdef USE_INSTANCING
  vW=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz; vWN=normalize(mat3(instanceMatrix)*objectNormal);
 #else
  vW=(modelMatrix*vec4(transformed,1.)).xyz; vWN=objectNormal;
 #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform vec3 uSunDir; uniform sampler2D tNoise; varying vec3 vW; varying vec3 vWN;
float gRough; float gBump;
${ATMOS}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
 gRough=roughness; gBump=0.;
${rock ? ` { vec3 n=abs(normalize(vWN)); vec3 w=n/(n.x+n.y+n.z); vec4 a=texture2D(tNoise,vW.zy*.19)*w.x+texture2D(tNoise,vW.xz*.19)*w.y+texture2D(tNoise,vW.xy*.19)*w.z; vec4 b=texture2D(tNoise,vW.xz*.83+vW.y*.37);
   vec3 rc=mix(vec3(.045,.042,.055),vec3(.26,.21,.20),smoothstep(.32,.68,a.r)); rc=mix(rc,vec3(.30,.14,.07),smoothstep(.62,.75,a.a)*.6); rc*=mix(.7,1.25,b.g)*mix(.55,1.1,smoothstep(.0,.25,a.b));
   float wet=smoothstep(.55,.12,vW.y+(b.r-.5)*.25); rc*=mix(1.,.38,wet);
   float moss=smoothstep(.45,.85,vWN.y+(a.g-.5)*1.1+(b.a-.5)*.6)*smoothstep(.2,.55,vW.y); rc=mix(rc,mix(vec3(.03,.09,.008),vec3(.24,.30,.02),b.g),moss);
   diffuseColor.rgb*=rc; gRough=mix(mix(.85,.16,wet),.95,moss); gBump=a.r*.22+b.r*.05+moss*b.a*.06; }` : ''}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gRough;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
 #if defined(USE_EMISSIVEMAP) && defined(USE_COLOR)
  totalEmissiveRadiance*=vColor.rgb*vColor.rgb;
 #endif`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
 { vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition); vec3 r1=cross(sy,normal), r2=cross(normal,sx); float det=dot(sx,r1); vec3 g=sign(det)*(dFdx(gBump)*r1+dFdy(gBump)*r2); normal=normalize(abs(det)*normal-g+vec3(0.,0.,1e-9)); }`)
      .replace('#include <opaque_fragment>', `
 { vec3 v=vW-cameraPosition; vec3 vd=normalize(v);
   float rim=pow(1.-clamp(dot(normalize(normal),normalize(vViewPosition)),0.,1.),3.); outgoingLight+=vec3(1.3,.62,.24)*rim*pow(max(dot(vd,uSunDir),0.),2.)*.35;
   outgoingLight=haze(outgoingLight,v); }
#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => `solid-${rock}`;
  return mat;
}

// ---------------------------------------------------------------- geometry
class Builder {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  v(p, n, u, v, c) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.u.push(u, v); if (c.length) this.c.push(c[0], c[1], c[2]); else this.c.push(c, c, c); return this.p.length / 3 - 1; }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  /** a smooth limb for bare wood: spline through pts, radius and colour from functions of metres along it. Needs a repeating texture */
  limb(pts, radius, sides, rings, colour, bumps = null) {
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), L = curve.getLength(), base = this.p.length / 3;
    const s = V(), t = V(), d = V(), n = V(), p = V(), c = V(), up = V();
    for (let k = 0; k <= rings; k++) {
      const u = k / rings; curve.getPointAt(u, c); curve.getTangentAt(u, d);
      if (!k) { up.set(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0); s.crossVectors(up, d).normalize(); } else s.addScaledVector(d, -s.dot(d)).normalize(); // carried along, so the grain does not twist
      t.crossVectors(d, s);
      for (let j = 0; j <= sides; j++) {
        const a = (j / sides) * TAU; n.copy(s).multiplyScalar(Math.cos(a)).addScaledVector(t, Math.sin(a));
        const r = radius(u * L, L) + (bumps ? bumps(j % sides / sides, u * L, c, n) : 0);
        this.v(p.copy(c).addScaledVector(n, r), n, Math.abs((j / sides) * 2 - 1) * 0.9 + 0.05, u * L * 0.34, colour(j % sides / sides, u * L, c, n));
      }
    }
    for (let k = 0; k < rings; k++) for (let j = 0; j < sides; j++) { const a = base + k * (sides + 1) + j; this.quad(a, a + 1, a + sides + 2, a + sides + 1); }
  }
  /** tapered, bent tube through points; uv into the column [u0,u0+uw] */
  tube(pts, radii, sides, u0, uw, col = 1, vScale = 0.25) {
    const d = V(), s = V(), t = V(), n = V(), p = V(); let len = 0; const base = this.p.length / 3;
    for (let k = 0; k < pts.length; k++) {
      d.subVectors(pts[Math.min(k + 1, pts.length - 1)], pts[Math.max(k - 1, 0)]).normalize(); s.set(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize(); t.crossVectors(d, s);
      if (k) len += pts[k].distanceTo(pts[k - 1]);
      for (let j = 0; j <= sides; j++) { const a = (j / sides) * TAU; n.copy(s).multiplyScalar(Math.cos(a)).addScaledVector(t, Math.sin(a)); p.copy(pts[k]).addScaledVector(n, radii[k]); this.v(p, n, u0 + uw * (0.04 + 0.92 * Math.abs((j / sides) * 2 - 1)), (len * vScale) % 1, col); }
    }
    for (let k = 0; k < pts.length - 1; k++) for (let j = 0; j < sides; j++) { const a = base + k * (sides + 1) + j; this.quad(a, a + 1, a + sides + 2, a + sides + 1); }
  }
  build() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); return g;
  }
}
/** a drooping bough: three verts across so it has volume from any angle */
function branch(B, rnd, origin, az, len, width, rise, droop, col, roll, segs = 3) {
  const out = V(Math.cos(az), 0, Math.sin(az)), side = V(-out.z, 0, out.x), p = V(), n = V(), q = V(); const rows = [];
  for (let k = 0; k <= segs; k++) {
    const t = k / segs, y = rise * t - droop * t * t + (t > 0.7 ? (t - 0.7) * droop * 0.55 : 0);
    p.copy(origin).addScaledVector(out, len * t); p.y += y * len;
    const w = width * (0.35 + 0.75 * Math.sin(Math.min(1, t * 0.9 + 0.12) * Math.PI)) * 0.5, sag = w * 0.55;
    n.copy(out).multiplyScalar(0.55 + t * 0.2).addScaledVector(UP, 0.85).normalize();
    const ao = col * (0.42 + 0.68 * t);
    const row = [];
    for (const s of [-1, 0, 1]) { q.copy(p).addScaledVector(side, s * w * Math.cos(roll)); q.y += s * w * Math.sin(roll) - Math.abs(s) * sag; row.push(B.v(q, n, 0.5 + s * 0.5, t, ao * (s ? 0.92 : 1.06))); }
    rows.push(row);
  }
  return rows;
}
function branchInto(B, rnd, column, ...args) {
  const start = B.u.length, rows = branch(B, rnd, ...args);
  for (let i = start; i < B.u.length; i += 2) B.u[i] = (B.u[i] + column) * 0.25;
  for (let k = 0; k < rows.length - 1; k++) for (let j = 0; j < 2; j++) B.quad(rows[k][j], rows[k][j + 1], rows[k + 1][j + 1], rows[k + 1][j]);
}

/** unit conifer about 22 m tall. kind: 0 western red cedar, 1 Douglas fir, 2 spruce */
function coniferGeometry(kind, seed, lod = 1) {
  const rnd = mulberry(seed), B = new Builder(), H = 22;
  const pts = [], rad = []; for (let k = 0; k <= 5; k++) { const t = k / 5; pts.push(V(Math.sin(t * 3 + seed) * 0.12 * t, t * H * 0.98 - 0.6 * (k === 0), 0)); rad.push(k === 0 ? 0.66 : 0.40 * Math.pow(1 - t, 0.85) + 0.025); }
  B.tube(pts, rad, 7, 0.75, 0.25);
  const cfg = [{ base: 0.10, len: 4.6, w: 0.62, rise: 0.02, droop: 0.55, step: 0.68 }, { base: 0.18, len: 4.0, w: 0.56, rise: 0.22, droop: 0.34, step: 0.74 }, { base: 0.08, len: 3.4, w: 0.54, rise: 0.04, droop: 0.34, step: 0.60 }][kind];
  const o = V(); let turn = rnd() * TAU;
  for (let y = H * cfg.base; y < H - 0.7; y += cfg.step * (0.85 + rnd() * 0.3) / lod) {
    const t = (y - H * cfg.base) / (H * (1 - cfg.base)), L = cfg.len * Math.pow(1 - t, kind === 1 ? 0.62 : 0.85) + 0.55, n = t > 0.8 ? 4 : 5;
    turn += 2.4;
    for (let b = 0; b < n; b++) {
      const az = turn + (b / n) * TAU + (rnd() - 0.5) * 0.6, len = L * (0.7 + rnd() * 0.55);
      o.set(0, y + (rnd() - 0.5) * cfg.step * 0.8, 0);
      branchInto(B, rnd, kind, o, az, len, len * cfg.w * (0.85 + rnd() * 0.3) / Math.sqrt(lod), cfg.rise * (0.6 + rnd() * 0.8) + t * 0.35, cfg.droop * (0.75 + rnd() * 0.5) * (1 - t * 0.5), 0.8 + rnd() * 0.42, (rnd() - 0.5) * 0.9, 3);
    }
  }
  for (let b = 0; b < 3; b++) branchInto(B, rnd, kind, o.set(0, H - 1.9, 0), (b / 3) * TAU, 0.55, 0.75, 3.4, 0.2, 1.1, 0, 2); // leader
  return B.build();
}

/** black cottonwood about 20 m tall, gold */
function cottonwoodGeometry(seed, lod = 1) {
  const rnd = mulberry(seed), B = new Builder(), o = V(), a = V(), b = V();
  B.tube([V(0, -0.6, 0), V(0.1, 4, 0.05), V(-0.15, 9, 0.1), V(0.05, 14, -0.1), V(0.1, 18.5, 0)], [0.62, 0.42, 0.3, 0.17, 0.05], 8, 0.75, 0.25);
  const crowns = [];
  for (let i = 0; i < 9; i++) {
    const y = 7 + i * 1.2 + rnd(), az = i * 2.4 + rnd(), r = (2.2 + rnd() * 2.6) * (1 - Math.max(0, i - 5) * 0.14);
    a.set(0, y, 0); b.set(Math.cos(az) * r, y + 2.2 + rnd() * 1.4, Math.sin(az) * r);
    B.tube([a.clone(), a.clone().lerp(b, 0.55).add(V(0, 0.5, 0)), b.clone()], [0.19 - i * 0.012, 0.10, 0.025], 5, 0.75, 0.25);
    crowns.push([b.clone(), 2.1]);
  }
  crowns.push([V(0, 18.6, 0), 2.0], [V(0.4, 15.5, -0.3), 2.4]);
  const x = V(), y = V(), n = V(), p = V();
  for (const [c, R] of crowns) for (let i = 0; i < Math.round(17 * lod); i++) {
    o.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(R * Math.pow(rnd(), 0.4)); o.y *= 0.75; o.add(c);
    const s = (0.75 + rnd() * 0.55) / Math.sqrt(lod); x.set(rnd() - 0.5, (rnd() - 0.5) * 0.7, rnd() - 0.5).normalize(); y.set(rnd() - 0.5, rnd() - 0.2, rnd() - 0.5).addScaledVector(x, -x.dot(y)).normalize();
    n.copy(o).sub(c).normalize().multiplyScalar(0.8).add(V(o.x * 0.08, 0.55, o.z * 0.08)).normalize();
    const col = 0.72 + rnd() * 0.55, id = [];
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.copy(o).addScaledVector(x, sx * s).addScaledVector(y, sy * s); id.push(B.v(p, n, (sx + 1) * 0.125, (sy + 1) * 0.25, col)); }
    B.quad(...id);
  }
  return B.build();
}
/** fern: arching fronds from a crown. shrub: leaf cards in a mound */
function fernGeometry(seed) {
  const rnd = mulberry(seed), B = new Builder(), o = V(0, 0.08, 0);
  for (let i = 0; i < 9; i++) { const len = 0.75 + rnd() * 0.6; const start = B.u.length, rows = branch(B, rnd, o, i * 2.4 + rnd(), len, len * 0.5, 1.25 + rnd() * 0.5, 1.15, 0.85 + rnd() * 0.35, (rnd() - 0.5) * 0.5, 4); for (let k = start; k < B.u.length; k += 2) B.u[k] = (B.u[k] + 1) * 0.25; for (let k = 0; k < rows.length - 1; k++) for (let j = 0; j < 2; j++) B.quad(rows[k][j], rows[k][j + 1], rows[k + 1][j + 1], rows[k + 1][j]); }
  return B.build();
}
function shrubGeometry(seed) {
  const rnd = mulberry(seed), B = new Builder(), o = V(), x = V(), y = V(), p = V(), n = V();
  for (let i = 0; i < 18; i++) {
    o.set((rnd() - 0.5) * 1.8, 0.3 + rnd() * 1.1, (rnd() - 0.5) * 1.8); const s = 0.36 + rnd() * 0.3; const a = rnd() * TAU;
    x.set(Math.cos(a), (rnd() - 0.5) * 0.8, Math.sin(a)).normalize(); y.set((rnd() - 0.5), 1, (rnd() - 0.5)).normalize(); n.set(o.x, 0.9, o.z).normalize(); const col = 0.65 + o.y * 0.4, id = [];
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.copy(o).addScaledVector(x, sx * s).addScaledVector(y, sy * s); id.push(B.v(p, n, (sx + 1) * 0.125, 0.5 + (sy + 1) * 0.25, col)); }
    B.quad(...id);
  }
  return B.build();
}
function tuftGeometry(seed) {
  const rnd = mulberry(seed), B = new Builder(), p = V(), n = V(0, 1, 0);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI + rnd() * 0.4, ox = (rnd() - 0.5) * 0.7, oz = (rnd() - 0.5) * 0.7, w = 0.55, h = 0.65 + rnd() * 0.45, id = [];
    for (const [s, t] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { p.set(ox + Math.cos(a) * s * w, t * h - 0.04, oz + Math.sin(a) * s * w); id.push(B.v(p, n, 0.5 + (s + 1) * 0.125, t, 0.75 + t * 0.5)); }
    B.quad(...id); }
  return B.build();
}
/** distant tree: three crossed planes and a star skirt, unit height 22 m */
function farGeometry() {
  const B = new Builder(), H = 22, p = V(), n = V();
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI, dx = Math.cos(a), dz = Math.sin(a), id = [];
    for (const [s, t] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { p.set(dx * s * 5.3, t * H - 0.4, dz * s * 5.3); n.set(dx * s * 0.3, 0.85, dz * s * 0.3).normalize(); id.push(B.v(p, n, (s + 1) * 0.5, 1 - t, 0.85 + t * 0.3)); }
    B.quad(...id);
  }
  // skirt so the tree still reads from above
  const c = B.v(V(0, H * 0.5, 0), UP, 0.5, 0.45, 1.15);
  const ring = []; for (let k = 0; k <= 6; k++) { const a = (k / 6) * TAU; ring.push(B.v(p.set(Math.cos(a) * 3.6, H * 0.44, Math.sin(a) * 3.6), n.set(Math.cos(a) * 0.5, 0.9, Math.sin(a) * 0.5).normalize(), k % 2 ? 0.93 : 0.07, 0.82, 0.8)); }
  for (let k = 0; k < 6; k++) B.i.push(c, ring[k + 1], ring[k]);
  return B.build();
}

// ---------------------------------------------------------------- placement
const flow = (z) => { const s = dcx(z), l = Math.hypot(s, 1); return [s / l, 1 / l]; };
const onBank = (z, side, d) => cx(z) + side * (halfWidth(z) + d) * Math.sqrt(1 + dcx(z) ** 2);

export function createVegetation(U, q, heightAt) {
  const group = new THREE.Group(), owned = [], keep = (o) => { owned.push(o); return o; };
  const obstacles = [], covers = [], perches = [], waterRocks = [], reflectHide = [];
  const rnd = mulberry(5150), m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), eu = new THREE.Euler(), pos = V(), scl = V(), color = new THREE.Color();
  const compose = (x, y, z, s, ry, sy = s, rx = 0, rz = 0) => m4.compose(pos.set(x, y, z), qt.setFromEuler(eu.set(rx, ry, rz)), scl.set(s, sy, s));

  const conTex = keep(coniferAtlas()), broadTex = keep(broadAtlas()), farTex = keep(farAtlas());
  const conMat = keep(foliageMaterial(U, q, conTex, { sway: 1, trans: 0.32, height: 22 }));
  const cotMat = keep(foliageMaterial(U, q, broadTex, { sway: 1.4, trans: 0.62, height: 20 }));
  const lowMat = keep(foliageMaterial(U, q, broadTex, { sway: 0.5, trans: 0.8, height: 1.4 }));
  const farMat = keep(foliageMaterial(U, q, farTex, { sway: 1, trans: 0.12, far: true, height: 22 }));

  const variants = [0, 1, 2].map((k) => keep(coniferGeometry(k, 31 + k * 7, q.density > 0.4 ? 1 : 0.6))).concat(keep(cottonwoodGeometry(77, q.density > 0.4 ? 1 : 0.55)));
  /** per variant at scale 1: tip height and crown radius */
  const dims = variants.map((g) => { g.computeBoundingBox(); const p = g.getAttribute('position'); let r = 0; for (let i = 0; i < p.count; i++) r = Math.max(r, Math.hypot(p.getX(i), p.getZ(i))); return { top: g.boundingBox.max.y, c: r }; });

  // ---- snag positions come first so no canopy swallows a perch
  // a line along the river first, then the widest gaps anywhere in the play area are filled
  const snagSpots = [];
  const NS = 20;
  for (let i = 0; i < NS; i++) {
    const z = -650 + (i / (NS - 1)) * 1300 + (rnd() - 0.5) * 14, side = i % 2 ? 1 : -1, d = 6 + rnd() * 8;
    snagSpots.push({ x: onBank(z, side, d), z, side, ph: i % 4 === 0 ? 20 + rnd() * 6 : 9 + rnd() * 9 });
  }
  for (const [z, side, d, ph] of [[-12, 1, 7, 11], [-58, -1, 6, 13]]) snagSpots.push({ x: onBank(z, side, d), z, side, ph }); // in view of the portrait
  {
    const cand = [];
    for (let gz = -690; gz <= 690; gz += 22) for (let gx = -690; gx <= 690; gx += 22) {
      const x = gx + (rnd() - 0.5) * 16, z = gz + (rnd() - 0.5) * 16; if (Math.hypot(x, z) > 690 || bankDist(x, z) < 16) continue;
      const h = heightAt(x, z); if (Math.abs(heightAt(x + 4, z) - h) + Math.abs(heightAt(x, z + 4) - h) > 4) continue;
      let gap = 1e9; for (const sp of snagSpots) gap = Math.min(gap, Math.hypot(x - sp.x, z - sp.z)); cand.push({ x, z, gap });
    }
    while (snagSpots.length < 62) {
      let best = cand[0]; for (const c of cand) if (c.gap > best.gap) best = c;
      // inland snags stand above the canopy so they can be picked out from far off
      snagSpots.push({ x: best.x, z: best.z, side: best.x > cx(best.z) ? 1 : -1, ph: 20 + rnd() * 9 });
      for (const c of cand) c.gap = Math.min(c.gap, Math.hypot(c.x - best.x, c.z - best.z));
    }
  }
  /** no tree stands near a perch */
  const clear = (x, z, r) => snagSpots.some((sp) => Math.abs(z - sp.z) < r && Math.hypot(x - sp.x, z - sp.z) < r);

  // ---- conifers and cottonwoods: candidate grid
  const trees = []; // {x,y,z,s,ry,v,tint}
  const addTree = (x, z, v, s, d) => {
    const c = dims[v].c * s;
    if ((d < 120 && (d - c < 27 || d < forestEdge(x, z))) || clear(x, z, 15 + c)) return;
    trees.push({ x, y: heightAt(x, z) - 0.25 * s, z, s, ry: rnd() * TAU, v, tint: rnd() });
  };
  const scatter = (step, x0, x1, z0, z1, grow, inner) => {
    for (let gz = z0; gz < z1; gz += step) for (let gx = x0; gx < x1; gx += step) {
      const x = gx + rnd() * step * 0.9, z = gz + rnd() * step * 0.9, r = rnd();
      if (inner && inner(x, z)) continue;
      const d = bankDist(x, z); if (d < 29) continue;
      const grove = fbm(x * 0.013, z * 0.013, 3), gold = fbm(x * 0.02 + 9, z * 0.02, 3);
      if (d < 90 && gold > 0.55) { if (r < 0.62) { if (rnd() < 0.24) addTree(x, z, (rnd() * 3) | 0, (0.5 + rnd() * 0.6) * grow, d); else addTree(x, z, 3, (0.45 + rnd() * 0.6) * grow, d); } continue; }
      if (r > clamp((grove - 0.28) * 4.4) * q.treeKeep) continue;
      if (d > 70 && vnoise(x * 0.028 + 11, z * 0.028) > 0.72) continue;
      const h = heightAt(x, z); if (h > 215 + (grove - 0.5) * 140) continue;
      if (Math.abs(heightAt(x + 3, z) - h) + Math.abs(heightAt(x, z + 3) - h) > 4.6) continue;
      const kind = fbm(x * 0.009 - 4, z * 0.009 + 2, 2); const v = kind < 0.45 ? 0 : kind < 0.57 ? 1 : 2;
      if (fbm(x * 0.017 - 31, z * 0.017, 3) > 0.66) { addTree(x, z, 3, (0.3 + rnd() * 0.3) * grow, d); continue; }
      addTree(x, z, rnd() < 0.18 ? (rnd() * 3) | 0 : v, (0.34 + Math.pow(rnd(), 1.8) * 0.66 + 0.3 + 0.18 * rnd()) * (0.74 + 0.5 * vnoise(x * 0.021, z * 0.021)) * grow, d);
    }
  };
  q = { ...q, treeKeep: 0.55 + q.density * 0.55 };
  const step = q.density > 0.6 ? 7.6 : q.density > 0.4 ? 9 : 11.5;
  scatter(step, -240, 240, -800, 800, 1);
  scatter(step * 2.1, -900, 900, -900, 900, 1.25, (x, z) => Math.abs(x) < 240 && Math.abs(z) < 800);
  scatter(step * 3.6, -1000, 1000, -1500, 1100, 1.4, (x, z) => Math.abs(x) < 900 && Math.abs(z) < 900);

  // ---- distant cards, one instanced mesh per cell
  const farGeo = keep(farGeometry()), CELL = 270, cells = new Map(), farCells = [];
  for (const t of trees) { const k = `${Math.floor((t.x + 1080) / CELL)},${Math.floor((t.z + 1600) / CELL)}`; let c = cells.get(k); if (!c) cells.set(k, (c = [])); c.push(t); }
  // stands differ in tone, so the forest reads as groves
  const tintOf = (t, out) => {
    if (t.v === 3) return out.setRGB(1.05, 0.88 + t.tint * 0.28, 0.8 + t.tint * 0.3);
    const a = smooth(0.35, 0.7, fbm(t.x * 0.011 + 3, t.z * 0.011 - 8, 3)), k = 0.66 + t.tint * 0.62;
    return out.setRGB(k * lerp(0.72, 1.45, a), k * lerp(0.92, 1.28, a), k * lerp(1.2, 0.72, a));
  };
  for (const list of cells.values()) {
    const g = keep(new THREE.BufferGeometry()); for (const n of ['position', 'normal', 'uv', 'color']) g.setAttribute(n, farGeo.getAttribute(n)); g.setIndex(farGeo.getIndex());
    const va = new Float32Array(list.length); g.setAttribute('aVar', new THREE.InstancedBufferAttribute(va, 1));
    const m = keep(new THREE.InstancedMesh(g, farMat, list.length)); m.receiveShadow = false;
    list.forEach((t, i) => { va[i] = t.v; const wide = t.v === 3 ? 1.12 : 1; m.setMatrixAt(i, compose(t.x, t.y, t.z, t.s * wide, t.ry, t.s * (t.v === 3 ? 0.93 : 1))); m.setColorAt(i, tintOf(t, color)); });
    m.computeBoundingSphere(); m.matrixAutoUpdate = false; group.add(m); farCells.push(m);
  }

  // ---- detailed trees near the camera, refilled when it moves
  const nearR = 45 + 55 * q.density;
  const sl = Math.hypot(U.uSunDir.value.x, U.uSunDir.value.z), sunX = U.uSunDir.value.x / sl, sunZ = U.uSunDir.value.z / sl;
  const lodSet = (items, geos, mats, radius, cap, cast) => {
    const mats16 = new Float32Array(items.length * 16), cols = new Float32Array(items.length * 3);
    items.forEach((t, i) => { compose(t.x, t.y, t.z, t.s, t.ry).toArray(mats16, i * 16); tintOf(t, color).toArray(cols, i * 3); });
    const meshes = geos.map((g, v) => {
      const m = keep(new THREE.InstancedMesh(g, Array.isArray(mats) ? mats[v] : mats, cap)); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false; m.castShadow = cast; m.receiveShadow = true; m.count = 0; group.add(m); return m;
    });
    const counts = new Int32Array(geos.length);
    const G = 32, grid = new Map(); items.forEach((t, i) => { const k = (Math.floor(t.x / G) + 512) * 1024 + (Math.floor(t.z / G) + 512); let c = grid.get(k); if (!c) grid.set(k, (c = [])); c.push(i); });
    // same test as the far card shader: near ring, view cone, and the sunward sector whose shadows fall into view
    const fill = (px, pz, fx, fz, cone) => {
      counts.fill(0); const R = radius, keepR = Math.min(R, 34), i0 = Math.floor((px - R) / G), i1 = Math.floor((px + R) / G), j0 = Math.floor((pz - R) / G), j1 = Math.floor((pz + R) / G);
      for (let a = i0; a <= i1; a++) for (let b = j0; b <= j1; b++) {
        const list = grid.get((a + 512) * 1024 + (b + 512)); if (!list) continue;
        for (let k = 0; k < list.length; k++) {
          const i = list[k], t = items[i], dx = t.x - px, dz = t.z - pz, d2 = dx * dx + dz * dz; if (d2 > R * R) continue;
          if (d2 > keepR * keepR) { const l = Math.sqrt(d2); if (dx * fx + dz * fz < l * cone && !(cast && dx * sunX + dz * sunZ >= l * 0.7)) continue; }
          const v = t.v % geos.length, n = counts[v]; if (n >= cap) continue;
          const am = meshes[v].instanceMatrix.array, ac = meshes[v].instanceColor.array, s = i * 16, o = n * 16;
          for (let e = 0; e < 16; e++) am[o + e] = mats16[s + e];
          ac[n * 3] = cols[i * 3]; ac[n * 3 + 1] = cols[i * 3 + 1]; ac[n * 3 + 2] = cols[i * 3 + 2]; counts[v] = n + 1;
        }
      }
      for (let v = 0; v < meshes.length; v++) { const m = meshes[v]; m.count = counts[v]; m.visible = counts[v] > 0; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
    };
    return { meshes, fill };
  };
  const nearTrees = lodSet(trees, variants, [conMat, conMat, conMat, cotMat], nearR, 700, true);

  // ---- meadow tufts, ferns and shrubs along the banks
  const ferns = [], shrubs = [], tufts = [];
  for (let i = 0, N = Math.round(52000 * q.density); i < N; i++) {
    const z = -820 + rnd() * 1640, side = rnd() < 0.5 ? -1 : 1, d = 1.5 + rnd() * 62, x = onBank(z, side, d), patch = vnoise(x * 0.09, z * 0.09);
    const gw = gravelWidth(x, z); if (patch < 0.4 || d < gw) continue;
    const y = heightAt(x, z) - 0.06; if (y < 0.12) continue;
    const item = { x, y, z, s: 0.55 + rnd() * 0.75, ry: rnd() * TAU, v: 0, tint: rnd() };
    if (d < forestEdge(x, z) - 4) { if (vnoise(x * 0.05 + 7, z * 0.05) > 0.7 && rnd() < 0.18 && !clear(x, z, 6)) shrubs.push(item); else tufts.push(item); }
    else if (vnoise(x * 0.05 + 7, z * 0.05) > 0.56) { if (rnd() < 0.5) shrubs.push(item); }
    else if (rnd() < 0.55) ferns.push(item);
  }
  const nearTufts = lodSet(tufts, [keep(tuftGeometry(9))], lowMat, 45 + 50 * q.density, 1800, false);
  const nearFerns = lodSet(ferns, [keep(fernGeometry(3))], lowMat, 40 + 35 * q.density, 800, false);
  const nearShrubs = lodSet(shrubs, [keep(shrubGeometry(5))], lowMat, 70 + 70 * q.density, 700, false);
  for (const m of [...nearTufts.meshes, ...nearFerns.meshes, ...nearShrubs.meshes]) reflectHide.push(m);

  // ---- snags: the perches. Each has a level limb running along the river at perch height.
  const barkCv = document.createElement('canvas'); barkCv.width = 256; barkCv.height = 512; bark(barkCv.getContext('2d', { willReadFrequently: true }), mulberry(331), 0, 256, 512, true);
  // bleached wood, lifted a little so it still reads on the shadow side against dark forest
  const paleCv = document.createElement('canvas'); paleCv.width = 256; paleCv.height = 512;
  { const g = paleCv.getContext('2d'); g.drawImage(barkCv, 0, 0); g.globalAlpha = 0.44; g.fillStyle = '#dccfb2'; g.fillRect(0, 0, 256, 512); g.globalAlpha = 1; g.lineCap = 'round'; const c = mulberry(337);
    for (let i = 0; i < 90; i++) { let x = c() * 256, y = c() * 512; g.strokeStyle = `rgba(52,34,22,${0.35 + c() * 0.5})`; g.lineWidth = 0.6 + c() * c() * 3.2; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (c() - 0.5) * 4; y += 6 + c() * 22; g.lineTo(x, y); } g.stroke(); } } // checks and splits along the grain
  const paleTex = keep(new THREE.CanvasTexture(paleCv)); paleTex.colorSpace = THREE.SRGBColorSpace; paleTex.wrapS = paleTex.wrapT = THREE.RepeatWrapping; paleTex.anisotropy = 4;
  const deadMat = keep(solidMaterial(U, { map: paleTex, vertexColors: true, roughness: 0.82, emissive: 0xffffff, emissiveMap: paleTex, emissiveIntensity: 0.12 }));
  const snagGeos = Array.from({ length: 9 }, () => []);
  // tessellation of the bare wood: phones get about the triangle count they had before
  const det = q.tier === 'low' || q.tier === 'mini' ? 0.45 : q.tier === 'medium' ? 0.7 : 1, n = (v) => Math.max(5, Math.round(v * det));
  const srnd = mulberry(5161);
  snagSpots.forEach((sp, i) => {
    const x = sp.x, z = sp.z, y = heightAt(x, z), B = new Builder(), [fx, fz] = flow(z);
    const H = sp.ph + 5 + srnd() * 5, r0 = 0.52 + H * 0.014;
    const trunk = [], tr = []; for (let k = 0; k <= 6; k++) { const t = k / 6; trunk.push(V((vnoise(i, t * 3) - 0.5) * 1.3 * t, t * H - (k === 0) * 0.8, (vnoise(i + 9, t * 3) - 0.5) * 1.3 * t)); tr.push(lerp(r0, 0.22, t) * (0.9 + 0.2 * vnoise(i * 3, k * 1.7)) + (k === 0) * 0.25); }
    const at = (h) => { const t = clamp(h / H) * 6, k = Math.min(5, t | 0); return trunk[k].clone().lerp(trunk[k + 1], t - k); };
    // wood detail has its own dice, so perches and limbs stay where they were
    const drnd = mulberry(9100 + i), ph = sp.ph;
    const girth = (s, L) => { const t = clamp(s / L) * 6, k = Math.min(5, t | 0); return lerp(tr[k], tr[k + 1], t - k); };
    // ridged grain, a few long splits, moss at the foot and pale weathering higher up
    const flute = (a, s) => (vnoise(a * 23, s * 0.45 + i) - 0.5) * 0.075 + (vnoise(a * 61, s * 1.7) - 0.5) * 0.022 - Math.max(0, vnoise(a * 11 + 3, s * 0.16 + i * 3) - 0.74) * 0.3;
    const trunkTint = (a, s) => { const m = smooth(0.56, 0.72, vnoise(a * 7 + i, s * 0.9)) * smooth(9, 1.5, s), l = smooth(0.62, 0.74, vnoise(a * 13, s * 2.3 + 7)), g = 0.72 + 0.42 * vnoise(a * 29, s * 0.3) - Math.max(0, vnoise(a * 11 + 3, s * 0.16 + i * 3) - 0.70) * 1.6; return [g * lerp(lerp(1, 0.62, m), 0.82, l), g * lerp(lerp(1, 0.78, m), 1.02, l), g * lerp(lerp(1, 0.30, m), 0.62, l)]; };
    B.limb(trunk, girth, n(20), n(32), trunkTint, flute);
    for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + srnd(), o = trunk[6].clone().add(V(Math.cos(a) * 0.13, -0.15, Math.sin(a) * 0.13)); B.tube([o, o.clone().add(V(Math.cos(a) * 0.2, 0.35 + srnd() * (k % 3 ? 0.6 : 1.7), Math.sin(a) * 0.2))], [0.11, 0.006], 4, 0, 1, 1.1, 0.4); } // jagged broken top
    // perch limb: out from the trunk toward the river, then along it
    const toRiver = V(-sp.side * fz, 0, sp.side * fx), along = V(fx, 0, fz).multiplyScalar(srnd() < 0.5 ? 1 : -1), root = at(ph - 0.7);
    const lift = (v, h) => { v.y = h; return v; };
    const elbow = lift(root.clone().addScaledVector(toRiver, 1.6), ph - 0.21);
    const mid = lift(elbow.clone().addScaledVector(along, 0.9).addScaledVector(toRiver, 0.45), ph - 0.21);
    const end = lift(mid.clone().addScaledVector(along, 1.3).addScaledVector(toRiver, 0.15), ph - 0.19);
    {
      const tip = end.clone().addScaledVector(along, 0.5).add(V(0, 0.3, 0)), rtr = girth(ph - 0.7, H), d1 = root.distanceTo(elbow), d2 = d1 + elbow.distanceTo(mid), d3 = d2 + mid.distanceTo(end);
      // radius by distance: a swelling collar at the trunk, exactly 0.21 under the feet, then a long taper to a broken point
      const thick = (s) => (s < d1 ? lerp(0.30, 0.23, s / d1) : s < d2 ? lerp(0.23, 0.21, (s - d1) / (d2 - d1)) : s < d3 ? lerp(0.21, 0.10, (s - d2) / (d3 - d2)) : lerp(0.10, 0.012, clamp((s - d3) / 0.6))) + 0.19 * smooth(rtr + 0.65, rtr - 0.1, s);
      const feet = (c) => smooth(0.2, 0.55, c.distanceTo(mid));
      const knots = Array.from({ length: 5 }, () => [drnd() < 0.5 ? 0.02 + drnd() * 0.2 : 0.55 + drnd() * 0.4, rtr + 0.2 + drnd() * (d3 - rtr)]);
      const knotAt = (a, s) => { let k = 0; for (const [ka, ks] of knots) { const da = Math.min(Math.abs(a - ka), 1 - Math.abs(a - ka)) * 1.3, q = Math.hypot(da, s - ks); k = Math.max(k, smooth(0.14, 0.02, q)); } return k; };
      const bumps = (a, s, c) => ((vnoise(a * 17, s * 1.3 + i) - 0.5) * 0.05 + (vnoise(a * 41, s * 5) - 0.5) * 0.016 + knotAt(a, s) * 0.05 + smooth(rtr + 0.5, rtr, s) * (vnoise(a * 9, s * 9) - 0.5) * 0.09) * feet(c);
      const tint = (a, s, c, n) => { const k = knotAt(a, s), lichen = smooth(0.58, 0.70, vnoise(a * 9 + i, s * 3.1) * 0.7 + vnoise(a * 31, s * 11) * 0.3) * feet(c), moss = smooth(rtr + 0.9, rtr, s) * smooth(-0.1, 0.6, n.y) * smooth(0.35, 0.6, vnoise(a * 19, s * 7)), g = (0.86 + 0.36 * vnoise(a * 33, s * 0.8) - 0.55 * k * (1 - smooth(0.6, 1, k) * 0.5)) * (0.82 + 0.2 * smooth(-0.8, 0.4, n.y));
        return [g * lerp(lerp(1.05, 0.74, lichen), 0.42, moss), g * lerp(lerp(1.0, 1.04, lichen), 0.60, moss), g * lerp(lerp(0.93, 0.62, lichen), 0.14, moss)]; };
      B.limb([root, elbow, mid, end, tip], thick, n(18), n(40), tint, bumps);
      // broken twigs: from the sides and underneath, clear of the feet
      const curve = new THREE.CatmullRomCurve3([root, elbow, mid, end, tip], false, 'centripetal'), L = curve.getLength(), side = V(), q0 = V(), dir = V();
      for (let k = 0; k < Math.round(9 * det); k++) {
        const s = rtr + 0.25 + drnd() * (L - rtr - 0.35), u = clamp(s / L); curve.getPointAt(u, q0); curve.getTangentAt(u, dir);
        if (q0.distanceTo(mid) < 0.42) continue;
        side.crossVectors(dir, UP).normalize().multiplyScalar(drnd() < 0.5 ? 1 : -1).addScaledVector(UP, -0.7 + drnd() * 0.75).addScaledVector(dir, 0.5).normalize();
        const len = 0.14 + drnd() * drnd() * 0.75, o = q0.clone().addScaledVector(side, thick(s) * 0.6), m = o.clone().addScaledVector(side, len * 0.55).add(V((drnd() - 0.5) * 0.12, (drnd() - 0.6) * 0.14, (drnd() - 0.5) * 0.12)), e = m.clone().addScaledVector(side, len * 0.45).add(V((drnd() - 0.5) * 0.2, (drnd() - 0.4) * 0.18, (drnd() - 0.5) * 0.2));
        const r = 0.02 + len * 0.045;
        B.tube([o, m, e], [r * 1.35, r * 0.7, 0.006], 5, 0, 1, 0.9, 0.5);
        if (len > 0.45) B.tube([m, m.clone().addScaledVector(side, 0.08).add(V((drnd() - 0.5) * 0.3, 0.1 + drnd() * 0.14, (drnd() - 0.5) * 0.3))], [r * 0.55, 0.004], 4, 0, 1, 0.95, 0.5);
      }
    }
    perches.push({ pos: V(x + mid.x, y + ph, z + mid.z), yaw: Math.atan2(toRiver.x, toRiver.z) });
    let reach = 3.4;
    const back = Math.atan2(-toRiver.z, -toRiver.x); // every other limb is on the side away from the river so the landing stays open
    for (let k = 0; k < 9; k++) {
      const big = k < 3, h = big ? H * (0.62 + 0.13 * k) + srnd() : 3 + srnd() * (H - 4); if (Math.abs(h - ph) < 2.2) continue;
      const a = back + (big ? (k - 1) * 1.45 : 0) + (srnd() - 0.5) * (big ? 0.6 : 2.4), len = big ? 2.3 + srnd() * 1.8 : 0.6 + srnd() * 2.2 * (1 - h / H * 0.5), o = at(h), out = V(Math.cos(a), 0, Math.sin(a));
      const mm = o.clone().addScaledVector(out, len * 0.65); mm.y += big ? 0.15 + srnd() * 0.5 : (srnd() - 0.55) * 0.6;
      const e = o.clone().addScaledVector(out, len); e.y = mm.y + (big ? 0.9 + srnd() * 1.3 : (srnd() - 0.35) * 0.7); // crown limbs elbow upward
      reach = Math.max(reach, len);
      B.tube([o, mm, e], big ? [0.24, 0.14, 0.03] : [0.16, 0.10, 0.02], n(8), 0, 1, 0.95 + srnd() * 0.2, 0.5);
      if (big || srnd() < 0.6) B.tube([mm, mm.clone().add(V((srnd() - 0.5) * 1.1, 0.5 + srnd() * 0.9, (srnd() - 0.5) * 1.1))], [0.08, 0.006], 4, 0, 1, 1.05);
    }
    const g = B.build(); g.translate(x, y, z); snagGeos[Math.floor(clamp((z + 700) / 1400, 0, 0.999) * 3) * 3 + Math.floor(clamp((x + 450) / 900, 0, 0.999) * 3)].push(g);
    obstacles.push({ x, z, r: r0, c: reach, top: y + H + 2, perch: true });
  });
  for (const list of snagGeos) { if (!list.length) continue; const g = keep(mergeGeometries(list)); list.forEach((x) => x.dispose()); const m = new THREE.Mesh(g, deadMat); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m); }

  // ---- boulders: in the current, at the margins and on the bars
  const rockGeo = keep(new THREE.IcosahedronGeometry(1, 3));
  { const p = rockGeo.getAttribute('position'), v = V(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 0.72 + 0.55 * fbm(v.x * 1.4 + v.y * 2.3 + 5, v.z * 1.4 - v.y * 1.1, 3) + 0.14 * vnoise(v.x * 5 + v.y * 3, v.z * 5 - v.y * 4); v.multiplyScalar(k); v.y *= 0.72; if (v.y < -0.3) v.y = -0.3 + (v.y + 0.3) * 0.3; p.setXYZ(i, v.x, v.y, v.z); }
    rockGeo.deleteAttribute('uv'); rockGeo.computeVertexNormals(); }
  // icosahedron vertices are unshared, so weld normals by position for smooth rock
  { const p = rockGeo.getAttribute('position'), n = rockGeo.getAttribute('normal'), acc = new Map(), key = (i) => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    for (let i = 0; i < p.count; i++) { let a = acc.get(key(i)); if (!a) acc.set(key(i), (a = V())); a.x += n.getX(i); a.y += n.getY(i); a.z += n.getZ(i); }
    for (let i = 0; i < p.count; i++) { const a = acc.get(key(i)), l = a.length(); n.setXYZ(i, a.x / l, a.y / l, a.z / l); } }
  const rockMat = keep(solidMaterial(U, { color: 0xffffff }, true));
  const rocks = [];
  const brnd = mulberry(7121);
  const addRock = (x, z, s, y, rnd = brnd) => rocks.push({ x, y, z, s, ry: rnd() * TAU, rx: (rnd() - 0.5) * 0.4, sy: s * (0.65 + rnd() * 0.6) });
  // cover boulders standing proud of the water
  for (let i = 0; i < 66; i++) {
    const z = i < 4 ? [16, -34, -12, 44][i] : -800 + ((i - 4 + brnd()) / 62) * 1600, hw = halfWidth(z), u = i < 4 ? [-0.5, 0.2, -0.65, 0.35][i] : (brnd() - 0.5) * 1.5, x = cx(z) + u * hw, s = 1.0 + brnd() * 1.3;
    addRock(x, z, s, -0.12); if (Math.hypot(x, z) < 720) covers.push({ x, z, r: s + 0.8 }); waterRocks.push({ x, z, r: s * 1.02 });
    if (s > 1.3) obstacles.push({ x, z, r: s, c: s, top: s * 0.6 });
    for (let k = 0; k < 3; k++) { const a = brnd() * TAU, ss = 0.25 + brnd() * 0.5, rx = x + Math.cos(a) * (s + ss), rz = z + Math.sin(a) * (s + ss); addRock(rx, rz, ss, -0.1); waterRocks.push({ x: rx, z: rz, r: ss }); }
  }
  // cobbles along the margin and scattered over the bars
  for (let i = 0, N = Math.round(5600 * (0.35 + q.density * 0.65)); i < N; i++) {
    const z = -820 + rnd() * 1640, side = rnd() < 0.5 ? -1 : 1, gw = gravelWidth(cx(z) + side, z), margin = rnd() < 0.55;
    const d = margin ? -3.5 + Math.pow(rnd(), 1.5) * 8 : rnd() * gw, x = onBank(z, side, d), s = 0.13 + Math.pow(rnd(), 3) * (margin ? 1.1 : 0.6), y = heightAt(x, z) + s * 0.12;
    addRock(x, z, s, y); if (y + s * 0.6 > 0 && y - s * 0.3 < 0 && s > 0.35) waterRocks.push({ x, z, r: s });
  }
  const rockBins = [];
  { const bins = new Map(); for (const r of rocks) { const big = r.s > 0.65, k = `${Math.floor((r.z + 900) / (big ? 300 : 225))}-${big}`; let b = bins.get(k); if (!b) bins.set(k, (b = [])); b.push(r); }
    let cheap = null;
    for (const [k, list] of bins) {
      const big = k.endsWith('true'); if (!big && !cheap) { cheap = keep(new THREE.IcosahedronGeometry(1, 0)); cheap.scale(1, 0.62, 1); cheap.deleteAttribute('uv'); }
      const m = keep(new THREE.InstancedMesh(big ? rockGeo : cheap, rockMat, list.length)); list.forEach((r, i) => m.setMatrixAt(i, compose(r.x, r.y, r.z, r.s, r.ry, r.sy, r.rx))); m.castShadow = big; m.receiveShadow = true; m.computeBoundingSphere(); group.add(m); rockBins.push({ m, far: big ? 420 : 150 }); if (!big) reflectHide.push(m);
    } }

  // ---- fallen logs, some spanning from bank into the current
  const logTex = keep(new THREE.CanvasTexture(barkCv)); logTex.colorSpace = THREE.SRGBColorSpace; logTex.wrapS = logTex.wrapT = THREE.RepeatWrapping;
  const logMat = keep(solidMaterial(U, { map: logTex, vertexColors: true, roughness: 0.55, color: 0xa08a74 }));
  const logs = [];
  for (let i = 0; i < 34; i++) {
    const z = i < 2 ? [27, -70][i] : -800 + ((i - 2 + rnd()) / 32) * 1600, side = i < 2 ? [-1, 1][i] : rnd() < 0.5 ? -1 : 1, [fx, fz] = flow(z), B = new Builder();
    const len = 9 + rnd() * 12, ang = 0.35 + rnd() * 0.8, dir = V(-side * fz * Math.sin(ang) + fx * Math.cos(ang), 0, side * fx * Math.sin(ang) + fz * Math.cos(ang)).normalize();
    const a = V(onBank(z, side, 1.2), 0, z); a.y = Math.max(0.35, heightAt(a.x, a.z) + 0.2); const b = a.clone().addScaledVector(dir, len); b.y = -0.12;
    const r = 0.36 + rnd() * 0.3, pts = []; for (let k = 0; k <= 4; k++) { const p = a.clone().lerp(b, k / 4); p.y += (vnoise(i * 3, k) - 0.5) * 0.25; pts.push(p); }
    B.tube(pts, [r, r * 0.95, r * 0.88, r * 0.8, r * 0.62], 10, 0, 1, 1, 0.24);
    for (let k = 0; k < 9; k++) { const t = k < 6 ? 0 : 0.2 + rnd() * 0.75, o = a.clone().lerp(b, t), ra = rnd() * TAU, l = 0.6 + rnd() * 1.3; const e = o.clone().add(V(Math.cos(ra) * l * 0.8 - (t === 0 ? dir.x : 0), Math.sin(ra) * l * 0.8 + 0.2, Math.sin(ra * 1.7) * l * 0.6 - (t === 0 ? dir.z : 0))); B.tube([o, o.clone().lerp(e, 0.5).add(V(0, 0.15, 0)), e], [t === 0 ? r * 0.5 : 0.11, 0.07, 0.012], 5, 0, 1, 0.85, 0.5); } // roots and stubs
    const end = a.clone().addScaledVector(dir, len * 0.66); if (bankDist(end.x, end.z) < -1) { if (Math.hypot(end.x, end.z) < 720) covers.push({ x: end.x, z: end.z, r: 2.6 }); waterRocks.push({ x: end.x, z: end.z, r: 1.1 }, { x: b.x, z: b.z, r: 0.8 }); }
    logs.push(B.build());
  }
  { const g = keep(mergeGeometries(logs)); logs.forEach((x) => x.dispose()); const m = new THREE.Mesh(g, logMat); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m); }

  for (const t of trees) if (Math.hypot(t.x, t.z) <= 720 && bankDist(t.x, t.z) <= 90) obstacles.push({ x: t.x, z: t.z, r: (t.v === 3 ? 0.5 : 0.42) * t.s, c: dims[t.v].c * t.s, top: t.y + dims[t.v].top * t.s });

  // ---- level of detail driver
  const last = V(1e9, 0, 0), lastF = V(0, 0, 1), fwd = V(); let lastAll = false;
  // cards and rocks drop out with distance; the terrain paints canopy where cards stop
  const farR = 330 + 420 * q.density, apart = (m, p) => Math.hypot(m.boundingSphere.center.x - p.x, m.boundingSphere.center.z - p.z) - m.boundingSphere.radius;
  const cellGap = new Float32Array(farCells.length);
  function cull(p) {
    for (let i = 0; i < farCells.length; i++) { cellGap[i] = apart(farCells[i], p); farCells[i].visible = cellGap[i] < farR; }
    for (let i = 0; i < rockBins.length; i++) rockBins[i].m.visible = apart(rockBins[i].m, p) < rockBins[i].far;
    U.uFarR.value = farR;
  }
  function update(camera) {
    cull(camera.position);
    camera.getWorldDirection(fwd); let fx = fwd.x, fz = fwd.z; const l = Math.hypot(fx, fz), all = l < 0.6; // looking steeply down keeps the full ring
    if (all) { fx = 0; fz = 0; } else { fx /= l; fz /= l; }
    const p = camera.position, moved = Math.hypot(p.x - last.x, p.z - last.z) > 4, turned = all !== lastAll || (!all && fx * lastF.x + fz * lastF.z < 0.985);
    if (!moved && !turned) return;
    last.copy(p); lastF.set(fx, 0, fz); lastAll = all;
    const cone = all ? -1 : 0.3;
    nearTrees.fill(p.x, p.z, fx, fz, cone); nearTufts.fill(p.x, p.z, fx, fz, cone); nearFerns.fill(p.x, p.z, fx, fz, cone); nearShrubs.fill(p.x, p.z, fx, fz, cone);
    U.uLodC.value.set(p.x, p.z); U.uLodR.value = nearR; U.uLodF.value.set(fx, fz, cone);
  }
  // the mirror pass draws distant cards everywhere instead of the detailed trees
  const nearShown = nearTrees.meshes.map(() => false); let savedR = 0;
  const mirrorBefore = () => { savedR = U.uLodR.value; U.uLodR.value = 0; for (let i = 0; i < farCells.length; i++) if (cellGap[i] > 260) farCells[i].visible = false; nearTrees.meshes.forEach((m, i) => { nearShown[i] = m.visible; m.visible = false; }); };
  const mirrorAfter = () => { U.uLodR.value = savedR; for (let i = 0; i < farCells.length; i++) farCells[i].visible = cellGap[i] < farR; nearTrees.meshes.forEach((m, i) => { m.visible = nearShown[i]; }); };

  return { group, obstacles, covers, perches, waterRocks, reflectHide, mirrorBefore, mirrorAfter, update, counts: { obstacles: obstacles.length, tufts: tufts.length, trees: trees.length, ferns: ferns.length, shrubs: shrubs.length, rocks: rocks.length }, dispose() { owned.forEach((o) => o.dispose()); } };
}
