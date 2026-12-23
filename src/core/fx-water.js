// Water at the strike: a crown of thin sheet that rises, tears into fingers and falls, and broken foam ripples on the surface.
import * as THREE from 'three';
import { instanced, fxMaterial, fxMesh, upload } from './fx-common.js';

const CROWNS = 4, RIPPLES = 72;

// position.x = angle 0..1, position.y = height 0..1. uS = (radius, height, age s, seed), uD = (dir x, dir z, stretch, alpha)
const CROWN_VS = /* glsl */`
uniform vec4 uS, uD; uniform vec3 uC;
varying vec2 vU; varying vec3 vW; varying float vT, vH;
void main(){
  float u = position.x, v = position.y, T = uS.z, seed = uS.w, ang = u * 6.2831853;
  float n1 = texture2D(uNoise, vec2(u * 3., seed)).r, n2 = texture2D(uNoise, vec2(u * 9., seed + .37)).g;
  float spike = pow(abs(sin(u * 3.14159 * 13. + n1 * 11. + seed * 5.)), 3.) * (.35 + 1.3 * n2);
  vec2 d = vec2(uD.x, uD.y), c = vec2(cos(ang), sin(ang));
  float fwd = dot(c, d);
  // taller to the sides and ahead, low behind so the view into the middle stays open
  float amp = (.45 + .9 * n1 + .25 * n2) * (1. + .3 * fwd);
  float rise = max(0., 4.6 * T - 6.2 * T * T);
  float H = uS.y * amp * rise * (1. + .24 * spike * smoothstep(.03, .3, T));
  float R = uS.x * (.55 + 1.9 * (1. - exp(-T * 2.4))) * (1. + .22 * (n2 - .5));
  float lean = v * v * (.18 + .9 * T) * uS.x + spike * v * v * v * .16 * uS.x;
  vec2 p = c * (R + lean) + d * fwd * uD.z * (R * .35);
  p += d * T * 1.1 * v;
  float y = H * v + sin(u * 80. + T * 9.) * .012 * v;
  vec3 w = uC + vec3(p.x, y, p.y);
  vU = vec2(u, v); vW = w; vT = T; vH = H;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
}`;

const CROWN_FS = /* glsl */`
uniform vec4 uS, uD;
varying vec2 vU; varying vec3 vW; varying float vT, vH;
void main(){
  float u = vU.x, v = vU.y, T = vT, seed = uS.w;
  float n = texture2D(uNoise, vec2(u * 7. + seed, v * .5 - T * .9)).r;
  float fine = texture2D(uNoise, vec2(u * 23., v * 1.4 - T * 2.2 + seed)).g;
  float n1 = texture2D(uNoise, vec2(u * 3., seed)).r;
  float spike = pow(abs(sin(u * 3.14159 * 13. + n1 * 11. + seed * 5.)), 3.) * (.35 + 1.3 * texture2D(uNoise, vec2(u * 9., seed + .37)).g);
  // the lip: deep notches between fingers, growing as the sheet tears
  float tear = smoothstep(.05, .7, T);
  float lip = .8 + .2 * min(spike, 1.) - (1. - min(spike, 1.)) * (.08 + .36 * tear) + (fine - .5) * .2;
  float d = lip - v;
  if (d < 0.) discard;
  // holes open in the thinning sheet
  float hole = n * .75 + fine * .4 - (.08 + .72 * tear * (.35 + .65 * v));
  if (hole < 0. && spike * (1. - tear) < .6) discard;
  float rim = max(1. - smoothstep(0., .075, d), (1. - smoothstep(0., .06, hole)) * .7);
  float streak = smoothstep(.45, .85, texture2D(uNoise, vec2(u * 31. + seed, v * .22 - T * .5)).r);
  float root = smoothstep(.0, .16, v);
  float fw = back(vW);
  vec3 sun = pale(uSunC, .3);
  vec3 col = uSky * 1.25 + vec3(.05, .09, .1) + sun * (.14 + .9 * fw) + sun * streak * .45 + sun * rim * (.75 + 2.4 * fw);
  col = mix(col, uSky * .6 + sun * .85 + vec3(.25), smoothstep(.3, .0, v) * .65);
  float a = (.24 + .2 * streak + .42 * rim + .3 * smoothstep(.25, 0., v) * fine) * mix(.6, 1., root);
  a *= uD.w * (1. - smoothstep(.16, .6, T)) * mix(1., 1. - .7 * smoothstep(.12, .45, T), v) * smoothstep(0., .02, vH * (v + .1)) * smoothstep(.8, 2.6, distance(vW, cameraPosition));
  if (a < .006) discard;
  gl_FragColor = vec4(col * a, a * (1. - .3 - .35 * rim));
}`;

// aR = centre and radius, aS = alpha, seed, age 0..1, kind (0 ripple, 1 foam patch)
const RIPPLE_VS = /* glsl */`
attribute vec4 aR, aS;
varying vec2 vU; varying vec4 vS; varying vec3 vW; varying float vRad;
void main(){
  vU = position.xy; vS = aS; vRad = aR.w;
  vW = aR.xyz + vec3(position.x, 0., -position.y) * aR.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
}`;

const RIPPLE_FS = /* glsl */`
varying vec2 vU; varying vec4 vS; varying vec3 vW; varying float vRad;
void main(){
  float r = length(vU); if (r > 1.) discard;
  float seed = vS.y, age = vS.z;
  // noise in world metres, so the edge stays irregular at every size
  vec2 wp = vW.xz * .23 + seed * 9.;
  vec2 n = texture2D(uNoise, wp).rg, m = texture2D(uNoise, wp * 3.7 + age * .15).rg;
  float a; float white;
  if (vS.w < .5) {
    float rr = r + (n.x - .5) * .34 + (m.x - .5) * .13;
    float w = .016 + .03 * m.y;
    float line = 1. - smoothstep(w * .3, w, abs(rr - .8));
    float inner = (1. - smoothstep(w * .2, w * .7, abs(rr - .62))) * .45;
    a = (line + inner) * smoothstep(.3, .62, n.y + .12) * .8;
    white = line * smoothstep(.55, .75, m.x);
  } else {
    float d = (1. - r) * 1.1 + (n.x - .5) * 1.5 + (m.x - .5) * 1.1;
    float body = smoothstep(.22 + age * .55, .55 + age * .55, d);
    // lacework: foam breaks into cells as it thins
    float lace = 1. - smoothstep(.02, .1 + .1 * (1. - age), abs(m.y - .5));
    a = body * mix(.35, 1., lace) * (.3 + .7 * smoothstep(.0, .45, r + (n.y - .5)));
    white = lace * body;
  }
  float fw = back(vW); vec3 sun = pale(uSunC, .35);
  vec3 col = uSky * 1.2 + sun * (.14 + .6 * fw) + sun * white * (.35 + 1.3 * fw);
  a *= vS.x * (1. - smoothstep(.9, 1., r));
  if (a < .008) discard;
  gl_FragColor = vec4(col * a, a * (1. - .25 * white));
}`;

export function createWater(scene, U, rnd) {
  const grid = new THREE.PlaneGeometry(1, 1, 168, 10); grid.translate(0.5, 0.5, 0);
  const crowns = Array.from({ length: CROWNS }, () => {
    const mat = fxMaterial(U, CROWN_VS, CROWN_FS);
    const uS = { value: new THREE.Vector4() }, uD = { value: new THREE.Vector4(0, 1, 0, 1) }, uC = { value: new THREE.Vector3() };
    Object.assign(mat.uniforms, { uS, uD, uC });
    return { mesh: fxMesh(scene, grid, mat, 21), mat, uS, uD, uC, t: -1, delay: 0 };
  });
  const quad = new THREE.PlaneGeometry(2, 2);
  const rip = instanced(quad, RIPPLES, { aR: 4, aS: 4 });
  const ripMat = fxMaterial(U, RIPPLE_VS, RIPPLE_FS);
  rip.mesh = fxMesh(scene, rip.g, ripMat, 19);
  const R = Array.from({ length: RIPPLES }, () => ({ life: 0, max: 1, x: 0, y: 0, z: 0, r: 0.3, v: 1, a: 1, k: 0, seed: 0, wait: 0 }));
  let nc = 0, nr = 0, liveR = 0;
  return {
    /** radius and height in metres at the start, alpha 0..1, age0 seconds already elapsed */
    crown(x, y, z, dx, dz, radius, height, alpha, stretch, age0, delay) {
      const c = crowns[nc]; nc = (nc + 1) % CROWNS;
      const l = Math.hypot(dx, dz) || 1;
      c.uC.value.set(x, y, z); c.uS.value.set(radius, height, age0, rnd()); c.uD.value.set(dx / l, dz / l, stretch, alpha); c.t = age0; c.delay = delay; c.mesh.visible = delay <= 0;
    },
    /** a ripple (kind 0) or foam patch (kind 1): radius r growing at v m/s with drag */
    ripple(x, y, z, r, v, life, alpha, kind, wait = 0) {
      const o = R[nr]; nr = (nr + 1) % RIPPLES; liveR++;
      o.x = x; o.y = y; o.z = z; o.r = r; o.v = v; o.life = o.max = life; o.a = alpha; o.k = kind; o.seed = rnd(); o.wait = wait;
    },
    clear() { for (let i = 0; i < CROWNS; i++) { crowns[i].t = -1; crowns[i].mesh.visible = false; } for (let i = 0; i < RIPPLES; i++) R[i].life = 0; liveR = 0; upload(rip, 0); },
    update(dt) {
      for (let i = 0; i < CROWNS; i++) {
        const c = crowns[i]; if (c.t < 0) continue;
        if (c.delay > 0) { c.delay -= dt; c.mesh.visible = c.delay <= 0; continue; }
        c.t += dt; c.uS.value.z = c.t; if (c.t > 0.76) { c.t = -1; c.mesh.visible = false; }
      }
      if (!liveR) return;
      const A = rip.arrays.aR, S = rip.arrays.aS;
      let n = 0, alive = 0;
      for (let i = 0; i < RIPPLES; i++) {
        const o = R[i]; if (o.life <= 0) continue;
        if (o.wait > 0) { o.wait -= dt; alive++; continue; }
        o.life -= dt; if (o.life <= 0) continue; alive++;
        const f = o.life / o.max;
        o.r += o.v * dt * (0.25 + 0.75 * f * f);
        const j = n * 4; A[j] = o.x; A[j + 1] = o.y; A[j + 2] = o.z; A[j + 3] = o.r;
        S[j] = o.a * Math.min(1, f * 1.8); S[j + 1] = o.seed; S[j + 2] = 1 - f; S[j + 3] = o.k; n++;
      }
      liveR = alive; upload(rip, n);
    },
    dispose() { for (const c of crowns) { scene.remove(c.mesh); c.mat.dispose(); } grid.dispose(); scene.remove(rip.mesh); rip.g.dispose(); quad.dispose(); ripMat.dispose(); },
  };
}
