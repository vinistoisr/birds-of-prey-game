// The great horned owl's world: a boreal clearing under deep snow at midnight.
// North is +Z (aurora). The full moon hangs in the south, the Milky Way climbs beside it.
import * as THREE from 'three';
import { clamp } from '../lib/noise.js';
import { makeHeightfield, makeLayout, RADIUS } from './snow-world.js';
import { snowMaterial, makeRidges } from './snow-terrain.js';
import { makeNoise } from './snow-noise.js';
import { trackTexture } from './snow-tex.js';
import { makeForest } from './snow-trees.js';
import { makeSky, makeSnowfall, makePuffs } from './snow-sky.js';

export async function createEnv(q, onProgress) {
  const tick = async (v) => { onProgress?.(v); await new Promise((r) => setTimeout(r, 0)); };
  const scene = new THREE.Scene();
  const el = 20 * THREE.MathUtils.DEG2RAD, az = 7.5 * THREE.MathUtils.DEG2RAD;
  const sunDir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
  const uniforms = { uTime: { value: 0 }, uSunDir: { value: sunDir }, uFocusAmt: { value: 0 }, uCamPos: { value: new THREE.Vector3() }, uAimPos: { value: new THREE.Vector3() }, uBirdPos: { value: new THREE.Vector3() } };
  const uLod = { value: new THREE.Vector4() };
  const noise = makeNoise(), U = { ...uniforms, noise, uLod };

  const light = new THREE.DirectionalLight(new THREE.Color(0.63, 0.76, 1.0), 2.7);
  light.castShadow = true; light.shadow.bias = -0.0003; light.shadow.normalBias = 0.05;
  const hemi = new THREE.HemisphereLight(new THREE.Color(0.07, 0.17, 0.55), new THREE.Color(0.14, 0.22, 0.48), 0.75);
  scene.add(light, light.target, hemi);

  const field = makeHeightfield(), heightAt = field.heightAt, layout = makeLayout();
  await tick(0.12);
  const heroSpot = new THREE.Vector3(0, 0, 4); heroSpot.y = heightAt(0, 4) + 12.2;
  const tracks = trackTexture();
  const snow = snowMaterial(U, { ground: true, tracks });
  for (const g of field.geometries()) { const o = new THREE.Mesh(g, snow); o.receiveShadow = true; scene.add(o); }
  scene.add(makeRidges(U));
  await tick(0.2);

  const forest = await makeForest(q, U, heightAt, layout, heroSpot, tick);
  scene.add(forest.group);
  await tick(0.85);
  const sky = makeSky(sunDir, noise), snowfall = makeSnowfall(q, U), puffs = makePuffs(U, forest.trees);
  scene.add(sky.mesh, snowfall.mesh, puffs.mesh);

  // soft moonlit bounce off the snow onto whatever sits on the hero perch
  const fill = new THREE.PointLight(new THREE.Color(0.45, 0.62, 1.0), 2.4, 5, 1.6);
  fill.position.set(heroSpot.x + 0.7, heroSpot.y - 0.15, heroSpot.z + 1.5); scene.add(fill);

  // prey field: inside the clearings and lanes, away from trunks and crowns. Distance to the nearest is kept on a 2 m grid.
  const G = RADIUS + 1, CELL = 2, CAP = 14, clear = new Float32Array(G * G).fill(CAP);
  for (const o of forest.obstacles) {
    const gx = (o.x + RADIUS) / CELL, gz = (o.z + RADIUS) / CELL, s = Math.ceil(CAP / CELL);
    for (let j = Math.max(0, Math.floor(gz - s)); j <= Math.min(G - 1, gz + s); j++) for (let i = Math.max(0, Math.floor(gx - s)); i <= Math.min(G - 1, gx + s); i++) {
      const d = Math.hypot(i - gx, j - gz) * CELL - o.c; if (d < clear[j * G + i]) clear[j * G + i] = d;
    }
  }
  const preyField = (x, z) => {
    const fx = clamp((x + RADIUS) / CELL, 0, G - 1.001), fz = clamp((z + RADIUS) / CELL, 0, G - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * G + i;
    const c = (clear[k] * (1 - u) + clear[k + 1] * u) * (1 - v) + (clear[k + G] * (1 - u) + clear[k + G + 1] * u) * v;
    const edge = Math.min(layout.sdf(x, z) - 2, RADIUS - 60 - Math.hypot(x, z)), near = (c - 1.5) * 3;
    return { inside: Math.min(edge, near < 12 ? near : edge), dx: 0, dz: 0 };
  };

  const camPos = new THREE.Vector3(0.03, heroSpot.y - 0.03, heroSpot.z + 1.62);
  const hero = { birdPos: heroSpot.clone(), birdYaw: 0.55, perched: true, camPos, camTarget: new THREE.Vector3(0.01, heroSpot.y + 0.2, heroSpot.z), fov: 44, preyPos: new THREE.Vector3(0.5, heightAt(0.5, heroSpot.z - 42), heroSpot.z - 42) };
  const spawn = { pos: new THREE.Vector3(2, heightAt(2, 60) + 26, 60), yaw: Math.PI };

  // Shadow framing for benches. The game moves light.position itself; once it does, this stops.
  const set = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3(); let managed = false;
  const frameShadow = (camera) => {
    if (managed || light.position.distanceToSquared(set) > 1e-6) { managed = true; return; }
    camera.getWorldDirection(dir); const c = camera.position, far = clamp(12 + (c.y - heightAt(c.x, c.z)) * 1.4, 16, 80);
    const tx = Math.round(c.x + dir.x * far), tz = Math.round(c.z + dir.z * far), ty = heightAt(tx, tz) + 3, half = clamp(far * 1.7, 48, 110), sc = light.shadow.camera;
    light.target.position.set(tx, ty, tz); light.position.copy(sunDir).multiplyScalar(180).add(light.target.position); set.copy(light.position);
    if (sc.right !== half) { sc.left = sc.bottom = -half; sc.right = sc.top = half; sc.near = 20; sc.far = 360; sc.updateProjectionMatrix(); }
    if (light.shadow.mapSize.x !== q.shadow && !light.shadow.map) light.shadow.mapSize.set(q.shadow, q.shadow);
    light.target.updateMatrixWorld();
  };
  forest.update(camPos);
  await tick(1);

  return {
    id: 'owl', scene, light, sunDir, waterLevel: null, radius: RADIUS, heightAt,
    perches: forest.perches, obstacles: forest.obstacles, covers: forest.covers,
    look: {
      sunColor: new THREE.Color(0.17, 0.27, 0.52), fogColor: new THREE.Color(0.008, 0.025, 0.068), fogDensity: 0.006, fogHeight: 11, fogBase: -2, fogNoise: 0.9, shaft: 1.25,
      exposure: 1.08, bloom: 0.34, saturation: 1.07, lift: new THREE.Color(0.004, 0.008, 0.022), gain: new THREE.Color(0.99, 1.0, 1.05),
    },
    preyField, hero, spawn, uniforms,
    update(dt, t, { focus, camera, focusAmt = 0, aim }) {
      uniforms.uTime.value = t; sky.uniforms.uTime.value = t; uniforms.uFocusAmt.value = focusAmt;
      uniforms.uCamPos.value.copy(camera.position);
      if (focus) uniforms.uBirdPos.value.copy(focus); if (aim) uniforms.uAimPos.value.copy(aim);
      frameShadow(camera); forest.update(camera.position); puffs.update(t, focus || camera.position);
    },
    prerender(renderer) { sky.bake(renderer); },
    dispose() {
      const seen = new Set();
      scene.traverse((o) => {
        if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.dispose(); }
        if (o.material && !seen.has(o.material)) { seen.add(o.material); o.material.dispose(); }
        if (o.isInstancedMesh) o.dispose();
      });
      tracks.dispose(); noise.dispose(); forest.textures.forEach((t) => t.dispose()); sky.dispose(); snowfall.dispose(); puffs.dispose(); light.shadow.map?.dispose();
    },
  };
}
