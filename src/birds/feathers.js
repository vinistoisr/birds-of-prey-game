// Feather textures painted barb by barb, the vane geometry they map onto, the feather material,
// and a builder that lays contour feathers conformed to a surface (one mesh for a whole coat).
import * as THREE from 'three';
import { mulberry, clamp } from '../lib/noise.js';

/** flight feather. p: {base, edge, bars, bar, pale, notch, darkTip, band, tip, soft} -> {map, bump} */
export function featherTexture(p, seed = 1, W = 128, H = 512) {
  const rnd = mulberry(seed); const cv = document.createElement('canvas'), bv = document.createElement('canvas');
  cv.width = bv.width = W; cv.height = bv.height = H; const g = cv.getContext('2d'), b = bv.getContext('2d');
  const rx = 0.36; // narrow leading vane
  const vane = (t, side) => {
    const tipR = 0.17; const cap = t > 1 - tipR ? Math.sqrt(Math.max(0, 1 - ((t - 1 + tipR) / tipR) ** 2)) : 1;
    let w = t < 0.03 ? 0.05 : Math.min(1, 0.22 + t * 5) * cap;
    if (p.notch) { const s = clamp((t - 0.40) / 0.12); w *= side < 0 ? 1 - s * p.notch * 0.55 : 1 - clamp((t - 0.46) / 0.12) * p.notch; }
    return w * (side < 0 ? rx : 1 - rx) * 0.96;
  };
  const Y = (t) => H - 3 - t * (H - 8);
  g.fillStyle = p.base; g.beginPath(); g.moveTo(rx * W, Y(0));
  for (let i = 0; i <= 90; i++) g.lineTo((rx - vane(i / 90, -1)) * W, Y(i / 90)); for (let i = 90; i >= 0; i--) g.lineTo((rx + vane(i / 90, 1)) * W, Y(i / 90)); g.closePath(); g.fill();
  g.globalCompositeOperation = 'source-atop';
  if (p.pale) { const gr = g.createLinearGradient(rx * W, 0, W, 0); gr.addColorStop(0, p.pale + '00'); gr.addColorStop(1, p.pale + (p.bars ? 'a0' : '50')); g.fillStyle = gr; g.fillRect(rx * W, H * 0.42, W, H); }
  if (p.bars) for (let i = 0; i < p.bars; i++) { const t = 0.12 + (i / p.bars) * 0.84; g.strokeStyle = p.bar; g.globalAlpha = p.soft ? 0.7 : 0.85; g.lineWidth = H * (p.soft ? 0.03 : 0.036); g.beginPath(); g.moveTo(-4, Y(t) + 12); g.quadraticCurveTo(rx * W, Y(t) - 12, W + 4, Y(t) + 9); g.stroke(); }
  g.globalAlpha = 1;
  if (p.darkTip) { const gr = g.createLinearGradient(0, Y(p.darkTip), 0, Y(1)); gr.addColorStop(0, p.edge + '00'); gr.addColorStop(0.5, p.edge); g.fillStyle = gr; g.fillRect(0, 0, W, Y(p.darkTip)); }
  if (p.band) { g.fillStyle = p.band; g.fillRect(0, Y(0.90), W, H * 0.075); } if (p.tip) { g.fillStyle = p.tip; g.fillRect(0, 0, W, Y(p.tipAt || 0.945)); } if (p.root) { g.fillStyle = p.root; g.fillRect(0, Y(p.rootTo), W, H); }
  b.fillStyle = '#777'; b.fillRect(0, 0, W, H);
  for (let i = 0; i < 340; i++) for (const s of [-1, 1]) {
    const t = i / 340 + rnd() * 0.002, y = Y(t), l = (s < 0 ? rx : 1 - rx) * W, up = l * 0.62; const v = rnd();
    for (const [c, a] of [[g, 0.16], [b, 0.5]]) { c.strokeStyle = v > 0.5 ? `rgba(255,255,255,${a * (v - 0.4)})` : `rgba(0,0,0,${a * (0.75 - v)})`; c.lineWidth = 1; c.beginPath(); c.moveTo(rx * W, y); c.quadraticCurveTo(rx * W + s * l * 0.5, y - up * 0.32, rx * W + s * l, y - up); c.stroke(); }
  }
  g.globalCompositeOperation = 'destination-out'; // splits in the vane, soft comb fringe for owls
  for (let i = 0; i < 7; i++) { const t = 0.25 + rnd() * 0.68, s = rnd() > 0.35 ? 1 : -1, l = (s < 0 ? rx : 1 - rx) * W; g.lineWidth = 1.2 + rnd() * 1.6; g.beginPath(); g.moveTo(rx * W + s * l * (0.45 + rnd() * 0.3), Y(t) - l * 0.25); g.lineTo(rx * W + s * l, Y(t) - l * 0.66); g.stroke(); }
  if (p.soft) for (let i = 0; i < 150; i++) { const t = rnd(), s = rnd() > 0.5 ? 1 : -1, e = rx + s * vane(t, s); g.lineWidth = 0.9; g.beginPath(); g.moveTo((e + s * 0.02) * W, Y(t) - 4); g.lineTo((e - s * (0.05 + rnd() * 0.06)) * W, Y(t) + 6); g.stroke(); }
  g.globalCompositeOperation = 'source-over';
  for (const [c, col] of [[g, 'rgba(228,214,190,.36)'], [b, '#fff']]) { c.fillStyle = col; c.beginPath(); c.moveTo(rx * W - 3, Y(0)); c.lineTo(rx * W + 3, Y(0)); c.lineTo(rx * W + 0.4, Y(0.97)); c.lineTo(rx * W - 0.4, Y(0.97)); c.fill(); }
  const map = new THREE.CanvasTexture(cv), bump = new THREE.CanvasTexture(bv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; bump.anisotropy = 4; return { map, bump };
}

/** soft, round tipped body feather, near white so vertex colour sets the plumage */
export function contourTexture(seed = 5, W = 128, H = 192) {
  const rnd = mulberry(seed); const cv = document.createElement('canvas'), bv = document.createElement('canvas');
  cv.width = bv.width = W; cv.height = bv.height = H; const g = cv.getContext('2d'), b = bv.getContext('2d');
  const Y = (t) => H - 2 - t * (H - 5);
  const half = (t) => (t < 0.6 ? Math.min(1, 0.55 + t * 1.1) : Math.sqrt(Math.max(0, 1 - ((t - 0.6) / 0.4) ** 2))) * 0.485 * W;
  g.beginPath(); for (let i = 0; i <= 60; i++) g.lineTo(W / 2 - half(i / 60), Y(i / 60)); for (let i = 60; i >= 0; i--) g.lineTo(W / 2 + half(i / 60), Y(i / 60)); g.closePath();
  const gr = g.createLinearGradient(0, Y(0), 0, Y(1)); gr.addColorStop(0, '#c4c4c4'); gr.addColorStop(0.45, '#d8d8d8'); gr.addColorStop(0.82, '#f4f4f4'); gr.addColorStop(1, '#ffffff'); g.fillStyle = gr; g.fill();
  g.globalCompositeOperation = 'source-atop'; b.fillStyle = '#777'; b.fillRect(0, 0, W, H);
  for (let i = 0; i < 90; i++) for (const s of [-1, 1]) {
    const y = Y(i / 90 + rnd() * 0.006), v = rnd(), l = W * 0.5;
    for (const [c, a] of [[g, 0.42], [b, 0.7]]) { c.strokeStyle = v > 0.5 ? `rgba(255,255,255,${a * (v - 0.35)})` : `rgba(0,0,0,${a * (0.62 - v) * 0.7})`; c.lineWidth = 1.3; c.beginPath(); c.moveTo(W / 2, y); c.quadraticCurveTo(W / 2 + s * l * 0.55, y - l * 0.22, W / 2 + s * l, y - l * 0.75); c.stroke(); }
  }
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 90; i++) { const t = 0.42 + rnd() * 0.58, s = rnd() > 0.5 ? 1 : -1, x = W / 2 + s * half(t); g.lineWidth = 0.8 + rnd() * 1.3; g.beginPath(); g.moveTo(x + s * 3, Y(t) - 7); g.lineTo(x - s * (3 + rnd() * 12), Y(t) + 4 + rnd() * 16); g.stroke(); }
  g.globalCompositeOperation = 'source-over';
  g.strokeStyle = 'rgba(70,55,40,.28)'; g.lineWidth = 2; g.beginPath(); g.moveTo(W / 2, Y(0)); g.lineTo(W / 2, Y(0.82)); g.stroke();
  const map = new THREE.CanvasTexture(cv), bump = new THREE.CanvasTexture(bv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; bump.anisotropy = 4; return { map, bump };
}

/** flight vane: base at origin, length along +Z (0..1), width along X, normal +Y. narrow leading vane on -X */
export function featherGeometry(sx = 4, sz = 8, camber = 0.10, droop = 0.05, rx = 0.36) {
  const g = new THREE.PlaneGeometry(1, 1, sx, sz); const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const u = uv.getX(i), t = uv.getY(i); const x = u - rx; p.setXYZ(i, x, -camber * x * x * 1.6 - droop * t * t + camber * 0.02, t); }
  g.computeVertexNormals(); const n = g.attributes.normal; if (n.getY(0) < 0) { const idx = g.index; for (let i = 0; i < idx.count; i += 3) { const a = idx.getX(i); idx.setX(i, idx.getX(i + 1)); idx.setX(i + 1, a); } g.computeVertexNormals(); }
  return g;
}

/** standard material that lets sun bleed through thin vanes. pattern: per vertex aFx (bars, mottle, pale edge, shaft streak) over aRest */
export function featherMaterial(tex, { under = 1, rough = 0.72, trans = 0.5, a2c = true, sheen = 0, pattern = false, barFreq = 500, cut = 0.42, flight = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ map: tex.map, bumpMap: tex.bump, bumpScale: 0.6, roughness: rough, metalness: 0, side: THREE.DoubleSide, alphaTest: cut, alphaToCoverage: a2c, vertexColors: pattern });
  m.userData.trans = { value: trans }; m.userData.bend = { value: new THREE.Vector4() }; // flight feathers: bend at the inner feather, at the outer feather, flutter, clock
  m.onBeforeCompile = (s) => {
    s.uniforms.uUnder = { value: under }; s.uniforms.uTrans = m.userData.trans; s.uniforms.uSheen = { value: sheen };
    if (flight) { // air load curves each vane along its length, most at the outer feathers
      s.uniforms.uBend = m.userData.bend;
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
uniform vec4 uBend;
float vaneBend(){ float k=min(float(gl_InstanceID)/${flight.toFixed(1)},1.); return mix(uBend.x,uBend.y,k*k)+uBend.z*sin(uBend.w*(31.+k*9.)+float(gl_InstanceID)*2.1)*(.3+k); }`)
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nfloat vb=vaneBend(); objectNormal=normalize(objectNormal+vec3(0.,0.,-2.*vb*position.z));')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y+=vb*position.z*position.z; transformed.z-=.35*vb*vb*position.z;');
    }
    if (pattern) {
      s.uniforms.uBarF = { value: barFreq };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aFx;\nattribute vec3 aRest;\nvarying vec4 vFx;\nvarying vec3 vRest;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFx=aFx; vRest=aRest;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform float uBarF;
varying vec4 vFx; varying vec3 vRest;
float fHash(vec3 p){ p=fract(p*0.3183099+vec3(.1,.27,.43)); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float fNoise(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(fHash(i),fHash(i+vec3(1,0,0)),f.x),mix(fHash(i+vec3(0,1,0)),fHash(i+vec3(1,1,0)),f.x),f.y),mix(mix(fHash(i+vec3(0,0,1)),fHash(i+vec3(1,0,1)),f.x),mix(fHash(i+vec3(0,1,1)),fHash(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
{ vec3 c=diffuseColor.rgb; float n=fNoise(vRest*190.);
  float bar=smoothstep(.15,.75,sin(vRest.z*uBarF+n*3.2+abs(vRest.x)*uBarF*.22)); float fade=clamp(1.6-fwidth(vRest.z*uBarF),0.,1.);
  c*=1.-vFx.x*mix(.32,bar*.8,fade);
  float mo=fNoise(vRest*330.+7.)*.65+n*.35; c=mix(c,c*.3,vFx.y*smoothstep(.54,.72,mo)); c=mix(c,c*1.9+.02,vFx.y*smoothstep(.44,.26,mo));
  float e=max(smoothstep(.66,.95,vMapUv.y), smoothstep(.62,.95,abs(vMapUv.x-.5)*2.)*smoothstep(.45,.7,vMapUv.y)); c=mix(c,c*2.1+.018,vFx.z*e);
  float st=smoothstep(.20,.06,abs(vMapUv.x-.5))*smoothstep(.34,.55,vMapUv.y)*smoothstep(.98,.72,vMapUv.y); c=mix(c,c*.14,clamp(vFx.w,0.,1.)*st);
  diffuseColor.rgb=c; }`);
    }
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uUnder,uTrans,uSheen;')
      .replace('#include <map_fragment>', '#include <map_fragment>\nif(!gl_FrontFacing) diffuseColor.rgb*=uUnder;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
 { vec3 Lt=directionalLights[0].direction; float bk=max(-dot(normal,Lt),0.); float fw=pow(max(dot(-geometryViewDir,Lt),0.),3.); reflectedLight.directDiffuse+=directionalLights[0].color*diffuseColor.rgb*(bk*.35+fw*.8)*uTrans*vec3(1.,.82,.62);
   float rm=pow(1.-abs(dot(normal,geometryViewDir)),3.); reflectedLight.directDiffuse+=directionalLights[0].color*rm*uSheen*max(dot(normal,Lt)*.5+.5,0.)*(.10+.22*fw)+directionalLights[0].color*diffuseColor.rgb*pow(1.-abs(dot(normal,geometryViewDir)),2.)*uSheen*.35*max(dot(normal,Lt)+.35,0.); }
#endif`);
  };
  m.customProgramCacheKey = () => (pattern ? 'feather-pattern' : 'feather' + flight);
  return m;
}

/**
 * Collects feathers conformed to surfaces. A surface is {at(p, q, out), flip, weights?(rest, idx4, w4)}.
 * paint results are {c: Color, fx: Vector4}. build() returns an indexed BufferGeometry.
 */
export function coatBuilder(skinned = false) {
  const pos = [], nor = [], uv = [], col = [], fx = [], idx = [], si = [], sw = [];
  const P = new THREE.Vector3(), N = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), Sd = new THREE.Vector3(), i4 = [0, 0, 0, 0], w4 = [1, 0, 0, 0];
  const frame = (surf, p, q) => {
    const h = surf.h || 0.002, k = surf.k || 0.02;
    surf.at(p + h, q, A); surf.at(p - h, q, B); A.sub(B); surf.at(p, q + k, N); surf.at(p, q - k, B); N.sub(B); Sd.copy(N).normalize();
    N.cross(A).multiplyScalar(surf.flip ? -1 : 1); if (N.lengthSq() < 1e-16) N.set(0, 1, 0); N.normalize(); surf.at(p, q, P);
  };
  const push = (surf, u, v, lift, c, f, tilt) => {
    if (skinned) { surf.weights(P, i4, w4); si.push(...i4); sw.push(...w4); }
    P.addScaledVector(N, lift); pos.push(P.x, P.y, P.z); if (tilt) N.addScaledVector(Sd, tilt).normalize();
    nor.push(N.x, N.y, N.z); uv.push(u, v); col.push(c.r, c.g, c.b); fx.push(f.x, f.y, f.z, f.w);
  };
  const tri = (a, b, c) => { // wind to agree with the vertex normals, so DoubleSide lighting is right
    const e1x = pos[b * 3] - pos[a * 3], e1y = pos[b * 3 + 1] - pos[a * 3 + 1], e1z = pos[b * 3 + 2] - pos[a * 3 + 2], e2x = pos[c * 3] - pos[a * 3], e2y = pos[c * 3 + 1] - pos[a * 3 + 1], e2z = pos[c * 3 + 2] - pos[a * 3 + 2];
    const d = (e1y * e2z - e1z * e2y) * nor[a * 3] + (e1z * e2x - e1x * e2z) * nor[a * 3 + 1] + (e1x * e2y - e1y * e2x) * nor[a * 3 + 2];
    if (d < 0) idx.push(a, c, b); else idx.push(a, b, c);
  };
  const grid = (base, nx, nz) => { for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = base + j * (nx + 1) + i; tri(a, a + 1, a + nx + 1); tri(a + 1, a + nx + 2, a + nx + 1); } };
  return {
    /** root (p,q), tip offset (lp,lq), width offset (wp,wq) in surface parameters; lifts in metres */
    feather(surf, p, q, lp, lq, wp, wq, lift0, lift1, camber, paint, nz = 3) {
      const base = pos.length / 3;
      for (let j = 0; j <= nz; j++) for (let i = 0; i <= 2; i++) {
        const t = j / nz, u = i / 2, s = u - 0.5; frame(surf, p + lp * t + wp * s, q + lq * t + wq * s);
        push(surf, u, t, lift0 + (lift1 - lift0) * t * t + (i === 1 ? camber : 0), paint.c, paint.fx, (i - 1) * 0.22);
      }
      grid(base, 2, nz);
    },
    /** closed under-skin, sampled at np by nq */
    shell(surf, p0, p1, np, q0, q1, nq, lift, paint, paintFn) {
      const base = pos.length / 3;
      for (let j = 0; j <= np; j++) for (let i = 0; i <= nq; i++) { const p = p0 + (p1 - p0) * j / np, q = q0 + (q1 - q0) * i / nq; frame(surf, p, q); if (paintFn) paintFn(P, N, paint); push(surf, 0.3, 0.3, lift, paint.c, paint.fx, 0); }
      grid(base, nq, np);
    },
    build() {
      const g = new THREE.BufferGeometry(); const f = (a, n) => new THREE.Float32BufferAttribute(a, n);
      g.setAttribute('position', f(pos, 3)); g.setAttribute('normal', f(nor, 3)); g.setAttribute('uv', f(uv, 2)); g.setAttribute('color', f(col, 3)); g.setAttribute('aFx', f(fx, 4)); g.setAttribute('aRest', f(pos.slice(), 3));
      if (skinned) { g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', f(sw, 4)); }
      g.setIndex(idx); return g;
    },
  };
}
