// HDR render pipeline: scene -> prey mask + reprojected trails -> shadowed volumetrics -> bloom -> DoF -> species vision composite.
import * as THREE from 'three';
import { GLSL_NOISE } from '../lib/noise.js';

export const LAYER_PREY = 1, LAYER_MARK = 2; // bodies; and mask-only marks (distance motes, scent trails)
const VS = /* glsl */`out vec2 vUv; void main(){ vUv = position.xy*.5+.5; gl_Position = vec4(position.xy,0.,1.); }`;
const MODE = { eagle: 0, hawk: 1, owl: 2, natural: 3 };

function fsMat(fs, uniforms, defines = {}) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: fs, uniforms, defines,
    depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false,
  });
}
const COMMON = /* glsl */`
precision highp float; precision highp int; precision highp sampler2DShadow;
in vec2 vUv; out vec4 o;
uniform sampler2D tDepth; uniform mat4 uInvVP; uniform vec3 uCam; uniform vec2 uNF;
float linZ(float d){ float z=d*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x)); }
vec3 wpos(vec2 uv,float d){ vec4 p=uInvVP*vec4(uv*2.-1.,d*2.-1.,1.); return p.xyz/p.w; }
`;

export class Pipeline {
  constructor(renderer, q) {
    this.r = renderer; this.q = q; this.strength = 1; // 0 natural picture, 1 full raptor vision
    this.quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)));
    this.quad.frustumCulled = false;
    this.qs = new THREE.Scene(); this.qs.add(this.quad);
    this.qc = new THREE.Camera();
    this.prevVP = new THREE.Matrix4(); this.vp = new THREE.Matrix4(); this.invVP = new THREE.Matrix4();
    this.noPrev = true; this.w = this.h = 0; this.flip = 0;
    this.common = { tDepth: { value: null }, uInvVP: { value: this.invVP }, uCam: { value: new THREE.Vector3() }, uNF: { value: new THREE.Vector2() } };
    this._mats();
  }
  _rt(w, h, o = {}) {
    return new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false, ...o });
  }
  setSize(w, h) {
    w = Math.max(16, Math.round(w)); h = Math.max(16, Math.round(h));
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h; this.noPrev = true;
    this.disposeTargets();
    const dt = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.sceneRT = this._rt(w, h, { depthBuffer: true, depthTexture: dt, samples: this.q.msaa });
    this.maskRT = this._rt(w / 2, h / 2, { depthBuffer: true });
    this.preyRT = this._rt(w, h, { depthBuffer: true, samples: this.q.msaa });
    this.trailRT = [this._rt(w / 2, h / 2), this._rt(w / 2, h / 2)];
    this.volRT = [this._rt(w * this.q.volScale, h * this.q.volScale), this._rt(w * this.q.volScale, h * this.q.volScale)];
    this.dofRT = this._rt(w / 2, h / 2);
    this.mips = []; this.halo = [];
    for (let i = 0; i < this.q.bloom; i++) this.mips.push(this._rt(w >> (i + 1), h >> (i + 1)));
    for (let i = 0; i < 4; i++) this.halo.push(this._rt(w >> (i + 2), h >> (i + 2)));
    this.haloUp = this._rt(w >> 1, h >> 1);
  }
  disposeTargets() {
    if (!this.sceneRT) return;
    this.sceneRT.depthTexture.dispose();
    [this.sceneRT, this.preyRT, this.maskRT, ...this.trailRT, ...this.volRT, this.dofRT, ...this.mips, ...this.halo, this.haloUp].forEach((t) => t.dispose());
    this.sceneRT = null;
  }
  _mats() {
    const C = this.common, q = this.q;
    this.maskMat = new THREE.ShaderMaterial({
      uniforms: { tDepth: C.tDepth, uNF: C.uNF, uRes: { value: new THREE.Vector2() }, uMaxOcc: { value: 1 }, uGlow: { value: 1 }, uId: { value: 0 } },
      vertexShader: /* glsl */`#include <common>
#include <skinning_pars_vertex>
varying vec3 vN; varying vec3 vV;
void main(){
#include <beginnormal_vertex>
#include <skinbase_vertex>
#include <skinnormal_vertex>
#include <begin_vertex>
#include <skinning_vertex>
#include <project_vertex>
 vN=normalize(normalMatrix*objectNormal); vV=-mvPosition.xyz; }`,
      fragmentShader: /* glsl */`uniform sampler2D tDepth; uniform vec2 uNF,uRes; uniform float uMaxOcc,uGlow,uId; varying vec3 vN; varying vec3 vV;
float linZ(float d){ float z=d*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x)); }
void main(){ float sd=linZ(texture2D(tDepth,gl_FragCoord.xy/uRes).r); float z=vV.z; float occ=z-sd;
 float vis=1.-smoothstep(uMaxOcc*.35,uMaxOcc,occ); float rim=pow(1.-abs(dot(normalize(vN),normalize(vV))),1.6);
 gl_FragColor=vec4(uGlow*vis, rim*vis*min(uGlow*3.,1.), uId*vis, vis); }`,
    });
    this.maskMat.onBeforeRender = (_r, _s, _c, _g, object) => {
      let n = object; while (n && n.userData.glow === undefined) n = n.parent;
      this.maskMat.uniforms.uGlow.value = n ? n.userData.glow : 0; this.maskMat.uniforms.uId.value = n ? n.userData.mark || 0 : 0;
      this.maskMat.uniformsNeedUpdate = true;
    };
    this.trailMat = fsMat(COMMON + /* glsl */`uniform sampler2D tMask,tPrev; uniform mat4 uPrevVP; uniform float uDecay,uNearZ; uniform vec2 uPx;
void main(){ vec4 m=texture(tMask,vUv); float d=texture(tDepth,vUv).r; vec4 pp=uPrevVP*vec4(wpos(vUv,d),1.); vec2 pu=pp.xy/pp.w*.5+.5;
 float t=0.; if(pu.x>0.&&pu.y>0.&&pu.x<1.&&pu.y<1.&&uDecay>0.&&linZ(d)>uNearZ){ t=texture(tPrev,pu).a*.6+.1*(texture(tPrev,pu+vec2(uPx.x,0)).a+texture(tPrev,pu-vec2(uPx.x,0)).a+texture(tPrev,pu+vec2(0,uPx.y)).a+texture(tPrev,pu-vec2(0,uPx.y)).a); }
 o=vec4(m.rgb,max(max(m.r,m.b),t*uDecay)); }`,
    { ...C, tMask: { value: null }, tPrev: { value: null }, uPrevVP: { value: this.prevVP }, uDecay: { value: 0 }, uNearZ: { value: 0 }, uPx: { value: new THREE.Vector2() } });

    this.volMat = fsMat(COMMON + GLSL_NOISE + /* glsl */`
uniform sampler2DShadow tShadow; uniform bool uHasShadow; uniform mat4 uShadowM; uniform vec3 uSunDir,uSunCol,uAmb; uniform vec4 uFog; uniform float uTime,uFrame,uShaft;
float dens(vec3 p){ float h=max(p.y-uFog.y,0.); float b=uFog.x*exp(-h/uFog.z); float n=n3(p*vec3(.035,.09,.035)+vec3(uTime*.05,0.,uTime*.03)); return b*mix(1.,n*2.,uFog.w); }
float lit(vec3 p){ if(!uHasShadow) return 1.; vec4 s=uShadowM*vec4(p,1.); vec3 c=s.xyz/s.w; if(c.x<0.||c.y<0.||c.x>1.||c.y>1.||c.z>1.||c.z<0.) return 1.; return texture(tShadow,vec3(c.xy,c.z-.0015)); }
void main(){ float d=texture(tDepth,vUv).r; vec3 wp=wpos(vUv,d); vec3 rd=wp-uCam; float dist=length(rd); rd/=dist; if(d>=1.) dist=4000.;
 float far=min(dist,190.); float j=fract(52.9829189*fract(dot(gl_FragCoord.xy+uFrame*5.588238,vec2(.06711056,.00583715))));
 float c=dot(rd,uSunDir); float g=.72; float ph=(1.-g*g)/pow(1.+g*g-2.*g*c,1.5)*.25+.18; 
 vec3 L=vec3(0.); float T=1.; float prev=0.;
 for(int i=0;i<VOL_STEPS;i++){ float f=(float(i)+j)/float(VOL_STEPS); float t=far*f*f; float dt=t-prev; prev=t; vec3 p=uCam+rd*t; float s=dens(p); float a=exp(-s*dt);
  vec3 S=uSunCol*ph*lit(p)*uShaft+uAmb; L+=T*S*(1.-a); T*=a; }
 if(dist>far){ // analytic height fog for the rest
  vec3 p=uCam+rd*far; float len=min(dist,2600.)-far; float k=rd.y/uFog.z; float e=abs(k)<1e-4?len:(1.-exp(-k*len))/k; float od=uFog.x*exp(-max(p.y-uFog.y,0.)/uFog.z)*max(e,0.); if(rd.y<0.&&p.y+rd.y*len<uFog.y) od=min(od,uFog.x*len);
  float a=exp(-od); L+=T*(uSunCol*ph*.55*uShaft+uAmb)*(1.-a); T*=a; }
 o=vec4(L,T); }`,
    { ...C, tShadow: { value: null }, uHasShadow: { value: false }, uShadowM: { value: new THREE.Matrix4() }, uSunDir: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() }, uFog: { value: new THREE.Vector4() }, uTime: { value: 0 }, uFrame: { value: 0 }, uShaft: { value: 1 } }, { VOL_STEPS: q.vol });
    this.volBlur = fsMat(COMMON + /* glsl */`uniform sampler2D tSrc; uniform vec2 uPx;
void main(){ float z=linZ(texture(tDepth,vUv).r); vec4 s=vec4(0.); float w=0.; for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){ vec2 u=vUv+vec2(x,y)*uPx; float zz=linZ(texture(tDepth,u).r); float k=exp(-float(x*x+y*y)*.22)/(1.+abs(zz-z)*6./(z*.1+1.)); s+=texture(tSrc,u)*k; w+=k; } o=s/w; }`,
    { ...C, tSrc: { value: null }, uPx: { value: new THREE.Vector2() } });

    this.downMat = fsMat(/* glsl */`precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tSrc; uniform vec2 uPx; uniform float uFirst;
vec4 s(vec2 d){ vec4 c=texture(tSrc,vUv+d*uPx); return min(c,vec4(60.)); }
float k(vec4 c){ return 1./(1.+max(c.r,max(c.g,c.b))*uFirst); }
void main(){ vec4 a=s(vec2(0)),b=s(vec2(-1,-1)),c=s(vec2(1,-1)),d=s(vec2(-1,1)),e=s(vec2(1,1)); float wa=4.*k(a),wb=k(b),wc=k(c),wd=k(d),we=k(e);
 o=(a*wa+b*wb+c*wc+d*wd+e*we)/(wa+wb+wc+wd+we); if(any(isnan(o))||any(isinf(o))) o=vec4(0.); }`,
    { tSrc: { value: null }, uPx: { value: new THREE.Vector2() }, uFirst: { value: 0 } });
    this.upMat = fsMat(/* glsl */`precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tSrc; uniform vec2 uPx; uniform float uW;
void main(){ vec4 s=vec4(0.); s+=texture(tSrc,vUv+vec2(-1,-1)*uPx)+texture(tSrc,vUv+vec2(1,-1)*uPx)+texture(tSrc,vUv+vec2(-1,1)*uPx)+texture(tSrc,vUv+vec2(1,1)*uPx);
 s+=2.*(texture(tSrc,vUv+vec2(-1,0)*uPx)+texture(tSrc,vUv+vec2(1,0)*uPx)+texture(tSrc,vUv+vec2(0,1)*uPx)+texture(tSrc,vUv+vec2(0,-1)*uPx)); s+=4.*texture(tSrc,vUv); o=s/16.*uW; }`,
    { tSrc: { value: null }, uPx: { value: new THREE.Vector2() }, uW: { value: 1 } });
    this.upMat.blending = THREE.CustomBlending; this.upMat.blendSrc = THREE.OneFactor; this.upMat.blendDst = THREE.OneFactor; this.upMat.blendSrcAlpha = THREE.OneFactor; this.upMat.blendDstAlpha = THREE.OneFactor;

    this.dofMat = fsMat(COMMON + /* glsl */`uniform sampler2D tScene,tMask; uniform vec2 uPx; uniform vec3 uFocus; uniform float uDofD; uniform vec2 uSpeedC; uniform float uSpeed;
float coc(vec2 u){ float z=linZ(texture(tDepth,u).r); float m=texture(tMask,u).g>0.||texture(tMask,u).r>0.?1.:0.; float c=clamp((abs(z-uFocus.x)-uFocus.y)/((uDofD>0.?uDofD:z*.55)+uFocus.y),0.,1.); return c*(1.-m*step(.5,uFocus.z)); }
void main(){ float r=uFocus.z>0.?1.:0.; float c0=coc(vUv); float z0=linZ(texture(tDepth,vUv).r); vec3 s=texture(tScene,vUv).rgb; s=min(s,vec3(30.)); float w=1.; float cm=c0; float ph=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00583))))*6.283;
 for(int i=1;i<DOF_N;i++){ float f=sqrt(float(i)/float(DOF_N)); float a=float(i)*2.39996+ph*.35; vec2 u=vUv+vec2(cos(a),sin(a))*f*uFocus.z*uPx; float c=coc(u); float z=linZ(texture(tDepth,u).r); float k=z<z0-.2?c:min(c,c0+.02); k=smoothstep(f-.25,f+.05,k); vec3 t=min(texture(tScene,u).rgb,vec3(30.)); k*=1.+dot(t,vec3(.2))*.25; s+=t*k; w+=k; cm=max(cm,k>0.05?c*min(k,1.):0.); }
 s/=w;
 if(uSpeed>0.){ vec2 dir=(vUv-uSpeedC); float l=length(dir); vec3 b=vec3(0.); float n=0.; float jj=ph/6.283; for(int i=0;i<10;i++){ float t=(float(i)+jj)/10.; vec2 u=vUv-dir*t*uSpeed*.22*smoothstep(.05,.7,l); b+=min(texture(tScene,u).rgb,vec3(30.)); n+=1.; } float k=smoothstep(.12,.5,l)*min(uSpeed*1.4,1.); s=mix(s,b/n,k); cm=max(cm,k); }
 o=vec4(s,cm); }`,
    { ...C, tScene: { value: null }, tMask: { value: null }, uPx: { value: new THREE.Vector2() }, uFocus: { value: new THREE.Vector3(10, 5, 0) }, uDofD: { value: 0 }, uSpeed: { value: 0 }, uSpeedC: { value: new THREE.Vector2(0.5, 0.5) } }, { DOF_N: q.dof });

    this.fu = { ...C, tScene: { value: null }, tVol: { value: null }, tBloom: { value: null }, tDof: { value: null }, tMask: { value: null }, tHalo: { value: null }, tPrey: { value: null }, uClear: { value: 0 },
      uTime: { value: 0 }, uPx: { value: new THREE.Vector2() }, uAmt: { value: 0 }, uFocusAmt: { value: 0 }, uWater: { value: -999 }, uSunDir: { value: new THREE.Vector3() },
      uExposure: { value: 1 }, uBloom: { value: 0.1 }, uSat: { value: 1 }, uLift: { value: new THREE.Color(0, 0, 0) }, uGain: { value: new THREE.Color(1, 1, 1) },
      uAim: { value: new THREE.Vector2(0.5, 0.5) }, uCA: { value: 0 }, uVis: { value: 1 }, uFade: { value: 0 }, uHurt: { value: 0 }, uAspect: { value: 1 }, uSlow: { value: 0 }, uFlash: { value: 0 },
      uSrc: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, uPulse: { value: new THREE.Vector4() }, uPulseI: { value: 0 } };
    this.finals = {};
  }
  _final(mode) {
    if (this.finals[mode]) return this.finals[mode];
    return (this.finals[mode] = fsMat(COMMON + GLSL_NOISE + FINAL, this.fu, { MODE: MODE[mode] }));
  }
  /** starts compiling the post chain without waiting for it */
  precompile(modes) {
    const start = (list, target) => { const g = new THREE.Scene(); for (const m of list) g.add(new THREE.Mesh(this.quad.geometry, m)); this.r.setRenderTarget(target); return this.r.compileAsync(g, this.qc); };
    const a = start([this.trailMat, this.volMat, this.volBlur, this.downMat, this.upMat, this.dofMat], this.sceneRT), b = start(modes.map((x) => this._final(x)), null); return Promise.all([a, b]);
  }
  _pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.qs, this.qc); }

  /**
   * opts: { env, camera, vision:{mode, amount, focus, dofPx, dofDist, dofRange, speed, aim, slow, trail, sources, pulse, pulseI}, prey (bool), dt, time, rect:{x,y,w,h}, scissor }
   */
  render(o) {
    const { r, common: C, fu } = this; const { env, camera, vision: v } = o; const L = env.look;
    camera.updateMatrixWorld(); camera.updateProjectionMatrix();
    const oldAuto = r.autoClear;
    r.setScissorTest(false);
    env.prerender?.(r, camera);
    // scene
    r.autoClear = true; r.setRenderTarget(this.sceneRT); r.setClearColor(0x000000, 1);
    camera.layers.set(0); r.render(env.scene, camera);
    this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); this.invVP.copy(this.vp).invert();
    C.tDepth.value = this.sceneRT.depthTexture; C.uCam.value.setFromMatrixPosition(camera.matrixWorld); C.uNF.value.set(camera.near, camera.far);
    // prey mask
    const px = this.trailMat.uniforms.uPx.value.set(2 / this.w, 2 / this.h);
    this.maskMat.uniforms.uRes.value.set(this.maskRT.width, this.maskRT.height);
    this.maskMat.uniforms.uMaxOcc.value = v.maxOcc ?? ({ eagle: 7, hawk: 5, owl: 1e5 }[env.id] || 5);
    r.shadowMap.autoUpdate = false; r.setClearColor(0x000000, 0); r.setRenderTarget(this.maskRT); r.clear();
    if (o.prey !== false) {
      camera.layers.set(LAYER_PREY); camera.layers.enable(LAYER_MARK); const bg = env.scene.background; env.scene.background = null; env.scene.overrideMaterial = this.maskMat;
      r.autoClear = false; r.render(env.scene, camera); env.scene.overrideMaterial = null;
      if (v.clear) { // the animal itself, properly lit, for sight that cuts through water and grass
        camera.layers.set(LAYER_PREY); r.setRenderTarget(this.preyRT); r.setClearColor(0x000000, 0); r.clear(); r.render(env.scene, camera);
      }
      env.scene.background = bg; camera.layers.set(0);
    }
    r.shadowMap.autoUpdate = true;
    // trails, reprojected so they stay on the world while the camera moves
    const cur = this.trailRT[this.flip], prev = this.trailRT[1 - this.flip]; this.flip = 1 - this.flip;
    const tu = this.trailMat.uniforms; tu.tMask.value = this.maskRT.texture; tu.uNearZ.value = v.nearZ || 0; tu.tPrev.value = prev.texture; tu.uDecay.value = this.noPrev || !v.trail ? 0 : Math.pow(0.12, o.dt / v.trail);
    r.autoClear = false; this._pass(this.trailMat, cur); this.prevVP.copy(this.vp); this.noPrev = false;
    // halo: blurred trail/mask field
    this._down(cur.texture, this.halo, this.w / 2, this.h / 2, 0);
    for (let i = 2; i >= 0; i--) this._up(this.halo[i + 1], this.halo[i], 0.85);
    // volumetrics
    const vu = this.volMat.uniforms, sun = env.light, sm = sun?.shadow?.map;
    vu.uHasShadow.value = !!sm?.depthTexture?.compareFunction; vu.tShadow.value = sm?.depthTexture || null; if (sm) vu.uShadowM.value.copy(sun.shadow.matrix);
    vu.uSunDir.value.copy(env.sunDir); vu.uSunCol.value.copy(L.sunColor).multiplyScalar(L.shaft ?? 1); vu.uAmb.value.copy(L.fogColor); vu.uFog.value.set(L.fogDensity, L.fogBase ?? 0, L.fogHeight, L.fogNoise ?? 0.6);
    vu.uTime.value = o.time; vu.uFrame.value = 0; vu.uShaft.value = 1;
    if (!vu.uHasShadow.value) { vu.tShadow.value = this._dummyShadow(); }
    this._pass(this.volMat, this.volRT[0]);
    this.volBlur.uniforms.tSrc.value = this.volRT[0].texture; this.volBlur.uniforms.uPx.value.set(1 / this.volRT[0].width, 1 / this.volRT[0].height); this._pass(this.volBlur, this.volRT[1]);
    // bloom
    this._down(this.sceneRT.texture, this.mips, this.w, this.h, 1);
    for (let i = this.mips.length - 2; i >= 0; i--) this._up(this.mips[i + 1], this.mips[i], 0.9);
    // depth of field and speed blur
    const useDof = (v.dofPx || 0) > 0.3 || (v.speed || 0) > 0.01;
    if (useDof) {
      const d = this.dofMat.uniforms; d.tScene.value = this.sceneRT.texture; d.tMask.value = this.maskRT.texture; d.uPx.value.set(1 / this.w, 1 / this.h);
      d.uFocus.value.set(v.dofDist || 10, v.dofRange || 4, (v.dofPx || 0) * (this.h / 1080)); d.uDofD.value = v.dofFall || 0; d.uSpeed.value = v.speed || 0; if (v.aim) d.uSpeedC.value.copy(v.aim); else d.uSpeedC.value.set(0.5, 0.5);
      this._pass(this.dofMat, this.dofRT);
    } else { r.setRenderTarget(this.dofRT); r.setClearColor(0, 0); r.clear(); }
    // final
    fu.tScene.value = this.sceneRT.texture; fu.tVol.value = this.volRT[1].texture; fu.tBloom.value = this.mips[0].texture; fu.tDof.value = this.dofRT.texture; fu.tMask.value = cur.texture; fu.tHalo.value = this.halo[0].texture; fu.tPrey.value = this.preyRT.texture; fu.uClear.value = o.prey !== false ? v.clear || 0 : 0;
    fu.uTime.value = o.time; fu.uPx.value.set(1 / this.w, 1 / this.h); fu.uAmt.value = v.amount || 0; fu.uFocusAmt.value = v.focus || 0; fu.uWater.value = env.waterLevel ?? -999; fu.uSunDir.value.copy(env.sunDir);
    fu.uExposure.value = (L.exposure ?? 1) * (v.exposure ?? 1); fu.uBloom.value = L.bloom ?? 0.08; fu.uSat.value = L.saturation ?? 1; if (L.lift) fu.uLift.value.copy(L.lift); else fu.uLift.value.setRGB(0, 0, 0); if (L.gain) fu.uGain.value.copy(L.gain); else fu.uGain.value.setRGB(1, 1, 1);
    if (v.aim) fu.uAim.value.copy(v.aim); else fu.uAim.value.set(0.5, 0.5);
    fu.uVis.value = this.strength; fu.uCA.value = (v.ca || 0) * (0.25 + 0.75 * this.strength); fu.uFade.value = v.fade || 0; fu.uHurt.value = v.hurt || 0; fu.uAspect.value = this.w / this.h; fu.uSlow.value = v.slow || 0; fu.uFlash.value = v.flash || 0;
    for (let i = 0; i < 8; i++) { const s = v.sources?.[i]; if (s) fu.uSrc.value[i].copy(s); else fu.uSrc.value[i].set(0, 0, 0, 0); }
    if (v.pulse) fu.uPulse.value.copy(v.pulse); fu.uPulseI.value = v.pulseI || 0;
    r.setRenderTarget(null);
    const R = o.rect; if (R) { r.setViewport(R.x, R.y, R.w, R.h); const s = o.scissor || R; r.setScissor(s.x, s.y, s.w, s.h); r.setScissorTest(true); }
    this.quad.material = this._final(v.mode || env.id); r.render(this.qs, this.qc);
    r.setScissorTest(false); r.autoClear = oldAuto;
  }
  _dummyShadow() {
    if (!this._ds) { const t = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType); t.compareFunction = THREE.LessEqualCompare; t.needsUpdate = true; this._ds = t; }
    return this._ds;
  }
  _down(src, rts, w, h, first) {
    const u = this.downMat.uniforms; let t = src;
    rts.forEach((rt, i) => { u.tSrc.value = t; u.uPx.value.set(1 / w, 1 / h); u.uFirst.value = i === 0 ? first : 0; this._pass(this.downMat, rt); t = rt.texture; w = rt.width; h = rt.height; });
  }
  _up(src, dst, w) { const u = this.upMat.uniforms; u.tSrc.value = src.texture; u.uPx.value.set(1 / src.width, 1 / src.height); u.uW.value = w; this._pass(this.upMat, dst); }
}

const FINAL = /* glsl */`
uniform sampler2D tScene,tVol,tBloom,tDof,tMask,tHalo,tPrey; uniform float uClear,uTime,uAmt,uVis,uFocusAmt,uWater,uExposure,uBloom,uSat,uCA,uFade,uHurt,uAspect,uSlow,uFlash,uPulseI;
uniform vec2 uPx,uAim; uniform vec3 uSunDir,uLift,uGain; uniform vec4 uSrc[8]; uniform vec4 uPulse;
vec3 spec(float t){ return .5+.5*cos(6.28318*(t+vec3(0.,.33,.67))); }
float lum(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
vec3 aces(vec3 x){ // Hill fit
 const mat3 A=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777); const mat3 B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
 x=A*x; x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081); return clamp(B*x,0.,1.); }
vec3 toS(vec3 c){ return mix(c*12.92,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c)); }
vec3 scene(vec2 u,out float coc){ vec4 d=texture(tDof,u); vec3 c=texture(tScene,u).rgb; coc=smoothstep(.02,.3,d.a); return mix(c,d.rgb,coc); }
void main(){
 vec2 uv=vUv; vec2 a=(uv-uAim)*vec2(uAspect,1.); float r=length(a);
#if MODE==0
 // eagle: second fovea, a gentle lens around the aim point
 float lens=uFocusAmt*.16*exp(-r*r*14.); uv-=(uv-uAim)*lens;
#endif
#if MODE==2
 float shake=0.; vec4 hs=texture(tHalo,uv); uv+=vec2(sin(uv.y*240.+uTime*46.),cos(uv.x*220.-uTime*41.))*hs.a*uAmt*.0016;
#endif
 float coc; vec3 c=scene(uv,coc);
 float ca=uCA*smoothstep(.15,.9,length(vUv-.5)*1.5); if(ca>0.){ float k; vec2 dd=(vUv-.5)*ca*.02; c.r=scene(uv+dd,k).r; c.b=scene(uv-dd,k).b; }
 float d=texture(tDepth,uv).r; vec3 wp=wpos(uv,min(d,.99998)); float z=linZ(d); bool sky=d>=.99999; vec3 rd=normalize(wp-uCam);
 // local contrast (raptor acuity), fades where defocused
 vec3 nb=texture(tScene,uv+uPx*vec2(1,0)).rgb+texture(tScene,uv-uPx*vec2(1,0)).rgb+texture(tScene,uv+uPx*vec2(0,1)).rgb+texture(tScene,uv-uPx*vec2(0,1)).rgb;
 float sharp=.35; 
#if MODE==0
 sharp=.35+uAmt*.5*exp(-r*r*5.)+uFocusAmt*.4;
#endif
 vec3 det=clamp(c-nb*.25,-.35*c,.6*c); c=max(c+det*sharp*(1.-coc),0.);
 vec4 vol=texture(tVol,uv); 
 vec4 m=texture(tMask,uv); vec4 h=texture(tHalo,uv); float cov=smoothstep(.0,.25,max(m.r,m.g)); 
 vec3 bl=texture(tBloom,uv).rgb;
#if MODE==0
 bl*=1.-.75*uFocusAmt*uAmt;
#endif
 vec3 raw=c; c=c*vol.a+vol.rgb; 
#if MODE==0
 { // EAGLE: tetrachromatic daylight. River falls dark, moving fish burn through, UV and polarised light show as thin iridescence.
  float water=smoothstep(uWater+.9,uWater-.05,wp.y)*(sky?0.:1.); float k=uAmt,g=k*uVis; float L=lum(c);
  vec3 flat_=c/(1.+L*(1.4+1.2*uFocusAmt)*k*water); float Lf=lum(flat_); vec3 dim=mix(vec3(Lf),flat_,.6)*vec3(.44,.78,1.0)*(1.+(lum(det)/(L+.05))*(1.2+1.6*uFocusAmt)); c=mix(c,dim*(.78-.10*uFocusAmt),water*k*mix(.45,1.,uVis)); // polarised sight removes surface glare
  c=mix(c,mix(vec3(L),c,1.25)*vec3(1.06,1.,.92)*(1.-.25*uFocusAmt*smoothstep(.2,.9,r)),(1.-water)*g);
  float own=smoothstep(16.,7.,z)*k*(1.-water); c=mix(c,mix(vec3(lum(c)),c,.5)*vec3(.62,.66,.74),own); // keep our own low-sun plumage from outshining the fish
  float e=length(raw-nb*.25)/(lum(raw)+.08); vec3 uvc=spec(e*.6+z*.006+uTime*.02+r*.4); c+=uvc*smoothstep(.25,1.1,e)*lum(c)*g*.55*(1.-coc);
  if(sky){ float an=acos(clamp(dot(rd,uSunDir),-1.,1.)); float pol=pow(sin(an),2.); float band=.5+.5*sin(an*26.-uTime*.4); c*=1.+g*(.10*band-.05)*pol; c+=spec(an*1.6+uTime*.015)*pol*g*(.035+.08*uFocusAmt)*(.35+lum(c)); }
  float hz=1.-.9*uFocusAmt; vec3 tc=mix(vec3(1.6,.32,.05),vec3(1.7,1.1,.25),smoothstep(.1,.7,h.a)); tc=mix(tc,spec(h.a*1.5-uTime*.35)*1.5,.35);
  c+=tc*pow(h.a,1.25)*k*mix(.7,1.25,uVis)*hz; float edge=smoothstep(.02,.1,h.a)*(1.-smoothstep(.1,.22,h.a)); c+=spec(uTime*.3+h.a*6.)*edge*g*.35*(.4+.6*hz);
  vec3 fish=mix(vec3(1.9,.42,.12),vec3(2.2,1.9,1.1),m.g); fish+=spec(uv.x*30.+uv.y*18.+uTime*.5)*.35; c=mix(c,fish*(.55+.8*m.r)+c*.25,cov*clamp(k*(.35+m.r),0.,1.)*(1.-uClear));
  vec4 body=texture(tPrey,uv); vec3 bc=body.rgb*3.4+sqrt(max(body.rgb,0.))*vec3(.30,.16,.10)+vec3(1.9,.95,.30)*pow(m.g,1.6)*.8+spec(m.g*1.4+uTime*.2)*m.g*.22; c=mix(c,bc,smoothstep(.0,.6,body.a)*min(m.r*3.,1.)*uClear); }
#elif MODE==1
 { // HAWK: everything melts except the mouse. Ultraviolet trails glow in the grass.
  float k=uAmt,g=k*uVis; float L=lum(c); vec3 w=mix(vec3(L),c,1.18); w*=mix(vec3(1.),vec3(1.08,.98,.90),g); c=mix(c,w,g);
  float per=smoothstep(.12,.75,r); c=mix(c,mix(vec3(L),c,.62)*vec3(.86,.72,1.12)*(1.-.35*per),per*g*(.45+.55*uFocusAmt));
  float bok=coc*g; c+=spec(L*1.4+r*1.2+uTime*.03)*bok*L*.30;
  float ring=abs(fract(h.a*3.5-uTime*.6)-.5); c+=vec3(.55,.18,1.5)*smoothstep(.02,.35,h.a)*k*mix(.3,.55,uVis)*(.6+.8*smoothstep(.35,.5,ring)); c+=vec3(1.7,.75,.2)*pow(h.a,1.7)*k*mix(.5,.8,uVis)*(1.-.75*uFocusAmt);
  vec3 crisp=texture(tScene,uv).rgb; crisp+=(crisp-nb*.25)*1.2; vec3 fur=max(crisp,0.)*2.3+vec3(1.5,.8,.35)*m.g*(.35+m.r)+.03; c=mix(c,fur,cov*k*(1.-uClear));
  vec4 body=texture(tPrey,uv); vec3 bc=body.rgb*1.75+vec3(1.4,.8,.4)*pow(m.g,2.)*.4+.015; c=mix(c,bc,smoothstep(.0,.6,body.a)*min(m.r*4.,1.)*uClear); }
#elif MODE==2
 { // OWL: sound made visible. Waves run over the snow from every scurry; bodies ring like struck glass.
  float k=uAmt,g=k*uVis; float L=lum(c); vec3 rod=mix(vec3(L),c,.45)*vec3(.62,.86,1.25)*1.25; c=mix(c,rod*(1.-.45*uFocusAmt),mix(.4*k,k,uVis));
  vec3 dx=dFdx(wp),dy=dFdy(wp); vec3 cr=cross(dx,dy); float cl=length(cr); float slope=cl>1e-9&&cl<1e6?1.-abs(cr.y)/cl:0.;
  vec3 S=vec3(0.); 
  if(!sky){ for(int i=0;i<8;i++){ if(uSrc[i].w<=0.) continue; vec3 q=wp-uSrc[i].xyz; float dd=length(q); float reach=6.+uSrc[i].w*20.; if(dd>reach) continue; float ph=dd*2.4-uTime*11.; float wv=pow(.5+.5*sin(ph),7.)*exp(-dd/(reach*.32))*(1.-dd/reach);
     float jag=n2(q.xz*1.7+uTime*1.3); wv*=.55+.9*jag; S+=mix(vec3(.10,.55,1.6),mix(vec3(.9,.25,1.6),vec3(1.8,1.0,.35),smoothstep(.5,1.,uSrc[i].w)),exp(-dd*.16))*wv*uSrc[i].w; }
   if(uPulseI>0.){ float dd=length(wp-uPulse.xyz); float f=dd-uPulse.w; float front=exp(-f*f*.12)+.55*exp(-max(-f,0.)*.055)*step(f,0.); float con=abs(fract(wp.y*1.1+.5)-.5)/clamp(fwidth(wp.y*1.1),1e-3,1e3); float ln=1.-smoothstep(.6,1.6,con); float cell=1.-smoothstep(.0,.09,abs(fract(dd*.5)-.5)); 
     S+=(vec3(.12,.55,1.3)*(.16+.9*slope+ln*.9)+vec3(.5,.2,1.2)*cell*.45)*front*uPulseI*exp(-dd*.012); } }
  float near=1.-.82*uFocusAmt*exp(-r*r*7.); // zoomed in, the rings part so the animal itself can be read
  c+=S*k*(.55+.5*uFocusAmt)*mix(.55,1.,uVis)*near;
  float iso=h.a*7.-uTime*2.2; float line=pow(.5+.5*cos(iso*6.283),10.)*smoothstep(.015,.08,h.a); vec3 sc=mix(vec3(.12,.7,1.7),vec3(1.5,.45,1.7),smoothstep(.1,.6,h.a)); c+=sc*line*k*mix(.5,1.1,uVis)*(1.-cov)*near; c+=sc*pow(h.a,1.6)*k*mix(.5,.7,uVis)*near;
  vec3 body=mix(vec3(.25,.9,1.8),vec3(1.9,1.35,1.9),m.g)*(.45+1.0*m.r)*(.75+.35*sin(uv.y*420.+uTime*30.)); c=mix(c,body,cov*clamp(k*1.1*(.2+m.r),0.,.92)); float seen=smoothstep(.4,1.,cov)*uFocusAmt; c=mix(c,raw*vec3(.62,.6,.72)+vec3(.02,.05,.10),seen*.92); }
#endif
 c=max(c,0.); if(!(c.r+c.g+c.b<1e6)) c=raw; // a bad sample falls back to the plain scene
 c+=bl*uBloom*.16*(1.+uSlow*.8)*mix(.3,1.,uVis);
 float vg=length((vUv-.5)*vec2(min(uAspect,1.3),1.)); 
 c*=1.-smoothstep(.35,1.05,vg)*(.45+.35*uSlow+.2*uFocusAmt);
 c*=uExposure; c=mix(c,vec3(lum(c))*vec3(1.2,.35,.25),uHurt*smoothstep(.2,.8,vg)); c+=uFlash;
 { float Lm=lum(c); c/=1.+Lm*.35*(1.-uVis); } c=aces(c*1.35); c=toS(c); c=mix(vec3(lum(c)),c,mix(.86,uSat,uVis)*(1.-.25*uSlow*smoothstep(.2,.7,r))); c=c*uGain+uLift*(1.-c);
 c+=(h21(gl_FragCoord.xy+fract(uTime)*61.)-.5)*.018; c*=1.-uFade; o=vec4(c,1.); }
`;
