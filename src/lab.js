// Development bench. ?view=bird|prey|env  &id=eagle|hawk|owl  &vis=0..1 &mode=natural  &cam=x,y,z &to=x,y,z &fov=50  &pose={"fold":1}  &t=seconds
import * as THREE from 'three';
import { Pipeline } from './core/pipeline.js';
import { pickQuality } from './core/quality.js';
const P = new URLSearchParams(location.search), id = P.get('id') || 'eagle', view = P.get('view') || 'bird'; const log = (s) => (document.getElementById('e').textContent += s + ' ');
addEventListener('error', (e) => log('ERR ' + e.message)); const vec = (k, d) => new THREE.Vector3(...(P.get(k) || d).split(',').map(Number));
const canvas = document.getElementById('c'), r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true }); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.setPixelRatio(1);
const q = pickQuality(); if (P.get('dpr')) q.dpr = +P.get('dpr'); r.debug.onShaderError = (gl, prog, vs, fs) => { const m = gl.getShaderInfoLog(fs) || gl.getShaderInfoLog(vs) || gl.getProgramInfoLog(prog); console.error('SHADER ' + m); log('SHADER'); };
const pipe = new Pipeline(r, q); let env, bird, prey; const cam = new THREE.PerspectiveCamera(+(P.get('fov') || 35), 1, 0.05, 6000);
(async () => {
  if (view === 'env') { env = await (await import('./env/index.js')).createEnv(id, q); if (P.get('bird')) { bird = (await import('./birds/bird.js')).createBird(id, q); env.scene.add(bird.group); bird.group.position.copy(vec('bird', '0,20,0')); } }
  else { const scene = new THREE.Scene(); scene.background = new THREE.Color(P.get('bg') || '#5b7690'); const L = new THREE.DirectionalLight(0xfff0d8, 3.2); L.position.set(4, 6, 5); L.castShadow = true; L.shadow.mapSize.set(2048, 2048); Object.assign(L.shadow.camera, { left: -1.5, right: 1.5, top: 1.5, bottom: -1.5, near: 0.1, far: 20 }); L.shadow.bias = -0.0004; L.shadow.normalBias = 0.004; scene.add(L, new THREE.HemisphereLight(0xbfd6ff, 0x6b5a45, 1.3));
    env = { id, scene, light: L, sunDir: L.position.clone().normalize(), waterLevel: null, look: { sunColor: new THREE.Color(0, 0, 0), fogColor: new THREE.Color(0, 0, 0), fogDensity: 0, fogHeight: 10, exposure: 1, bloom: 0.1 }, update() {} };
    if (view === 'bird') { bird = (await import('./birds/bird.js')).createBird(id, q); scene.add(bird.group); } else { prey = (await import('./prey/models.js')).createPrey(P.get('kind') || { eagle: 'salmon', hawk: 'vole', owl: 'hare', harris: 'krat' }[id], q); scene.add(prey.group); } }
  if (bird && P.get('pose')) Object.assign(bird.pose, JSON.parse(P.get('pose')));
  if (env.hero && !P.get('cam')) { cam.position.copy(env.hero.camPos); cam.lookAt(env.hero.camTarget); cam.fov = env.hero.fov || 40; } else { cam.position.copy(vec('cam', '1.6,0.6,1.8')); cam.lookAt(vec('to', '0,0,0')); }
  const t0 = +(P.get('t') || 0), vis = +(P.get('vis') || 0); let last = performance.now(), n = 0, acc = 0, time = t0;
  const frame = (now) => { const dt = Math.min(0.05, (now - last) / 1000); acc += now - last; last = now; time += dt; n++; const w = Math.round(innerWidth * q.dpr), h = Math.round(innerHeight * q.dpr); if (canvas.width !== w || canvas.height !== h) { r.setSize(w, h, false); pipe.setSize(w, h); cam.aspect = w / h; }
    if (bird) { if (P.get('flap')) { bird.pose.flapPhase += dt * 9; } bird.update(dt); } if (prey) prey.update(dt, { speed: +(P.get('speed') || 1), turn: 0, alert: +(P.get('alert') || 0), state: P.get('state') || 'move', t: time });
    env.update(dt, time, { focus: bird ? bird.group.position : cam.position, camera: cam, vision: vis, focusAmt: 0 });
    pipe.render({ env, camera: cam, dt, time, vision: { mode: P.get('mode') || (view === 'env' ? id : 'natural'), amount: vis, focus: +(P.get('focus') || 0), trail: 0 } }); if (n === 60) { log(`${(60000 / acc).toFixed(0)}fps calls ${r.info.render.calls}`); } window.__ready = n > 4; requestAnimationFrame(frame); }; requestAnimationFrame(frame);
  window.__lab = { env, bird, prey, cam, r, pipe, THREE };
})().catch((e) => { console.error(e); log('ERR ' + e.message); });
