// Visible thermals: each column is one draw of drifting matter on three rising helices and one draw of soaring birds.
import * as THREE from 'three';
import { mulberry } from '../lib/noise.js';

const TOP = 125, BIRDS = 6;

// Linear HDR colours. The hawk column is seed fluff and chaff in late sun, the eagle column is mist and leaves off the water.
const LOOK = {
  hawk: { seed: 41, wisp: [1.5, 0.78, 0.24], fluff: [1.45, 0.98, 0.42], leafA: [1.25, 0.5, 0.035], leafB: [0.55, 0.11, 0.02], chaff: [1.2, 0.7, 0.16], wispA: 0.23, leaves: 0.24, bird: [0.035, 0.014, 0.022] },
  eagle: { seed: 43, wisp: [0.95, 0.72, 0.86], fluff: [1.15, 0.95, 1.2], leafA: [1.5, 0.66, 0.05], leafB: [0.85, 0.2, 0.03], chaff: [1.35, 0.9, 0.5], wispA: 0.17, leaves: 0.34, bird: [0.022, 0.017, 0.045] },
};

// aR: four randoms per instance. aK: kind (0 wisp, 1 fluff or droplet, 2 leaf, 3 chaff) and strand.
const MOTE_VS = /* glsl */`
attribute vec4 aR; attribute vec2 aK;
uniform float uTime, uTop; uniform vec3 uBird;
varying vec2 vU; varying float vKind, vFade, vH, vLit, vSeed, vFar;
void main(){
  vec3 base = modelMatrix[3].xyz; float H = uTop - base.y, id = dot(base.xz, vec2(.013, .021));
  float kind = aK.x, wisp = 1. - step(.5, kind);
  float rise = mix(5.5, 3.2, wisp) * (.75 + .5 * aR.w);
  float h = fract(aR.x + uTime * rise / H + id);
  float y = h * H;
  // three strands wound around a waisted column that opens toward the top and flares at the foot
  float R = mix(9., 19., smoothstep(.05, 1., h)) + 8. * exp(-h * 14.);
  float ang = aK.y * 2.0944 + y * (.045 + .012 * aK.y) - uTime * .42 + (aR.y - .5) * mix(1.6, 1.5, wisp) + sin(y * .07 - uTime * .3 + aK.y * 2.6 + id) * .7 + id;
  float rad = R * mix(.55 + .7 * aR.z, .45 + .75 * fract(aR.z * 7.31), wisp);
  rad += sin(uTime * (.7 + aR.w) + aR.y * 40.) * 1.3;
  vec3 p = base + vec3(cos(ang) * rad, y + sin(uTime * 1.3 + aR.z * 30.) * .8, sin(ang) * rad);
  // the whole column leans and wanders like heat haze, never a straight pipe
  p.x += (sin(y * .047 - uTime * .23 + id * 3.) * 5. + sin(y * .13 - uTime * .5 + id) * 1.6) * smoothstep(0., .2, h);
  p.z += (cos(y * .039 - uTime * .19 + id * 5.) * 5. + cos(y * .11 - uTime * .4) * 1.6) * smoothstep(0., .2, h);
  vec3 toCam = cameraPosition - p; float dist = length(toCam);
  vec4 mv = viewMatrix * vec4(p, 1.);
  // a screen size floor keeps the column readable a few hundred metres out
  float size; vec2 q = position.xy; vU = q;
  float spin = uTime * (1. + 2.5 * aR.w) + aR.z * 30.;
  if (kind < .5) {
    size = 4.2 + 3.6 * aR.z;
    // long soft streaks leaning along the climb
    vec3 tang = normalize((viewMatrix * vec4(-sin(ang) * rad * .048, 1., cos(ang) * rad * .048, 0.)).xyz);
    vec2 up = normalize(tang.xy + vec2(0., 1e-4)); vec2 rt = vec2(up.y, -up.x);
    mv.xy += rt * q.x * size * (.6 + .5 * aR.y) + up * q.y * size * (1.4 + .9 * aR.w);
  } else {
    float base_ = kind < 1.5 ? .16 : kind < 2.5 ? .28 : .24;
    size = max(base_ * (.7 + .6 * aR.z), dist * (kind < 1.5 ? .0022 : kind < 2.5 ? .0033 : .0024));
    float c = cos(spin), s = sin(spin);
    if (kind > 2.5) q.x *= .22;
    if (kind > 1.5 && kind < 2.5) q.x *= .35 + .65 * abs(sin(spin * .7));
    if (kind > 1.5) q = mat2(c, s, -s, c) * q;
    mv.xy += q * size;
  }
  gl_Position = projectionMatrix * mv;
  float near = wisp > .5 ? smoothstep(3., 16., dist) * (.6 + .4 * smoothstep(14., 45., dist)) : smoothstep(1.2, 3., dist);
  vFade = near * smoothstep(0., .07, h) * (1. - smoothstep(.72, 1., h));
  vFar = smoothstep(40., 180., dist);
  vKind = kind; vH = h; vSeed = aR.y;
  float tumble = abs(sin(spin * .9 + aR.x * 9.));
  float stir = 1. - smoothstep(3., 14., distance(p, uBird));
  vLit = .45 + .9 * tumble * tumble + .5 * pow(abs(sin(uTime * 2.1 + aR.x * 50.)), 16.) + .7 * stir;
}`;

const MOTE_FS = /* glsl */`
uniform vec3 uWisp, uFluff, uLeafA, uLeafB, uChaff; uniform float uWispA, uTime;
varying vec2 vU; varying float vKind, vFade, vH, vLit, vSeed, vFar;
void main(){
  if (vFade < .002) discard;
  vec3 col; float a, add = 0.; float r = length(vU);
  if (vKind < .5) {
    vec2 w = vU + .22 * vec2(sin(vU.y * 5. + vSeed * 30. - uTime * .9), sin(vU.x * 4. + vSeed * 17. + uTime * .6));
    float body = max(1. - dot(w, w), 0.) * (1. - smoothstep(.75, 1., r)); body *= body;
    float g = .62 + .38 * sin(vU.y * 7. - uTime * 1.4 + vSeed * 40. + sin(vU.x * 5. + vSeed * 9.) * 1.8);
    a = body * g * uWispA * (.8 + .5 * vFar);
    // a faint shift of hue up the column
    col = mix(uWisp, uWisp.brg * .5 + uWisp * .5, vH * .7); add = .45;
  } else if (vKind < 1.5) {
    float ray = .5 + .5 * cos(atan(vU.y, vU.x) * 9. + vSeed * 40.);
    float tuft = (1. - smoothstep(.3, 1., r)) * mix(.4 + .6 * ray, 1., max(1. - r * 2.2, vFar));
    a = tuft; col = uFluff * (.55 + .45 * vLit); add = .55;
  } else if (vKind < 2.5) {
    float d = abs(vU.x) * 1.7 + vU.y * vU.y; a = 1. - smoothstep(.72, .98, d);
    col = mix(uLeafA, uLeafB, smoothstep(.55, .9, vSeed)) * vLit * (1. - .35 * (1. - smoothstep(0., .07, abs(vU.x))));
  } else {
    a = 1. - smoothstep(.6, 1., length(vU * vec2(1., 1.))); col = uChaff * vLit; add = .2;
  }
  a *= vFade;
  if (a < .003) discard;
  // premultiplied: lower alpha than colour weight gives a soft glow over dark ground and still tints a bright sky
  gl_FragColor = vec4(col * a, a * (1. - add));
}`;

// position: x = half span, y = up, z = forward. Wings are held still; only a slow rocking in the turn.
const BIRD_VS = /* glsl */`
attribute vec4 aS;
uniform float uTime;
varying float vFade;
void main(){
  vec3 base = modelMatrix[3].xyz; float id = dot(base.xz, vec2(.013, .021));
  float dir = sin(id * 7.) > 0. ? 1. : -1.;
  float r = 9. + 15. * aS.x;
  float a = dir * (uTime * (7.5 + 2. * aS.z) / r) + aS.y * 6.2832 + id;
  float alt = 56. + 50. * fract(aS.w + .02 * sin(uTime * .05 + aS.y * 20.)) + sin(uTime * .23 + aS.y * 17.) * 2.5;
  vec3 c = vec3(base.x + cos(a) * r, max(alt, base.y + 35.), base.z + sin(a) * r);
  vec3 f = vec3(-sin(a), 0., cos(a)) * dir;
  vec3 right = normalize(vec3(f.z, 0., -f.x));
  // bank into the circle
  vec3 inward = vec3(-cos(a), 0., -sin(a));
  float bank = .42 + .1 * sin(uTime * .9 + aS.y * 30.);
  float s = dot(right, inward) > 0. ? 1. : -1.;
  vec3 rb = right * cos(bank) + vec3(0., 1., 0.) * sin(bank) * -s;
  vec3 up = cross(f, rb); if (up.y < 0.) up = -up;
  float dist = distance(cameraPosition, c);
  // seen level and far off, flat wings would shrink to a hairline, so tip the planform a little toward the eye
  vec3 eye = (cameraPosition - c) / dist; eye *= dot(eye, up) < 0. ? -1. : 1.;
  up = normalize(mix(up, eye, .45)); rb = normalize(rb - up * dot(rb, up)); f = normalize(f - up * dot(f, up));
  float k = (.9 + .25 * aS.z) * clamp(dist / 90., 1., 2.1);
  vec3 p = position; p.y += abs(p.x) * .14 + pow(abs(p.x), 5.) * .12;
  vec3 w = c + (rb * p.x + up * p.y + f * p.z) * k;
  vFade = smoothstep(1.5, 3.5, dist);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
}`;

const BIRD_FS = /* glsl */`
uniform vec3 uBirdCol; varying float vFade;
void main(){ float a = .94 * vFade; if (a < .01) discard; gl_FragColor = vec4(uBirdCol * a, a); }`;

/** top view of a soaring buteo, about 1.6 m span: fingered tips and a fanned tail */
function birdShape() {
  const half = [[0, .36], [.05, .31], [.07, .17], [.18, .16], [.38, .2], [.58, .15], [.8, .11], [.75, .06], [.77, .02], [.71, -.02], [.72, -.07], [.63, -.08], [.6, -.13], [.42, -.11], [.2, -.14], [.08, -.13], [.06, -.24], [.17, -.4], [.08, -.45], [0, -.46]];
  const pts = half.map(([x, z]) => new THREE.Vector2(x, z));
  for (let i = half.length - 2; i > 0; i--) pts.push(new THREE.Vector2(-half[i][0], half[i][1]));
  const tris = THREE.ShapeUtils.triangulateShape(pts, []), v = [];
  for (const t of tris) for (const i of t) v.push(pts[i].x, 0, pts[i].y);
  return new THREE.Float32BufferAttribute(v, 3);
}

export function createUpdrafts(id, spots, env, q) {
  const L = LOOK[id] || LOOK.hawk, rnd = mulberry(L.seed), density = q?.density ?? 1;
  const group = new THREE.Group(); group.name = 'updrafts';
  const bases = spots.map((s) => Math.max(env.heightAt(s.x, s.z), env.waterLevel ?? -Infinity));
  const tall = TOP - Math.min(...bases);

  const n = Math.round(150 * density) + 50, wisps = Math.round(n * 0.4);
  const aR = new Float32Array(n * 4), aK = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < 4; j++) aR[i * 4 + j] = rnd();
    // spread each kind evenly over height so no strand has a gap
    aR[i * 4] = (i * 0.618034) % 1;
    const u = rnd(), kind = i < wisps ? 0 : u < L.leaves ? 2 : u < L.leaves + 0.5 ? 1 : 3;
    aK[i * 2] = kind; aK[i * 2 + 1] = i % 3;
  }
  const motes = new THREE.InstancedBufferGeometry();
  motes.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  motes.setIndex([0, 1, 2, 0, 2, 3]);
  motes.setAttribute('aR', new THREE.InstancedBufferAttribute(aR, 4));
  motes.setAttribute('aK', new THREE.InstancedBufferAttribute(aK, 2));
  motes.instanceCount = n;

  const birds = new THREE.InstancedBufferGeometry();
  birds.setAttribute('position', birdShape());
  const aS = new Float32Array(BIRDS * 4);
  for (let i = 0; i < BIRDS; i++) aS.set([rnd(), (i + rnd() * 0.6) / BIRDS, rnd(), (i * 0.618034) % 1], i * 4);
  birds.setAttribute('aS', new THREE.InstancedBufferAttribute(aS, 4));
  birds.instanceCount = Math.max(4, Math.round(BIRDS * Math.min(1, density + 0.15)));

  // one sphere per geometry, in column space, large enough for the tallest column
  const sphere = new THREE.Sphere(new THREE.Vector3(0, tall / 2, 0), Math.hypot(tall / 2, 44));
  motes.boundingSphere = sphere; birds.boundingSphere = sphere.clone();

  const uTime = { value: 0 }, uTop = { value: TOP }, uBird = { value: new THREE.Vector3(0, -1e4, 0) };
  const colour = (c) => ({ value: new THREE.Vector3(...c) });
  const blend = { transparent: true, depthWrite: false, depthTest: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, toneMapped: false };
  const moteMat = new THREE.ShaderMaterial({
    uniforms: { uTime, uTop, uBird, uWisp: colour(L.wisp), uFluff: colour(L.fluff), uLeafA: colour(L.leafA), uLeafB: colour(L.leafB), uChaff: colour(L.chaff), uWispA: { value: L.wispA } },
    vertexShader: MOTE_VS, fragmentShader: MOTE_FS, ...blend,
  });
  const birdMat = new THREE.ShaderMaterial({ uniforms: { uTime, uBirdCol: colour(L.bird) }, vertexShader: BIRD_VS, fragmentShader: BIRD_FS, ...blend });

  spots.forEach((s, i) => {
    const k = (s.r || 26) / 26;
    for (const [geo, mat, order] of [[motes, moteMat, 3], [birds, birdMat, 4]]) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(s.x, bases[i], s.z); m.renderOrder = order;
      m.matrixAutoUpdate = false; m.updateMatrix();
      group.add(m);
    }
  });

  return {
    group,
    update(dt, t, birdPos) { uTime.value = t; if (birdPos) uBird.value.copy(birdPos); },
    dispose() { group.removeFromParent(); group.clear(); motes.dispose(); birds.dispose(); moteMat.dispose(); birdMat.dispose(); },
  };
}
