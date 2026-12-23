// Shared materials: ground, plants and stone, and the camera-following tufts and pebbles.
import * as THREE from 'three';
import { GLSL_NOISE } from '../lib/noise.js';
import { GLSL_NZ2 } from './meadow-noise.js';
import { GRID, CELL, HALF } from './desert-field.js';

const LIT = /* glsl */`
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
uniform vec3 uSunDir, uSunCol, uSkyAmb, uGndAmb, uCamPos; uniform float uTime;
`;

export function litMaterial(U, extra, vertexShader, fragmentShader, opts = {}) {
  const uniforms = Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.lights), U, extra);
  return new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, lights: true, ...opts });
}

// ---------------------------------------------------------------- ground
const GROUND_V = /* glsl */`
#include <common>
#include <shadowmap_pars_vertex>
attribute vec3 aMask; varying vec3 vW; varying vec3 vN; varying vec3 vM;
void main(){
 vec4 worldPosition=modelMatrix*vec4(position,1.); vW=worldPosition.xyz; vN=normal; vM=aMask;
 vec4 mvPosition=viewMatrix*worldPosition; vec3 transformedNormal=normalMatrix*normal;
 gl_Position=projectionMatrix*mvPosition;
 #include <shadowmap_vertex>
}`;

const GROUND_F = LIT + GLSL_NOISE + GLSL_NZ2 + /* glsl */`
varying vec3 vW; varying vec3 vN; varying vec3 vM;
// cell pattern: x distance to the nearest point, y gap to the second, z id, plus the offset from the point
vec3 cells(vec2 p, out vec2 off){ vec2 i=floor(p), f=fract(p); float a=9., b=9., id=0.; off=vec2(0.);
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y), r=g+h22(i+g)*.9-f; float d=dot(r,r); if(d<a){ b=a; a=d; id=h21(i+g+7.1); off=-r; } else if(d<b) b=d; }
 return vec3(sqrt(a), sqrt(b)-sqrt(a), id); }
// 1 while a feature of this size is larger than a couple of pixels
float keep(float perPixel){ return 1.-smoothstep(.25,.6,perPixel); }
void main(){
 vec2 p=vW.xz; vec3 V=uCamPos-vW; float dist=length(V); V/=dist;
 vec3 n=normalize(vN);
 float px=max(length(fwidth(p)),1e-4); // metres per pixel
 float big=nz2(p*.011)*.6+nz2(p*.031+9.)*.4, mid=nz2(p*.093+3.)*.6+nz2(p*.27)*.4;
 // cream and apricot sand, with sage-grey soil where the scrub grows and rust where iron shows
 vec3 alb=mix(vec3(.55,.33,.19), vec3(.74,.53,.32), smoothstep(.3,.72,big));
 float soil=smoothstep(.52,.68,nz2(p*.024+41.)*.65+nz2(p*.09)*.35);
 alb=mix(alb, vec3(.30,.235,.155), soil*.75);
 alb=mix(alb, vec3(.42,.21,.13), smoothstep(.62,.8,nz2(p*.017+77.))*.35);
 alb*=.84+.32*mid;
 float grain=mix(1., .86+.28*nz2(p*7.), keep(px*7.));
 alb*=grain;
 // wind ripples: phase based, faded before the period nears two pixels
 float warp=nz2(p*.21)*8.+nz2(p*.055)*13.+nz2(p*.7)*2.;
 float ph=dot(p,vec2(.82,.57))*9.5+warp;
 float rk=(1.-smoothstep(.6,1.5,fwidth(ph)))*smoothstep(.32,.68,nz2(p*.06+55.))*(1.-soil*.8)*(1.-vM.x)*(1.-vM.z);
 float rs=sin(ph+sin(ph)*.5);
 n=normalize(n+vec3(.82,0.,.57)*cos(ph)*.16*rk);
 alb*=1.+rs*.035*rk;
 // broader sand streaks that survive at distance
 float ph2=dot(p,vec2(.82,.57))*1.15+warp*.6;
 float rk2=(1.-smoothstep(.6,1.6,fwidth(ph2)))*(1.-vM.z);
 n=normalize(n+vec3(.82,0.,.57)*cos(ph2)*.07*rk2);
 alb*=1.+.05*sin(ph2)*rk2;
 // scrub litter and low weeds: olive and grey clumps that carry the planting into the distance
 float clump=smoothstep(.60,.76,nz2(p*.34+50.)*.7+nz2(p*1.05)*.3)*smoothstep(.3,.62,nz2(p*.045+12.))*keep(px*.3)*(1.-vM.x)*(1.-vM.z);
 alb=mix(alb, mix(vec3(.13,.15,.055),vec3(.27,.26,.14),nz2(p*1.7)), clump*.8);
 alb=mix(alb, vec3(.30,.25,.12), (1.-keep(px*.3))*smoothstep(.3,.7,nz2(p*.045+12.))*.3*(1.-vM.z));
 // desert pavement: sparse grit in patches, mixed sizes and tones, gone before a stone nears two pixels
 if(vM.y>.01){ float k=1.-smoothstep(.2,.45,px*9.);
  float patch_=smoothstep(.42,.72,nz2(p*.8+21.)*.7+nz2(p*2.3)*.3)*vM.y;
  alb*=1.-.05*patch_; // their tone once they are too small to draw
  if(k>0. && patch_>0.){ vec2 off; vec3 c=cells(p*6.+(vec2(nz2(p*7.),nz2(p*7.+5.))-.5)*1.1,off);
   float h=fract(c.z*17.3), rad=.09+.25*h*h;
   float stone=(1.-smoothstep(rad*.55,rad+px*6.,c.x+(nz2(p*21.)-.5)*.2))*step(.55,fract(c.z*7.1))*k*patch_;
   vec3 sc=alb*mix(vec3(.66,.62,.64), vec3(1.16,1.12,1.06), fract(c.z*31.7));
   alb=mix(alb,sc,stone);
   n=normalize(n+vec3(off.x,0.,off.y)*.6*stone); } }
 // wash bed: pale silt broken into curled plates
 if(vM.x>.01){ vec3 silt=mix(vec3(.46,.38,.30),vec3(.60,.52,.42),nz2(p*.6))*grain;
  float k=keep(px*1.7); vec2 off; vec3 c=cells(p*1.7+vec2(nz2(p*3.),nz2(p*3.+5.))*.35,off);
  float wet=smoothstep(.42,.66,nz2(p*.05+13.));
  float crack=(1.-smoothstep(.015,.05+px*2.,c.y))*k*wet;
  silt*=1.-.62*crack; silt*=1.+(c.z-.5)*.24*k*wet;
  silt*=1.+smoothstep(.16,.04,c.y)*.22*k*wet*(1.-crack);
  float streak=nz2(vec2(p.x*.13,p.y*1.3));
  silt*=mix(1.,.8+.4*streak,keep(px*1.3)*(1.-wet));
  alb=mix(alb,silt,vM.x); n=normalize(n+vec3(off.x,0.,off.y)*.35*k*wet*vM.x); }
 // granite: warm grey with dark varnish, joints and lichen
 if(vM.z>.01){ vec2 rp=p+vec2(vW.y*.7,-vW.y*.45);
  float s=nz2(rp*.11)*.55+nz2(rp*.34)*.3+nz2(rp*1.1)*.15*keep(px*1.1)+.07*(1.-keep(px*1.1));
  vec3 rock=mix(vec3(.26,.135,.11),vec3(.58,.36,.24),smoothstep(.32,.68,s));
  float j=abs(nz2(rp*.23+31.)-.5)+abs(nz2(rp*.9+3.)-.5)*.16;
  rock*=1.-.4*(1.-smoothstep(.02,.05+px*.25,j))*keep(px*.3);
  n=normalize(n+vec3(nz2(rp*.55)-.5,0.,nz2(rp*.55+9.)-.5)*1.3*keep(px*.55));
  float grit=keep(px*6.); rock*=mix(1.,.78+.44*nz2(rp*6.),grit);
  rock=mix(rock,vec3(.36,.33,.12),smoothstep(.66,.84,nz2(rp*.6+19.))*.5);
  alb=mix(alb,rock,vM.z*(.75+.25*smoothstep(.3,.6,nz2(p*.2+4.)))); }
 float sh=getShadowMask();
 float ndl=max(dot(n,uSunDir),0.);
 // grazing light on a flat: lift it a little so the lit sand stays pale
 float lit=mix(ndl,.30+ndl*.55,.5);
 vec3 amb=mix(uGndAmb,uSkyAmb,n.y*.6+.4);
 vec3 col=alb*(uSunCol*lit*sh+amb);
 float back=pow(max(dot(-V,uSunDir),0.),4.);
 col+=alb*uSunCol*back*sh*.35;
 // gusts: thin pale veils of sand running downwind over the flats
 vec2 wp=vec2(dot(p,vec2(.82,.57)), dot(p,vec2(-.57,.82)));
 float gust=smoothstep(.56,.80,nz2(vec2((wp.x-uTime*6.)*.028, wp.y*.06)));
 float str=nz2(vec2((wp.x-uTime*8.)*.12, wp.y*.8+nz2(wp*.04)*4.));
 gust*=smoothstep(.35,.8,str)*(1.-vM.z)*keep(px*.5);
 col=mix(col, vec3(.95,.66,.46)*(.35+.65*sh), gust*.18);
 gl_FragColor=vec4(col,1.);
}`;

export const groundMaterial = (U) => litMaterial(U, {}, GROUND_V, GROUND_F);

// ---------------------------------------------------------------- plants and stone
// aCol albedo; aData: x rib phase, y spine glow, z sway, w radius of a thin stem (0 for solid parts)
const PLANT_V = /* glsl */`
#include <common>
#include <shadowmap_pars_vertex>
attribute vec3 aCol; attribute vec4 aData; uniform float uTime, uPix;
varying vec3 vW; varying vec3 vN; varying vec3 vC; varying vec3 vO; varying vec2 vD;
void main(){
 vec3 transformed=position;
 vec4 wp=vec4(transformed,1.); vec3 nn=normal; vec3 tint=vec3(1.);
 #ifdef USE_INSTANCING
  wp=instanceMatrix*wp; mat3 im=mat3(instanceMatrix); nn=im*(nn/vec3(dot(im[0],im[0]),dot(im[1],im[1]),dot(im[2],im[2])));
 #endif
 #ifdef USE_INSTANCING_COLOR
  tint=instanceColor;
 #endif
 wp=modelMatrix*wp; nn=normalize(mat3(modelMatrix)*nn);
 // stems never get thinner than about a pixel and a half
 if(aData.w>0.){ float d=distance(wp.xyz,cameraPosition); wp.xyz+=nn*max(0., d*uPix/projectionMatrix[1][1]-aData.w); }
 wp.x+=sin(uTime*1.7+wp.x*.31+wp.z*.23)*.07*aData.z; wp.z+=cos(uTime*1.3+wp.z*.29)*.05*aData.z;
 vec4 worldPosition=wp; vW=wp.xyz; vN=nn; vC=aCol*tint; vD=aData.xy; vO=position;
 vec4 mvPosition=viewMatrix*worldPosition; vec3 transformedNormal=normalize(mat3(viewMatrix)*nn);
 gl_Position=projectionMatrix*mvPosition;
 #include <shadowmap_vertex>
}`;

const PLANT_F = LIT + GLSL_NOISE + /* glsl */`
varying vec3 vW; varying vec3 vN; varying vec3 vC; varying vec3 vO; varying vec2 vD;
void main(){
 vec3 n=normalize(vN), V=uCamPos-vW; float dist=length(V); V/=dist;
 if(!gl_FrontFacing && abs(vD.y-.12)>.002) n=-n;
 vec3 alb=vC;
 float px=length(fwidth(vW));
 float spine=vD.y;
 // mottling on the skin, bark and rock
 alb*=mix(1., .72+.56*n3(vW*3.3), 1.-smoothstep(.1,.3,px*3.3));
 alb*=.85+.3*n3(vW*.7);
 alb*=1.+(n3(vW*15.)-.5)*.42*(1.-smoothstep(.2,.5,px*15.));
 float crest=0., dots=0.;
 if(vD.x!=0.){ float rk=1.-smoothstep(1.1,2.4,fwidth(vD.x)); float c=cos(vD.x); crest=pow(max(c,0.),6.)*rk; alb*=1.+(c*.30-(1.-c)*(1.-c)*.07)*rk;
  // spine clusters in rows along the crests
  float ds=1.-smoothstep(.15,.4,px*9.);
  if(ds>0. && spine>.5){ vec2 q=vec2((fract(vD.x/6.2832+.5)-.5)*.15, (fract(vO.y*13.)-.5)/13.); float r=length(q);
   dots=(1.-smoothstep(.008,.008+px,r))*ds; float halo=(1.-smoothstep(.009,.026,r+abs(q.x*q.y)*30.))*ds;
   alb=mix(alb,vec3(.48,.38,.17),halo*.55); alb=mix(alb,vec3(.16,.09,.04),dots*.8); dots=halo; } }
 float sh=getShadowMask();
 float ndl=dot(n,uSunDir);
 vec3 amb=mix(uGndAmb,uSkyAmb,n.y*.5+.5);
 // foot of each plant sits in its own shade
 float ao=mix(.55,1.,smoothstep(0.,.9,vO.y));
 vec3 col=alb*(uSunCol*clamp(ndl*.85+.15,0.,1.)*sh + amb*ao);
 // spines: a gold halo on the outline, strongest against the light
 float fr=pow(1.-abs(dot(n,V)),2.2);
 float back=pow(max(dot(-V,uSunDir),0.),2.);
 col+=vec3(1.,.72,.26)*uSunCol*.7*spine*sh*(fr*fr*mix(.3,1.,smoothstep(3.,28.,dist))*(.15+.5*smoothstep(-.35,.45,ndl)+back*.9)+crest*.03+dots*.2);
 col+=vec3(.55,.5,.75)*uSkyAmb*spine*fr*.5;
 col+=alb*uSunCol*sh*back*.5*step(.001,vD.y+.0);
 gl_FragColor=vec4(col,1.);
}`;

export const plantMaterial = (U, side = THREE.FrontSide) => litMaterial(U, {}, PLANT_V, PLANT_F, { side });

// ---------------------------------------------------------------- dry tufts and pebbles that follow the view
const WRAP_V = /* glsl */`
#include <common>
#include <shadowmap_pars_vertex>
attribute vec3 aCol; attribute vec4 aData; uniform float uTime, uN, uStep, uStone, uPix; uniform highp sampler2D uHeight; uniform vec3 uCamPos, uFwd;
varying vec3 vW; varying vec3 vN; varying vec3 vC; varying vec3 vO; varying vec2 vD;
${GLSL_NOISE}
${GLSL_NZ2}
float hAt(vec2 p){ vec2 f=clamp((p+${HALF}.)/${CELL}., vec2(0.), vec2(${GRID - 1}.-.001)); ivec2 i=ivec2(f); f-=vec2(i);
 float a=texelFetch(uHeight,i,0).r, b=texelFetch(uHeight,i+ivec2(1,0),0).r, c=texelFetch(uHeight,i+ivec2(0,1),0).r, d=texelFetch(uHeight,i+ivec2(1,1),0).r;
 return f.x+f.y<=1. ? a+(b-a)*f.x+(c-a)*f.y : d+(c-d)*(1.-f.x)+(b-d)*(1.-f.y); }
void main(){
 int n=int(uN); vec2 id=vec2(gl_InstanceID%n, gl_InstanceID/n);
 vec2 centre=uCamPos.xz+uFwd.xz*uN*uStep*.3; vec2 cc=floor(centre/uStep); vec2 wc=mod(id-cc+uN*.5,uN)+cc-uN*.5;
 vec2 r=h22(wc*.7317+uStone*17.+3.), p=(wc+.5+(r-.5)*2.6)*uStep;
 float R=uN*uStep*.5, fade=1.-smoothstep(R*.65,R*.97,length(p-centre));
 // tufts gather in drifts, stones in patches
 float clump=nz2(p*.085+uStone*31.);
 float S=fade*smoothstep(0.,.18,clump-mix(.68,.45,uStone)+h21(wc)*.2)*(.35+1.3*h21(wc+4.))*step(.34,h21(wc*1.37+9.));
 if(S<.02){ gl_Position=vec4(2.,2.,2.,1.); return; }
 float a=r.x*6.283; mat2 M=mat2(cos(a),sin(a),-sin(a),cos(a));
 vec3 q=position*S; q.xz=M*q.xz; vec3 nq=normal; nq.xz=M*nq.xz;
 vec3 wp=vec3(p.x,hAt(p)-.02,p.y)+q;
 if(aData.w>0.){ float d=distance(wp,cameraPosition); wp+=nq*max(0., d*uPix/projectionMatrix[1][1]-aData.w*S); }
 wp.x+=sin(uTime*2.3+p.x*.6)*.06*aData.z*S;
 vW=wp; vN=nq; vC=aCol*(.75+.5*r.y); vD=aData.xy; vO=vec3(position.y*S*3.);
 vec4 worldPosition=vec4(wp,1.); vec4 mvPosition=viewMatrix*worldPosition; vec3 transformedNormal=normalMatrix*vec3(0.,1.,0.);
 gl_Position=projectionMatrix*mvPosition;
 #include <shadowmap_vertex>
}`;

export const wrapMaterial = (U, N, step, stone) => litMaterial(U, { uN: { value: N }, uStep: { value: step }, uStone: { value: stone } }, WRAP_V, PLANT_F, { side: THREE.DoubleSide });
