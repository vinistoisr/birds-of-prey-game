// Sunset sky dome with cumulus, distant mesas, drifting motes and far birds.
import * as THREE from 'three';
import { GLSL_NOISE, fbm, smooth } from '../lib/noise.js';
import { GLSL_NZ2, GLSL_NZ3 } from './meadow-noise.js';

const SKY_F = /* glsl */`
uniform vec3 uSunDir; uniform float uTime; varying vec3 vD;
${GLSL_NOISE}
${GLSL_NZ2}
${GLSL_NZ3}
vec3 base(vec3 d, float mu){
 float y=clamp(d.y,0.,1.);
 vec2 h=normalize(d.xz+1e-5), sh=normalize(uSunDir.xz); float toward=dot(h,sh)*.5+.5;
 vec3 horiz=mix(vec3(.50,.13,.33), vec3(1.15,.46,.085), pow(toward,2.2));
 vec3 mid=mix(vec3(.30,.075,.36), vec3(.74,.10,.22), pow(toward,1.6));
 vec3 top=vec3(.050,.038,.20);
 vec3 c=mix(horiz,mid,smoothstep(.015,.17,y)); c=mix(c,top,smoothstep(.15,.62,y));
 c+=vec3(.10,.30,.30)*exp(-(y-.21)*(y-.21)*121.)*(1.-toward)*.45; // teal band opposite the sun
 c+=vec3(1.5,.62,.14)*pow(mu,7.)*.34+vec3(1.6,.9,.35)*pow(mu,60.)*.6;
 return c;
}
// a tower placed by azimuth, base and size: flat bottom, rounded top
float tower(float az, float y, float A, float B, float H, float W){
 float x=(mod(az-A+3.14159265,6.2831853)-3.14159265)/W, v=(y-B)/H; if(v<0.) v*=4.5; return 1.-length(vec2(x,v));
}
// cumulus on a squashed sphere: a coverage field, a mass shape and cauliflower billows on the edges
float cloud(vec3 d, float oct){
 vec3 p=vec3(d.x*2.7, d.y*5.6, d.z*2.7)+vec3(uTime*.008,0.,uTime*.004);
 float big=nz3(p*.5+4.2), shape=nz3(p*1.1+9.7);
 float bil=0., a=.5; vec3 q=p*2.7;
 for(int i=0;i<5;i++){ if(float(i)>=oct) break; bil+=a*abs(nz3(q)*2.-1.); q=q*2.13+13.1; a*=.56; }
 float band=smoothstep(.014,.060,d.y)*(1.-smoothstep(.34,.70,d.y));
 float low=.16*(1.-smoothstep(.05,.22,d.y));
 float k=clamp((big*.75+shape*.62+bil*.50+low-1.05)*3.3,0.,1.)*band;
 float az=atan(d.x,d.z);
 float tw=max(max(tower(az,d.y,-2.02,.105,.27,.34), tower(az,d.y,-1.72,.10,.16,.25)), tower(az,d.y,-3.08,.11,.17,.23));
 tw=max(tw, max(max(tower(az,d.y,.55,.09,.28,.45), tower(az,d.y,1.95,.085,.21,.34)), tower(az,d.y,-.85,.10,.24,.40)));
 if(tw>-.45) k=max(k, clamp((tw*1.05+(bil-.36)*1.25+(shape-.5)*.55)*3.6,0.,1.)*smoothstep(.055,.105,d.y+(shape-.5)*.015));
 return k;
}
void main(){
 vec3 d=normalize(vD); float mu=max(dot(d,uSunDir),0.);
 vec3 c=base(d,mu);
 // crepuscular fan from the sun
 vec3 t1=normalize(cross(uSunDir,vec3(0.,1.,0.))), t2=cross(t1,uSunDir);
 vec2 ring=normalize(vec2(dot(d,t1),dot(d,t2))+1e-5); // noise on a circle, so the fan has no seam
 float ray=nz2(ring*6.+uTime*.03)*.6+nz2(ring*17.+4.+uTime*.05)*.4;
 c+=vec3(1.0,.46,.16)*smoothstep(.45,.85,ray)*pow(mu,3.5)*.42;
 // high streaked cirrus, lit pink from below
 if(d.y>.02){ vec2 uv=d.xz/(d.y+.08); vec2 cq=vec2(uv.x*.7+uv.y*.35, uv.y*3.1-uv.x*.6)+uTime*.004; float st=nz2(cq)*.52+nz2(cq*2.03+17.3)*.26+nz2(cq*4.12+51.)*.14+nz2(cq*8.4+7.)*.08; st=smoothstep(.50,.82,st)*smoothstep(.10,.30,d.y);
  c=mix(c, mix(vec3(.82,.16,.36),vec3(1.5,.62,.22),pow(mu,2.)), st*.55); }
 float s=uSunDir.y;
 float sunDot=dot(d,uSunDir);
 float disc=smoothstep(.99945,.99968,sunDot), veil=0.;
 if(d.y>.0 && d.y<.75){
  float k=cloud(d,5.);
  if(k>.003){
   vec3 toSun=normalize(uSunDir-d*.9);
   float k1=cloud(normalize(d+toSun*.07),3.), k2=cloud(normalize(d+vec3(0.,.055,0.)),3.);
   float litK=smoothstep(-.15,.85,(k-k1)*1.25+.38), under=clamp((k-k2)*.9+.25,0.,1.);
   vec3 shade=mix(vec3(.20,.065,.24), vec3(.46,.11,.24), 1.-smoothstep(.04,.36,d.y));
   vec3 lit=mix(vec3(.92,.27,.34), vec3(1.7,.80,.27), pow(mu,1.4));
   vec3 cc=mix(shade,lit,.2+.8*litK);
   float puff=nz3(d*vec3(17.,30.,17.))*.65+nz3(d*vec3(44.,70.,44.))*.35; cc*=.70+.62*puff; // cauliflower shading inside the mass
   cc=mix(cc,cc*vec3(.62,.45,.72),(1.-under)*k*.45);
   float rim=(1.-smoothstep(.04,.62,k))*(.10+2.9*pow(mu,5.));
   cc+=vec3(1.8,1.05,.55)*rim*smoothstep(.0,.1,k);
   c=mix(c,cc,smoothstep(.0,.30,k)*.97); veil=smoothstep(.0,.18,k);
  }
 }
 c+=vec3(34.,17.,5.)*disc*(1.-veil*.985);
 c=mix(c,c*vec3(.55,.3,.3),1.-smoothstep(-.12,.0,d.y));
 gl_FragColor=vec4(c,1.);
}`;

export function createSky(U) {
  const mat = new THREE.ShaderMaterial({
    uniforms: U, side: THREE.BackSide, depthWrite: false,
    vertexShader: /* glsl */`varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.); gl_Position=p.xyww; }`,
    fragmentShader: SKY_F,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 24), mat);
  m.frustumCulled = false; m.renderOrder = 10; return m;
}

/** two rings of flat-topped mesas and rounded blue hills on the horizon */
export function createMesas(U) {
  const group = new THREE.Group();
  const make = (R, hMax, seed, color, haze) => {
    const na = 900, nr = 7, pos = [], idx = [];
    for (let i = 0; i <= na; i++) {
      const a = (i / na) * Math.PI * 2, cx = Math.cos(a), cz = Math.sin(a);
      // noise on the circle so the ring closes without a seam
      const n = fbm(cx * 3.2 + seed, cz * 3.2 + seed, 4), mesa = smooth(0.50, 0.56, n), step = smooth(0.58, 0.61, fbm(cx * 7 + seed, cz * 7, 3));
      const rough = fbm(cx * 40 + seed, cz * 40, 3);
      const top = hMax * (0.16 + 0.22 * n + mesa * 0.52 + mesa * step * 0.22) + rough * hMax * 0.07;
      // profile: talus apron, cliff band, cap
      const prof = [[-150, -30], [-85, top * 0.22], [-40, top * 0.46], [-30, top * (mesa > 0.5 ? 0.90 : 0.62)], [-18, top], [50, top * 0.97], [170, -30]];
      for (let j = 0; j < nr; j++) { const r = R + prof[j][0] + (fbm(cx * 25 + j, cz * 25 + seed, 3) - 0.5) * 20; pos.push(cx * r, prof[j][1], cz * r); }
    }
    for (let i = 0; i < na; i++) for (let j = 0; j < nr - 1; j++) { const a = i * nr + j, b = a + nr; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const mat = new THREE.ShaderMaterial({
      uniforms: { uSunDir: U.uSunDir, uColor: { value: new THREE.Color(...color) }, uHaze: { value: haze } }, side: THREE.DoubleSide,
      vertexShader: /* glsl */`varying vec3 vW; varying vec3 vN; void main(){ vW=position; vN=normal; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
      fragmentShader: /* glsl */`uniform vec3 uSunDir,uColor; uniform float uHaze; varying vec3 vW; varying vec3 vN;
${GLSL_NOISE}
void main(){ vec3 n=normalize(vN+vec3(0.,.001,0.)); if(dot(n,cameraPosition-vW)<0.) n=-n;
 float az=atan(vW.z,vW.x); float strata=n2(vec2(vW.y*.07, az*11.))*.5+n2(vec2(vW.y*.22,az*45.))*.3+n2(vec2(vW.y*.025,az*150.))*.2;
 float l=max(dot(n,uSunDir),0.);
 vec3 c=uColor*(.55+.95*strata)+vec3(.45,.13,.075)*l*(.2+1.4*strata);
 vec2 h=normalize(vW.xz); float toward=pow(dot(h,normalize(uSunDir.xz))*.5+.5,3.);
 vec3 air=mix(vec3(.20,.13,.42),vec3(.95,.36,.14),toward);
 float f=clamp(uHaze+(1.-smoothstep(0.,120.,vW.y))*.30,0.,.95);
 gl_FragColor=vec4(mix(c,air,f),1.); }`,
    });
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; group.add(m);
  };
  make(1500, 160, 3.1, [0.038, 0.028, 0.105], 0.02);
  make(2400, 340, 11.7, [0.060, 0.058, 0.20], 0.24);
  return group;
}

/** pollen and insects glowing in the low sun, wrapped around the camera */
export function createMotes(q, U, rnd) {
  const n = Math.round(1800 * q.density), pos = new Float32Array(n * 3), seed = new Float32Array(n);
  for (let i = 0; i < n; i++) { pos[i * 3] = rnd(); pos[i * 3 + 1] = rnd(); pos[i * 3 + 2] = rnd(); seed[i] = rnd(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`uniform float uTime, uFocusAmt; uniform vec3 uSunDir; attribute float aSeed; varying float vA; varying vec3 vC;
void main(){ vec3 box=vec3(34.,12.,34.);
 vec3 p=position*box+vec3(uTime*.55,0.,uTime*.31)+vec3(sin(uTime*.7+aSeed*40.),sin(uTime*.9+aSeed*71.)*.6,cos(uTime*.6+aSeed*23.))*.7;
 float bug=step(.9,aSeed); p+=bug*vec3(sin(uTime*5.+aSeed*90.),sin(uTime*7.+aSeed*60.),cos(uTime*6.+aSeed*30.))*.22;
 p=mod(p-cameraPosition+box*.5,box)-box*.5+cameraPosition;
 vec4 mv=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv;
 float d=-mv.z; float back=pow(max(dot(normalize(p-cameraPosition),uSunDir),0.),4.);
 gl_PointSize=clamp((.022+bug*.018+aSeed*.012)*projectionMatrix[1][1]*540./max(d,.1),0.,9.);
 vA=smoothstep(.6,2.2,d)*(1.-smoothstep(10.,17.,d))*(.10+back*.9)*(.5+.5*sin(uTime*2.+aSeed*50.))*(1.-uFocusAmt*.8);
 vC=mix(vec3(2.4,1.3,.35),vec3(2.2,.7,1.1),step(.6,fract(aSeed*7.))); }`,
    fragmentShader: /* glsl */`varying float vA; varying vec3 vC; void main(){ float r=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,.0,r); gl_FragColor=vec4(vC*a*a*vA,1.); }`,
  });
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; return pts;
}

/** butterflies working the flower heads, wrapped around the camera and riding the ground height */
export function createButterflies(q, U, rnd, grid, cell, half) {
  const n = Math.round(12 + 70 * q.density);
  const g = new THREE.InstancedBufferGeometry();
  // two pairs of wings, x = span: fore wing and hind wing on each side
  const v = []; for (const s of [-1, 1]) v.push(0, 0, .25, s * 1, 0, .75, s * .8, 0, .05, 0, 0, .25, s * .8, 0, .05, 0, 0, -.1, 0, 0, 0, s * .7, 0, -.12, s * .3, 0, -.7);
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  const s = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) s[i] = rnd();
  g.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = n;
  const mat = new THREE.ShaderMaterial({
    uniforms: U, side: THREE.DoubleSide,
    vertexShader: /* glsl */`uniform float uTime, uFocusAmt; uniform highp sampler2D uHeight; attribute vec4 aS; varying vec3 vC;
void main(){ float t=uTime*(.5+aS.w*.4)+aS.z*60.;
 vec2 box=vec2(46.), p=aS.xy*box+vec2(sin(t*.7)+.5*sin(t*1.9+aS.x*9.), cos(t*.6)+.5*cos(t*2.3+aS.y*7.))*1.6;
 p=mod(p-cameraPosition.xz+box*.5,box)-box*.5+cameraPosition.xz;
 ivec2 i=ivec2(clamp((p+${half}.)/${cell}.,vec2(0.),vec2(${grid - 1}.)));
 float y=texelFetch(uHeight,i,0).r+1.15+aS.z*.8+sin(t*3.1)*.22+sin(t*7.3)*.06;
 float a=t*.6+sin(t*1.3)*1.5, flap=sin(uTime*(16.+aS.x*6.)+aS.w*40.)*1.1+.2;
 vec3 l=vec3(position.x*cos(flap), abs(position.x)*sin(flap), position.z)*.2*(1.-uFocusAmt);
 vec3 w=vec3(p.x+l.x*cos(a)+l.z*sin(a), y+l.y, p.y-l.x*sin(a)+l.z*cos(a));
 vec3 c=aS.w<.45?vec3(1.5,1.05,.12):(aS.w<.75?vec3(1.25,.34,.03):vec3(.95,.92,1.05));
 vC=c*mix(.16,1.,smoothstep(.95,.6,abs(position.x))*smoothstep(.0,.2,abs(position.x)))*(.75+.45*cos(flap));
 gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader: /* glsl */`varying vec3 vC; void main(){ gl_FragColor=vec4(vC,1.); }`,
  });
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; return m;
}

/** a loose flock of distant birds wheeling against the sky */
export function createFlock(U, rnd) {
  const n = 28;
  const g = new THREE.InstancedBufferGeometry();
  // two swept wings and a body, x = span
  const v = [0, 0, 0.35, -0.12, 0, 0, 0.12, 0, 0, 0, 0, 0.12, -1, 0, -0.18, -0.1, 0, -0.14, 0, 0, 0.12, 0.1, 0, -0.14, 1, 0, -0.18];
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  const s = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) s[i] = rnd();
  g.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = n;
  const mat = new THREE.ShaderMaterial({
    uniforms: U, side: THREE.DoubleSide,
    vertexShader: /* glsl */`uniform float uTime; attribute vec4 aS;
void main(){ float big=step(.9,aS.w);
 float a=uTime*(.035+.02*aS.x)+aS.y*1.3+big*aS.z*5.;
 vec3 c=vec3(cos(a)*(330.+big*120.+aS.z*60.)-60., 70.+aS.x*34.+big*40., sin(a)*(330.+big*120.+aS.z*60.)-90.);
 c+=vec3(aS.z-.5,aS.w-.5,aS.y-.5)*vec3(30.,9.,30.);
 vec3 f=vec3(-sin(a),0.,cos(a)), r=vec3(f.z,0.,-f.x);
 vec3 p=position; float flap=sin(uTime*(7.+aS.x*3.)*(1.-big*.8)+aS.y*30.)*(1.-big*.85);
 p.y+=abs(p.x)*flap*.55; p*=.9+big*1.2;
 gl_Position=projectionMatrix*viewMatrix*vec4(c+r*p.x+vec3(0.,p.y,0.)+f*p.z,1.); }`,
    fragmentShader: /* glsl */`void main(){ gl_FragColor=vec4(.035,.012,.04,1.); }`,
  });
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; return m;
}
