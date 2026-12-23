// Soft matter: mist, dust and powder. Camera facing cards whose edges are eroded by noise, so no card reads as a round sprite.
import * as THREE from 'three';
import { instanced, fxMaterial, fxMesh, upload } from './fx-common.js';

const MAX = 320;

const VS = /* glsl */`
attribute vec4 aP, aQ, aC; attribute vec2 aE;
varying vec2 vU; varying vec4 vC; varying vec3 vW; varying vec3 vI; varying vec2 vSun;
void main(){
  vec2 q = position.xy; vU = q;
  vec4 mv = viewMatrix * vec4(aP.xyz, 1.);
  vec2 sz = vec2(aP.w, aP.w * aE.x);
  float a = aQ.x; vec2 o = mat2(cos(a), sin(a), -sin(a), cos(a)) * q;
  o = mix(o, q, step(aE.x, .8));
  // fade out instead of filling the screen when the camera passes through
  float near = smoothstep(.6, 2.4, length(mv.xyz));
  mv.xy += o * sz;
  vec3 sv = (viewMatrix * vec4(uSunDir, 0.)).xyz; vSun = normalize(sv.xy + vec2(1e-4, 1e-3));
  vec4 w = inverse(viewMatrix) * mv; vW = w.xyz;
  vC = vec4(aC.rgb, aC.a * near); vI = vec3(aQ.y, aQ.z, aE.y);
  gl_Position = projectionMatrix * mv;
}`;

const FS = /* glsl */`
varying vec2 vU; varying vec4 vC; varying vec3 vW; varying vec3 vI; varying vec2 vSun;
void main(){
  float seed = vI.x, age = vI.y, ground = vI.z;
  float r = length(vU); if (r > 1.) discard;
  vec2 p = vU * .42 + vec2(seed * 7.31, seed * 3.17);
  vec4 n = texture2D(uNoise, p + vec2(0., -age * .12));
  float fine = texture2D(uNoise, p * 2.3 - age * .07).b;
  float dens = (1. - r * r) * 1.25 + (n.r - .5) * 1.9 + (fine - .5) * .9;
  float thr = .2 + age * .75;
  float a = smoothstep(thr, thr + .5, dens) * (1. - smoothstep(.82, 1., r));
  if (a < .004) discard;
  // density towards the light tells lit side from shadowed side
  float toward = texture2D(uNoise, p + vSun * .07 + vec2(0., -age * .12)).r;
  float lit = clamp(.55 + (n.r - toward) * 2.6 + dot(vU, vSun) * .3, 0., 1.3);
  float fw = back(vW);
  float edge = 1. - smoothstep(0., .7, a);
  vec3 col = vC.rgb * (uSky * (1.1 + .3 * n.g) + pale(uSunC, .2) * (.2 + .75 * lit + fw * (.5 + 2.2 * edge)));
  a *= vC.a * smoothstep(-.02, .22, vW.y - ground);
  gl_FragColor = vec4(col * a, a * (1. - .12 - .3 * fw));
}`;

export function createPuffs(scene, U, rnd) {
  const base = new THREE.PlaneGeometry(2, 2);
  const sys = instanced(base, MAX, { aP: 4, aQ: 4, aC: 4, aE: 2 });
  const mat = fxMaterial(U, VS, FS);
  sys.mesh = fxMesh(scene, sys.g, mat, 20);
  const P = Array.from({ length: MAX }, () => ({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 0.3, grow: 0, a: 0.5, squash: 1, ground: -1e9, g: 0, drag: 2, r: 0, w: 0, seed: 0, age0: 0, c: new THREE.Color() }));
  let next = 0, live = 0;
  return {
    /** opts are set on the returned puff: grow (m/s), squash, ground, g, drag, age0 (starting erosion) */
    add(x, y, z, vx, vy, vz, s, life, alpha, color) {
      const o = P[next]; next = (next + 1) % MAX; live++;
      o.x = x; o.y = y; o.z = z; o.vx = vx; o.vy = vy; o.vz = vz; o.s = s; o.life = o.max = life; o.a = alpha; o.c.copy(color);
      o.grow = s * 0.8; o.squash = 1; o.ground = -1e9; o.g = 0.4; o.drag = 2.2; o.age0 = 0; o.r = rnd() * 6.283; o.w = (rnd() - 0.5) * 0.8; o.seed = rnd();
      return o;
    },
    clear() { for (let i = 0; i < MAX; i++) P[i].life = 0; live = 0; upload(sys, 0); },
    update(dt) {
      if (!live) return;
      const A = sys.arrays.aP, B = sys.arrays.aQ, C = sys.arrays.aC, E = sys.arrays.aE;
      let n = 0;
      for (let i = 0; i < MAX; i++) {
        const o = P[i]; if (o.life <= 0) continue; o.life -= dt; if (o.life <= 0) continue;
        const dr = Math.exp(-o.drag * dt);
        o.vy -= o.g * dt; o.vx *= dr; o.vz *= dr; o.vy *= dr; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.r += o.w * dt;
        const t = 1 - o.life / o.max; o.s += o.grow * dt * (1 - t);
        const j = n * 4; A[j] = o.x; A[j + 1] = o.y; A[j + 2] = o.z; A[j + 3] = o.s;
        B[j] = o.r; B[j + 1] = o.seed; B[j + 2] = o.age0 + (1 - o.age0) * t * t;
        C[j] = o.c.r; C[j + 1] = o.c.g; C[j + 2] = o.c.b; C[j + 3] = o.a * Math.min(1, o.life / o.max * 2);
        E[n * 2] = o.squash; E[n * 2 + 1] = o.ground; n++;
      }
      live = n; upload(sys, n);
    },
    dispose() { scene.remove(sys.mesh); sys.g.dispose(); base.dispose(); mat.dispose(); },
  };
}
