// River course, valley heightfield and terrain material. One analytic course is shared by the ground, the water and preyField.
import * as THREE from 'three';
import { mulberry, vnoise, fbm, ridged, lerp, smooth, clamp } from '../lib/noise.js';
import { ATMOS } from './river-sky.js';

/** centre line of the river, x as a function of z. The current flows toward +Z. */
export const cx = (z) => 48 * Math.sin(z * 0.0086 + 0.35) + 15 * Math.sin(z * 0.0213 + 1.9);
export const dcx = (z) => 48 * 0.0086 * Math.cos(z * 0.0086 + 0.35) + 15 * 0.0213 * Math.cos(z * 0.0213 + 1.9);
const ddcx = (z) => -48 * 0.0086 ** 2 * Math.sin(z * 0.0086 + 0.35) - 15 * 0.0213 ** 2 * Math.sin(z * 0.0213 + 1.9);
export const halfWidth = (z) => 1.7 * (25 + 4.5 * Math.sin(z * 0.0123 + 2.1) + 2.4 * Math.sin(z * 0.031 + 0.4));
/** signed perpendicular-ish distance to the nearest bank, negative over water */
export const bankDist = (x, z) => Math.abs(x - cx(z)) / Math.sqrt(1 + dcx(z) ** 2) - halfWidth(z);
/** inner-bend (gravel bar) and outer-bend (cut bank) weights for the side of the river x is on */
export const bend = (x, z) => { const k = Math.sign(x - cx(z)) * ddcx(z) * 190; return { bar: clamp(k), cut: clamp(-k) }; };

const patchAt = (s, z) => smooth(0.42, 0.72, vnoise(z * 0.011 + s * 17.3, s * 5.1));
/** metres of open gravel behind the water edge on the side of the river x is on */
export const gravelWidth = (x, z) => { const s = x > cx(z) ? 1 : -1; return 4 + 24 * Math.max(clamp(s * ddcx(z) * 190), patchAt(s, z)); };
/** bank distance where the forest starts: gravel and low meadow lie in front of it */
export const forestEdge = (x, z) => { const s = x > cx(z) ? 1 : -1; return Math.max(gravelWidth(x, z) + 10, 31 + 30 * smooth(0.45, 0.75, vnoise(z * 0.014 + s * 41.7, 2.2))); };

export function shapeHeight(x, z) {
  const d = bankDist(x, z); const k = Math.sign(x - cx(z)) * ddcx(z) * 190, b = clamp(k), c = clamp(-k);
  if (d < 0) {
    const t = smooth(0, 9 + b * 14 - c * 5, -d); const depth = 2.3 + 1.5 * vnoise(z * 0.031, 3.7);
    return -0.05 - depth * t * (1 - b * 0.35 * (1 - t)) + (vnoise(x * 0.21, z * 0.21) - 0.5) * 0.5 * t;
  }
  const gw = gravelWidth(x, z), cut = c * smooth(22, 8, gw); // cut banks only where there is no bar
  let h = -0.05 + lerp(0.28, 2.0, cut) * smooth(0, lerp(3.5, 1.6, cut), d) + 0.35 * smooth(3, gw + 2, d) + lerp(0.8, 0.15, cut) * smooth(gw - 1, gw + 9, d);
  h += (vnoise(x * 0.17, z * 0.17) - 0.5) * 0.35 * smooth(0, 6, d) + (fbm(x * 0.021, z * 0.021, 4) - 0.42) * 6 * smooth(30, 80, d);
  const rad = Math.hypot(x, z);
  if (d > 60) { const f = smooth(75, 420, d + (fbm(x * 0.0061, z * 0.0061, 3) - 0.5) * 150); if (f > 0) h += f * (12 + 125 * ridged(x * 0.0042, z * 0.0042, 5)) * (0.55 + 0.45 * smooth(550, 950, rad)); }
  if (d > 290 && rad > 620) { const m = smooth(290, 1050, d) * smooth(620, 1150, rad); h += m * (30 + 560 * Math.pow(ridged(x * 0.00125 + 3.1, z * 0.00125 + 1.7, 6), 1.35)); }
  const px = (x + 520) / 620, pz = (z + 2450) / 560, g = px * px + pz * pz; if (g < 6) h += Math.exp(-g) * 430 * (0.35 + 0.95 * ridged(x * 0.0029, z * 0.0029, 5));
  return h;
}

function axis(coreHalf, coreStep, midStep, farStep) {
  const half = [0]; let p = 0, s = coreStep;
  while (p < 3600) { if (p >= coreHalf) s = Math.min(s * 1.09, p < 960 ? midStep : farStep); p += s; half.push(p); }
  return Float64Array.from([...half.slice(1).reverse().map((v) => -v), ...half]);
}
const find = (a, v) => { let lo = 0, hi = a.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (a[m] <= v) lo = m; else hi = m; } return lo; };

export function createGround(q) {
  const fine = q.density > 0.4;
  const xs = axis(215, fine ? 3 : 4.4, fine ? 10 : 13, 64), zs = axis(880, fine ? 4.6 : 6.5, fine ? 7 : 9, 64);
  const nx = xs.length, nz = zs.length, H = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) H[j * nx + i] = shapeHeight(xs[i], zs[j]);
  /** exact height of the rendered triangles */
  const heightAt = (x, z) => {
    x = clamp(x, xs[0], xs[nx - 1] - 1e-3); z = clamp(z, zs[0], zs[nz - 1] - 1e-3);
    const i = find(xs, x), j = find(zs, z), u = (x - xs[i]) / (xs[i + 1] - xs[i]), v = (z - zs[j]) / (zs[j + 1] - zs[j]), k = j * nx + i;
    const a = H[k], b = H[k + 1], c = H[k + nx], d = H[k + nx + 1];
    return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  };
  return { xs, zs, H, heightAt };
}

export function createTerrainMesh(ground, U) {
  const { xs, zs, H } = ground, nx = xs.length, nz = zs.length;
  const mat = terrainMaterial(U), group = new THREE.Group(), geos = [];
  const CI = 5, CJ = 8;
  for (let cj = 0; cj < CJ; cj++) for (let ci = 0; ci < CI; ci++) {
    const i0 = Math.floor((ci * (nx - 1)) / CI), i1 = Math.floor(((ci + 1) * (nx - 1)) / CI), j0 = Math.floor((cj * (nz - 1)) / CJ), j1 = Math.floor(((cj + 1) * (nz - 1)) / CJ);
    const w = i1 - i0 + 1, h = j1 - j0 + 1, pos = new Float32Array(w * h * 3), nor = new Float32Array(w * h * 3), ex = new Float32Array(w * h * 2), idx = new (w * h > 65535 ? Uint32Array : Uint16Array)((w - 1) * (h - 1) * 6);
    let k = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++, k++) {
      const x = xs[i], z = zs[j], a = Math.max(0, i - 1), b = Math.min(nx - 1, i + 1), c = Math.max(0, j - 1), d = Math.min(nz - 1, j + 1);
      pos.set([x, H[j * nx + i], z], k * 3);
      const gx = (H[j * nx + b] - H[j * nx + a]) / (xs[b] - xs[a]), gz = (H[d * nx + i] - H[c * nx + i]) / (zs[d] - zs[c]), l = Math.hypot(gx, 1, gz);
      nor.set([-gx / l, 1 / l, -gz / l], k * 3);
      ex[k * 2] = clamp(bankDist(x, z), -40, 900); ex[k * 2 + 1] = Math.abs(x - cx(z)) < 170 ? gravelWidth(x, z) : 4;
    }
    let n = 0;
    for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i; idx[n++] = a; idx[n++] = a + w; idx[n++] = a + 1; idx[n++] = a + 1; idx[n++] = a + w; idx[n++] = a + w + 1; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aEx', new THREE.BufferAttribute(ex, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere(); geos.push(g);
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m);
  }
  return { group, dispose() { geos.forEach((g) => g.dispose()); mat.dispose(); } };
}

function terrainMaterial(U) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: U.uTime, uSunDir: U.uSunDir, tNoise: U.tNoise, uFarR: U.uFarR, uPaint: U.uPaint });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aEx; varying vec3 vW; varying vec3 vWN; varying vec2 vEx;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position; vWN=normal; vEx=aEx;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vW; varying vec3 vWN; varying vec2 vEx; uniform float uTime, uFarR, uPaint; uniform vec3 uSunDir; uniform sampler2D tNoise;
${ATMOS}
float gBump; float gRough; vec3 gGlow;`)
      .replace('#include <color_fragment>', `
 vec2 p=vW.xz; float d=vEx.x, gw=vEx.y, h=vW.y; vec3 N=normalize(vWN); float up=N.y;
 float camD=length(vW-cameraPosition);
 vec4 nA=texture2D(tNoise,p*.0021), nB=texture2D(tNoise,p*.019+.3), nC=texture2D(tNoise,p*.11), nD=texture2D(tNoise,p*.47+.7);
 // pebbles and cobbles (cell noise in the blue channel)
 float peb=texture2D(tNoise,p*.19).b, pebF=texture2D(tNoise,p*.61+.21).b;
 float gravel=1.-smoothstep(-1.2,1.6,d-gw-(nB.r-.5)*7.-(nC.a-.5)*2.5);
 vec3 stone=mix(vec3(.16,.145,.15),vec3(.45,.37,.28),smoothstep(.3,.75,nC.g)); stone=mix(stone,vec3(.36,.15,.09),smoothstep(.62,.75,nD.r)*.7); stone=mix(stone,vec3(.10,.17,.17),smoothstep(.62,.72,nC.a)*.6);
 stone*=mix(.38,1.15,smoothstep(.05,.55,peb))*mix(.7,1.1,smoothstep(.05,.5,pebF));
 // forest floor: needle litter, moss cushions, fallen gold leaves
 vec3 soil=mix(vec3(.07,.035,.018),vec3(.17,.095,.04),nC.r); vec3 moss=mix(vec3(.028,.075,.012),vec3(.20,.27,.025),smoothstep(.3,.72,nC.g*.6+nD.g*.4));
 vec3 ground=mix(soil,moss,smoothstep(.40,.60,nB.g*.65+nD.a*.35));
 ground=mix(ground,mix(vec3(.62,.30,.025),vec3(.55,.10,.02),nD.g),smoothstep(.66,.74,nD.r*.6+nC.a*.4)*smoothstep(.45,.65,nB.b+.2)*smoothstep(70.,20.,d));
 vec3 meadowC=mix(vec3(.16,.17,.03),vec3(.45,.27,.05),smoothstep(.35,.68,nB.r)); ground=mix(ground,meadowC,smoothstep(.52,.68,nA.g)*smoothstep(3.,14.,d)*smoothstep(130.,60.,d));
 // low open meadow between the gravel and the forest: sedge greens and cured gold
 vec3 sward=mix(vec3(.11,.17,.022),vec3(.52,.36,.07),smoothstep(.34,.70,nB.r*.7+nA.g*.5-.1)); sward*=mix(.62,1.25,nC.r)*mix(.8,1.2,nD.a);
 ground=mix(ground,sward,smoothstep(58.,34.,d+(nB.g-.5)*22.)*smoothstep(-2.,2.,d-gw));
 stone*=1.+.22*smoothstep(1.,7.,d);
 vec3 col=mix(ground,stone,gravel);
 // wet margin and river bed
 float wet=1.-smoothstep(.02,.55,h+(nC.r-.5)*.3); col*=mix(1.,.42,wet);
 float under=smoothstep(.02,-.5,h);
 // river bed: jade, ochre and russet cobbles, darker channels drawn out along the current, waterweed
 float cob=texture2D(tNoise,p*.047+vec2(.13,.57)+(nC.gr-.5)*.030).b;
 float chan=smoothstep(.46,.70,texture2D(tNoise,vec2(d*.034,p.y*.0042)).r);
 vec3 bed=mix(vec3(.050,.170,.125),vec3(.38,.38,.17),smoothstep(.32,.70,nC.g));
 bed=mix(bed,vec3(.30,.13,.055),smoothstep(.60,.74,nD.r)*.75); bed=mix(bed,vec3(.17,.34,.27),smoothstep(.60,.72,nC.a)*.7);
 float big=texture2D(tNoise,p*.047+vec2(.13,.57)+(nC.gr-.5)*.030).g;
 float boulder=smoothstep(.06,.34,cob);
 bed*=mix(mix(.62,1.2,smoothstep(.04,.50,peb))*mix(.8,1.12,pebF), .55+1.0*big, boulder*.55)*mix(.36,1.14,smoothstep(.0,.30,cob));
 float sand=smoothstep(.52,.68,texture2D(tNoise,p*.0135+.61).a+(nC.r-.5)*.25);
 bed=mix(bed,vec3(.24,.27,.16)*(.75+.5*pebF)*(.8+.4*texture2D(tNoise,vec2(d*.11,p.y*.035)).r),sand*.85);
 bed=mix(bed,vec3(.028,.095,.022)*(.5+1.6*nD.g),smoothstep(.55,.70,nB.a)*.8);
 float deep=smoothstep(1.2,4.3,-h+chan*1.9);
 bed*=mix(vec3(1.),vec3(.50,.95,.84),smoothstep(.2,2.0,-h));
 bed=mix(bed,bed*vec3(.20,.42,.48)+vec3(.001,.016,.020),deep);
 col=mix(col,bed*.55,under);
 // caustics: two drifting cell nets, bright where their walls cross
 vec2 cw=p+(nC.ra-.5)*.9;
 float ca=texture2D(tNoise,cw*.047+uTime*vec2(.008,.021)).b, cb=texture2D(tNoise,cw.yx*.061-uTime*vec2(.017,.011)+.37).b;
 float caus=pow(1.-smoothstep(.0,.62,min(ca,cb)+.16*max(ca,cb)),3.);
 vec3 lightBed=bed*vec3(.48,.72,.62)+caus*vec3(.21,.48,.29)*(1.-deep*.6)*(.35+2.2*bed.g)*(1.-smoothstep(60.,190.,camD));
 // distant forest canopy painted on slopes (instanced trees cover the near valley)
 // painted canopy takes over where instanced trees stop, at the world edge or past the card distance
 float farW=max(smoothstep(840.,980.,max(abs(vW.x),abs(vW.z))+(nB.r-.5)*120.),smoothstep(uFarR-150.,uFarR,distance(vW.xz,cameraPosition.xz)+(nB.r-.5)*60.));
 float crown=texture2D(tNoise,p*.0125).b, clump=texture2D(tNoise,p*.0047+.4).g;
 float forest=smoothstep(235.,160.,h+(nA.r-.5)*170.)*smoothstep(.45,.62,up)*smoothstep(30.,55.,d);
 vec3 fc=mix(vec3(.012,.032,.024),vec3(.05,.085,.03),clump)*mix(1.5,.45,smoothstep(.1,.6,crown)); fc=mix(fc,vec3(.19,.13,.025),smoothstep(.62,.82,nA.r*.6+nB.g*.45)*smoothstep(90.,30.,h));
 col=mix(col,fc,forest*mix(uPaint,.95,farW));
 // rock by slope, with tilted strata
 float strata=texture2D(tNoise,vec2(p.x*.006+p.y*.004,h*.021+nB.r*.12)).r;
 vec3 rock=mix(vec3(.065,.055,.075),vec3(.27,.20,.19),smoothstep(.3,.7,strata))*mix(.7,1.25,nB.g);
 float rk=smoothstep(.80,.62,up+(nB.r-.5)*.22+(nC.r-.5)*.1)*smoothstep(1.2,4.,h); rk=max(rk,smoothstep(190.,330.,h+(nA.r-.5)*130.));
 col=mix(col,rock,rk);
 col=mix(col,moss*.8,rk*smoothstep(.55,.7,nC.g)*smoothstep(120.,30.,h));
 // snow by height, shed from the steepest rock
 float sn=smoothstep(205.,285.,h+(nA.g-.5)*170.+(nB.r-.5)*60.+(up-.7)*150.)*smoothstep(.34,.56,up+(nB.g-.5)*.3+(nC.a-.5)*.14);
 col=mix(col,vec3(.72,.76,.86),sn);
 diffuseColor.rgb=col;
 gRough=mix(.97,.28,wet*(1.-under)); gRough=mix(gRough,.7,sn);
 float near=smoothstep(140.,30.,camD);
 gBump=mix(nB.r*.5+nC.r*.16+nD.r*.05*near, peb*.2+pebF*.06*near, gravel)+rk*(strata*2.5+nB.g*2.)+nB.r*rk*1.5-sn*nC.r*.1;
 // alpenglow on the high snow and crests
 gGlow=vec3(.55,.17,.13)*sn*smoothstep(230.,560.,h)*(.25+.75*max(dot(N,normalize(vec3(uSunDir.x+.7,.25,uSunDir.z))),0.))+vec3(.05,.06,.14)*sn;
 gGlow+=lightBed*under*step(d,4.);
`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gRough;')
      .replace('#include <normal_fragment_maps>', `
 { vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition); vec3 r1=cross(sy,normal), r2=cross(normal,sx); float det=dot(sx,r1);
   vec3 g=sign(det)*(dFdx(gBump)*r1+dFdy(gBump)*r2); normal=normalize(abs(det)*normal-g); }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=gGlow;')
      .replace('#include <opaque_fragment>', 'outgoingLight=haze(outgoingLight,vW-cameraPosition);\n#include <opaque_fragment>');
  };
  return mat;
}

/** tileable noise: r,g,a value fbm at three seeds, b cell distance (pebbles, tree crowns) */
export function noiseTexture(size = 256) {
  const data = new Uint8Array(size * size * 4), rnd = mulberry(901);
  const lattice = (n) => { const a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = rnd(); return a; };
  const octaves = () => [8, 16, 32, 64, 128].map((n) => [n, lattice(n)]);
  const sample = (oct, u, v) => {
    let s = 0, amp = 0.5, tot = 0;
    for (const [n, L] of oct) {
      const x = u * n, y = v * n, ix = x | 0, iy = y | 0, fx = x - ix, fy = y - iy, a = fx * fx * (3 - 2 * fx), b = fy * fy * (3 - 2 * fy), x1 = (ix + 1) % n, y1 = (iy + 1) % n;
      const p = L[iy * n + ix], q = L[iy * n + x1], r = L[y1 * n + ix], t = L[y1 * n + x1];
      s += amp * (p + (q - p) * a + (r - p) * b + (p - q - r + t) * a * b); tot += amp; amp *= 0.55;
    }
    return clamp((s / tot - 0.5) * 1.5 + 0.5);
  };
  const o1 = octaves(), o2 = octaves(), o3 = octaves(), N = 18, pts = lattice(N * 2);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const u = i / size, v = j / size, k = (j * size + i) * 4;
    const x = u * N, y = v * N, ix = x | 0, iy = y | 0; let f1 = 9, f2 = 9;
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const gx = (ix + ox + N) % N, gy = (iy + oy + N) % N, c = (gy * N + gx) * 2;
      const dd = Math.hypot(ix + ox + pts[c] - x, iy + oy + pts[c + 1] - y); if (dd < f1) { f2 = f1; f1 = dd; } else if (dd < f2) f2 = dd;
    }
    data[k] = sample(o1, u, v) * 255; data[k + 1] = sample(o2, u, v) * 255; data[k + 2] = clamp((f2 - f1) * 1.4) * 255; data[k + 3] = sample(o3, u, v) * 255;
  }
  const t = new THREE.DataTexture(data, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
