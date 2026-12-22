// Value noise baked into textures. Sampling them keeps the large shaders small, so they compile quickly.
import * as THREE from 'three';

export const GLSL_NZ2 = /* glsl */`
uniform sampler2D uNz2;
float nz2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return textureLod(uNz2,(i+f+.5)/256.,0.).r; }
`;
export const GLSL_NZ3 = /* glsl */`
uniform highp sampler3D uNz3;
float nz3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return textureLod(uNz3,(i+f+.5)/64.,0.).r; }
`;
function setup(t) {
  t.format = THREE.RedFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
const bytes = (n, rnd) => { const a = new Uint8Array(n); for (let i = 0; i < n; i++) a[i] = rnd() * 256; return a; };
export const noiseTexture2 = (rnd) => setup(new THREE.DataTexture(bytes(256 * 256, rnd), 256, 256));
export const noiseTexture3 = (rnd) => setup(new THREE.Data3DTexture(bytes(64 * 64 * 64, rnd), 64, 64, 64));
