// Sunrise sky dome, shared atmosphere GLSL, mist wisps, drifting leaves and distant birds.
import * as THREE from 'three';
import { mulberry } from '../lib/noise.js';

/** expects uniform vec3 uSunDir */
export const ATMOS = /* glsl */`
vec3 skyGrad(vec3 d){
 float e=d.y; float s=max(dot(d,uSunDir),0.); float a=max(dot(normalize(d.xz+1e-5),normalize(uSunDir.xz)),0.);
 float a2=a*a;
 vec3 hor=mix(vec3(.36,.30,.58),vec3(1.12,.48,.13),a2*a); hor=mix(hor,vec3(.82,.24,.33),a2*(1.-a));
 vec3 mid=mix(vec3(.13,.17,.45),vec3(.66,.22,.40),a2);
 vec3 c=mix(hor,mid,smoothstep(.0,.14,e)); c=mix(c,vec3(.022,.048,.19),smoothstep(.09,.46,e));
 c+=vec3(.95,.42,.12)*pow(s,11.)*.34+vec3(1.2,.72,.34)*pow(s,100.)*.6;
 return c;
}
vec3 haze(vec3 c,vec3 v){ float dist=length(v); float f=1.-exp(-max(dist-90.,0.)*.00034); f*=mix(1.,.55,smoothstep(120.,520.,v.y+2.));
 vec3 hd=normalize(vec3(v.x,max(v.y,0.)*.35+dist*.055,v.z)); return mix(c,skyGrad(hd)*.44,f); }
`;

const SKY_FS = /* glsl */`
uniform vec3 uSunDir; uniform float uTime; uniform sampler2D tNoise; varying vec3 vD;
${ATMOS}
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float cloud(vec2 p){ vec4 a=texture2D(tNoise,p*.11), b=texture2D(tNoise,p*.37+.31), c=texture2D(tNoise,p*1.3+.7); return a.r*.62+b.g*.27+c.a*.11; }
void main(){
 vec3 d=normalize(vD); float e=d.y; vec3 c=skyGrad(normalize(vec3(d.x,max(e,0.),d.z)));
 float s=max(dot(d,uSunDir),0.); float disc=smoothstep(.99978,.99988,s); float cover=0.;
 // stars, only high up where the sky is still dark
 if(e>.3){ vec3 q=d*240.; vec3 id=floor(q); float h=h31(id); if(h>.9935){ float r=length(fract(q)-.5); c+=vec3(.8,.85,1.2)*smoothstep(.34,.05,r)*smoothstep(.32,.7,e)*(.25+1.6*fract(h*173.))*(.75+.25*sin(uTime*2.+h*900.)); } }
 if(e>-.02){
  // two cloud decks, lit from underneath by the low sun
  vec2 sd=normalize(uSunDir.xz);
  for(int i=0;i<2;i++){
   float fi=float(i); vec2 p=d.xz/(max(e,0.)+(i==0?.16:.07))*(i==0?1.0:.55);
   p=vec2(p.x*(i==0?.8:.45),p.y*(i==0?1.35:2.2))+vec2(uTime*.006*(1.+fi),uTime*.003)+fi*4.7;
   float warp=texture2D(tNoise,p*.07+.5).g-.5; p+=warp*1.4;
   float n=cloud(p); float lit=n-cloud(p+sd*(.16+.05*fi));
   float m=smoothstep(i==0?.53:.58,i==0?.70:.71,n)*smoothstep(-.02,.09,e)*(i==0?smoothstep(.9,.25,e):smoothstep(.45,.1,e));
   float near=pow(s,3.);
   vec3 shade=mix(vec3(.11,.09,.26),vec3(.36,.11,.25),smoothstep(0.,.5,s));
   vec3 warm=mix(vec3(.95,.30,.38),vec3(1.9,.85,.26),smoothstep(.35,.95,s));
   float edge=smoothstep(.16,.0,n-(i==0?.53:.58));
   vec3 cc=mix(shade,warm,clamp(lit*5.+.25+edge*.55,0.,1.)); cc+=vec3(2.2,1.2,.5)*edge*near*1.1;
   c=mix(c,cc,m*.93); cover=max(cover,m);
  }
 }
 c+=vec3(30.,15.,5.5)*disc*(1.-cover*.8);
 c=mix(c,c*vec3(.45,.5,.62),smoothstep(0.,-.25,e));
 gl_FragColor=vec4(c,1.);
}`;

export function createSky(U) {
  const geo = new THREE.SphereGeometry(100, 32, 20);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uSunDir: U.uSunDir, uTime: U.uTime, tNoise: U.tNoise }, side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }',
    fragmentShader: SKY_FS,
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 20;
  return { mesh, dispose() { geo.dispose(); mat.dispose(); } };
}

function quadGeo(n, attrs) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [name, arr, size] of attrs) g.setAttribute(name, new THREE.InstancedBufferAttribute(arr, size));
  g.instanceCount = n; return g;
}

/** soft vertical wisps standing on the water, drifting downstream */
export function createMist(U, q, cx, halfWidth) {
  const rnd = mulberry(77), n = Math.round(80 + 150 * q.density), pos = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const z = -850 + rnd() * 1700; pos.set([cx(z) + (rnd() - 0.5) * halfWidth(z) * 2.1, 0.5 + rnd() * rnd() * 2.6, z, rnd()], i * 4); }
  const geo = quadGeo(n, [['aP', pos, 4]]);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uSunDir: U.uSunDir, uTime: U.uTime, tNoise: U.tNoise }, transparent: true, depthWrite: false,
    vertexShader: /* glsl */`attribute vec4 aP; uniform float uTime; varying vec2 vU; varying vec3 vW; varying float vS, vA;
void main(){ vec3 c=aP.xyz; c.z=mod(c.z+850.+uTime*(.5+aP.w*.7),1700.)-850.; c.x+=sin(uTime*.07+aP.w*40.)*3.;
 vec3 to=cameraPosition-c; vec3 r=normalize(vec3(to.z,0.,-to.x)+1e-5); float w=9.+aP.w*13., h=1.1+fract(aP.w*7.)*2.;
 vW=c+r*position.x*w+vec3(0.,position.y*h,0.); vU=position.xy; vS=aP.w; vA=smoothstep(9.,34.,length(to))*smoothstep(830.,720.,abs(c.z)); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
    fragmentShader: /* glsl */`uniform vec3 uSunDir; uniform float uTime; uniform sampler2D tNoise; varying vec2 vU; varying vec3 vW; varying float vS, vA;
${ATMOS}
void main(){ vec2 p=vec2(vU.x*1.2+vS*9.,vU.y*.45+vS*3.); float n=texture2D(tNoise,p*.34+vec2(uTime*.008,0.)).r*.65+texture2D(tNoise,p*.93-vec2(uTime*.014,uTime*.006)).g*.35;
 float a=smoothstep(.38,.78,n)*(1.-smoothstep(.2,1.,abs(vU.x)))*smoothstep(-1.,-.45,vU.y)*(1.-smoothstep(-.25,1.,vU.y)); a*=.55*vA*smoothstep(0.,.9,vW.y); if(a<.004) discard;
 vec3 v=normalize(vW-cameraPosition); float s=max(dot(v,uSunDir),0.);
 vec3 c=mix(vec3(.34,.32,.52),vec3(.95,.52,.34),pow(max(dot(normalize(v.xz),normalize(uSunDir.xz)),0.),3.))+vec3(1.4,.8,.35)*pow(s,12.);
 gl_FragColor=vec4(c,a); }`,
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 5;
  return { mesh, dispose() { geo.dispose(); mat.dispose(); } };
}

/** cottonwood leaves falling through a box that follows the camera */
export function createLeaves(U, q) {
  const rnd = mulberry(91), n = Math.round(50 + 120 * q.density), a = new Float32Array(n * 4);
  for (let i = 0; i < n * 4; i++) a[i] = rnd();
  const geo = quadGeo(n, [['aR', a, 4]]);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uSunDir: U.uSunDir, uTime: U.uTime, uCamPos: U.uCamPos }, side: THREE.DoubleSide,
    vertexShader: /* glsl */`attribute vec4 aR; uniform float uTime; uniform vec3 uCamPos; varying vec2 vU; varying float vH, vL;
void main(){ float t=uTime*(.35+aR.w*.35); vec3 p=aR.xyz*vec3(48.,22.,48.); p+=vec3(t*1.1+sin(t*2.3+aR.w*30.)*1.2,-t*1.4,t*.7+cos(t*1.9+aR.x*20.)*1.1);
 p=mod(p-uCamPos+vec3(24.,11.,24.),vec3(48.,22.,48.))-vec3(24.,11.,24.)+uCamPos;
 float a=t*3.+aR.y*40., b=t*2.1+aR.z*40.; vec3 x=vec3(cos(a),sin(a)*.6,sin(a)*.8); vec3 y=normalize(cross(x,vec3(sin(b),cos(b),.3)));
 p+=(x*position.x+y*position.y*.7)*.055*step(.15,p.y); vU=position.xy; vH=aR.w; vL=abs(sin(a*.7+b)); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: /* glsl */`varying vec2 vU; varying float vH, vL;
void main(){ if(abs(vU.x)+abs(vU.y)*abs(vU.y)>.98) discard; vec3 c=mix(vec3(.75,.36,.02),vec3(.95,.62,.05),vH); c=mix(c,vec3(.55,.08,.02),step(.82,vH)); c*=.35+1.3*vL*vL; c*=1.-.35*smoothstep(.05,0.,abs(vU.x)); gl_FragColor=vec4(c,1.); }`,
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false;
  return { mesh, dispose() { geo.dispose(); mat.dispose(); } };
}

/** a loose flight of gulls far down the valley */
export function createFlock(U, cx) {
  const rnd = mulberry(113), n = 16, a = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const z = -420 + rnd() * 260 + (i > 10 ? 500 : 0); a.set([cx(z) + (rnd() - 0.5) * 120, 45 + rnd() * 75, z, rnd()], i * 4); }
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, .35, 0, 0, -.25, 1, 0, -.1, 0, 0, .35, -1, 0, -.1, 0, 0, -.25], 3));
  geo.setAttribute('aP', new THREE.InstancedBufferAttribute(a, 4)); geo.instanceCount = n;
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime }, side: THREE.DoubleSide,
    vertexShader: /* glsl */`attribute vec4 aP; uniform float uTime;
void main(){ float t=uTime*(.09+aP.w*.07)+aP.w*60.; float r=14.+aP.w*30.; vec3 c=aP.xyz+vec3(cos(t)*r,sin(t*2.3)*3.,sin(t)*r);
 vec2 f=vec2(-sin(t),cos(t)); vec3 v=position; v.y+=abs(v.x)*(sin(uTime*(5.+aP.w*3.)+aP.w*30.)*.55*step(.35,sin(uTime*.4+aP.w*20.))+.12); v*=1.15;
 vec3 p=c+vec3(f.y*v.x+f.x*v.z,v.y,-f.x*v.x+f.y*v.z); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: 'void main(){ gl_FragColor=vec4(.055,.035,.085,1.); }',
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false;
  return { mesh, dispose() { geo.dispose(); mat.dispose(); } };
}
