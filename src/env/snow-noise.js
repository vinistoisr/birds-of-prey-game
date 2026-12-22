// Value noise read from small textures. One fetch per octave keeps shader compile time low.
import * as THREE from 'three';
import { mulberry } from '../lib/noise.js';

export function makeNoise() {
  const R = mulberry(97);
  const a = new Uint8Array(256 * 256); for (let i = 0; i < a.length; i++) a[i] = (R() * 256) | 0;
  const b = new Uint8Array(64 * 64 * 64); for (let i = 0; i < b.length; i++) b[i] = (R() * 256) | 0;
  const n2 = new THREE.DataTexture(a, 256, 256, THREE.RedFormat), n3 = new THREE.Data3DTexture(b, 64, 64, 64);
  n3.format = THREE.RedFormat;
  for (const t of [n2, n3]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.unpackAlignment = 1; t.needsUpdate = true; }
  n3.wrapR = THREE.RepeatWrapping;
  return { uN2: { value: n2 }, uN3: { value: n3 }, dispose() { n2.dispose(); n3.dispose(); } };
}

export const GLSL_TN = /* glsl */`
uniform sampler2D uN2;
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return textureLod(uN2,(i+f+.5)/256.,0.).r;}
float fbm2(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n2(p);p=p*2.03+17.3;a*=.5;}return s;}
`;
export const GLSL_TN3 = /* glsl */`
uniform highp sampler3D uN3;
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return textureLod(uN3,(i+f+.5)/64.,0.).r;}
float fbm3(vec3 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*n3(p);p=p*2.03+17.3;a*=.5;}return s;}
`;
