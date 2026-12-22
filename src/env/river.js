// The bald eagle's world: a Pacific Northwest salmon river at sunrise.
import * as THREE from 'three';
import { clamp } from '../lib/noise.js';
import { cx, dcx, halfWidth, bankDist, createGround, createTerrainMesh, noiseTexture } from './river-terrain.js';
import { createSky, createMist, createLeaves, createFlock } from './river-sky.js';
import { createWater } from './river-water.js';
import { createVegetation } from './river-veg.js';

const breathe = () => new Promise((r) => setTimeout(r, 0));
const SHADOW_HALF = 95;

export async function createEnv(q, onProgress = () => {}) {
  const t0 = performance.now(), stages = {};
  let mark = t0;
  const stage = async (name, p) => { const now = performance.now(); stages[name] = Math.round(now - mark); onProgress(p); await breathe(); mark = performance.now(); };

  const scene = new THREE.Scene();
  const sunDir = new THREE.Vector3(-0.13, 0.165, -1).normalize();
  const U = {
    uTime: { value: 0 }, uSunDir: { value: sunDir }, uCamPos: { value: new THREE.Vector3() }, uAimPos: { value: new THREE.Vector3() }, uBirdPos: { value: new THREE.Vector3() },
    uFocusAmt: { value: 0 }, uLodC: { value: new THREE.Vector2() }, uLodR: { value: 0 }, uLodF: { value: new THREE.Vector3() }, uFarR: { value: 1e5 }, uPaint: { value: 0.35 + 0.5 * Math.max(0, 1 - q.density) ** 2 }, tNoise: { value: null },
  };
  U.tNoise.value = noiseTexture();
  await stage('noise', 0.08);
  const ground = createGround(q), heightAt = ground.heightAt;
  await stage('ground', 0.28);
  const terrain = createTerrainMesh(ground, U); scene.add(terrain.group);
  await stage('terrain', 0.42);
  const veg = createVegetation(U, q, heightAt); scene.add(veg.group);
  await stage('vegetation', 0.8);
  const water = createWater(U, q, heightAt, veg.waterRocks); scene.add(water.mesh);
  const sky = createSky(U), mist = createMist(U, q, cx, halfWidth), leaves = createLeaves(U, q), flock = createFlock(U, cx);
  scene.add(sky.mesh, mist.mesh, leaves.mesh, flock.mesh);

  // low warm sun, cool sky fill, a rose bounce from behind the viewer so shadow sides keep colour
  const light = new THREE.DirectionalLight(0xffa25c, 5.2); light.castShadow = true;
  light.position.copy(sunDir).multiplyScalar(200); scene.add(light, light.target);
  const hemi = new THREE.HemisphereLight(0x93a8f0, 0x4a4a28, 1.85); scene.add(hemi);
  const fill = new THREE.DirectionalLight(0xb99aff, 0.55); fill.position.set(0.5, 0.35, 1); scene.add(fill, fill.target);
  await stage('water and sky', 1);

  const reflectHide = [...veg.reflectHide, mist.mesh, leaves.mesh];
  const z0 = 40, hx = cx(z0) - 0.3 * halfWidth(z0);
  const birdPos = new THREE.Vector3(hx, 4.6, z0);
  const hero = {
    birdPos, birdYaw: 0.75, perched: false,
    camPos: new THREE.Vector3(hx + 0.95, 4.42, z0 + 4.95), camTarget: new THREE.Vector3(hx, 4.66, z0), fov: 40,
    preyPos: new THREE.Vector3(hx + 1.5, -0.55, z0 + 3),
  };

  // the game owns the shadow camera; the lab bench does not set one, so give it something to show
  const lab = typeof location !== 'undefined' && location.pathname.endsWith('/lab.html');
  if (lab) {
    Object.assign(light.shadow.camera, { left: -SHADOW_HALF, right: SHADOW_HALF, top: SHADOW_HALF, bottom: -SHADOW_HALF, near: 1, far: 620 });
    light.shadow.camera.updateProjectionMatrix(); light.shadow.mapSize.set(q.shadow, q.shadow); light.shadow.bias = -0.0004; light.shadow.normalBias = 0.35;
  }
  const fwd = new THREE.Vector3();

  return {
    id: 'eagle', scene, light, sunDir, waterLevel: 0, radius: 720,
    heightAt, perches: veg.perches, obstacles: veg.obstacles, covers: veg.covers,
    preyField(x, z) {
      const s = dcx(z), l = Math.hypot(s, 1);
      return { inside: -bankDist(x, z) - 2, dx: -s / l, dz: -1 / l };
    },
    look: {
      sunColor: new THREE.Color(1.0, 0.56, 0.26).multiplyScalar(0.13), fogColor: new THREE.Color(0.11, 0.11, 0.25),
      fogDensity: 0.0023, fogHeight: 8.5, fogBase: 0.2, fogNoise: 0.9, shaft: 1.0,
      exposure: 0.8, bloom: 0.085, saturation: 1.24, lift: new THREE.Color(0.010, 0.004, 0.022), gain: new THREE.Color(1.03, 1.0, 0.99),
    },
    hero, spawn: { pos: new THREE.Vector3(cx(170), 32, 170), yaw: Math.PI },
    uniforms: U,
    stats: { stages, ms: Math.round(performance.now() - t0), ...veg.counts },
    update(dt, t, s = {}) {
      U.uTime.value = t; U.uFocusAmt.value = s.focusAmt || 0;
      if (s.focus) U.uBirdPos.value.copy(s.focus);
      if (s.aim) U.uAimPos.value.copy(s.aim);
      const cam = s.camera;
      if (!cam) return;
      U.uCamPos.value.copy(cam.position);
      veg.update(cam);
      if (lab) {
        cam.getWorldDirection(fwd);
        const fx = cam.position.x + fwd.x * 55, fz = cam.position.z + fwd.z * 55;
        light.target.position.set(fx, clamp(cam.position.y * 0.3, 0, 40), fz);
        light.position.copy(sunDir).multiplyScalar(300).add(light.target.position);
      }
    },
    prerender(renderer, camera) { water.prerender(renderer, scene, camera, reflectHide, veg.mirrorBefore, veg.mirrorAfter); },
    dispose() {
      terrain.dispose(); veg.dispose(); water.dispose(); sky.dispose(); mist.dispose(); leaves.dispose(); flock.dispose();
      U.tNoise.value.dispose(); light.shadow.dispose(); light.dispose(); hemi.dispose(); fill.dispose();
    },
  };
}
