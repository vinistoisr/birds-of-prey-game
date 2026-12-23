// Prairie ground, grass rings and wildflowers. Every blade is placed in the vertex shader on a grid that wraps around the view.
import * as THREE from 'three';
import { GLSL_NOISE } from '../lib/noise.js';
import { GLSL_NZ2 } from './meadow-noise.js';

export const GRID = 601, CELL = 3, HALF = 900;

// shared by the ground and every plant so near blades and far ground agree on colour
const FIELD = /* glsl */`
uniform highp sampler2D uHeight; uniform sampler2D uMask; uniform float uTime; uniform vec3 uSunDir, uSunCol, uSkyAmb, uGndAmb;
float hAt(vec2 p){ vec2 f=clamp((p+${HALF}.)/${CELL}., vec2(0.), vec2(${GRID - 1}.-.001)); ivec2 i=ivec2(f); f-=vec2(i);
 float a=texelFetch(uHeight,i,0).r, b=texelFetch(uHeight,i+ivec2(1,0),0).r, c=texelFetch(uHeight,i+ivec2(0,1),0).r, d=texelFetch(uHeight,i+ivec2(1,1),0).r;
 return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
vec3 maskAt(vec2 p){ return texture2D(uMask,(p+${HALF}.)/${2 * HALF}.).rgb; }
// species weights: x bluestem rust, y wheat gold, z green, w purple lovegrass
vec4 species(vec2 p){ p+=(vec2(nz2(p*.31),nz2(p*.31+5.))-.5)*7.; // ragged, interleaved borders
 float a=nz2(p*.045)+.35*nz2(p*.15), b=nz2(p*.061+31.)+.35*nz2(p*.19+7.), c=nz2(p*.077+67.)+.3*nz2(p*.23), d=nz2(p*.052+113.)+.25*nz2(p*.26+3.);
 vec4 w=vec4(smoothstep(.5,.95,a), smoothstep(.45,.9,b)*1.15, smoothstep(.62,1.0,c)*.9, smoothstep(.8,1.05,d)*1.3); w=w*w; w.y+=.07; return w/(w.x+w.y+w.z+w.w); }
vec3 tipColor(vec4 w){ return w.x*vec3(.37,.072,.032) + w.y*vec3(.68,.40,.075) + w.z*vec3(.17,.205,.050) + w.w*vec3(.31,.068,.145); }
vec3 rootColor(vec4 w){ return w.x*vec3(.070,.040,.018) + w.y*vec3(.150,.105,.022) + w.z*vec3(.030,.075,.014) + w.w*vec3(.060,.045,.030); }
// travelling gusts: broad fronts that roll downwind across the hills
vec3 windAt(vec2 p){ const vec2 D=vec2(.86,.51); float s=dot(p,D), c=dot(p,vec2(-D.y,D.x));
 float warp=nz2(p*.028)*9.; float g=nz2(vec2((s-uTime*7.5)*.055+warp*.12, c*.021)); g=smoothstep(.46,.74,g);
 float ripple=sin(s*.55-uTime*4.6+warp)*.5+.5; float amp=.08+g*(.72+.30*ripple);
 return vec3(D*amp, g); }
`;

const PARS_V = /* glsl */`
#include <common>
#include <shadowmap_pars_vertex>
uniform vec3 uCamPos, uAimPos, uBirdPos; uniform float uFocusAmt, uAimOn;
uniform vec4 uRing; // centre x, centre z, inner radius, outer radius
uniform float uN, uStep, uWide; uniform vec2 uHole; // centre of the finer ring that fills the inner radius
varying vec3 vW; varying vec3 vN; varying vec3 vC; varying vec4 vI; varying float vS;
${GLSL_NOISE}
${GLSL_NZ2}
${FIELD}
// cell of this instance on a grid wrapped around the ring centre
vec2 cellOf(out vec2 rnd){ int n=int(uN); vec2 id=vec2(gl_InstanceID%n, gl_InstanceID/n); vec2 cc=floor(uRing.xy/uStep); vec2 wc=mod(id-cc+uN*.5, uN)+cc-uN*.5; rnd=h22(wc*.7317+11.3); return (wc+rnd*.95)*uStep; }
float ringFade(vec2 p, float r){ float d=length(p-uRing.xy)+(r-.5)*uRing.w*.14; float f=1.-smoothstep(uRing.w*.78,uRing.w*.99,d); if(uRing.z>0.) f*=smoothstep(uRing.z*.72,uRing.z*.96,length(p-uHole)+(r-.5)*uRing.w*.05); return f; }
// focus parting and the downwash clearing under the bird; returns height factor and pushes the plant aside
float part(vec3 base, float h, inout vec2 push){
 float k=1.;
 if(uFocusAmt>.001){
  vec3 to=uAimPos-uCamPos; float L=max(length(to.xz),.001); vec2 dir=to.xz/L; vec2 rel=base.xz-uCamPos.xz;
  float s=clamp(dot(rel,dir)/L,0.,1.); vec2 off=rel-dir*s*L; float d=length(off);
  float rad=mix(.55,.24,smoothstep(0.,.5,s))+.1*smoothstep(.55,1.,s);
  float w=(1.-smoothstep(rad,rad*2.4,d))*uAimOn;
  float lens=1.-smoothstep(.9,2.6,length(rel)); w=max(w,lens);
  float dt=length(base.xz-uAimPos.xz); w=max(w,(1.-smoothstep(.34,.95,dt))*uAimOn);
  w*=uFocusAmt;
  float line=mix(uCamPos.y,uAimPos.y,s)-base.y;
  push+=(d>.001?off/d:vec2(-dir.y,dir.x))*w*.75;
  k*=mix(1., clamp((line-.12)/max(h,.01),.08,.30), w);
 }
 vec2 bd=base.xz-uBirdPos.xz; float bl=length(bd); float low=1.-smoothstep(1.2,4.,uBirdPos.y-base.y);
 float fl=(1.-smoothstep(.5,2.4,bl))*low; if(fl>0.){ push+=bd/max(bl,.01)*fl*.8; k*=1.-.45*fl; }
 // nothing may smear across the lens
 float cd=length(base.xz-uCamPos.xz); float tall=base.y+h-uCamPos.y; k*=mix(1., smoothstep(.18,.85,cd), smoothstep(-.35,.0,tall));
 return k;
}
`;

const GRASS_V = PARS_V + /* glsl */`
void main(){
 vec2 r; vec2 p=cellOf(r);
 float side=position.x, t=position.y, bi=position.z;
 vec4 h4=vec4(h22(p*3.17+bi*17.9), h22(p*5.71-bi*9.3));
 float fade=ringFade(p,h4.x);
 vec3 m=maskAt(p);
 float patchy=nz2(p*.16)*.6+nz2(p*.043)*.6;
 float H=mix(.46,1.14,clamp(patchy-.1+(h4.y-.5)*.55,0.,1.));
 H*=fade*(1.-.72*m.r)*(1.-smoothstep(.15,.7,m.b))*(1.-.9*smoothstep(.35,.75,m.g));
 if(H<.015){ gl_Position=vec4(2.,2.,2.,1.); return; }
 float ang=h4.z*6.2832+bi*2.1; vec2 face=vec2(cos(ang),sin(ang));
 vec3 base=vec3(p.x+face.x*.05*bi*uWide, 0., p.y+face.y*.05*bi*uWide); base.y=hAt(base.xz)-.03;
 vec4 sw=species(p+(h4.yw-.5)*3.);
 float basal=step(2.5,bi); // the fourth blade is a short curled leaf that fills the foot of the tuft
 float seedy=step(.80,h4.w)*(1.-basal); // flowering stems carry a seed head
 H*=(1.+seedy*.22)*(1.-.62*basal);
 vec2 push=vec2(0.); float k=part(base,H,push); H*=k;
 vec3 wind=windAt(base.xz);
 vec2 lean=face*(.16+.42*h4.x*h4.x+basal*.45)*(1.-seedy*.6) + wind.xy*(.75+.5*h4.y) + push;
 lean+=vec2(-wind.y,wind.x)*sin(uTime*(2.6+h4.x*2.)+h4.z*19.+p.x)*.10;
 float ll=length(lean); if(ll>1.25){ lean*=1.25/ll; ll=1.25; }
 // bend along a curve that keeps roughly constant length
 float droop=ll*ll*.32;
 vec3 c=base+vec3(lean.x*H*t*t, H*(t-droop*t*t), lean.y*H*t*t);
 vec3 tg=normalize(vec3(lean.x*2.*t, 1.-2.*droop*t, lean.y*2.*t));
 vec3 sd=normalize(vec3(-face.y,0.,face.x));
 float wid=(1.-t*t*.88)*(1.-step(.98,t));
 wid=mix(wid, (t<.6?.30:(t<.9?1.9:0.)), seedy);
 float cd=length(c.xz-uCamPos.xz);
 wid*=.0078*uWide*mix(.62,1.,smoothstep(.6,3.5,cd))*(.75+.6*h4.y)*(1.+smoothstep(10.,45.,cd)*.5);
 vec3 wp=c+sd*side*wid;
 vec3 nn=normalize(cross(tg,sd)); if(dot(nn,uCamPos-wp)<0.) nn=-nn;
 nn=normalize(nn+sd*side*.55+vec3(0.,.35,0.));
 vec3 alb=mix(rootColor(sw), tipColor(sw), smoothstep(.02,.78,t));
 alb*=.72+.56*h4.x; alb=mix(alb,alb.gbr,.07*(h4.z-.5));
 alb=mix(alb,vec3(.95,.66,.22),step(.93,h4.z)*smoothstep(.5,1.,t)*.7); // bleached tips
 alb=mix(alb,vec3(.55,.19,.06)*(.7+.9*h4.y),seedy*smoothstep(.55,.65,t));
 alb*=1.-.25*m.r;
 float far=smoothstep(10.,60.,cd);
 alb=mix(alb, mix(tipColor(sw),vec3(.55,.27,.07),.25)*(.75+.5*h4.x), far*.55);
 vW=wp; vN=nn; vC=alb; vI=vec4(t, h4.y, wind.z, far); vS=side;
 vec4 worldPosition=vec4(wp,1.); vec4 mvPosition=viewMatrix*worldPosition; vec3 transformedNormal=normalMatrix*vec3(0.,1.,0.);
 gl_Position=projectionMatrix*mvPosition;
 #include <shadowmap_vertex>
}`;

const LIT_F = /* glsl */`
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
`;

const GRASS_F = LIT_F + /* glsl */`
uniform vec3 uSunDir, uSunCol, uSkyAmb, uGndAmb, uCamPos;
varying vec3 vW; varying vec3 vN; varying vec3 vC; varying vec4 vI; varying float vS;
void main(){
 vec3 n=normalize(vN), V=normalize(uCamPos-vW); float t=vI.x;
 float sh=getShadowMask();
 float ao=mix(mix(.09,.62,vI.w),1.,smoothstep(0.,.78,t));
 // midrib and parallel veins
 float rib=(1.-.26*smoothstep(.22,0.,abs(vS)))*(1.+.13*sin(vS*11.+vI.y*30.)); rib=mix(rib,1.,vI.w);
 float ndl=clamp(dot(n,uSunDir)*.62+.38,0.,1.);
 float back=pow(max(dot(-V,uSunDir),0.),3.);
 vec3 amb=mix(uGndAmb,uSkyAmb,clamp(n.y*.5+t*.5,0.,1.));
 vec3 col=vC*(uSunCol*ndl*.55*sh*ao + amb*ao);
 // light through the blade: saturated and warm when looking toward the sun
 vec3 thru=pow(max(vC,0.),vec3(.85))*vec3(1.35,.92,.55);
 col+=thru*uSunCol*sh*(back*.85+.04)*smoothstep(.15,1.,t)*(.55+.9*vI.y);
 col+=uSunCol*sh*pow(max(dot(reflect(-uSunDir,n),V),0.),24.)*t*.16;
 col+=uSunCol*vec3(1.,.8,.5)*sh*back*back*smoothstep(.82,1.,t)*(.30+.45*step(.72,vI.y));
 // far blades are lit like the ground beneath them, so the outer ring does not read as specks
 vec3 flatLit=vC*(uSunCol*(.25+uSunDir.y*.6)*.62*sh + mix(uGndAmb,uSkyAmb,.6)*.95)*(.85+.4*t) + vC*uSunCol*back*sh*.55;
 col=mix(col,flatLit,vI.w*.85);
 col*=rib;
 col=mix(col, col*1.55+uSunCol*vec3(.075,.085,.065)*sh, vI.z*smoothstep(.25,1.,t)*.8); // gust fronts turn the pale side of the leaf
 gl_FragColor=vec4(col,1.);
}`;

const GROUND_V = /* glsl */`
#include <common>
#include <shadowmap_pars_vertex>
varying vec3 vW; varying vec3 vN;
void main(){
 vec4 worldPosition=modelMatrix*vec4(position,1.); vW=worldPosition.xyz; vN=normal;
 vec4 mvPosition=viewMatrix*worldPosition; vec3 transformedNormal=normalMatrix*normal;
 gl_Position=projectionMatrix*mvPosition;
 #include <shadowmap_vertex>
}`;

const GROUND_F = LIT_F + GLSL_NOISE + GLSL_NZ2 + FIELD + /* glsl */`
uniform vec3 uCamPos; varying vec3 vW; varying vec3 vN;
void main(){
 vec2 p=vW.xz; vec3 m=maskAt(p); vec3 V=uCamPos-vW; float dist=length(V); V/=dist;
 vec3 n=normalize(vN);
 float nearK=1.-smoothstep(12.,110.,dist);
 vec4 sw=species(p); vec3 tip=tipColor(sw), root=rootColor(sw);
 // far away the ground stands in for grass seen edge-on: tip colour broken into clumps and wind streaks
 float clump=nz2(p*.9)*.55+nz2(p*.27)*.45, fine=nz2(p*5.3)*.6+nz2(p*17.)*.4;
 vec3 far=mix(root,mix(tip,vec3(.55,.27,.07),.25),.45+.55*smoothstep(.2,.8,clump))*(.68+.55*nz2(p*2.3));
 // from far off the species patches blend into broad swells of tone
 float wide=smoothstep(120.,520.,dist);
 far=mix(far, vec3(.40,.19,.055)*(.55+.9*nz2(p*.0085+3.)), wide*.6);
 // grain laid over by the wind, and darker hollows between tussocks
 vec2 wp2=vec2(dot(p,vec2(.86,.51)), dot(p,vec2(-.51,.86)));
 far*=(.66+.68*nz2(vec2(wp2.x*.11, wp2.y*.75)))*(.72+.56*smoothstep(.25,.75,nz2(p*.62+9.)));
 vec3 soil=mix(vec3(.052,.026,.012),vec3(.16,.085,.032),fine);
 float litter=smoothstep(.55,.8,nz2(vec2(p.x*23.+p.y*9.,p.y*3.))*.7+nz2(p*9.)*.3);
 vec3 near=mix(soil,root*1.2,.45)+tip*litter*.28;
 // fallen straw lying crosswise on the soil
 vec2 lp=p+(vec2(nz2(p*2.7),nz2(p*2.7+7.))-.5)*.5; // bend the straw so it does not form a weave
 float s1=smoothstep(.72,.86,nz2(vec2(dot(lp,vec2(.8,.6))*4.,dot(lp,vec2(-.6,.8))*55.))), s2=smoothstep(.72,.86,nz2(vec2(dot(lp,vec2(-.34,.94))*4.5,dot(lp,vec2(-.94,-.34))*49.)+19.));
 near=mix(near, mix(tip,vec3(.55,.34,.11),.6), max(s1,s2)*.75*(1.-smoothstep(3.,14.,dist)));
 vec3 alb=mix(far,near,nearK);
 vec3 path=mix(vec3(.19,.098,.038),vec3(.36,.21,.085),fine)*(.85+.3*nz2(p*1.7));
 alb=mix(alb,path,smoothstep(.12,.7,m.r)*(.55+.45*nearK));
 float crack=smoothstep(.0,.07,abs(nz2(p*1.9)-.5))*smoothstep(.0,.05,abs(nz2(p*4.1+9.)-.5));
 vec3 sand=mix(vec3(.30,.17,.085),vec3(.55,.36,.18),nz2(p*.8))*(.55+.45*crack)*(.75+.5*nz2(p*31.))*(1.+.7*step(.82,nz2(p*11.)));
 alb=mix(alb,sand,smoothstep(.25,.7,m.g));
 alb=mix(alb,soil*1.5,smoothstep(.3,.8,m.b)*.8);
 float sh=getShadowMask();
 n=normalize(n+vec3(nz2(p*6.)-.5,0.,nz2(p*6.+5.)-.5)*.5*nearK);
 float ndl=max(dot(n,uSunDir),0.);
 float graze=mix(ndl, .25+ndl*.6, 1.-nearK);
 vec3 col=alb*(uSunCol*graze*.62*sh + mix(uGndAmb,uSkyAmb,.6)*mix(.95,.45,nearK*(1.-m.r)));
 float back=pow(max(dot(-V,uSunDir),0.),3.);
 col+=tip*uSunCol*back*sh*(1.-nearK)*.55*(1.-m.g);
 // relief and drifts for the distance: tussocks lit on the sun side, gold and rust stands inside the big patches, trails
 float away=1.-nearK;
#ifndef LITE
 float soft=1.-smoothstep(170.,420.,dist);
 vec2 sx=normalize(uSunDir.xz);
 float t0=nz2(p*.42)*.65+nz2(p*1.13+3.)*.35, t1=nz2((p+sx*.8)*.42)*.65+nz2((p+sx*.8)*1.13+3.)*.35;
 col*=1.+clamp((t0-t1)*3.2,-.42,.60)*away*(.35+.65*soft);
 float stand=nz2(p*.115+21.), drift=nz2(vec2(dot(p,vec2(.86,.51))*.035, dot(p,vec2(-.51,.86))*.19));
 col*=mix(vec3(1.), mix(vec3(.74,.70,.80),vec3(1.28,1.20,.78),smoothstep(.34,.66,stand*.6+drift*.4)), away*.8);
 // seed heads catching the low sun
 float seed=smoothstep(.70,.88,nz2(p*1.7+11.))*smoothstep(.38,.66,nz2(p*.23+2.))*(1.-smoothstep(70.,230.,dist));
 col+=uSunCol*vec3(.34,.24,.11)*seed*away*sh*(.30+back*1.4)*(1.-m.r)*(1.-m.g);
#endif
 // gusts: pale fronts with fine ripples running inside them
 vec3 wind=windAt(p); float ws=dot(p,vec2(.86,.51));
 float ripple=sin(ws*.62-uTime*4.6+nz2(p*.09)*9.); float gust=wind.z*(.55+.45*ripple);
 col=mix(col, col*1.62+uSunCol*vec3(.030,.030,.022)*sh, gust*away*(1.-m.g)*.85);
 col*=1.-wind.z*smoothstep(.0,-1.,ripple)*.16*away;
 // game trails stay readable from the air
 col=mix(col, col*vec3(.55,.47,.50), smoothstep(.10,.34,m.r)*away*.75);
 gl_FragColor=vec4(col,1.);
}`;

const FLOWER_V = PARS_V + /* glsl */`
attribute vec3 aCol; attribute float aBend; uniform float uKind;
void main(){
 vec2 r; vec2 p=cellOf(r);
 // drifts: each species gathers where its own noise field peaks
 float d=nz2(p*.045+uKind*41.7)*.75+nz2(p*.21+uKind*9.)*.25;
 vec3 m=maskAt(p);
 float keep=step(.66-.05*h21(p*3.), d)*ringFade(p,r.x)*(1.-step(.3,max(m.r,max(m.g,m.b))));
 if(keep<.02){ gl_Position=vec4(2.,2.,2.,1.); return; }
 vec3 base=vec3(p.x,hAt(p)-.02,p.y);
 float S=(.78+.45*r.y)*keep;
 vec2 push=vec2(0.); float k=part(base,1.05*S,push); S*=mix(1.,k,.95);
 vec3 wind=windAt(p); vec2 lean=wind.xy*.38+push*.7+vec2(sin(uTime*2.+r.x*20.),cos(uTime*1.7+r.y*20.))*.03;
 float a=r.x*6.283; mat2 R=mat2(cos(a),sin(a),-sin(a),cos(a));
 vec3 q=position; q.xz=R*q.xz; vec3 nq=normal; nq.xz=R*nq.xz;
 float t=aBend; vec3 wp=base+q*S; wp.xz+=lean*t*t*S; wp.y-=dot(lean,lean)*.3*t*t*S;
 vW=wp; vN=normalize(nq); vC=aCol*(.8+.4*r.y); vI=vec4(t, r.x, wind.z, 0.);
 vec4 worldPosition=vec4(wp,1.); vec4 mvPosition=viewMatrix*worldPosition; vec3 transformedNormal=normalMatrix*vec3(0.,1.,0.);
 gl_Position=projectionMatrix*mvPosition;
 #include <shadowmap_vertex>
}`;

const FLOWER_F = LIT_F + /* glsl */`
uniform vec3 uSunDir, uSunCol, uSkyAmb, uGndAmb, uCamPos;
varying vec3 vW; varying vec3 vN; varying vec3 vC; varying vec4 vI;
void main(){
 vec3 n=normalize(vN), V=normalize(uCamPos-vW); if(dot(n,V)<0.) n=-n;
 float sh=getShadowMask(), ao=mix(.3,1.,smoothstep(0.,.75,vI.x));
 float back=pow(max(dot(-V,uSunDir),0.),2.5);
 vec3 col=vC*ao*(uSunCol*sh*clamp(dot(n,uSunDir)*.5+.45,0.,1.)*.75 + mix(uGndAmb,uSkyAmb,n.y*.5+.5)*1.15);
 col+=pow(vC,vec3(.85))*uSunCol*sh*back*.7*smoothstep(.5,1.,vI.x);
 gl_FragColor=vec4(col,1.);
}`;

function litMaterial(U, extra, vertexShader, fragmentShader) {
  const uniforms = Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.lights), U, extra);
  return new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, lights: true, side: THREE.DoubleSide });
}

export const groundMaterial = (U, q) => { const m = litMaterial(U, {}, GROUND_V, GROUND_F); if (q.tier === 'low' || q.tier === 'mini') m.defines = { LITE: '' }; return m; }; // phones skip the far relief and glints

/** a tuft of `blades` curved strips; position = (side, t, blade index) */
function tuft(blades, ts) {
  const pos = [], idx = [];
  for (let b = 0; b < blades; b++) {
    const o = pos.length / 3;
    for (let i = 0; i < ts.length - 1; i++) pos.push(-1, ts[i], b, 1, ts[i], b);
    pos.push(0, 1, b);
    const last = o + (ts.length - 1) * 2;
    for (let i = 0; i < ts.length - 2; i++) { const a = o + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    idx.push(last - 2, last - 1, last);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
}

/** small procedural wildflowers, about 1 m tall */
function flowerGeo(kind, rnd) {
  const pos = [], nrm = [], col = [], bend = [];
  const v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3(), C = new THREE.Color();
  const tri = (p0, p1, p2, color, t) => {
    n.copy(a.fromArray(p1).sub(v.fromArray(p0))).cross(b.fromArray(p2).sub(v)).normalize(); C.set(color);
    for (const p of [p0, p1, p2]) { pos.push(...p); nrm.push(n.x, n.y, n.z); col.push(C.r, C.g, C.b); bend.push(t); }
  };
  const leaf = (c, ang, len, wid, lift, color, t) => {
    const dx = Math.cos(ang), dz = Math.sin(ang), sx = -dz * wid, sz = dx * wid;
    const mid = [c[0] + dx * len * 0.5, c[1] + lift * 0.6, c[2] + dz * len * 0.5], end = [c[0] + dx * len, c[1] + lift, c[2] + dz * len];
    tri(c, [mid[0] + sx, mid[1], mid[2] + sz], end, color, t); tri(c, end, [mid[0] - sx, mid[1], mid[2] - sz], color, t);
  };
  const stem = (x, z, h) => { tri([x - 0.006, 0, z], [x + 0.006, 0, z], [x, h, z], 0x3f5a1e, 0.4); tri([x, 0, z - 0.006], [x, 0, z + 0.006], [x, h, z], 0x34491a, 0.4); };
  const stems = 2;
  for (let s = 0; s < stems; s++) {
    const x = (rnd() - 0.5) * 0.26, z = (rnd() - 0.5) * 0.26, h = 0.72 + rnd() * 0.34;
    stem(x, z, h);
    for (let i = 0; i < 2; i++) leaf([x, h * (0.3 + 0.25 * i), z], rnd() * 6.3, 0.14, 0.022, 0.03, 0x4a6a22, 0.45);
    if (kind === 0) { // purple coneflower: drooping rays around an orange cone
      for (let i = 0; i < 8; i++) leaf([x, h, z], (i / 8) * 6.283 + rnd() * 0.2, 0.085, 0.017, -0.045 - rnd() * 0.02, i % 2 ? 0xd43a9c : 0xe85cb4, 0.95);
      for (let i = 0; i < 5; i++) { const g0 = (i / 5) * 6.283, g1 = ((i + 1) / 5) * 6.283; tri([x + Math.cos(g0) * 0.028, h, z + Math.sin(g0) * 0.028], [x + Math.cos(g1) * 0.028, h, z + Math.sin(g1) * 0.028], [x, h + 0.052, z], i % 2 ? 0xd9661a : 0x7a2a0c, 1); }
    } else if (kind === 1) { // lupine: a tapering spike of small hooded blooms
      for (let i = 0; i < 24; i++) { const f = i / 24; leaf([x, h - 0.04 + f * 0.26, z], i * 2.39996, 0.032 * (1 - f * 0.6), 0.013 * (1 - f * 0.5), 0.02, f > 0.75 ? 0xb48cff : i % 3 ? 0x4a37d8 : 0x6f4cf0, 0.9 + f * 0.1); }
    } else { // goldenrod: arching plumes of tiny yellow heads
      for (let j = 0; j < 3; j++) {
        const ang = rnd() * 6.3, len = 0.09 + rnd() * 0.07;
        for (let i = 0; i < 5; i++) { const f = i / 4, c = [x + Math.cos(ang) * len * f, h + 0.04 * Math.sin(f * 2.4) - f * 0.02 + j * 0.012, z + Math.sin(ang) * len * f]; leaf(c, rnd() * 6.3, 0.028, 0.013, 0.014, rnd() > 0.5 ? 0xffc61a : 0xffa80f, 1); }
      }
    }
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('aCol', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aBend', new THREE.Float32BufferAttribute(bend, 1)); return g;
}

export function createGrass(q, U, rnd) {
  const d = q.density, sd = Math.sqrt(d);
  const meshes = [], rings = [];
  const add = (geo, mat, N, size, inner, shift) => {
    geo.instanceCount = N * N;
    const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.receiveShadow = true; m.castShadow = false; meshes.push(m);
    rings.push({ u: mat.uniforms.uRing.value, hole: mat.uniforms.uHole.value, inner, outer: size / 2, shift });
  };
  const uni = (N, size, wide) => ({ uRing: { value: new THREE.Vector4() }, uHole: { value: new THREE.Vector2() }, uN: { value: N }, uStep: { value: size / N }, uWide: { value: wide } });
  // [instances per side, patch size m, blades per tuft, blade profile, width, inner radius, forward shift]
  const tiers = [
    [Math.round(205 * sd), 38, 4, [0, 0.34, 0.63, 0.88], 1 / Math.pow(d, 0.4), 0, 15],
    [Math.round(168 * sd), 118, 3, [0, 0.55, 1], 3.4 / Math.pow(d, 0.4), 17.5, 15],
    [Math.round(108 * sd), 360, 3, [0, 0.55, 1], 13 / Math.pow(d, 0.4), 55, 15],
  ];
  tiers.forEach(([N, size, blades, ts, wide, inner, shift], i) => {
    const mat = litMaterial(U, uni(N, size, wide), GRASS_V, GRASS_F);
    // the mid ring shares the near ring's centre so their edges meet; the far ring reaches a little further ahead
    add(tuft(blades, ts), mat, N, size, inner, i === 2 ? 75 : shift);
  });
  const flowers = [Math.round(46 * sd), 50];
  for (let kind = 0; kind < 3; kind++) {
    const mat = litMaterial(U, Object.assign(uni(flowers[0], flowers[1], 1), { uKind: { value: kind } }), FLOWER_V, FLOWER_F);
    add(flowerGeo(kind, rnd), mat, flowers[0], flowers[1], 0, 20);
  }
  const blades = tiers.reduce((s, t) => s + t[0] * t[0] * t[2], 0);
  const update = (cam, fx, fz) => {
    for (const r of rings) { r.u.set(cam.x + fx * r.shift, cam.z + fz * r.shift, r.inner, r.outer); r.hole.set(cam.x + fx * 15, cam.z + fz * 15); }
  };
  return { meshes, update, blades };
}
