// One GPU-instanced pool for droplets, snow, grass bits and down feathers. CPU integrates, so slow motion and replay just change dt.
import * as THREE from 'three';
const MAX = 1400;
const KIND = { drop: 0, snow: 1, grass: 2, down: 3, ring: 4 };
export class Particles {
  constructor(scene, env) {
    this.env = env; this.n = 0; this.p = Array.from({ length: MAX }, () => ({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 1, k: 0, r: 0, w: 0, c: new THREE.Color() })); this.i = 0;
    const g = new THREE.InstancedBufferGeometry(); const q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage); this.b = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage); this.v = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage); this.col = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aP', this.a); g.setAttribute('aQ', this.b); g.setAttribute('aV', this.v); g.setAttribute('aC', this.col); g.instanceCount = 0; this.g = g;
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uSun: { value: env.sunDir }, uSunC: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() } },
      vertexShader: /* glsl */`attribute vec4 aP,aQ; attribute vec3 aV,aC; varying vec2 vU; varying vec4 vC; varying float vK; varying vec3 vW; uniform vec3 uSun; 
void main(){ vU=uv*2.-1.; vK=aQ.y; vec4 mv=viewMatrix*vec4(aP.xyz,1.); vec3 vv=(viewMatrix*vec4(aV,0.)).xyz; float s=aP.w; vec2 q=position.xy; float a=aQ.x; q=mat2(cos(a),sin(a),-sin(a),cos(a))*q;
 if(vK<.5){ float sp=length(vv.xy); vec2 d=sp>.001?vv.xy/sp:vec2(0,1); float st=1.+min(sp*.09,2.2); q=d*position.y*st+vec2(-d.y,d.x)*position.x; } 
 if(vK>3.5){ vec4 w=vec4(aP.xyz+vec3(position.x,0.,position.y)*s,1.); gl_Position=projectionMatrix*viewMatrix*w; vW=w.xyz; vC=vec4(aC,aQ.z); return; }
 mv.xy+=q*s; vW=aP.xyz; vC=vec4(aC,aQ.z); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: /* glsl */`varying vec2 vU; varying vec4 vC; varying float vK; varying vec3 vW; uniform vec3 uSun,uSunC,uAmb; 
void main(){ float r=length(vU); float a; vec3 n=vec3(vU,sqrt(max(0.,1.-r*r))); vec3 vd=normalize(cameraPosition-vW); float fw=pow(max(dot(-vd,uSun),0.),6.); vec3 c;
 if(vK<.5){ a=smoothstep(1.,.55,r)*.85; float sp=pow(max(1.-length(vU-vec2(-.3,.35))*1.8,0.),2.); c=vC.rgb*(uAmb+uSunC*(.25+fw*2.5))+uSunC*sp*2.2; }
 else if(vK<1.5){ a=pow(max(1.-r,0.),1.4)*.9; c=vC.rgb*(uAmb*1.3+uSunC*(.6+fw*1.8)); }
 else if(vK<2.5){ a=step(abs(vU.x),.16*(1.-abs(vU.y))); c=vC.rgb*(uAmb+uSunC*(.5+fw*1.6)); }
 else if(vK<3.5){ float w=.42*sqrt(max(0.,1.-vU.y*vU.y)); a=smoothstep(w,w*.4,abs(vU.x))*(.65+.35*sin(vU.y*40.+abs(vU.x)*30.)); c=vC.rgb*(uAmb+uSunC*(.6+fw*1.5)); }
 else { a=smoothstep(1.,.93,r)*smoothstep(.72,.9,r)*.6; c=vC.rgb*(uAmb*1.6+uSunC*.9); }
 a*=vC.a; if(a<.01) discard; gl_FragColor=vec4(c,a); }` });
    this.mesh = new THREE.Mesh(g, this.m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 20; scene.add(this.mesh); this.scene = scene;
  }
  add(kind, x, y, z, vx, vy, vz, s, life, color) { const o = this.p[this.i]; this.i = (this.i + 1) % MAX; o.k = KIND[kind]; o.x = x; o.y = y; o.z = z; o.vx = vx; o.vy = vy; o.vz = vz; o.s = s; o.life = o.max = life; o.r = Math.random() * 6; o.w = (Math.random() - 0.5) * 8; o.c.set(color); }
  /** event burst; type: splash|snow|grass|leap|down. dir = travel direction of the bird */
  burst(type, pos, power = 1, dir = null) {
    const R = Math.random, dx = dir ? dir.x : 0, dz = dir ? dir.z : 0;
    if (type === 'splash' || type === 'leap') { const n = (type === 'leap' ? 50 : 300) * power | 0; for (let i = 0; i < n; i++) { const a = R() * 6.283, crown = i % 3 !== 0, r = (crown ? 1.4 + R() * 2.6 : R() * 1.4) * Math.sqrt(power), up = (crown ? 2.6 + R() * 3.6 : 4 + R() * 6.5) * Math.sqrt(power); const o = 0.16 + R() * 0.22; this.add('drop', pos.x + Math.cos(a) * o, pos.y + R() * 0.15, pos.z + Math.sin(a) * o, Math.cos(a) * r + dx * 3.4 * R(), up, Math.sin(a) * r + dz * 3.4 * R(), (0.018 + R() * R() * 0.075) * (type === 'leap' ? 0.8 : 1.15), 0.7 + R() * 0.9, '#dff4ff'); } for (let i = 0; i < 26 * power; i++) this.add('snow', pos.x + (R() - 0.5), pos.y + R() * 0.8, pos.z + (R() - 0.5), dx * 2 + (R() - 0.5) * 2, 1 + R() * 2.6, dz * 2 + (R() - 0.5) * 2, 0.4 + R() * 0.6, 0.6 + R() * 0.6, '#8fb8c8'); for (let i = 0; i < 4; i++) { this.add('ring', pos.x, pos.y + 0.03, pos.z, 1.1 + i * 0.7, 0, 0, 0.3, 1.3 + i * 0.3, '#cfeaf5'); } }
    if (type === 'snow') { for (let i = 0; i < 300 * power; i++) { const a = R() * 6.283, r = R() * 3.2; this.add('snow', pos.x + Math.cos(a) * R() * 0.3, pos.y + R() * 0.15, pos.z + Math.sin(a) * R() * 0.3, Math.cos(a) * r + dx * 3 * R(), 1.4 + R() * 5.2, Math.sin(a) * r + dz * 3 * R(), i % 5 === 0 ? 0.35 + R() * 0.6 : 0.02 + R() * 0.07, 0.9 + R() * 1.5, '#e8f0ff'); } }
    if (type === 'grass') { const C = ['#c79a45', '#8d9a3f', '#a3552a', '#e2c677']; for (let i = 0; i < 170 * power; i++) { const a = R() * 6.283, r = 0.6 + R() * 3; this.add('grass', pos.x + Math.cos(a) * R() * 0.4, pos.y + R() * 0.5, pos.z + Math.sin(a) * R() * 0.4, Math.cos(a) * r + dx * 3 * R(), 1.4 + R() * 4.2, Math.sin(a) * r + dz * 3 * R(), 0.07 + R() * 0.16, 1 + R() * 1.6, C[i & 3]); } for (let i = 0; i < 34; i++) this.add('snow', pos.x, pos.y + R() * 0.4, pos.z, (R() - 0.5) * 3 + dx * 2, R() * 2, (R() - 0.5) * 3 + dz * 2, 0.3 + R() * 0.5, 0.8 + R(), '#b08a5a'); }
    if (type === 'down') for (let i = 0; i < 9 * power; i++) this.add('down', pos.x, pos.y, pos.z, (R() - 0.5) * 2 + dx * 4, R() * 1.4, (R() - 0.5) * 2 + dz * 4, 0.05 + R() * 0.07, 2.4 + R() * 2, '#f4efe6');
  }
  clear() { this.p.forEach((o) => (o.life = 0)); }
  update(dt) {
    const L = this.env.look; this.m.uniforms.uSunC.value.copy(this.env.light.color).multiplyScalar(this.env.light.intensity * 0.32); this.m.uniforms.uAmb.value.copy(L.fogColor).multiplyScalar(0.8).addScalar(0.04);
    let n = 0; const A = this.a.array, B = this.b.array, VV = this.v.array, C = this.col.array, water = this.env.waterLevel;
    for (const o of this.p) { if (o.life <= 0) continue; o.life -= dt; if (o.life <= 0) continue; const f = o.life / o.max;
      if (o.k === 4) { o.s += o.vx * dt * 1.6; } else { const heavy = o.k === 0, big = o.k === 1 && o.s > 0.25; const g = heavy ? 9.8 : big ? 1.4 : o.k === 1 ? 5 : o.k === 2 ? 4.2 : 0.9; const dr = Math.exp(-(heavy ? 0.25 : big ? 2.4 : o.k === 1 ? 1.4 : 2.4) * dt); o.vy -= g * dt; o.vx *= dr; o.vz *= dr; o.vy *= heavy ? 1 : dr; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.r += o.w * dt; if (big) o.s += dt * 0.5; if (o.k === 3) { o.vx += Math.sin(o.r) * dt * 2; } if (heavy && water != null && o.y < water && o.vy < 0) o.life = 0; }
      const j = n * 4; A[j] = o.x; A[j + 1] = o.y; A[j + 2] = o.z; A[j + 3] = o.k === 4 ? o.s * 2 : o.s; B[j] = o.r; B[j + 1] = o.k; B[j + 2] = Math.min(1, f * 2.2) * (o.k === 1 && o.s > 0.25 ? 0.28 : 1); B[j + 3] = 0; VV[n * 3] = o.vx; VV[n * 3 + 1] = o.vy; VV[n * 3 + 2] = o.vz; C[n * 3] = o.c.r; C[n * 3 + 1] = o.c.g; C[n * 3 + 2] = o.c.b; n++; }
    this.g.instanceCount = n; this.mesh.visible = n > 0; if (n) this.a.needsUpdate = this.b.needsUpdate = this.v.needsUpdate = this.col.needsUpdate = true;
  }
  dispose() { this.scene.remove(this.mesh); this.g.dispose(); this.m.dispose(); }
}
