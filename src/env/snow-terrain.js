// Snow material (subsurface shadow tint, sastrugi, tracks, black ice, glints), terrain and distant ridges.
import * as THREE from 'three';
import { ridged, fbm, smooth } from '../lib/noise.js';
import { GLSL_TN, GLSL_TN3 } from './snow-noise.js';
import { GLSL_CREEK } from './snow-world.js';
import { TRACK_SIZE } from './snow-tex.js';

/** MeshStandardMaterial patched into snow. ground = tracks, sastrugi and the creek. */
export function snowMaterial(U, { ground = false, tracks = null, params = {} } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xdbe6fb, roughness: 0.82, metalness: 0, ...params });
  m.onBeforeCompile = (s) => {
    s.uniforms.uN2 = U.noise.uN2; s.uniforms.uN3 = U.noise.uN3; s.uniforms.uTime = U.uTime; s.uniforms.uSunDir = U.uSunDir; if (ground) s.uniforms.uTracks = { value: tracks };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
      .replace('#include <fog_vertex>', `#include <fog_vertex>
 { vec4 wp=vec4(transformed,1.);
 #ifdef USE_INSTANCING
  wp=instanceMatrix*wp;
 #endif
  vWP=(modelMatrix*wp).xyz; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWP; uniform float uTime; uniform vec3 uSunDir;
${GLSL_TN}${ground ? '' : GLSL_TN3}
${ground ? `uniform sampler2D uTracks; ${GLSL_CREEK}
float sast(vec2 p){ vec2 w=vec2(.93,.36); float u=dot(p,w), v=dot(p,vec2(-w.y,w.x)); float warp=n2(p*.21)*2.6;
 float a=1.-abs(n2(vec2(u*.32,v*1.55+warp))*2.-1.); float b=1.-abs(n2(vec2(u*1.1+7.,v*5.2+warp*2.))*2.-1.);
 float patchy=smoothstep(.25,.75,n2(p*.075+31.));
 return (a*a*a*.085+b*b*.018)*(.15+patchy)+n2(p*2.1)*.02+n2(p*13.)*.006; }
float track(vec2 p){ vec2 uv=p/${TRACK_SIZE.toFixed(1)}+.5; return textureLod(uTracks,uv,0.).r; }` : ''}
float gIce=0.; float gTrack=0.; float gShade=1.;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
 float dist=length(cameraPosition-vWP);
 diffuseColor.rgb*=.93+.1*n2(vWP.xz*.09)+.04*n2(vWP.xz*1.3);
${ground ? '' : ' diffuseColor.rgb*=.82+.3*n2(vWP.xz*9.+vWP.y*5.);'}
${ground ? ` {
  float cd=abs(vWP.x-creekX(vWP.z)); float bank=smoothstep(3.6,2.2,cd+n2(vWP.xz*.9)*1.2-.6);
  gIce=bank*smoothstep(.40,.52,n2(vWP.xz*.23)*.7+n2(vWP.xz*.9)*.3);
  vec3 ice=vec3(.004,.014,.032)+vec3(.012,.05,.085)*pow(n2(vWP.xz*1.6),3.);
  float cr=1.-smoothstep(.0,.035,abs(n2(vWP.xz*.8+n2(vWP.xz*2.)*.6)-.5)); ice+=vec3(.12,.22,.34)*cr*.5;
  ice=mix(ice,vec3(.35,.45,.65),smoothstep(.55,.9,n2(vWP.xz*4.))*.25);
  diffuseColor.rgb=mix(diffuseColor.rgb,ice,gIce);
  gTrack=dist<130.?track(vWP.xz)*(1.-bank):0.;
  diffuseColor.rgb*=mix(vec3(1.),vec3(.62,.72,.92),gTrack*.75);
 }` : ''}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=mix(roughnessFactor,.1,smoothstep(.9,1.,gIce));')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
 { vec3 g=vec3(0.); float fade=1./(1.+dist*dist*.00035);
${ground ? `  if(dist<190.&&gIce<.99){ vec2 p=vWP.xz; float e=.045+dist*.0012; float h0=sast(p);
   g.xz=vec2(sast(p+vec2(e,0.))-h0, sast(p+vec2(0.,e))-h0)/e*fade*1.35;
   if(dist<90.){ float et=.095; float t0=gTrack; g.xz-=vec2(track(p+vec2(et,0.))-t0, track(p+vec2(0.,et))-t0)/et*.085; }
   g.xz*=1.-gIce; }` : `  float e=.02; float h0=n3(vWP*7.)*.035+n3(vWP*23.)*.008; vec3 px=vWP+vec3(e,0,0), pz=vWP+vec3(0,0,e); g=vec3(n3(px*7.)*.035+n3(px*23.)*.008-h0, 0., n3(pz*7.)*.035+n3(pz*23.)*.008-h0)/e*fade;`}
  gShade=clamp(1.+dot(g.xz,vec2(.45,-.9))*${ground ? '1.5' : '0.'},.55,1.6);
  normal=normalize(normal-(viewMatrix*vec4(g,0.)).xyz); }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
 {
  float lit=clamp(dot(reflectedLight.directDiffuse,vec3(.2,.3,.5))*4.5,0.,1.);
  vec3 V=normalize(cameraPosition-vWP);
  // light scattered back out of the pack: deep blue where the moon does not reach, violet at the shadow edge
  float soft=n2(vWP.xz*.035);
  totalEmissiveRadiance+=mix(vec3(.006,.019,.056),vec3(.014,.015,.060),soft)*(1.-lit*.8)*(1.-gIce)*gShade;
${ground ? '' : `  { float lump=n3(vWP*9.)*.65+n3(vWP*27.)*.35; totalEmissiveRadiance*=.45+1.15*lump; totalEmissiveRadiance+=vec3(.05,.11,.27)*pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.); }`}
  totalEmissiveRadiance+=vec3(.022,.012,.05)*lit*(1.-lit)*1.6;
  // ice mirrors the sky
  float fr=pow(1.-clamp(V.y,0.,1.),4.);
  totalEmissiveRadiance+=gIce*mix(vec3(.002,.008,.022),vec3(.025,.085,.13),fr)*(1.+n2(vWP.xz*.35+uTime*.02));
${ground ? `  // spindrift: thin powder snaking low over the pack on the wind, in gusting fronts
  if(dist<110.&&gIce<.9){
   vec2 p=vWP.xz; float u=dot(p,vec2(.93,.36))-uTime*3.4, v=dot(p,vec2(-.36,.93));
   v+=sin(dot(p,vec2(.93,.36))*.23-uTime*1.1)*1.3+n2(p*.085+vec2(uTime*.05,0.))*7.;
   float gust=smoothstep(.46,.74,n2(vec2(u*.045,v*.12)));
   float snake=smoothstep(.52,.86,n2(vec2(u*.17,v*1.25)))*(.45+1.1*n2(vec2(u*.8-uTime*1.3,v*4.2)));
   float drift=gust*snake*(1.-gIce)*(1.-smoothstep(55.,110.,dist));
   totalEmissiveRadiance+=vec3(.085,.135,.27)*drift*(.55+.9*lit);
  }` : ''}
  // glints: one tilted crystal per cell, cells grow with distance so they stay near pixel size
  if(dist<170.&&gIce<.5){
   float lv=log2(max(dist*.0042,.022)); float fl=floor(lv), bl=lv-fl; float spark=0.; vec3 hue=vec3(1.);
   vec3 H=normalize(uSunDir+V);
   for(int i=0;i<2;i++){
    float cell=exp2(fl+float(i)); vec3 q=vWP/cell; vec3 id=floor(q); vec2 h=h22(id.xz+id.y*17.3); float h3=h21(id.xz*1.7+31.+id.y);
    vec3 cen=id+.3+.4*vec3(h.x,h3,h.y); float d=length((q-cen).xz);
    vec3 mn=normalize(vec3(h.x-.5,.55,h.y-.5));
    float sp=pow(max(dot(mn,H),0.),260.)*3.;
    float view=fract(h3*13.7+dot(V,vec3(9.1,5.3,11.7)));
    sp+=smoothstep(.91,1.,view)*step(.66,h3)*1.6;
    sp*=(1.-smoothstep(.07,.2,d))*(.65+.35*sin(uTime*(2.+h.x*5.)+h.y*30.));
    float w=i==0?1.-bl:bl; spark+=sp*w; if(sp>.05) hue=.75+.25*cos(6.283*(h3*3.+vec3(0.,.33,.67)));
   }
   totalEmissiveRadiance+=hue*vec3(.75,.88,1.2)*spark*(.30+1.0*lit)*9.5*(1.-smoothstep(90.,170.,dist));
  }
 }`);
  };
  m.customProgramCacheKey = () => 'snow' + ground;
  return m;
}

/** Ring of low mountains far outside the playable area: snowfields above, forest speckle below. */
export function makeRidges(U) {
  const NA = 640, radii = [900, 950, 1000, 1045, 1085, 1125, 1170, 1215, 1265, 1315, 1370, 1425, 1485, 1545, 1610, 1675, 1740, 1810, 1885, 1960, 2040, 2120, 2200, 2285, 2375, 2470, 2580, 2700, 2850];
  const pos = [], col = [], idx = [];
  radii.forEach((r, j) => {
    for (let i = 0; i <= NA; i++) {
      const a = (i / NA) * 6.2831853, x = Math.cos(a) * r, z = Math.sin(a) * r;
      const near = smooth(1060, 1400, r) * (35 + ridged(x * 0.0035 + 3, z * 0.0035, 6) * 150), far = smooth(1550, 2150, r) * Math.pow(ridged(x * 0.0019 - 7, z * 0.0019 + 2, 7), 1.25) * 430;
      const y = -60 + smooth(940, 1140, r) * 40 + near + far - smooth(2550, 2850, r) * 220;
      pos.push(x, y, z);
      const tree = 1 - smooth(45, 180, y + (fbm(x * 0.008, z * 0.008, 3) - 0.5) * 190);
      col.push(0.6 - tree * 0.56, 0.7 - tree * 0.63, 0.92 - tree * 0.8);
    }
  });
  for (let j = 0; j < radii.length - 1; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i, b = a + 1, c = a + NA + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uN2 = U.noise.uN2; s.uniforms.uN3 = U.noise.uN3;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <fog_vertex>', '#include <fog_vertex>\n vWP=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP;\n${GLSL_TN}${GLSL_TN3}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
 { float forest=1.-smoothstep(.12,.45,vColor.b); float t=n2(vWP.xz*.19)*.6+n2(vWP.xz*.5)*.4; diffuseColor.rgb*=mix(1., .45+1.5*smoothstep(.45,.8,t), forest); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
 {
  vec3 wn=inverseTransformDirection(normal,viewMatrix);
  vec3 p=vWP*vec3(.019,.008,.019);
  float e=.25; float h0=fbm3(p);
  vec3 gr=vec3(fbm3(p+vec3(e,0,0))-h0, 0., fbm3(p+vec3(0,0,e))-h0)/e;
  wn=normalize(wn-gr*1.5);
  float rock=smoothstep(.30,.52,1.-wn.y+(fbm3(vWP*vec3(.05,.11,.05))-.5)*.55)*smoothstep(.2,.6,vColor.b);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.045,.055,.10)*(.5+1.3*n2(vec2((vWP.x+vWP.z)*.09,vWP.y*.3))),rock*.9);
  normal=normalize((viewMatrix*vec4(wn,0.)).xyz);
 }`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n totalEmissiveRadiance+=vec3(.004,.012,.04)*(.4+diffuseColor.b);');
  };
  m.customProgramCacheKey = () => 'ridge';
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; return mesh;
}
