// Red-tailed hawk country: rolling tall-grass prairie in late golden sun.
import * as THREE from 'three';
import { mulberry, fbm, clamp, smooth } from '../lib/noise.js';
import { GRID, CELL, HALF, createGrass, groundMaterial } from './meadow-grass.js';
import { createSky, createMesas, createMotes, createFlock, createButterflies } from './meadow-sky.js';
import { createProps } from './meadow-trees.js';
import { noiseTexture2, noiseTexture3 } from './meadow-noise.js';

const HX = -126, HZ = 70; // hilltop used by the picker portrait
const creekZ = (x) => 96 + 55 * Math.sin(x * 0.0092) + 22 * Math.sin(x * 0.024 + 1.3);
const creekDist = (x, z) => Math.abs(z - creekZ(x)) / Math.sqrt(1 + (0.51 * Math.cos(x * 0.0092) + 0.53 * Math.cos(x * 0.024 + 1.3)) ** 2);

function rawHeight(x, z) {
  let h = (fbm(x * 0.0062 + 3.7, z * 0.0062 + 9.1, 4) - 0.5) * 26 + (fbm(x * 0.021, z * 0.021, 3) - 0.5) * 5 + (fbm(x * 0.11, z * 0.11, 2) - 0.5) * 0.5;
  const d = creekDist(x, z);
  h -= 2.6 * (1 - smooth(2.5, 22, d)) + 0.7 * (1 - smooth(1.5, 4, d));
  return h;
}

const yieldFrame = () => new Promise((r) => setTimeout(r));

export async function createEnv(q, onProgress) {
  const t0 = performance.now();
  const step = async (p) => { onProgress?.(p); await yieldFrame(); };

  // ---- ground heights: one Float32 grid shared by heightAt and the shaders
  const H = new Float32Array(GRID * GRID);
  for (let j = 0; j < GRID; j++) {
    for (let i = 0; i < GRID; i++) H[j * GRID + i] = rawHeight(i * CELL - HALF, j * CELL - HALF);
    if (j % 150 === 149) await step((j / GRID) * 0.25);
  }
  const heightAt = (x, z) => {
    const fx = clamp((x + HALF) / CELL, 0, GRID - 1.001), fz = clamp((z + HALF) / CELL, 0, GRID - 1.001);
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, o = j * GRID + i;
    const a = H[o] + (H[o + 1] - H[o]) * u, b = H[o + GRID] + (H[o + GRID + 1] - H[o + GRID]) * u;
    return a + (b - a) * v;
  };
  const heightTex = new THREE.DataTexture(H, GRID, GRID, THREE.RedFormat, THREE.FloatType);
  heightTex.needsUpdate = true;

  const scene = new THREE.Scene();
  const sunDir = new THREE.Vector3(-0.50, 0.215, -0.84).normalize();
  const nz2 = noiseTexture2(mulberry(3)), nz3 = noiseTexture3(mulberry(9));
  const U = {
    uNz2: { value: nz2 }, uNz3: { value: nz3 }, uHeight: { value: heightTex }, uMask: { value: null }, uTime: { value: 0 },
    uSunDir: { value: sunDir }, uSunCol: { value: new THREE.Color(1.0, 0.55, 0.21).multiplyScalar(2.5) },
    uSkyAmb: { value: new THREE.Color(0.36, 0.20, 0.52) }, uGndAmb: { value: new THREE.Color(0.20, 0.105, 0.055) },
    uCamPos: { value: new THREE.Vector3() }, uAimPos: { value: new THREE.Vector3() }, uAimOn: { value: 0 },
    uBirdPos: { value: new THREE.Vector3(0, 1e4, 0) }, uFocusAmt: { value: 0 },
  };

  const light = new THREE.DirectionalLight(new THREE.Color(1.0, 0.57, 0.25), 3.4);
  light.castShadow = true;
  light.target.position.set(HX, heightAt(HX, HZ), HZ - 20); light.position.copy(sunDir).multiplyScalar(220).add(light.target.position);
  light.shadow.mapSize.set(q.shadow, q.shadow);
  Object.assign(light.shadow.camera, { left: -75, right: 75, top: 75, bottom: -75, near: 40, far: 420 });
  light.shadow.bias = -0.0005; light.shadow.normalBias = 0.05;
  scene.add(light, light.target, new THREE.HemisphereLight(0xb08cb8, 0x7a4a22, 2.1));

  // ---- props first: they say where the grass has to stand back
  await step(0.3);
  const props = createProps(q, U, heightAt, creekZ);
  scene.add(props.group);
  await step(0.6);

  // ---- ground masks: red = animal runs, green = creek bed, blue = bare soil
  const MS = 2048, k = MS / (2 * HALF);
  const mc = document.createElement('canvas'); mc.width = mc.height = MS;
  {
    const g = mc.getContext('2d'), r = mulberry(88), X = (x) => (x + HALF) * k;
    g.fillStyle = '#000'; g.fillRect(0, 0, MS, MS); g.globalCompositeOperation = 'lighter'; g.lineCap = g.lineJoin = 'round';
    const path = (pts, width, style) => { g.strokeStyle = style; g.lineWidth = width * k; g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo(X(x), X(z)) : g.moveTo(X(x), X(z)))); g.stroke(); };
    const creek = []; for (let x = -HALF; x <= HALF; x += 6) creek.push([x, creekZ(x)]);
    path(creek, 7.5, 'rgba(0,110,0,1)'); path(creek, 4.2, 'rgba(0,145,0,1)');
    // runs wander between the burrows and thickets
    for (let i = 0; i < 340; i++) {
      const c = props.covers[i % props.covers.length]; let x = i < 220 ? c.x : (r() - 0.5) * 1300, z = i < 220 ? c.z : (r() - 0.5) * 1300, a = r() * 6.3;
      const pts = [[x, z]]; for (let s = 0; s < 26; s++) { a += (r() - 0.5) * 0.9; x += Math.cos(a) * 1.5; z += Math.sin(a) * 1.5; pts.push([x, z]); }
      path(pts, 1.3, 'rgba(120,0,0,1)'); path(pts, 0.6, 'rgba(120,0,0,1)');
    }
    // long game trails crossing the whole prairie
    const tr = mulberry(91);
    for (let i = 0; i < 16; i++) {
      let x = (tr() - 0.5) * 1100, z = (tr() - 0.5) * 1100, a = tr() * 6.3;
      const pts = [[x, z]]; for (let s = 0; s < 60; s++) { a += (tr() - 0.5) * 0.55; x += Math.cos(a) * 4; z += Math.sin(a) * 4; pts.push([x, z]); }
      path(pts, 1.6, 'rgba(62,0,0,1)'); path(pts, 0.7, 'rgba(48,0,0,1)');
    }
    for (const [x, z, rad] of props.bare) {
      const gr = g.createRadialGradient(X(x), X(z), 0, X(x), X(z), rad * k * 1.4);
      gr.addColorStop(0, '#0000ff'); gr.addColorStop(0.55, '#0000cc'); gr.addColorStop(1, '#000000');
      g.fillStyle = gr; g.fillRect(X(x) - rad * k * 1.5, X(z) - rad * k * 1.5, rad * k * 3, rad * k * 3);
    }
  }
  const maskTex = new THREE.CanvasTexture(mc);
  maskTex.flipY = false; maskTex.generateMipmaps = false; maskTex.minFilter = maskTex.magFilter = THREE.LinearFilter;
  U.uMask.value = maskTex;

  // ---- terrain in chunks, fine near the camera and coarse far away; vertices sit on height texels
  const gmat = groundMaterial(U, q);
  const chunks = [], CH = 75; // texels per chunk side
  const chunkGeo = (ci, cj, stride) => {
    const n = CH / stride, w = n + 3, pos = new Float32Array(w * w * 3), nrm = new Float32Array(w * w * 3), idx = [];
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
      // the outer ring is a skirt that hides cracks between detail levels
      const ii = clamp(i - 1, 0, n), jj = clamp(j - 1, 0, n), skirt = i === 0 || j === 0 || i === w - 1 || j === w - 1;
      const gi = ci * CH + ii * stride, gj = cj * CH + jj * stride, o = (j * w + i) * 3;
      const at = (a, b) => H[clamp(b, 0, GRID - 1) * GRID + clamp(a, 0, GRID - 1)];
      pos[o] = gi * CELL - HALF; pos[o + 1] = at(gi, gj) - (skirt ? 1.2 : 0); pos[o + 2] = gj * CELL - HALF;
      const nx = at(gi - 1, gj) - at(gi + 1, gj), nz = at(gi, gj - 1) - at(gi, gj + 1), l = Math.hypot(nx, 2 * CELL, nz);
      nrm[o] = nx / l; nrm[o + 1] = (2 * CELL) / l; nrm[o + 2] = nz / l;
    }
    for (let j = 0; j < w - 1; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.setIndex(idx); g.computeBoundingSphere(); return g;
  };
  const NC = (GRID - 1) / CH;
  for (let cj = 0; cj < NC; cj++) for (let ci = 0; ci < NC; ci++) {
    const fine = new THREE.Mesh(chunkGeo(ci, cj, 1), gmat), coarse = new THREE.Mesh(chunkGeo(ci, cj, 5), gmat);
    fine.receiveShadow = coarse.receiveShadow = true; fine.visible = false;
    scene.add(fine, coarse);
    chunks.push({ fine, coarse, x: (ci + 0.5) * CH * CELL - HALF, z: (cj + 0.5) * CH * CELL - HALF });
  }
  { // land beyond the square, running out to the mesas
    const na = 160, radii = [890, 1050, 1300, 1800, 2900], pos = [], nrm = [], idx = [];
    for (let j = 0; j <= na; j++) {
      const a = (j / na) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), sq = 1 / Math.max(Math.abs(c), Math.abs(s));
      radii.forEach((r, i) => {
        const x = c * (i === 0 ? HALF * sq - 1 : r * Math.max(1, sq * (i < 2 ? 1 : 0.8))), z = s * (i === 0 ? HALF * sq - 1 : r * Math.max(1, sq * (i < 2 ? 1 : 0.8)));
        pos.push(x, i === 0 ? heightAt(x, z) - 0.3 : (fbm(x * 0.006, z * 0.006, 3) - 0.5) * 30 - i * 3, z); nrm.push(0, 1, 0);
      });
    }
    const n = radii.length;
    for (let j = 0; j < na; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + n; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, gmat); m.material.side = THREE.DoubleSide; scene.add(m);
  }
  await step(0.75);

  const grass = createGrass(q, U, mulberry(515));
  scene.add(...grass.meshes);
  await step(0.9);

  const sky = createSky(U);
  scene.add(sky, createMesas(U), createMotes(q, U, mulberry(12)), createFlock(U, mulberry(31)), createButterflies(q, U, mulberry(47), GRID, CELL, HALF));

  // ---- framing for the picker: hawk gliding low, sun behind its shoulder, grass below
  const hx = HX, hz = HZ, hy = heightAt(hx, hz);
  const birdPos = new THREE.Vector3(hx, hy + 2.15, hz);
  const hero = {
    birdPos, birdYaw: 0, perched: false,
    camPos: new THREE.Vector3(hx + 1.32, hy + 2.42, hz + 2.04), camTarget: new THREE.Vector3(hx - 0.02, hy + 2.3, hz), fov: 40,
    preyPos: new THREE.Vector3(hx - 2.2, heightAt(hx - 2.2, hz - 3.5), hz - 3.5),
  };

  const obstacles = props.obstacles;
  const env = {
    id: 'hawk', scene, light, sunDir, waterLevel: null, radius: 720, heightAt,
    perches: props.perches, obstacles, covers: props.covers.filter((c) => obstacles.every((o) => Math.hypot(c.x - o.x, c.z - o.z) > o.r + 0.5)),
    preyField(x, z) {
      let inside = 660 - Math.hypot(x, z);
      for (let i = 0; i < obstacles.length; i++) { const o = obstacles[i], dx = x - o.x, dz = z - o.z; if (dx < 12 && dx > -12 && dz < 12 && dz > -12) inside = Math.min(inside, Math.hypot(dx, dz) - o.r); }
      return { inside, dx: 0, dz: 0 };
    },
    look: {
      sunColor: new THREE.Color(0.064, 0.030, 0.011), fogColor: new THREE.Color(0.24, 0.095, 0.15),
      fogDensity: 0.0016, fogHeight: 16, fogBase: -6, fogNoise: 0.55, shaft: 1, exposure: 0.95, bloom: 0.1, saturation: 1.14,
      lift: new THREE.Color(0.012, 0.0, 0.028), gain: new THREE.Color(1.03, 0.99, 0.98),
    },
    hero,
    spawn: { pos: new THREE.Vector3(0, heightAt(0, 40) + 28, 40), yaw: Math.PI },
    uniforms: U,
    blades: grass.blades,
    update(dt, t, o) {
      const cam = o.camera;
      U.uTime.value = t;
      cam.getWorldPosition(U.uCamPos.value);
      if (o.focus && o.focus !== cam.position) U.uBirdPos.value.copy(o.focus); else U.uBirdPos.value.set(0, 1e4, 0);
      U.uFocusAmt.value = o.focusAmt || 0;
      U.uAimOn.value = o.aim ? 1 : 0;
      if (o.aim) U.uAimPos.value.copy(o.aim); else { cam.getWorldDirection(fwd); U.uAimPos.value.copy(U.uCamPos.value).addScaledVector(fwd, 14); }
      if (lab) lab.apply();
      // grass rings lean ahead of the view so blades are spent where they can be seen
      cam.getWorldDirection(fwd);
      // zoomed in on far prey, the dense rings slide out to it: the lens never sees the blades by the camera
      const z = o.aim ? THREE.MathUtils.smoothstep(o.focusAmt || 0, 0.35, 0.8) * THREE.MathUtils.smoothstep(o.aim.distanceTo(U.uCamPos.value), 8, 20) : 0;
      grass.update(centre.copy(U.uCamPos.value).lerp(z ? o.aim : U.uCamPos.value, z), fwd.x * (1 - z), fwd.z * (1 - z));
      const cx = U.uCamPos.value.x, cz = U.uCamPos.value.z;
      props.lod(U.uCamPos.value.x, U.uCamPos.value.z);
      for (let i = 0; i < chunks.length; i++) { const c = chunks[i], near = Math.hypot(c.x - cx, c.z - cz) < 225; c.fine.visible = near; c.coarse.visible = !near; }
      if (props.wheel) props.wheel.rotation.z = t * 0.35 + Math.sin(t * 0.9) * 0.3;
    },
    dispose() {
      const seen = new Set();
      scene.traverse((o) => {
        if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.dispose(); }
        for (const m of [o.material].flat()) if (m && !seen.has(m)) { seen.add(m); for (const key of ['map', 'bumpMap']) m[key]?.dispose(); m.dispose(); }
        if (o.isInstancedMesh) o.dispose();
      });
      heightTex.dispose(); maskTex.dispose(); nz2.dispose(); nz3.dispose(); light.shadow.map?.dispose(); scene.clear();
    },
  };
  const fwd = new THREE.Vector3(), centre = new THREE.Vector3();

  // bench only: lab.html passes no aim or focusAmt to update(), and prints no scene-pass counts
  let lab = null;
  if (typeof location !== 'undefined' && location.pathname.includes('lab.html')) {
    const P = new URLSearchParams(location.search), aim = P.get('aim')?.split(',').map(Number), focus = +(P.get('focus') || 0);
    lab = { apply() { U.uFocusAmt.value = focus; if (aim) { U.uAimPos.value.set(...aim); U.uAimOn.value = 1; } } };
    const info = { frames: 0 };
    scene.onAfterRender = (r, s) => {
      if (s.overrideMaterial) return;
      if (++info.frames === 1) info.first = Math.round(performance.now() - t0);
      if (info.frames !== 40) return;
      let casters = 0; s.traverseVisible((o) => { if (o.castShadow && (o.isMesh)) casters++; });
      const e = document.getElementById('e');
      if (e) e.textContent += ` | scene calls ${r.info.render.calls} tris ${(r.info.render.triangles / 1e6).toFixed(2)}M casters ${casters} blades ${grass.blades} build ${info.ms}ms first frame ${info.first}ms |`;
    };
    info.ms = Math.round(performance.now() - t0);
    console.log(`[meadow] build ${info.ms} ms, hero bird ${birdPos.toArray().map((v) => v.toFixed(2))}`);
    env.info = info;
    lab.info = info;
  }
  onProgress?.(1);
  return env;
}
