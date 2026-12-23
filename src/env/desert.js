// Harris's hawk country: Sonoran desert in late monsoon afternoon, storm wall on one side, low sun on the other.
import * as THREE from 'three';
import { mulberry, fbm, clamp } from '../lib/noise.js';
import { GRID, CELL, HALF, SUN_DIR, HILLS, makeField } from './desert-field.js';
import { groundMaterial } from './desert-shaders.js';
import { createPlants, HERO } from './desert-plants.js';
import { createSky, createRanges, createDust, createDevil } from './desert-sky.js';
import { noiseTexture2, noiseTexture3 } from './meadow-noise.js';

const yieldFrame = () => new Promise((r) => setTimeout(r));

export async function createEnv(q, onProgress) {
  const t0 = performance.now();
  const step = async (p) => { onProgress?.(p); await yieldFrame(); };

  const { H, M, heightAt } = await makeField((t) => step(t * 0.15));
  const heightTex = new THREE.DataTexture(H, GRID, GRID, THREE.RedFormat, THREE.FloatType);
  heightTex.needsUpdate = true;

  const scene = new THREE.Scene();
  const sunDir = SUN_DIR.clone();
  const nz2 = noiseTexture2(mulberry(3)), nz3 = noiseTexture3(mulberry(9));
  const U = {
    uNz2: { value: nz2 }, uNz3: { value: nz3 }, uHeight: { value: heightTex }, uTime: { value: 0 },
    uSunDir: { value: sunDir }, uSunCol: { value: new THREE.Color(1.0, 0.74, 0.42).multiplyScalar(2.15) },
    uSkyAmb: { value: new THREE.Color(0.17, 0.27, 0.62) }, uGndAmb: { value: new THREE.Color(0.13, 0.11, 0.17) },
    uCamPos: { value: new THREE.Vector3() }, uFwd: { value: new THREE.Vector3(0, 0, -1) }, uAimPos: { value: new THREE.Vector3() },
    uBirdPos: { value: new THREE.Vector3(0, 1e4, 0) }, uFocusAmt: { value: 0 }, uPix: { value: 0.0017 },
  };

  const light = new THREE.DirectionalLight(new THREE.Color(1.0, 0.68, 0.34), 3.4);
  light.castShadow = true;
  light.target.position.set(HERO[0], heightAt(HERO[0], HERO[1]), HERO[1]); light.position.copy(sunDir).multiplyScalar(260).add(light.target.position);
  light.shadow.mapSize.set(q.shadow, q.shadow);
  Object.assign(light.shadow.camera, { left: -80, right: 80, top: 80, bottom: -80, near: 40, far: 520 });
  light.shadow.bias = -0.0005; light.shadow.normalBias = 0.05;
  // the sky fill is for the birds and prey; the world's own shaders carry their ambient in uniforms
  scene.add(light, light.target, new THREE.HemisphereLight(0x8c9ce0, 0xa06a4c, 1.9));

  // ---- terrain in chunks, fine near the camera and coarse far away; vertices sit on height samples
  const gmat = groundMaterial(U);
  const chunks = [], CH = 75;
  const chunkGeo = (ci, cj, stride) => {
    const n = CH / stride, w = n + 3, pos = new Float32Array(w * w * 3), nrm = new Float32Array(w * w * 3), msk = new Uint8Array(w * w * 3), idx = [];
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
      // the outer ring is a skirt that hides cracks between detail levels
      const ii = clamp(i - 1, 0, n), jj = clamp(j - 1, 0, n), skirt = i === 0 || j === 0 || i === w - 1 || j === w - 1;
      const gi = ci * CH + ii * stride, gj = cj * CH + jj * stride, o = (j * w + i) * 3;
      const at = (a, b) => H[clamp(b, 0, GRID - 1) * GRID + clamp(a, 0, GRID - 1)];
      pos[o] = gi * CELL - HALF; pos[o + 1] = at(gi, gj) - (skirt ? 1.4 : 0); pos[o + 2] = gj * CELL - HALF;
      const nx = at(gi - 1, gj) - at(gi + 1, gj), nz = at(gi, gj - 1) - at(gi, gj + 1), l = Math.hypot(nx, 2 * CELL, nz);
      nrm[o] = nx / l; nrm[o + 1] = (2 * CELL) / l; nrm[o + 2] = nz / l;
      for (let k = 0; k < 3; k++) msk[o + k] = M[(gj * GRID + gi) * 3 + k];
    }
    for (let j = 0; j < w - 1; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.setAttribute('aMask', new THREE.BufferAttribute(msk, 3, true)); g.setIndex(idx); g.computeBoundingSphere(); return g;
  };
  const NC = (GRID - 1) / CH;
  for (let cj = 0; cj < NC; cj++) {
    for (let ci = 0; ci < NC; ci++) {
      const fine = new THREE.Mesh(chunkGeo(ci, cj, 1), gmat), coarse = new THREE.Mesh(chunkGeo(ci, cj, 5), gmat);
      fine.receiveShadow = coarse.receiveShadow = true; fine.visible = false;
      scene.add(fine, coarse);
      chunks.push({ fine, coarse, x: (ci + 0.5) * CH * CELL - HALF, z: (cj + 0.5) * CH * CELL - HALF });
    }
  }
  { // land beyond the square, running out to the ranges
    const na = 160, radii = [890, 1050, 1300, 1800, 2900], pos = [], nrm = [], msk = [], idx = [];
    for (let j = 0; j <= na; j++) {
      const a = (j / na) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), sq = 1 / Math.max(Math.abs(c), Math.abs(s));
      radii.forEach((r, i) => {
        const x = c * (i === 0 ? HALF * sq - 1 : r * Math.max(1, sq * (i < 2 ? 1 : 0.8))), z = s * (i === 0 ? HALF * sq - 1 : r * Math.max(1, sq * (i < 2 ? 1 : 0.8)));
        pos.push(x, i === 0 ? heightAt(x, z) - 0.3 : (fbm(x * 0.006, z * 0.006, 3) - 0.5) * 26 - i * 2 + (i < 3 ? 10 : 0), z); nrm.push(0, 1, 0); msk.push(0, 0, 0);
      });
    }
    const n = radii.length;
    for (let j = 0; j < na; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + n; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute('aMask', new THREE.Float32BufferAttribute(msk, 3)); g.setIndex(idx); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, gmat); gmat.side = THREE.DoubleSide; scene.add(m);
  }

  const plants = await createPlants(q, U, heightAt, (p) => step(0.3 + p * 0.65));
  scene.add(plants.group);

  const devil = createDevil(U);
  scene.add(createSky(U), createRanges(U), createDust(q, U, mulberry(12), GRID, CELL, HALF), devil.mesh);

  // ---- portrait: the hawk on a saguaro crown, lit flats below, the storm behind
  const birdPos = plants.heroPerch.clone();
  const fwd = new THREE.Vector3(-0.47, 0, -0.88).normalize();
  const camPos = birdPos.clone().addScaledVector(fwd, -2.3); camPos.y += 0.06;
  camPos.x += 0.12; camPos.z -= 0.06;
  const hx = birdPos.x + fwd.x * 24 + 2, hz = birdPos.z + fwd.z * 24;
  const hero = {
    birdPos, birdYaw: Math.atan2(fwd.x, fwd.z) + 0.75, perched: true,
    camPos, camTarget: birdPos.clone().add(new THREE.Vector3(0, 0.4, 0)), fov: 40,
    preyPos: new THREE.Vector3(hx, heightAt(hx, hz), hz),
  };

  // thin stems are widened to the height actually drawn
  scene.onBeforeRender = (r, s, c, target) => { U.uPix.value = 1.6 / Math.max(240, target?.height || 1080); };

  // obstacle lookup for preyField
  const grid = new Map(), OC = 24;
  for (const o of plants.obstacles) {
    for (let a = Math.floor((o.x - 14) / OC); a <= Math.floor((o.x + 14) / OC); a++) for (let b = Math.floor((o.z - 14) / OC); b <= Math.floor((o.z + 14) / OC); b++) {
      const k = a * 4096 + b; let l = grid.get(k); if (!l) grid.set(k, (l = [])); l.push(o);
    }
  }
  let covers = plants.covers.filter((c) => plants.obstacles.every((o) => Math.hypot(c.x - o.x, c.z - o.z) > o.r + 0.6));
  const out = { inside: 0, dx: 0, dz: 0 };
  const preyField = (x, z) => {
    let inside = 660 - Math.hypot(x, z);
    for (let i = 0; i < HILLS.length; i++) { const h = HILLS[i]; inside = Math.min(inside, Math.hypot(x - h[0], z - h[1]) - h[2] * 0.8); }
    for (let i = 0; i < plants.stands.length; i++) { const s = plants.stands[i]; inside = Math.min(inside, Math.hypot(x - s.x, z - s.z) - s.r); }
    const l = grid.get(Math.floor(x / OC) * 4096 + Math.floor(z / OC));
    if (l) for (let i = 0; i < l.length; i++) { const o = l[i], dx = x - o.x, dz = z - o.z; if (dx < 12 && dx > -12 && dz < 12 && dz > -12) inside = Math.min(inside, Math.hypot(dx, dz) - o.r); }
    return { inside, dx: out.dx, dz: out.dz };
  };
  covers = covers.filter((c) => preyField(c.x, c.z).inside > 0);

  const env = {
    id: 'harris', scene, light, sunDir, waterLevel: null, radius: 720, heightAt,
    perches: plants.perches, obstacles: plants.obstacles, covers, preyField,
    look: {
      sunColor: new THREE.Color(0.050, 0.030, 0.012), fogColor: new THREE.Color(0.095, 0.085, 0.175),
      fogDensity: 0.0011, fogHeight: 18, fogBase: -5, fogNoise: 0.6, shaft: 1, exposure: 1.0, bloom: 0.09, saturation: 1.06,
      lift: new THREE.Color(0.004, 0.004, 0.022), gain: new THREE.Color(1.03, 1.0, 0.97),
    },
    hero,
    spawn: { pos: new THREE.Vector3(0, heightAt(0, 40) + 36, 40), yaw: Math.PI + 0.087 },
    uniforms: U,
    update(dt, t, o) {
      const cam = o.camera;
      U.uTime.value = t;
      cam.getWorldPosition(U.uCamPos.value);
      cam.getWorldDirection(U.uFwd.value);
      if (o.focus && o.focus !== cam.position) U.uBirdPos.value.copy(o.focus); else U.uBirdPos.value.set(0, 1e4, 0);
      U.uFocusAmt.value = o.focusAmt || 0;
      if (o.aim) U.uAimPos.value.copy(o.aim); else U.uAimPos.value.copy(U.uCamPos.value).addScaledVector(U.uFwd.value, 14);
      if (lab) lab.apply(cam);
      const cx = U.uCamPos.value.x, cz = U.uCamPos.value.z;
      plants.lod(cx, cz, U.uFwd.value.x, U.uFwd.value.z);
      for (let i = 0; i < chunks.length; i++) { const c = chunks[i], near = Math.hypot(c.x - cx, c.z - cz) < 225; c.fine.visible = near; c.coarse.visible = !near; }
      devil.update(t, heightAt);
    },
    dispose() {
      const seen = new Set();
      scene.traverse((o) => {
        if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.dispose(); }
        for (const m of [o.material].flat()) if (m && !seen.has(m)) { seen.add(m); m.dispose(); }
        if (o.isInstancedMesh) o.dispose();
      });
      heightTex.dispose(); nz2.dispose(); nz3.dispose(); light.shadow.map?.dispose(); scene.clear();
    },
  };

  // bench only: move the shadow box with the view as the game does, and report layout checks
  let lab = null;
  if (typeof location !== 'undefined' && location.pathname.includes('lab.html')) {
    const ahead = new THREE.Vector3();
    lab = {
      apply(cam) {
        cam.getWorldDirection(ahead);
        const alt = Math.max(0, cam.position.y - heightAt(cam.position.x, cam.position.z)), ext = clamp(55 + alt * 1.1, 60, 200), c = light.shadow.camera;
        light.target.position.copy(cam.position).addScaledVector(ahead, Math.min(40, 12 + alt * 0.4)); light.target.position.y -= alt * 0.7;
        light.position.copy(light.target.position).addScaledVector(sunDir, 340); light.target.updateMatrixWorld();
        if (c.right !== ext) { c.left = c.bottom = -ext; c.right = c.top = ext; c.near = 1; c.far = 700; c.updateProjectionMatrix(); }
      },
    };
    const build = Math.round(performance.now() - t0);
    const P = plants.perches, heights = P.map((p) => +(p.pos.y - heightAt(p.pos.x, p.pos.z)).toFixed(1));
    let spacing = 1e9; const tl = plants.tall; for (let i = 0; i < tl.length; i++) for (let j = i + 1; j < tl.length; j++) spacing = Math.min(spacing, Math.hypot(tl[i][0] - tl[j][0], tl[i][1] - tl[j][1]));
    let crowd = 0; for (const p of P) { const d = env.obstacles.map((o) => [Math.hypot(o.x - p.pos.x, o.z - p.pos.z), o]).sort((a, b) => a[0] - b[0]); const host = d[0][1]; for (const [dd, o] of d) if (o !== host && dd - o.r < 3 && o.top > p.pos.y) crowd++; }
    const bad = covers.filter((c) => preyField(c.x, c.z).inside <= 0).length;
    let none = 0, all = 0; for (let x = -660; x <= 660; x += 30) for (let z = -660; z <= 660; z += 30) if (Math.hypot(x, z) < 660) { all++; if (!P.some((p) => Math.hypot(p.pos.x - x, p.pos.z - z) < 120)) none++; }
    env.info = { build, perches: P.map((p) => ({ k: p.kind, p: p.pos.toArray().map((v) => +v.toFixed(1)), yaw: +p.yaw.toFixed(2) })), heights, spacing, crowd, covers: covers.length, obstacles: env.obstacles.length, hill: preyField(HILLS[0][0], HILLS[0][1]).inside, flat: preyField(5, -60).inside, hero: birdPos.toArray() };
    console.log(`[desert] build ${build} ms perches ${P.length} heights ${Math.min(...heights)}..${Math.max(...heights)} covers ${covers.length} tallSpacing ${spacing.toFixed(1)} crowd ${crowd} coversOutside ${bad} noPerchInReach ${((none / all) * 100).toFixed(0)}% hill ${env.info.hill.toFixed(0)} flat ${env.info.flat.toFixed(0)}`);
    let frames = 0;
    scene.onAfterRender = (r, s) => {
      if (s.overrideMaterial || ++frames !== 40) return;
      const e = document.getElementById('e');
      if (e) e.textContent += ` | scene calls ${r.info.render.calls} tris ${(r.info.render.triangles / 1e6).toFixed(2)}M build ${build}ms |`;
    };
  }
  onProgress?.(1);
  return env;
}
