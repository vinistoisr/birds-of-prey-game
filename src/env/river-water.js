// River surface: flow-aligned ripples, planar reflection, sun glitter, depth tint and foam.
import * as THREE from 'three';
import { ATMOS } from './river-sky.js';
import { cx, dcx, halfWidth, bankDist } from './river-terrain.js';
import { vnoise, clamp, smooth } from '../lib/noise.js';

const FZ0 = -900, FLEN = 1800, FUM = 64; // foam map covers z in [FZ0, FZ0+FLEN] and +-FUM metres across

/** foam and wake baked in river space from rocks and logs, plus riffles */
function foamTexture(rocks) {
  const w = 192, h = 3072, data = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) { const z = FZ0 + (j / h) * FLEN; const riffle = smooth(0.62, 0.8, vnoise(z * 0.021, 9.3));
    for (let i = 0; i < w; i++) { const u = (i / w - 0.5) * 2 * FUM; data[j * w + i] = riffle * smooth(0.42, 0.8, vnoise(u * 0.42, z * 0.11) * 0.55 + vnoise(u * 1.1 + 7, z * 0.34) * 0.45) * 105 * smooth(halfWidth(z), halfWidth(z) - 9, Math.abs(u)); } }
  for (const r of rocks) {
    const u0 = (r.x - cx(r.z)) / Math.sqrt(1 + dcx(r.z) ** 2), R = r.r, i0 = Math.floor(((u0 - R * 3) / (2 * FUM) + 0.5) * w), i1 = Math.ceil(((u0 + R * 3) / (2 * FUM) + 0.5) * w);
    const j0 = Math.floor(((r.z - R * 2 - FZ0) / FLEN) * h), j1 = Math.ceil(((r.z + R * 9 - FZ0) / FLEN) * h);
    for (let j = Math.max(0, j0); j < Math.min(h, j1); j++) for (let i = Math.max(0, i0); i < Math.min(w, i1); i++) {
      const du = (i / w - 0.5) * 2 * FUM - u0, dz = FZ0 + (j / h) * FLEN - r.z, d = Math.hypot(du, dz);
      let f = smooth(R * 1.9, R * 1.05, d) * (dz < 0 ? 1 : 0.7); // collar, strongest on the upstream face
      if (dz > 0) { const t = dz / (R * 9), sp = R * (0.55 + t * 1.6); f = Math.max(f, (1 - clamp(t)) * Math.exp(-(((Math.abs(du) - sp * 0.8) / (R * 0.45)) ** 2)) * 0.8, (1 - clamp(t * 1.7)) * smooth(R, 0, Math.abs(du)) * 0.65); }
      data[j * w + i] = Math.max(data[j * w + i], f * 255);
    }
  }
  const t = new THREE.DataTexture(data, w, h, THREE.RedFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}

function waterGeometry(heightAt) {
  const zs = []; for (let z = -3400; z <= 3400; z += Math.abs(z) < 900 ? 4 : Math.abs(z) < 1400 ? 12 : 40) zs.push(z);
  const N = 40, pos = [], ex = [], idx = [];
  for (let j = 0; j < zs.length; j++) {
    const z = zs[j], c = cx(z), K = Math.sqrt(1 + dcx(z) ** 2), hw = halfWidth(z) + 2.5;
    for (let i = 0; i <= N; i++) { const s = (i / N) * 2 - 1, x = c + s * hw * K; pos.push(x, 0, z); ex.push(s * hw, clamp(-heightAt(x, z), -0.5, 4), -bankDist(x, z)); }
    if (j) for (let i = 0; i < N; i++) { const a = (j - 1) * (N + 1) + i, b = j * (N + 1) + i; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aEx', new THREE.Float32BufferAttribute(ex, 3)); g.setIndex(idx); g.computeBoundingSphere(); return g;
}

const VS = /* glsl */`
attribute vec3 aEx; uniform mat4 uTexM; varying vec3 vW; varying vec3 vEx; varying vec4 vR; varying vec2 vT;
void main(){ vW=position; vEx=aEx; vR=uTexM*vec4(position,1.);
 float z=position.z; float s=${(48 * 0.0086).toFixed(5)}*cos(z*.0086+.35)+${(15 * 0.0213).toFixed(5)}*cos(z*.0213+1.9); vT=normalize(vec2(s,1.));
 gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`;

const FS = /* glsl */`
uniform vec3 uSunDir; uniform float uTime, uHasRefl; uniform sampler2D tNoise, tRefl, tFoam;
varying vec3 vW; varying vec3 vEx; varying vec4 vR; varying vec2 vT;
${ATMOS}
// slope of a noise height field, sampled from the tiling texture
vec2 grad(vec2 p,float e){ return vec2(texture2D(tNoise,p+vec2(e,0.)).r-texture2D(tNoise,p-vec2(e,0.)).r, texture2D(tNoise,p+vec2(0.,e)).r-texture2D(tNoise,p-vec2(0.,e)).r); }
void main(){
 vec2 rs=vec2(vEx.x,vW.z); float depth=vEx.y, inB=vEx.z; // metres across, metres along, water depth, metres inside the bank
 if(depth<-.3) discard;
 vec3 V=cameraPosition-vW; float dist=length(V); V/=dist;
 float spd=.65+.55*smoothstep(0.,14.,inB);
 float foamB=texture2D(tFoam,vec2(vEx.x/${(2 * FUM).toFixed(1)}+.5,(vW.z-(${FZ0.toFixed(1)}))/${FLEN.toFixed(1)})).r;
 float rough=foamB+smoothstep(.9,.15,depth)*.35;
 float fade=1./(1.+dist*.006);
 vec2 g=grad(vec2(rs.x*.055,(rs.y-uTime*1.5*spd)*.026),.008)*.55;
 g+=grad(vec2(rs.x*.17+.37+uTime*.011,(rs.y-uTime*2.3*spd)*.11),.008)*.34*(.4+fade);
 g+=grad(vec2(rs.x*.63-uTime*.02,(rs.y-uTime*2.9*spd)*.44),.012)*(.16+rough*.5)*fade*smoothstep(160.,20.,dist);
 g+=grad(vec2(rs.x*.012,(rs.y-uTime*.6)*.008),.01)*.35; // long swells
 g*=(.55+rough*.9)*(.25+.75*smoothstep(0.,4.,inB));
 vec2 T=vT, B=vec2(T.y,-T.x); vec2 gw=B*g.x+T*g.y;
 vec3 N=normalize(vec3(-gw.x,1.,-gw.y));
 vec3 R=reflect(-V,N); R.y=abs(R.y)+.015; R=normalize(R);
 float ndv=clamp(dot(N,V),0.,1.); float F=.035+.965*pow(1.-ndv,4.2);
 vec3 refl=skyGrad(R);
 if(uHasRefl>.5){ vec2 uv=vR.xy/vR.w+N.xz*vec2(.05,.11)/(1.+dist*.012); vec4 t=texture2D(tRefl,clamp(uv,.002,.998)); refl=t.rgb; }
 refl*=vec3(.92,.96,1.02);
 // body colour: teal shallows to near black over the deep run
 vec3 body=mix(vec3(.035,.17,.145),vec3(.006,.030,.042),smoothstep(.25,1.9,depth)); body=mix(body,vec3(.002,.008,.016),smoothstep(1.8,3.4,depth));
 // looking down, the surface opens up so the bed shows; at a grazing angle it keeps its mirror
 float steep=smoothstep(.32,.90,V.y);
 body=mix(body,mix(vec3(.010,.190,.130),vec3(.001,.055,.062),smoothstep(.4,3.,depth)),steep);
 body+=vec3(.05,.11,.05)*max(dot(N.xz,-uSunDir.xz),0.)*.4;
 float a=mix(.28,.83,smoothstep(.1,1.7,depth));
 a*=1.-steep*.62;
 vec3 col=body*a*(1.-F)+refl*F; float al=1.-(1.-a)*(1.-F);
 // soft sky colour caught on the faces of the ripples
 float sheen=smoothstep(.02,.30,g.x*.55-g.y);
 col+=mix(vec3(.030,.070,.150),vec3(.130,.070,.150),smoothstep(.45,.75,texture2D(tNoise,vec2(rs.x*.03,(rs.y-uTime*.8)*.011)).g))*sheen*steep;
 // sun glitter: a broad golden path broken into hot sparkles
 vec3 H=reflect(-V,N); float sd=max(dot(H,uSunDir),0.);
 float spark=texture2D(tNoise,vec2(rs.x*.23+uTime*.03,(rs.y-uTime*1.7)*.21)).a*texture2D(tNoise,vec2(rs.x*.41-uTime*.025,(rs.y-uTime*2.2)*.33)).g;
 col+=vec3(1.5,.72,.24)*pow(sd,60.)*.5 + vec3(6.,3.4,1.3)*pow(sd,420.)+vec3(14.,7.5,2.6)*pow(sd,110.)*smoothstep(.42,.62,spark);
 // foam at banks, boulders and riffles
 // lacy streaks drawn out along the flow
 float wob=texture2D(tNoise,vec2(rs.x*.09,(rs.y-uTime*1.2*spd)*.05)).g-.5;
 float n1=texture2D(tNoise,vec2(rs.x*.34+wob*.7,(rs.y-uTime*1.8*spd)*.062)).r, n2=texture2D(tNoise,vec2(rs.x*.83-wob,(rs.y-uTime*2.4*spd)*.19)).a;
 float lace=1.-smoothstep(.02,.22,abs(n1-n2)); float fn=n1*.5+n2*.5;
 float edge=smoothstep(1.5,.0,inB+(fn-.5)*4.)*smoothstep(.5,.02,depth);
 float foam=clamp(smoothstep(.05,.75,foamB*(.35+lace*.9+smoothstep(.5,.75,fn)*.6))+edge*smoothstep(.34,.62,fn+lace*.12)*.85,0.,1.);
 vec3 fc=vec3(.52,.50,.60)+vec3(.9,.45,.2)*pow(max(dot(-V,uSunDir),0.),4.)+vec3(.35,.2,.1)*fn;
 col=mix(col,fc*(.82+.3*n2),foam*.85); al=mix(al,1.,foam*.85);
 float close=1.-smoothstep(35.,110.,dist);
 // thin flow lines drawn out along the current
 float line=(1.-smoothstep(.0,.035,abs(n1-n2)))*smoothstep(.42,.70,texture2D(tNoise,vec2(rs.x*.052+wob*.1,(rs.y-uTime*1.3)*.012)).a);
 col+=vec3(.060,.135,.165)*line*steep*close;
 // fallen cottonwood leaves riding the current, gathered into loose rafts
 if(dist<90.){
  vec2 lq=vec2(rs.x+wob*1.6,rs.y-uTime*1.25)/1.15; vec2 id=floor(lq), f=fract(lq)-.5;
  float h1=fract(sin(dot(id,vec2(41.3,289.1)))*43758.5453), h2=fract(h1*91.7), h3=fract(h1*677.3);
  if(h1<smoothstep(.42,.75,texture2D(tNoise,id*vec2(.023,.0071)).r)*.42){
   f-=vec2(h2-.5,h3-.5)*.55; float an=h2*6.283+sin(uTime*.6+h3*9.)*.7; f=mat2(cos(an),sin(an),-sin(an),cos(an))*f;
   float len=.085+.06*h3; float r=length(f*vec2(1.,1.75))+abs(f.y)*.25; float aa=fwidth(lq.x)*1.2+.004;
   float leaf=(1.-smoothstep(len-aa,len+aa,r))*close;
   vec3 lc=mix(vec3(.62,.34,.015),vec3(.20,.21,.025),step(.72,h2)); lc=mix(lc,vec3(.95,.60,.05),step(.86,h3));
   lc*=(.55+.6*smoothstep(-.06,.06,f.y))*(1.-.5*smoothstep(.012,.0,abs(f.y))); 
   col=mix(col,lc*.62,leaf); al=mix(al,1.,leaf);
  }
 }
 float soft=smoothstep(-.02,.09,depth); col*=soft; al*=soft;
 col=haze(col,vW-cameraPosition);
 gl_FragColor=vec4(col,al);
}`;

export function createWater(U, q, heightAt, rocks) {
  const geo = waterGeometry(heightAt), foam = foamTexture(rocks), texM = new THREE.Matrix4();
  const uniforms = { uSunDir: U.uSunDir, uTime: U.uTime, tNoise: U.tNoise, tFoam: { value: foam }, tRefl: { value: null }, uTexM: { value: texM }, uHasRefl: { value: 0 } };
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
  const mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = 1; mesh.matrixAutoUpdate = false;

  let rt = null; const size = new THREE.Vector2(), mirror = new THREE.PerspectiveCamera();
  const camPos = new THREE.Vector3(), rot = new THREE.Matrix4(), look = new THREE.Vector3(), up = new THREE.Vector3(), plane = new THREE.Plane(), clip = new THREE.Vector4(), qv = new THREE.Vector4(), nrm = new THREE.Vector3(0, 1, 0), origin = new THREE.Vector3();
  /** hide: objects left out of the mirror pass. before/after let the caller switch detail levels. */
  function prerender(renderer, scene, camera, hide, before, after) {
    if (!q.reflect) return;
    camera.updateMatrixWorld(); camPos.setFromMatrixPosition(camera.matrixWorld);
    if (camPos.y <= 0.02) return;
    renderer.getDrawingBufferSize(size); const w = Math.max(8, Math.round(size.x * q.reflect)), h = Math.max(8, Math.round(size.y * q.reflect));
    if (!rt) { rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: true }); uniforms.tRefl.value = rt.texture; }
    else if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
    rot.extractRotation(camera.matrixWorld);
    look.set(0, 0, -1).applyMatrix4(rot).add(camPos); look.y = -look.y;
    up.set(0, 1, 0).applyMatrix4(rot); up.y = -up.y;
    mirror.position.set(camPos.x, -camPos.y, camPos.z); mirror.up.copy(up); mirror.lookAt(look); mirror.far = camera.far; mirror.near = camera.near; mirror.updateMatrixWorld();
    mirror.projectionMatrix.copy(camera.projectionMatrix);
    texM.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse);
    // oblique near plane at the water so nothing below it leaks into the reflection
    plane.setFromNormalAndCoplanarPoint(nrm, origin).applyMatrix4(mirror.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const p = mirror.projectionMatrix.elements;
    qv.x = (Math.sign(clip.x) + p[8]) / p[0]; qv.y = (Math.sign(clip.y) + p[9]) / p[5]; qv.z = -1; qv.w = (1 + p[10]) / p[14];
    clip.multiplyScalar(2 / clip.dot(qv)); p[2] = clip.x; p[6] = clip.y; p[10] = clip.z + 1 - 0.003; p[14] = clip.w;

    const oldRT = renderer.getRenderTarget(), oldAuto = renderer.autoClear, oldShadow = renderer.shadowMap.autoUpdate, oldXr = renderer.xr.enabled;
    mesh.visible = false; for (const o of hide) o.visible = false; before?.();
    renderer.xr.enabled = false; renderer.shadowMap.autoUpdate = false; renderer.autoClear = true;
    renderer.setRenderTarget(rt); renderer.render(scene, mirror);
    renderer.setRenderTarget(oldRT); renderer.autoClear = oldAuto; renderer.shadowMap.autoUpdate = oldShadow; renderer.xr.enabled = oldXr;
    mesh.visible = true; for (const o of hide) o.visible = true; after?.();
    uniforms.uHasRefl.value = 1;
  }
  return { mesh, prerender, dispose() { geo.dispose(); mat.dispose(); foam.dispose(); rt?.dispose(); } };
}
