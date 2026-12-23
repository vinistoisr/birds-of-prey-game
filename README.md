<img src="assets/icon.svg" width="64" height="64" alt="">

# Birds of Prey

A 3D hunting game for the browser. Fly as a bald eagle over a salmon river, a red-tailed hawk over tall grass, a great horned owl over snow at night, or a Harris's hawk over a cactus desert with a storm coming. Each bird has its own way of seeing. Live at https://birds.vinceroyer.ca

## How to play

| | Desktop | Phone |
|---|---|---|
| Look and steer | Mouse | Left thumb |
| Climb | Hold W | Hold Flap |
| Zoom in | Hold Shift or right mouse | Hold Focus |
| Dive | Space or left click when the circle is green | Tap Dive when it is green |
| Strike | Hold, let go when the circle is green | Same |
| Skim | Push down near the ground, look up to leave | Same |
| Land | E when a branch mark is green | Tap Perch when it is green |
| Sense | Q | Sense |

Hunger never stops, so catches keep you alive. Prey get faster and warier every three catches. Each catch can be replayed with six cameras and a speed slider, and earns points for 20 skills.

Prey feed in a few small groups. A catch scatters its group, so the next hunt is somewhere else; a paw mark shows the way. Zoom in before diving to see what the animal is doing and how far it is from cover. Catching one that is feeding and has not noticed you pays extra, and so do a dive from high up and the one oversized animal in each world.

Skimming low is faster and costs less energy. Every bird except the owl can also climb in rising air, seen as pale columns. Both fill a meter that pays a skill point. Each day has one small optional goal.

Desktop is harder than touch: groups are farther apart, a raided group hides for longer, and the strike has less aim help. The vision slider in the pause menu goes from a natural picture to full raptor vision.

## Run it

```
npm install
npm run dev
```

`npm run build` writes `dist/`. `tools/deploy.ps1` builds and deploys to Cloudflare Pages.

## How it works

- three.js on WebGL 2, plain JavaScript modules. No game engine and no model files: birds, prey and worlds are built in code when the page loads.
- `src/core/pipeline.js` is the renderer after the scene pass: motion mask, trails, ray-marched light shafts, bloom, depth of field, then one vision shader per bird. Lighting is computed in high dynamic range and tone mapped for a normal display. Resolution drops by itself when frames take too long.
- Phones build only the chosen world, after it is picked, and show still images in the picker. If a page dies while loading, the next visit starts with a lighter picture. `?full` and `?lite` force either mode; `tools/posters.mjs` redraws the images.
- `src/env/` holds the four worlds, `src/birds/` and `src/prey/` the animals, `src/audio/` the sound, `src/ui/` the interface. `CONTRACT.md` describes how they connect.
- The owl's view is an interpretation. Real owls find prey under snow by hearing. They do not echolocate.
- The Harris's hawk's view is an interpretation too. Raptors resolve faster flicker than people do; the coloured echoes behind moving animals are our way of drawing that.

## Tests

The scripts in `tools/` drive real Chrome through Playwright against the dev server on port 5199.

- `play.mjs <bird>` plays one full hunt and saves a screenshot of each phase.
- `soak.mjs <bird> <catches>` plays for a few minutes with imperfect timing and reports catches, misses and energy.
- `touch.mjs` checks touch input, `touchhunt.mjs <0-3>` plays whole hunts by touch, `uilab.mjs` captures the interface states in `ui-lab.html`, `pick.mjs` the picker, `screens.mjs` the menus, `grip.mjs` prey in the talons, `ready.mjs` load time.

Checked in desktop Chrome and emulated phone sizes only. Safari and Firefox have not been tested.

## Credits

Sound sources and licences are in [public/audio/CREDITS.md](public/audio/CREDITS.md).
