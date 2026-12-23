// Shared pieces for the catch effects: one baked noise texture, lighting uniforms and the premultiplied blend used by every fx draw.
import * as THREE from 'three';
import { mulberry } from '../lib/noise.js';

const SIZE = 128;
/** tileable fbm in R and G (independent), finer breakup in B */
function noiseTexture() {
  const data = new Uint8Array(SIZE * SIZE * 4), r = mulberry(911);
  const layer = (cells) => { const g = Array.from({ length: cells * cells }, () => r()); return (x, y) => { const fx = (x / SIZE) * cells, fy = (y / SIZE) * cells, ix = fx | 0, iy = fy | 0; let u = fx - ix, v = fy - iy; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); const at = (a, b) => g[(b % cells) * cells + (a % cells)]; return (at(ix, iy) * (1 - u) + at(ix + 1, iy) * u) * (1 - v) + (at(ix, iy + 1) * (1 - u) + at(ix + 1, iy + 1) * u) * v; }; };
  const fbm = (base) => { const l = [layer(base), layer(base * 2), layer(base * 4), layer(base * 8)]; return (x, y) => l[0](x, y) * 0.5 + l[1](x, y) * 0.27 + l[2](x, y) * 0.15 + l[3](x, y) * 0.08; };
  const ch = [fbm(4), fbm(4), fbm(12), fbm(6)];
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) for (let c = 0; c < 4; c++) data[(y * SIZE + x) * 4 + c] = Math.round(Math.min(1, Math.max(0, (ch[c](x, y) - 0.5) * 1.5 + 0.5)) * 255);
  const t = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

export function createShared(env) {
  return { uNoise: { value: noiseTexture() }, uSunDir: { value: env.sunDir }, uSunC: { value: new THREE.Color() }, uSky: { value: new THREE.Color() } };
}

export function lightShared(U, env) {
  U.uSunC.value.copy(env.light.color).multiplyScalar(env.light.intensity * 0.32);
  U.uSky.value.copy(env.look.fogColor).multiplyScalar(1.1).addScalar(0.07);
}

export const HEAD = /* glsl */`uniform sampler2D uNoise; uniform vec3 uSunDir, uSunC, uSky;
// forward scatter: 1 when looking into the light
float back(vec3 w){ return pow(max(dot(normalize(w - cameraPosition), uSunDir), 0.), 4.); }
vec3 pale(vec3 c, float k){ return mix(c, vec3(dot(c, vec3(.3, .5, .2))), k); }`;

/** premultiplied: output (colour * a, a * (1 - add)), so unsorted instances do not pop and thin water or ice can glow */
export function fxMaterial(U, vertexShader, fragmentShader) {
  return new THREE.ShaderMaterial({ uniforms: { uNoise: U.uNoise, uSunDir: U.uSunDir, uSunC: U.uSunC, uSky: U.uSky }, vertexShader: HEAD + vertexShader, fragmentShader: HEAD + fragmentShader,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
}

/** instanced attributes on a shared base geometry; returns the geometry and the typed arrays */
export function instanced(base, count, spec) {
  const g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.setAttribute('position', base.attributes.position);
  const attrs = [], arrays = {};
  for (const name in spec) { const a = new THREE.InstancedBufferAttribute(new Float32Array(count * spec[name]), spec[name]).setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); attrs.push(a); arrays[name] = a.array; }
  g.instanceCount = 0;
  return { g, attrs, arrays };
}

export function fxMesh(scene, geometry, material, order) {
  const m = new THREE.Mesh(geometry, material); m.frustumCulled = false; m.renderOrder = order; m.visible = false; scene.add(m); return m;
}

export function upload(sys, n) {
  sys.g.instanceCount = n; sys.mesh.visible = n > 0;
  if (n) for (let i = 0; i < sys.attrs.length; i++) sys.attrs[i].needsUpdate = true;
}
