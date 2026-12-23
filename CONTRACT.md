# Birds of Prey: module contract

Browser game. Vite, plain JS ES modules, three 0.188, `WebGLRenderer`, GLSL (no TSL, no WebGPU). Read addon signatures in `node_modules/three/examples/jsm`, not from memory.
The player is a bald eagle (salmon, river, first light), a red-tailed hawk (voles, tall grass, late sun), a great horned owl (young snowshoe hares, snow forest, midnight) or a Harris's hawk, id `harris` (kangaroo rats and sidewinders, cactus desert, low sun under a storm). A herd can mix kinds: `SPECIES[id].prey` is one kind or a list dealt out in turn, and each animal carries its own `kind` and speeds. In development the game logs an error when a per-bird table has no entry for a bird.
Look: painterly, saturated, dramatic, almost psychedelic, but anatomically and ecologically honest. Every surface should have detail. No flat colours, no visible primitives.

## Rules for every module
- Units are metres. Y up. Models face **+Z**, their left is **+X**.
- Own only the files named in your brief. Do not edit other files. If you need a change elsewhere, say so in your report.
- All assets are procedural (geometry, canvas textures, GLSL) unless your brief says otherwise. No network requests at runtime.
- UI text, comments and docs: never use em dashes. Plain factual language, no superlatives.
- Use `src/lib/noise.js` (`mulberry, vnoise, fbm, ridged, clamp, lerp, smooth, damp, GLSL_NOISE`). Seed all randomness with `mulberry`.
- Allocate nothing per frame. Use InstancedMesh for anything repeated. Free GPU resources in `dispose()`.
- `q` is the quality object from `src/core/quality.js`: `{tier, density (0.25..1), shadow, tex, reflect, msaa}`. Scale instance counts by `q.density`. Target 60 fps at 'high' on an RTX A2000 at 1080p for the full scene, 30+ fps at 'low' on a phone.
- The scene renders into an HDR HalfFloat target. Tone mapping, bloom, height fog, sun shafts, DoF and vignette happen later in `src/core/pipeline.js`. Do not use scene.fog, do not tone map in your shaders, output linear colour. Emissive or sky values above 1 will bloom.
- Three layers of render: layer 0 is everything. Layer 1 is prey bodies only (mask pass, draws with an override material that supports skinning but NOT custom vertex shaders).

## Worlds: `src/env/river.js`, `meadow.js`, `snow.js`
`export async function createEnv(q, onProgress)` returns:
```
id, scene,
light: DirectionalLight, already added with its .target, castShadow = true. The game owns shadow camera, map size and position; you set colour and intensity only
sunDir: Vector3 unit, from ground toward sun or moon
waterLevel: number or null,  radius: playable radius (about 420)
heightAt(x,z): exact ground height, cheap (called hundreds of times per frame)
perches: [{pos: Vector3 (top surface of the branch or snag where feet go), yaw}] at least 14, spread over the map, 6 to 30 m high, on geometry that visibly looks perchable
obstacles: [{x,z,r,top}] trunks and rocks the bird must steer around
covers: [{x,z,r}] places prey hide (boulder or log in the river, burrow or thicket, snow den)
preyField(x,z): {inside, dx, dz}  inside = signed metres inside allowed prey area (negative outside); dx,dz = preferred travel direction (river: against the current)
look: {sunColor: Color, fogColor: Color, fogDensity, fogHeight, fogBase, fogNoise 0..1, shaft, exposure, bloom, saturation, lift: Color, gain: Color}
hero: {birdPos, birdYaw, perched, camPos, camTarget, fov, preyPos: Vector3}  // framing for the portrait picker panel (see below)
spawn: {pos, yaw}
uniforms: shared shader uniforms you use, including uFocusAmt, uCamPos, uAimPos (Vector3 the bird is looking at), uBirdPos
update(dt, t, {focus: Vector3 bird position, camera, vision 0..1, focusAmt 0..1, aim: Vector3 or null})
prerender(renderer, camera)?  optional, for a planar reflection at q.reflect scale; restore every renderer state you touch
dispose()
```
The picker shows each world in a tall portrait panel (roughly 640x1080), full live 3D: `hero` must frame the bird large in the middle third, with prey habitat below and sky above. Camera vertical fov is `hero.fov`; the panel is a vertical crop of a wide shot, so keep the bird centred.

## Birds: `src/birds/*` (exists)
`createBird(id,q)` gives `{group, head, pose, update(dt), talonAnchor, dims, dispose}`. Pose fields: flapPhase, flapAmp, fold (0 spread, 0.6 stoop tuck, 1 closed), sweep, tailSpread, tailPitch, tailRoll, legs (0 tucked, 1 thrown forward), talons (0 open, 1 closed), headYaw, headPitch, headRoll, perch (0..1 upright standing), brake (0..1 landing flare), bank, jaw.

## Prey: `src/prey/models.js`
`createPrey(kind, q)` with kind `salmon | vole | hare` returns `{group, kind, length, update(dt, s), dispose}`. `s = {speed m/s, turn rad/s, alert 0..1, state, t}`; state is one of `move, flee, freeze, hide, leap, caught`. Animate with SkinnedMesh bones or Object3D transforms only, never custom vertex shaders. Every solid body mesh calls `mesh.layers.enable(1)`; fur shells, whiskers and transparent parts do not. `group.userData.glow` is owned by the game.

## Rising air: `src/core/updrafts.js`
`createUpdrafts(id, spots, env, q)` returns `{group, update(dt, t, birdPos), dispose}`. It only draws; the lift itself is `Player.thermal()`.

## Audio: `src/audio/audio.js`
`createAudio()` returns `{ init() (call on a user gesture), setBird(id|null), play(name, {gain=1, rate=1, pan=0, dist=0}), setFlight({speed, dive 0..1, focus 0..1, slow 0..1, perched}) (speed in m/s), setQuarry(dist, pan, move), heartbeat(0..1), setMuted(b), muted, suspend(), resume() }`.
Names: call, flap, launch, perch, bump, dive, slow, strike, splash, grass, snow, catch, perfect, miss, alarm, leap, pulse, select, unlock, levelup, gameover.

## UI: `src/ui/ui.js`, `src/ui/ui.css`
See the brief and the header comment in `src/core/game.js` call sites. `createUI(root, cb)`. The HUD also reads `flow` (0..1), `flowOn` (`skim`, `updraft` or null), `task {text, n, of, done}`, `ground {x, y, on, d, rare}` and `stalk {x, y, k, mood, word, cover}`. `award(text, points)` floats a short bonus, `showPicker(saves, {posters})` uses still images, `showTrouble` replaces the game when graphics stop. `ui-lab.html` shows each state without the game.

## Bench
Dev server already runs on http://localhost:5199 (do not start another, do not stop it). HMR is fine.
`/lab.html?view=bird&id=eagle&cam=1.2,0.9,1.9&to=0,0,0&fov=35&pose={"perch":1}`, `/lab.html?view=prey&kind=vole&cam=..&state=move&speed=1`, `/lab.html?view=env&id=eagle&vis=0..1&focus=0..1&cam=..&to=..&fov=..&mode=natural`; without `cam`, env view uses `hero`. `&q=ultra|high|medium|low` picks quality.
`node tools/shot.mjs "<path>" shots/<yourname>-1.png [w h waitMs] -- "<path>" out.png` takes several shots in parallel on the real GPU and prints console and shader errors. At most 4 shots per call: other agents share the GPU, so its fps readout is only a rough guide. Look at your screenshots with the Read tool, and iterate until they look like key art. Keep every check short.

## Catch effects: `src/core/particles.js`
`new Particles(scene, env, q)`; `q.density` scales how much is thrown up, with a floor of 0.3. The drawing is split into `fx-water.js` (splash crown, droplets, foam), `fx-bits.js` (grass, seed, feathers, crystals), `fx-puffs.js` (dust, snow, mist) and `fx-common.js` (shared material setup).
