// Night sky dome (moon, Milky Way, stars, aurora, cloud wisps), falling snow and powder puffs.
import * as THREE from 'three';
import { mulberry } from '../lib/noise.js';
import { GLSL_TN, GLSL_TN3 } from './snow-noise.js';

const DOME_VS = /* glsl */`varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }`;

// Gradient and Milky Way, baked once into a cube map. Alpha carries band density for the star field.
const BAKE_FS = /* glsl */`
varying vec3 vD; uniform vec3 uBandN, uCore;
${GLSL_TN}${GLSL_TN3}
float sq(float x){ return x*x; }
float f5(vec3 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*n3(p); p=p*2.13+11.7; a*=.53; } return s; }
void main(){
 vec3 d=normalize(vD); float y=d.y;
 vec3 sky=mix(vec3(.030,.085,.155), vec3(.012,.027,.098), smoothstep(.0,.32,y));
 sky=mix(sky, vec3(.006,.008,.042), smoothstep(.3,1.,y));
 float yy=(y-.16)*7.; sky+=vec3(.022,.010,.050)*exp(-yy*yy);           // violet shoulder above the horizon
 sky=mix(sky, vec3(.016,.040,.085), smoothstep(.0,-.25,y));
 float b=dot(d,uBandN); float core=pow(max(dot(d,uCore),0.),3.);
 vec3 warp=vec3(f5(d*3.+1.),f5(d*3.+9.),f5(d*3.+17.))-.5;
 float wid=.115+.09*core+.05*n3(d*2.5);
 float bx=(b+warp.x*.11)/wid; float band=exp(-bx*bx);
 float clouds=f5(d*7.+warp*2.6); float knots=f5(d*19.+warp*4.);
 float dens=band*smoothstep(.26,.78,clouds)*(.45+1.3*smoothstep(.4,.75,knots));
 // dust lanes hug the midplane
 float lane=1.-abs(f5(d*9.+warp*3.+31.)*2.-1.); float dust=smoothstep(.62,.92,lane)*exp(-sq((b+warp.y*.07)/(wid*.55)));
 dust=clamp(dust+smoothstep(.52,.72,f5(d*13.+warp*5.))*exp(-sq((b+warp.z*.08)/(wid*.4)))*.8,0.,1.);
 vec3 warm=vec3(.95,.70,.55), blue=vec3(.22,.45,1.05), mag=vec3(.75,.26,.90), teal=vec3(.18,.75,.80);
 float h1=n3(d*5.+43.), h2=n3(d*8.+71.);
 vec3 col=mix(blue,mag,smoothstep(.46,.68,h1)); col=mix(col,teal,smoothstep(.45,.66,h2)); col=mix(col,warm,clamp(core*1.3+smoothstep(.55,.8,knots)*.5-.1,0.,1.));
 vec3 mw=col*dens*(.17+.42*core)+vec3(.18,.22,.45)*band*.045+mag*band*smoothstep(.6,.8,h1)*.035;
 dust=clamp(dust+smoothstep(.8,.98,1.-abs(f5(d*5.5+warp*2.+67.)*2.-1.))*exp(-sq((b-.012+warp.x*.05)/(wid*.34))),0.,1.);
 mw*=1.-dust*.92; mw+=vec3(.09,.035,.02)*dust*band*(.3+core);
 float horizon=smoothstep(-.02,.16,y);
 vec3 o=max(sky+mw*horizon,0.);
 gl_FragColor=vec4(o, clamp(dens*(1.-dust)*horizon,0.,1.));
}`;

const SKY_FS = /* glsl */`
varying vec3 vD; uniform samplerCube uBake; uniform vec3 uMoon; uniform float uTime;
${GLSL_TN}${GLSL_TN3}
vec3 stars(vec3 d,float scale,float keep,float bright,float rad){
 vec3 p=d*scale; vec3 id=floor(p); float h=h31(id+.5); if(h<1.-keep) return vec3(0.);
 vec3 off=vec3(h31(id+19.1),h31(id+47.7),h31(id+83.3)); vec3 sp=normalize(id+.25+.5*off)*scale;
 float dd=length(p-sp); float px=max(length(fwidth(p))*.6,1e-4); float r=max(rad,px);
 float s=exp(-dd*dd/(r*r))*min(1.,rad*rad/(r*r)*2.2);
 float mag=pow(h31(id+5.5),5.)*3.+.25; float tw=.78+.22*sin(uTime*(1.5+off.x*5.)+off.y*40.);
 vec3 c=mix(vec3(.55,.70,1.4),vec3(1.35,1.0,.62),smoothstep(.25,.9,off.z)); if(off.x>.9) c=vec3(1.4,.55,.45);
 return c*s*mag*bright*tw;
}
void main(){
 vec3 d=normalize(vD); vec4 bk=textureCube(uBake,d); vec3 c=bk.rgb;
 float hz=smoothstep(-.01,.14,d.y);
 float md=dot(d,uMoon); float ang=acos(clamp(md,-1.,1.));
 float glare=1.-.75*exp(-ang*5.);
 c+=(stars(d,55.,.10,2.4,.075)+stars(d,130.,.14+bk.a*.25,.95,.11)+stars(d,330.,.10+bk.a*.75,.42+bk.a*.55,.2))*hz*glare;
 // aurora low in the north
 float north=smoothstep(-.1,.85,d.z);
 if(north>0.&&d.y>0.&&d.y<.5){
  float az=atan(d.x,d.z); vec3 au=vec3(0.);
  for(int i=0;i<2;i++){ float fi=float(i);
   float base=.065+fi*.055+.045*sin(az*3.1+uTime*.045+fi*2.)+.025*sin(az*8.3-uTime*.07+fi*4.)+.03*n2(vec2(az*4.+fi*9.,uTime*.03));
   float h=d.y-base; float fold=n2(vec2(az*11.+fi*5.+sin(az*5.+uTime*.05)*1.6,uTime*.055));
   float rays=.45+.55*n2(vec2(az*78.+h*9.,uTime*.22+fi*3.));
   float a=smoothstep(-.012,.008,h)*exp(-max(h,0.)*(17.-fold*9.))*smoothstep(.28,.8,fold)*rays;
   au+=mix(vec3(.08,1.0,.48),vec3(.42,.14,.85),smoothstep(.012,.14,h))*a*(1.-fi*.4);
  }
  c+=au*north*.34;
 }
 // moon: disc with maria, corona, faint ice halo
 const float MR=.0262;
 vec3 T=normalize(cross(uMoon,vec3(0.,1.,0.))); vec3 B=cross(T,uMoon);
 vec2 m=vec2(dot(d,T),dot(d,B))/MR; float rr=length(m); float px=max(fwidth(rr),1e-4);
 float disc=md>0.?1.-smoothstep(1.-px,1.+px,rr):0.;
 c+=vec3(.55,.68,1.0)*(exp(-ang*55.)*.55+exp(-ang*13.)*.11+exp(-ang*3.2)*.028);
 float ring=(ang-.20)/.012; c+=(.5+.5*cos(6.283*(clamp(ring*.18,-.4,.4)+vec3(0.,.33,.67))))*exp(-ring*ring)*.012*vec3(.8,.9,1.2);
 // thin moonlit wisps
 float cov=0.;
 if(d.y>-.02){
  vec2 cp=d.xz/(d.y+.16); cp=mat2(.8,-.6,.6,.8)*cp;
  vec2 q=vec2(cp.x*.8+uTime*.0035, cp.y*1.7);
  float w=fbm2(q*.7+3.), w2=fbm2(q*1.9+17.); float n=fbm2(q+vec2(w*2.4+w2*.9,w*1.7+w2*.7));
  cov=smoothstep(.50,.82,n)*smoothstep(.38,.7,fbm2(cp*.45+vec2(uTime*.002,7.)))*smoothstep(-.02,.1,d.y);
  float fine=n2(q*vec2(9.,14.)+w*5.);
  vec3 lit=vec3(.025,.045,.10)+vec3(.45,.55,.85)*exp(-ang*4.2)*.75+vec3(.10,.14,.28)*exp(-ang*1.4)*.35;
  c=mix(c,lit*(.75+.5*fine),cov*.62);
 }
 if(disc>0.){
  float z=sqrt(max(0.,1.-rr*rr)); vec3 n=vec3(m,z);
  float mare=smoothstep(.47,.62,fbm3(n*2.1+4.7)); mare=max(mare,(1.-smoothstep(.18,.36,length(m-vec2(-.32,.34))+fbm3(n*7.)*.16-.08))*.9);
  float fine=fbm3(n*11.); float cr=smoothstep(.74,.9,n3(n*9.+2.));
  vec3 mc=mix(vec3(1.75,1.72,1.62),vec3(.68,.74,.92),mare*.85); mc*=.78+.44*fine; mc+=vec3(.6)*cr*.4;
  vec2 tp=m-vec2(.12,-.62); float ta=atan(tp.y,tp.x); float tl=length(tp);
  mc+=vec3(.55)*(exp(-tl*tl*180.)+smoothstep(.55,.95,n2(vec2(ta*9.,2.)))*exp(-tl*2.6)*.28);
  mc*=.72+.28*pow(z,.45);
  c=mix(c,mc*(1.-cov*.3),disc);
 }
 c=max(c,0.);
 gl_FragColor=vec4(c,1.);
}`;

export function makeSky(moonDir, noise) {
  const toMoonAz = Math.atan2(moonDir.x, moonDir.z);
  // the band climbs from the south horizon at a steep slant, just west of the moon
  const dir = (az, el) => new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  const a = dir(toMoonAz - 0.36, 0.24), b = dir(toMoonAz + 0.14, 0.82);
  const bandN = new THREE.Vector3().crossVectors(a, b).normalize();
  const g = new THREE.SphereGeometry(10, 32, 16);
  const bakeMat = new THREE.ShaderMaterial({ vertexShader: DOME_VS, fragmentShader: BAKE_FS, side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { uN2: noise.uN2, uN3: noise.uN3, uBandN: { value: bandN }, uCore: { value: a } } });
  const rt = new THREE.WebGLCubeRenderTarget(768, { type: THREE.HalfFloatType, depthBuffer: false });
  const bakeScene = new THREE.Scene(), bm = new THREE.Mesh(g, bakeMat); bm.frustumCulled = false; bakeScene.add(bm);
  const cube = new THREE.CubeCamera(0.1, 100, rt);
  const mat = new THREE.ShaderMaterial({ vertexShader: DOME_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, uniforms: { uN2: noise.uN2, uN3: noise.uN3, uBake: { value: rt.texture }, uMoon: { value: moonDir }, uTime: { value: 0 } } });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 10;
  let baked = false;
  return {
    mesh, uniforms: mat.uniforms,
    bake(renderer) { if (baked) return; baked = true; const prev = renderer.getRenderTarget(), auto = renderer.autoClear; renderer.autoClear = true; cube.update(renderer, bakeScene); renderer.setRenderTarget(prev); renderer.autoClear = auto; },
    dispose() { g.dispose(); mat.dispose(); bakeMat.dispose(); rt.dispose(); },
  };
}

/** Sparse flakes wrapped in a box that follows the camera. */
export function makeSnowfall(q, U) {
  const n = Math.round(3600 * Math.max(0.3, q.density)), R = mulberry(61), p = new Float32Array(n * 3), s = new Float32Array(n);
  for (let i = 0; i < n; i++) { p.set([R(), R(), R()], i * 3); s[i] = R(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('seed', new THREE.BufferAttribute(s, 1));
  const uniforms = { uTime: U.uTime, uCamPos: U.uCamPos, uH: { value: 1080 } };
  const m = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: /* glsl */`attribute float seed; uniform float uTime,uH; uniform vec3 uCamPos; varying float vA; varying float vS;
void main(){ vec3 box=vec3(44.,26.,44.);
 vec3 v=vec3(.35+.3*sin(seed*40.),-.55-seed*.6,.12+.2*cos(seed*23.));
 vec3 w=position*box+v*uTime; w+=vec3(sin(uTime*(.6+seed)+seed*30.),0.,cos(uTime*(.5+seed*.7)+seed*17.))*.35;
 w=mod(w-uCamPos+box*.5,box)-box*.5+uCamPos;
 vec4 mv=viewMatrix*vec4(w,1.); gl_Position=projectionMatrix*mv;
 float size=.012+.02*seed*seed; float ps=size*projectionMatrix[1][1]*uH*.5/max(-mv.z,.1);
 gl_PointSize=clamp(ps,1.,26.*uH/1080.);
 float d=length(w-uCamPos); vA=smoothstep(.5,2.2,d)*(1.-smoothstep(14.,22.,d))*min(1.,ps*.8)/(1.+max(ps-7.,0.)*.12); vS=seed; }`,
    fragmentShader: /* glsl */`uniform float uTime; varying float vA; varying float vS;
void main(){ float r=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,.15,r)*vA*.75; if(a<.01) discard;
 float tw=pow(max(0.,sin(uTime*(2.+vS*4.)+vS*80.)),24.);
 gl_FragColor=vec4(vec3(.34,.46,.78)+vec3(1.1,1.3,1.8)*tw, a); }`,
  });
  const mesh = new THREE.Points(g, m); mesh.frustumCulled = false; mesh.renderOrder = 20;
  mesh.onBeforeRender = (r) => { const t = r.getRenderTarget(); uniforms.uH.value = t ? t.height : r.domElement.height; };
  return { mesh, dispose() { g.dispose(); m.dispose(); } };
}

/** Powder sliding off loaded boughs. A few emitters re-used around the focus point. */
export function makePuffs(U, trees) {
  const SLOTS = 5, PER = 110, R = mulberry(83);
  const p = new Float32Array(SLOTS * PER * 3), info = new Float32Array(SLOTS * PER * 2);
  for (let i = 0; i < SLOTS * PER; i++) { p.set([R() - 0.5, R(), R() - 0.5], i * 3); info.set([Math.floor(i / PER), R()], i * 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('info', new THREE.BufferAttribute(info, 2));
  const puff = Array.from({ length: SLOTS }, () => new THREE.Vector4(0, -100, 0, -100));
  const uniforms = { uTime: U.uTime, uPuff: { value: puff }, uH: { value: 1080 } };
  const m = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: /* glsl */`attribute vec2 info; uniform float uTime,uH; uniform vec4 uPuff[5]; varying float vA;
void main(){ vec4 e=uPuff[int(info.x+.5)]; float t=uTime-e.w-info.y*.9; float life=2.6;
 vec3 w=e.xyz+position*vec3(1.1,.3,1.1); w+=vec3(position.x*1.2+.35,0.,position.z*1.2)*t; w.y-=.7*t+.75*t*t*(.4+position.y*.6);
 vec4 mv=viewMatrix*vec4(w,1.); gl_Position=projectionMatrix*mv;
 gl_PointSize=clamp((.07+.3*t*info.y)*projectionMatrix[1][1]*uH*.5/max(-mv.z,.1),1.,90.);
 vA=(t>0.&&t<life)?smoothstep(0.,.2,t)*(1.-t/life)*.30:0.; if(vA<=0.) gl_Position=vec4(2.,2.,2.,1.); }`,
    fragmentShader: /* glsl */`varying float vA; void main(){ float r=length(gl_PointCoord-.5)*2.; float a=max(0.,1.-r*r)*vA; gl_FragColor=vec4(.36,.48,.8,a); }`,
  });
  const mesh = new THREE.Points(g, m); mesh.frustumCulled = false; mesh.renderOrder = 19;
  mesh.onBeforeRender = (r) => { const t = r.getRenderTarget(); uniforms.uH.value = t ? t.height : r.domElement.height; };
  let next = 0.6, slot = 0;
  const update = (t, focus) => {
    if (t < next) return; next = t + 0.5 + R() * 1.1;
    for (let k = 0; k < 40; k++) { const c = trees[(R() * trees.length) | 0]; if (c && Math.abs(c.x - focus.x) < 60 && Math.abs(c.z - focus.z) < 60) { puff[slot].set(c.x + (R() - 0.5) * 3, c.y + (R() - 0.5) * 3, c.z + (R() - 0.5) * 3, t); slot = (slot + 1) % SLOTS; break; } }
  };
  return { mesh, update, dispose() { g.dispose(); m.dispose(); } };
}
