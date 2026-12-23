// Monsoon sky: storm wall with rain curtains, slow lightning and a partial rainbow; far volcanic ranges; dust.
import * as THREE from 'three';
import { GLSL_NOISE, fbm, ridged, smooth } from '../lib/noise.js';
import { GLSL_NZ2, GLSL_NZ3 } from './meadow-noise.js';
import { STORM_DIR, azDir } from './desert-field.js';

const SKY_F = /* glsl */`
uniform vec3 uSunDir, uStormDir; uniform float uTime; varying vec3 vD;
${GLSL_NOISE}
${GLSL_NZ2}
${GLSL_NZ3}
float fb(vec3 p){ return nz3(p)*.5+nz3(p*2.07+7.1)*.27+nz3(p*4.3+3.3)*.15+nz3(p*8.9+1.7)*.08; }
void main(){
 vec3 d=normalize(vD); float y=d.y, mu=max(dot(d,uSunDir),0.);
 vec2 h=normalize(d.xz+1e-5), st=normalize(uStormDir.xz), sn=normalize(uSunDir.xz);
 float ds=acos(clamp(dot(h,st),-1.,1.)); // angle from the storm's centre
 float toSun=dot(h,sn)*.5+.5;
 // clear side: warm cream low down, slate blue above
 vec3 horiz=mix(vec3(.46,.47,.60), vec3(1.35,.86,.42), pow(toSun,2.4));
 vec3 c=mix(horiz, vec3(.30,.44,.66), smoothstep(.02,.24,y));
 c=mix(c, vec3(.075,.14,.34), smoothstep(.18,.75,y));
 c+=vec3(1.5,.92,.40)*(pow(mu,8.)*.45+pow(mu,80.)*.9);
 // broken gold cumulus on the clear side
 if(y>.01&&y<.55){
  vec3 p=vec3(d.x*3.,y*9.,d.z*3.)+vec3(uTime*.006,0.,uTime*.003);
  float k=smoothstep(.54,.72,fb(p+20.))*smoothstep(.04,.11,y)*(1.-smoothstep(.3,.52,y))*smoothstep(.7,1.5,ds);
  if(k>.002){ float lit=clamp((fb(p+20.)-fb(p+20.+uSunDir*.22))*3.+.45,0.,1.);
   vec3 cc=mix(vec3(.22,.17,.33), mix(vec3(.90,.62,.56),vec3(1.7,1.05,.48),pow(toSun,2.)), lit);
   c=mix(c,cc,k*.95); }
 }
 float disc=smoothstep(.99950,.99972,dot(d,uSunDir));
 c+=vec3(30.,19.,8.)*disc;
 // ---- the storm
 float rag=fb(vec3(h*2.3, y*3.+uTime*.004))-.5;
 float edge=1.75-ds+rag*1.25; // positive inside the storm's span
 float wallK=smoothstep(-.02,.22,edge);
 if(wallK>0.){
  float top=.62+.30*smoothstep(1.5,0.,ds)+rag*.5;
  float base=.105+.035*(nz2(h*3.+vec2(uTime*.007))-.5)+.035*(nz2(h*11.+7.)-.5);
  // under the base: rain-cooled air, curtains hanging and slanting with the wind
  float under=wallK*(1.-smoothstep(base+.03,base+.07,y));
  if(under>0.){
   float below=clamp((base-y)/base,0.,1.);
   vec3 air=mix(vec3(.115,.105,.205), vec3(.30,.24,.33), below*below);
   air=mix(air, vec3(.80,.55,.42), smoothstep(.75,0.,edge)*.75+pow(below,5.)*.35); // light leaking under the far edge
   float lean=(base-y)*.9; vec2 sh=vec2(h.x*cos(lean)-h.y*sin(lean), h.x*sin(lean)+h.y*cos(lean)); // the circle turned a little with height
   float col=smoothstep(.36,.68,nz2(sh*4.6+vec2(uTime*.006))*.7+nz2(sh*11.+vec2(y*2.,y*1.4))*.3);
   float fine=1.-smoothstep(.3,.9,length(fwidth(sh))*46.);
   float streak=mix(.5,nz2(sh*46.+vec2(y*5.+uTime*.2,y*3.5)),fine);
   float hang=col*smoothstep(-.02,.9,1.-below*(.35+.5*nz2(sh*7.+3.)));
   air=mix(air, vec3(.052,.058,.115)*(.7+.6*streak), hang*.92);
   air*=1.+(streak-.5)*.22;
   c=mix(c,air,under);
  }
  vec3 p=vec3(d.x*3.4, y*6.5, d.z*3.4)+vec3(uTime*.005,-uTime*.002,0.);
  vec3 wp=p+vec3(nz3(p*1.3),nz3(p*1.3+9.),nz3(p*1.3+17.))*.45;
  float m=fb(wp), m2=fb(wp+vec3(0.,.22,0.)+uSunDir*.12);
  float puff=abs(nz3(wp*3.1+5.)*2.-1.)*.65+abs(nz3(wp*6.7+2.)*2.-1.)*.35; // cauliflower edges
  m+=(puff-.35)*.22; m2+=(puff-.35)*.08;
  float body=smoothstep(base-.015,base+.045,y)*(1.-smoothstep(top-.22,top+.08,y+(.5-m)*.55));
  float k=wallK*body;
  // towers: dark slate belly, violet grey mass, bright crests where the sun reaches over
  float up=clamp((y-base)/(top-base),0.,1.);
  vec3 cc=mix(vec3(.026,.031,.062), vec3(.115,.085,.19), smoothstep(.02,.55,up+(m-.5)*.9));
  cc=mix(cc, vec3(.26,.22,.36), smoothstep(.35,.95,up+(m-.5)*1.4));
  float relief=clamp((m-m2)*5.,-1.,1.);
  cc*=1.+relief*.55;
  cc+=vec3(.55,.34,.24)*max(relief,0.)*smoothstep(.2,.8,up)*.55;
  // the edge facing the sun is rimmed with gold
  float rim=(1.-smoothstep(.02,.5,edge+(m-.5)*.6))*smoothstep(base,base+.1,y);
  float crown=smoothstep(top-.28,top-.02,y+(.5-m)*.55);
  cc+=vec3(1.35,.82,.45)*(rim*.85+crown*.55)*(.4+.8*max(relief,0.));
  // shelf along the cloud base
  float shelf=exp(-pow((y-base-.012)*55.,2.));
  cc=mix(cc,vec3(.020,.024,.050),shelf*.75);
  cc+=vec3(.20,.13,.20)*exp(-pow((y-base-.05)*48.,2.))*smoothstep(.35,.7,nz2(h*9.+vec2(y*30.,y*23.)));
  c=mix(c,cc,k);
  // ---- silent lightning: one soft glow every 9 to 14 seconds
  float slot=floor(uTime/11.5), tl=uTime-slot*11.5-h11(slot+3.)*2.8;
  if(tl>0.&&tl<4.){
   float env=smoothstep(0.,.3,tl)*exp(-tl*1.5)*(1.+.35*smoothstep(.55,.85,tl)*exp(-(tl-.85)*(tl-.85)*9.));
   float a=(h11(slot+11.)-.5)*1.3; vec2 ld=vec2(st.x*cos(a)-st.y*sin(a), st.x*sin(a)+st.y*cos(a));
   vec3 lp=normalize(vec3(ld.x, .17+h11(slot+23.)*.2, ld.y));
   vec3 q=d-lp; float r2=dot(q,q);
   float glow=exp(-r2*22.)+.35*exp(-r2*5.);
   c+=vec3(.62,.52,1.05)*env*glow*(.35+1.4*smoothstep(.45,.75,fb(p*1.7+slot)))*wallK*1.5;
  }
 }
 // ---- rainbow: 42 degrees round the point opposite the sun, only the part standing in the rain
 vec3 anti=-uSunDir; float ang=degrees(acos(clamp(dot(d,anti),-1.,1.)));
 float bow=(ang-40.2)/2.4;
 if(bow>-.6&&bow<1.6&&y>-.01){
  vec3 rc=clamp(vec3(1.-abs(bow-.82)*2.4, 1.-abs(bow-.52)*2.6, 1.-abs(bow-.18)*2.4),0.,1.);
  float part=smoothstep(.36,.66,nz2(h*3.1+vec2(y*5.,y*3.7))+.30*(1.-smoothstep(.05,.22,y)))*wallK*(1.-smoothstep(.30,.52,y));
  c+=rc*rc*.055*part*smoothstep(-.5,.1,bow)*(1.-smoothstep(1.,1.5,bow));
  float bow2=(ang-50.5)/3.; c+=vec3(.05,.03,.07)*part*.18*exp(-bow2*bow2*3.);
 }
 c=mix(c, c*vec3(.6,.45,.45), 1.-smoothstep(-.12,.0,y));
 gl_FragColor=vec4(c,1.);
}`;

export function createSky(U) {
  const mat = new THREE.ShaderMaterial({
    uniforms: Object.assign({ uStormDir: { value: STORM_DIR } }, U), side: THREE.BackSide, depthWrite: false,
    vertexShader: /* glsl */`varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.); gl_Position=p.xyww; }`,
    fragmentShader: SKY_F,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 24), mat);
  m.frustumCulled = false; m.renderOrder = 10; return m;
}

/** two rings of broken volcanic ranges, with open sky between the groups */
export function createRanges(U) {
  const group = new THREE.Group();
  const make = (R, hMax, seed, color, haze) => {
    const na = 720, nr = 9, pos = [], idx = [];
    for (let i = 0; i <= na; i++) {
      const a = (i / na) * Math.PI * 2, cx = Math.cos(a), cz = Math.sin(a);
      const mass = smooth(0.47, 0.62, fbm(cx * 2.6 + seed, cz * 2.6 + seed * 2, 3));
      const peak = ridged(cx * 7 + seed, cz * 7 - seed, 5), tooth = ridged(cx * 26, cz * 26 + seed, 4);
      const top = -12 + 18 * Math.min(1, mass * 6) + hMax * mass * (0.2 + 1.15 * peak * peak + 0.2 * tooth);
      for (let j = 0; j < nr; j++) {
        const t = j / (nr - 1), u = t < 0.6 ? t / 0.6 : 1 - (t - 0.6) / 0.4;
        const y = j === 0 || j === nr - 1 ? -30 : top * Math.pow(u, 1.35) * (1 + (j !== 5 ? (fbm(cx * 60 + j * 3, cz * 60, 3) - 0.5) * 0.45 : 0));
        const r = R - 260 + t * 430 + (fbm(cx * 34 + j * 1.7, cz * 34 + seed, 3) - 0.5) * 90 * (j % (nr - 1) ? 1 : 0);
        pos.push(cx * r, y, cz * r);
      }
    }
    for (let i = 0; i < na; i++) for (let j = 0; j < nr - 1; j++) { const a = i * nr + j, b = a + nr; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uSunDir: U.uSunDir, uColor: { value: new THREE.Color(...color) }, uHaze: { value: haze }, uStormDir: { value: STORM_DIR } }, side: THREE.DoubleSide,
      vertexShader: /* glsl */`varying vec3 vW; void main(){ vW=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
      fragmentShader: /* glsl */`uniform vec3 uSunDir,uColor,uStormDir; uniform float uHaze; varying vec3 vW;
${GLSL_NOISE}
void main(){
 vec3 n=normalize(cross(dFdx(vW),dFdy(vW))); if(dot(n,cameraPosition-vW)<0.) n=-n;
 float l=max(dot(n,uSunDir),0.);
 vec2 h=normalize(vW.xz);
 float gully=n2(vec2(atan(h.y,h.x)*130.+n2(vec2(vW.y*.03,h.x*20.))*3., vW.y*.012))*.65+n2(vec2(atan(h.y,h.x)*47., vW.y*.05))*.35;
 gully=mix(.5,gully,1.-smoothstep(.3,.8,fwidth(atan(h.y,h.x))*130.));
 vec3 c=uColor*(.6+.8*gully)*(.8+.4*n.y)+vec3(.28,.13,.06)*l*smoothstep(.3,.8,gully)*.7;
 float storm=smoothstep(-.3,.8,dot(h,normalize(uStormDir.xz)));
 vec3 air=mix(vec3(.42,.34,.36), vec3(.085,.085,.18), storm);
 float f=clamp(uHaze+(1.-smoothstep(0.,90.,vW.y))*.18,0.,.95);
 gl_FragColor=vec4(mix(c,air,f),1.); }`,
    });
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; group.add(m);
  };
  make(1650, 190, 3.3, [0.022, 0.013, 0.032], 0.02);
  make(2700, 300, 17.9, [0.028, 0.028, 0.075], 0.22);
  return group;
}

/** blowing sand low over the ground around the view, riding the height field */
export function createDust(q, U, rnd, grid, cell, half) {
  const n = Math.round(150 + 750 * q.density), pos = new Float32Array(n * 3), seed = new Float32Array(n);
  for (let i = 0; i < n; i++) { pos[i * 3] = rnd(); pos[i * 3 + 1] = rnd(); pos[i * 3 + 2] = rnd(); seed[i] = rnd(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false,
    vertexShader: /* glsl */`uniform float uTime, uFocusAmt; uniform highp sampler2D uHeight; uniform vec3 uSunDir; attribute float aSeed; varying float vA; varying vec3 vC;
void main(){ vec2 box=vec2(90.);
 vec2 p=position.xz*box+vec2(.82,.57)*uTime*(4.+aSeed*3.);
 p=mod(p-cameraPosition.xz+box*.5,box)-box*.5+cameraPosition.xz;
 ivec2 i=ivec2(clamp((p+${half}.)/${cell}.,vec2(0.),vec2(${grid - 1}.)));
 float gust=.5+.5*sin(dot(p,vec2(.82,.57))*.07-uTime*.9+sin(p.x*.031)*3.);
 float y=texelFetch(uHeight,i,0).r+.15+position.y*position.y*1.3*gust;
 vec4 mv=viewMatrix*vec4(p.x,y,p.y,1.); gl_Position=projectionMatrix*mv;
 float d=-mv.z;
 gl_PointSize=clamp((.6+aSeed*1.2)*projectionMatrix[1][1]*360./max(d,.1),0.,110.);
 float back=pow(max(dot(normalize(vec3(p.x,y,p.y)-cameraPosition),uSunDir),0.),3.);
 vA=smoothstep(3.,12.,d)*(1.-smoothstep(30.,45.,d))*gust*gust*.075*(1.-uFocusAmt*.8);
 vC=vec3(.85,.56,.38)*(1.+back*1.2); }`,
    fragmentShader: /* glsl */`varying float vA; varying vec3 vC; void main(){ vec2 c=(gl_PointCoord-.5)*2.; c.y*=2.4; float a=max(0.,1.-dot(c,c)); gl_FragColor=vec4(vC,a*a*vA); }`,
  });
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; pts.renderOrder = 11; return pts;
}

/** a far dust devil that forms, wanders and fades */
export function createDevil(U) {
  const g = new THREE.CylinderGeometry(0.75, 0.45, 1, 24, 24, true).translate(0, 0.5, 0);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uFade: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */`uniform float uTime; varying vec2 vU; varying float vF;
void main(){ vec3 p=position; float t=p.y;
 p.xz*=1.+.25*sin(t*13.-uTime*4.)+t*t*.5;
 vec4 w=modelMatrix*vec4(p,1.); w.x+=sin(t*4.+uTime*.7)*3.*t; w.z+=cos(t*3.3+uTime*.6)*2.4*t;
 vec3 n=normalize(mat3(modelMatrix)*vec3(position.x,0.,position.z)); vF=abs(dot(normalize(vec3(n.x,0.,n.z)),normalize(vec3(cameraPosition.x-w.x,0.,cameraPosition.z-w.z))));
 vU=vec2(uv.x,t); gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */`uniform float uTime,uFade; varying vec2 vU; varying float vF;
${GLSL_NOISE}
void main(){ float a=vU.x*6.2832; vec2 c=vec2(cos(a+vU.y*9.-uTime*3.), sin(a+vU.y*9.-uTime*3.));
 float k=n2(c*2.4+vec2(vU.y*11.-uTime*2.))*.65+n2(c*5.+vec2(vU.y*23.-uTime*4.))*.35;
 float al=smoothstep(.3,.8,k)*smoothstep(0.,.7,vF)*(1.-smoothstep(.55,1.,vU.y))*(.45+.55*(1.-vU.y))*uFade;
 gl_FragColor=vec4(mix(vec3(.62,.34,.22),vec3(.95,.70,.46),k), al*.36); }`,
  });
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 12; m.scale.set(4, 48, 4);
  const home = azDir(-4).multiplyScalar(430);
  return {
    mesh: m,
    update(t, heightAt) {
      // one visit of 34 s in every 70 s
      const c = (t + 12) % 70, k = Math.floor((t + 12) / 70);
      mat.uniforms.uFade.value = smooth(0, 7, c) * (1 - smooth(24, 34, c));
      m.visible = mat.uniforms.uFade.value > 0.01;
      const x = home.x + ((k * 137) % 260) - 130 + c * 2.6, z = home.z + ((k * 71) % 160) - 80 + Math.sin(c * 0.21) * 22;
      m.position.set(x, heightAt(x, z) - 0.5, z);
    },
  };
}
