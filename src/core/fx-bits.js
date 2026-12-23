// Small solid matter: droplets, ice crystals, grass blades, seed heads, chaff and down feathers. CPU integrates, shader shapes and tumbles.
import * as THREE from 'three';
import { instanced, fxMaterial, fxMesh, upload } from './fx-common.js';

export const BIT = { drop: 0, crystal: 1, blade: 2, seed: 3, chaff: 4, down: 5 };
const MAX = 3200;
//          gravity, drag, vertical drag
const PHYS = [[9.8, 0.3, 0], [2.2, 2.2, 2.2], [4.6, 2.2, 1.5], [4.6, 1.8, 1.3], [1.8, 2.8, 2.4], [1.1, 2.6, 2.4]];

const VS = /* glsl */`
attribute vec4 aP, aQ; attribute vec3 aV, aC;
varying vec2 vU; varying vec3 vC, vW, vN; varying float vK, vA, vSeed, vTw;
void main(){
  float kind = aQ.y, seed = aQ.w, r = aQ.x, s = aP.w; float x = position.x, t = position.y;
  vU = vec2(x, t); vC = aC; vK = kind; vA = aQ.z; vSeed = seed; vTw = 0.; vN = vec3(0., 1., 0.);
  vec3 c = aP.xyz; float dist = distance(cameraPosition, c);
  if (kind < 1.5) {
    vec4 mv = viewMatrix * vec4(c, 1.); vec2 q;
    if (kind < .5) {
      // stretched along its motion by a fixed shutter, so the streak holds when time slows
      vec3 vv = (viewMatrix * vec4(aV, 0.)).xyz; float sp = length(vv.xy); vec2 d = sp > .001 ? vv.xy / sp : vec2(0., 1.);
      float w = max(s, dist * .0011); float len = w * 2.2 + min(sp * .014, .18);
      q = d * t * len + vec2(-d.y, d.x) * x * w;
      vA *= clamp(s / w, .45, 1.) * clamp(.35 + 2. * w / len, 0., 1.);
    } else {
      float w = max(s, dist * .0012); q = vec2(x, t) * w; vA *= clamp(s / w, .5, 1.);
      vTw = pow(abs(sin(r * 1.7 + seed * 40.)), 28.);
      q *= 1. + .5 * vTw;
    }
    mv.xy += q; vW = c; gl_Position = projectionMatrix * mv; return;
  }
  vec3 D, W, N; float len = s, wid, bend = 0.;
  if (kind > 4.5) {
    // a feather lies nearly flat and rocks about its shaft
    float yaw = seed * 6.283 + sin(r * .5) * .7; D = vec3(cos(yaw), 0., sin(yaw)); vec3 side = vec3(-D.z, 0., D.x);
    float roll = sin(r) * .9; W = side * cos(roll) + vec3(0., sin(roll), 0.); N = cross(W, D);
    float pitch = cos(r) * .35; D = normalize(D * cos(pitch) + N * sin(pitch)); N = cross(W, D);
    wid = s * .34; bend = .22;
  } else {
    vec3 ax = normalize(vec3(sin(seed * 91.), cos(seed * 57.) * .8, sin(seed * 33. + 2.)));
    vec3 e1 = normalize(cross(ax, abs(ax.y) < .9 ? vec3(0., 1., 0.) : vec3(1., 0., 0.))), e2 = cross(ax, e1);
    D = e1 * cos(r) + e2 * sin(r); vec3 n0 = cross(D, ax); float roll = r * .6 + seed * 6.;
    W = ax * cos(roll) + n0 * sin(roll); N = cross(D, W);
    if (kind < 2.5) { wid = .0055 + .008 * fract(seed * 7.3); bend = .06 + .2 * fract(seed * 13.); wid *= 1. - .85 * smoothstep(.1, 1., t); }
    else if (kind < 3.5) { wid = t > .15 ? .009 + s * .08 : .0032; bend = .3; }
    else { wid = s * .3; bend = .4; }
  }
  float wmin = dist * (kind > 2.5 && kind < 3.5 && t <= .15 ? .0005 : .0008);
  vA *= clamp(wid / max(wid, wmin) + .35, 0., 1.);
  wid = max(wid, wmin);
  vA *= smoothstep(.9, 2.6, dist);
  vec3 p = c + D * t * len + N * (t * t - .33) * len * bend + W * x * wid;
  vN = N; vW = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;

const FS = /* glsl */`
varying vec2 vU; varying vec3 vC, vW, vN; varying float vK, vA, vSeed, vTw;
void main(){
  vec3 col; float a, add = 0.; float x = vU.x, t = vU.y; float fw = back(vW);
  vec3 sun = pale(uSunC, .25);
  if (vK < .5) {
    float r = length(vU); a = 1. - smoothstep(.55, 1., r);
    float rim = smoothstep(.25, .85, r);
    col = vC * (uSky * 1.1 + sun * (.12 + .5 * rim + fw * 1.6)) + sun * 2.6 * pow(max(1. - length(vU - vec2(-.25, .4)) * 2.2, 0.), 2.) * step(.55, vSeed);
    add = .35; a *= .75;
  } else if (vK < 1.5) {
    float r = length(vU); float star = max(1. - smoothstep(0., .14, min(abs(x), abs(t))), 0.) * (1. - r);
    a = max(pow(max(1. - r * 1.5, 0.), 1.3), star * vTw) * step(r, 1.);
    col = vC * (uSky + sun * (.75 + fw)) * (.8 + vTw * 3.2); add = .4 + .5 * vTw;
  } else {
    float ndl = abs(dot(normalize(vN), uSunDir)); float ax = abs(x);
    float lit = .25 + .75 * ndl; float thin = pow(1. - ndl, 3.);
    if (vK < 2.5) {
      a = 1. - smoothstep(.7, 1., ax);
      col = vC * (uSky * 1.2 + uSunC * (.7 + lit * 1.3 + fw * 2.4 + .6 * smoothstep(-.2, 1., t))) * (.82 + .3 * step(.18, ax)) + uSunC * thin * smoothstep(.45, .9, ax) * .5;
    } else if (vK < 3.5) {
      if (t > .15) {
        float h = (t - .15) / .85; float grain = abs(fract(h * 4.5 + step(0., x) * .5) - .5) * 2.;
        a = (1. - smoothstep(.55, 1., ax / (.25 + .75 * sin(3.14 * min(h * .92 + .04, 1.))) + grain * .45 - .2));
        a = max(a, 1. - smoothstep(.06, .14, ax));
      } else a = 1. - smoothstep(.6, 1., ax);
      col = vC * (uSky * 1.3 + uSunC * (1. * lit + fw * 2.4 + 1.3)) * (.9 + .4 * smoothstep(0., 1., t)); add = .1;
    } else if (vK < 4.5) {
      a = 1. - smoothstep(.5, 1., length(vU)); float g = pow(abs(dot(normalize(vN), normalize(uSunDir + normalize(cameraPosition - vW)))), 14.);
      col = vC * (uSky + uSunC * (1.4 + 2.2 * fw + g * 6.)) + uSunC * .5; add = .5 + .35 * g;
    } else {
      float w = sqrt(max(0., 1. - t * t)) * (.72 + .28 * smoothstep(1., -.3, t));
      float barb = fract((t - ax * .7) * 9. + vSeed * 7.);
      float split = step(.86, fract(t * 2.3 + vSeed * 13. + step(0., x) * .37)) * smoothstep(.3, .9, ax / max(w, .01));
      a = smoothstep(w, w * .45, ax) * (.72 + .28 * smoothstep(0., .5, barb)) * (1. - split);
      float shaft = (1. - smoothstep(.035, .09, ax)) * step(t, .8);
      a = max(a, shaft); col = vC * mix(vec3(1.), vec3(.55, .42, .32), smoothstep(.45, .8, sin(t * 11. + vSeed * 20.) * .5 + .5) * step(.4, vSeed)) * (uSky * 1.1 + uSunC * (.45 * lit + .2 + fw * 1.3 * smoothstep(.2, .9, ax)));
      col = mix(col, vec3(dot(col, vec3(.33))) * 1.5, shaft * .6);
    }
  }
  a *= vA;
  if (a < .012) discard;
  gl_FragColor = vec4(col * a, a * (1. - add));
}`;

export function createBits(scene, U, env, rnd) {
  const base = new THREE.PlaneGeometry(2, 2, 1, 6);
  const sys = instanced(base, MAX, { aP: 4, aQ: 4, aV: 3, aC: 3 });
  const mat = fxMaterial(U, VS, FS);
  sys.mesh = fxMesh(scene, sys.g, mat, 22);
  const P = Array.from({ length: MAX }, () => ({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 0.05, k: 0, r: 0, w: 0, seed: 0, floor: -1e9, c: new THREE.Color() }));
  let next = 0, live = 0;
  return {
    /** returns the particle so the caller can set floor */
    add(k, x, y, z, vx, vy, vz, s, life, color) {
      const o = P[next]; next = (next + 1) % MAX; live++;
      o.k = k; o.x = x; o.y = y; o.z = z; o.vx = vx; o.vy = vy; o.vz = vz; o.s = s; o.life = o.max = life; o.r = rnd() * 6.283; o.seed = rnd(); o.floor = -1e9;
      o.w = k === BIT.down ? 3.2 + rnd() * 2 : k === BIT.crystal ? 3 + rnd() * 6 : (rnd() < 0.5 ? -1 : 1) * (3 + rnd() * 9);
      o.c.copy(color);
      return o;
    },
    clear() { for (let i = 0; i < MAX; i++) P[i].life = 0; live = 0; upload(sys, 0); },
    update(dt) {
      if (!live) return;
      const A = sys.arrays.aP, B = sys.arrays.aQ, V = sys.arrays.aV, C = sys.arrays.aC, water = env.waterLevel;
      let n = 0;
      for (let i = 0; i < MAX; i++) {
        const o = P[i]; if (o.life <= 0) continue; o.life -= dt; if (o.life <= 0) continue;
        const k = o.k, ph = PHYS[k], dr = Math.exp(-ph[1] * dt);
        o.vy -= ph[0] * dt; o.vx *= dr; o.vz *= dr; o.vy *= Math.exp(-ph[2] * dt);
        o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.r += o.w * dt;
        if (k === BIT.down) { const a = o.seed * 6.283; const sway = Math.cos(o.r) * o.w * 0.14 * dt; o.x += -Math.sin(a) * sway; o.z += Math.cos(a) * sway; o.y += (Math.abs(Math.cos(o.r)) - 0.6) * 0.3 * dt; }
        if (o.y < o.floor && o.vy < 0) { if (k === BIT.drop && water != null) { o.life = 0; continue; } o.y = o.floor; o.vx = o.vy = o.vz = 0; o.w = 0; o.life = Math.min(o.life, 0.7); }
        const age = o.max - o.life, f = o.life / o.max;
        const j = n * 4; A[j] = o.x; A[j + 1] = o.y; A[j + 2] = o.z; A[j + 3] = o.s;
        B[j] = o.r; B[j + 1] = k; B[j + 2] = Math.min(1, f * 2.6) * Math.min(1, 0.6 + age * 12); B[j + 3] = o.seed;
        const m = n * 3; V[m] = o.vx; V[m + 1] = o.vy; V[m + 2] = o.vz; C[m] = o.c.r; C[m + 1] = o.c.g; C[m + 2] = o.c.b; n++;
      }
      live = n; upload(sys, n);
    },
    dispose() { scene.remove(sys.mesh); sys.g.dispose(); base.dispose(); mat.dispose(); },
  };
}
