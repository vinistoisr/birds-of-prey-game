// node tools/touchhunt.mjs [panel 0-2] : whole hunts in real time with real touch events on the on-screen buttons only.
// tap: tap Dive, hold and let go in the window. keep: never lift after the dive tap until the window. early: let go too soon. perch: tap Perch when it is green
import { chromium } from 'playwright';
const panel = +(process.argv[2] || 0), b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const x = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }), p = await x.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto((process.env.BASE || 'http://localhost:5199') + '/?q=low' + (process.env.QS || '')); await p.waitForFunction(() => window.__ready, null, { timeout: 45000 }); await p.waitForTimeout(500);
await p.touchscreen.tap([60, 200, 370][panel], 300); await p.waitForFunction(() => __bop.G.state === 'play', null, { timeout: 40000 }); // phones load the world after the tap
const c = await x.newCDPSession(p), S = [90, 660], mid = (k) => p.evaluate((k) => { const q = document.querySelector('.t-' + k).getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2]; }, k), D = await mid('dive'), P = await mid('perch'), F = await mid('flap');
let stick = [...S], down = null; const pt = (a, id) => ({ x: a[0], y: a[1], id }), send = (type, touchPoints) => c.send('Input.dispatchTouchEvent', { type, touchPoints });
await send('touchStart', [pt(S, 0)]);
const steer = async (sx, sy) => { stick = [S[0] + sx * 54, S[1] - sy * 54]; await send('touchMove', [pt(stick, 0), ...(down ? [pt(down, 1)] : [])]); };
const press = async (a) => { down = a; await send('touchStart', [pt(stick, 0), pt(a, 1)]); }, lift = async () => { if (!down) return; const a = down; down = null; await send('touchEnd', [pt(a, 1)]); };
const state = () => p.evaluate(() => { const B = __bop, l = B.G.player, cl = (v) => Math.max(-1, Math.min(1, v)); let sx = 0, sy = 0; const o = { mode: l.mode, can: l.canDive, near: !!l.near, catches: l.catches, miss: l.misses, hold: B.inp.hold, y: l.pos.y };
  if (l.mode === 'fly') { let q = l.target; if (!q) { let bd = 1e9; for (const a of l.herd.list) { if (a.caught || a.hidden) continue; const d = a.pos.distanceTo(l.pos); if (d > 25 && d < bd) { bd = d; q = a; } } } if (q) { const a = Math.atan2(q.pos.x - l.pos.x, q.pos.z - l.pos.z) - l.yaw; sx = cl(-Math.atan2(Math.sin(a), Math.cos(a)) * 1.6); } }
  if (l.mode === 'slow') { const d = l.dive, f = new B.THREE.Vector3(); B.camera.getWorldDirection(f); f.y = 0; f.normalize(); const dx = d.p.pos.x - d.aim.x, dz = d.p.pos.z - d.aim.z; sx = cl((dx * -f.z + dz * f.x) * 3); sy = cl((dx * f.x + dz * f.z) * 3); Object.assign(o, { ring: d.ring, win: d.window }); }
  if (l.dive) Object.assign(o, { grade: l.dive.grade, why: l.dive.why }); return Object.assign(o, { sx, sy }); });
async function hunt(kind) { let s, t = Date.now(), phase = 0, rel = null, slowAt = 0; const c0 = (await state()).catches; while (Date.now() - t < 40000) { s = await state(); await steer(s.sx, s.sy);
    if (phase === 0 && s.mode === 'fly' && s.can) { await press(D); if (kind !== 'keep') { await p.waitForTimeout(70); await lift(); } phase = 1; }
    else if (phase === 1 && s.mode === 'fly' && Date.now() - t > 1500 && !down) phase = 0;
    else if (phase === 1 && s.mode === 'slow') { slowAt ||= Date.now(); if (!down) await press(D); if (kind === 'early' ? s.ring < 0.58 : s.ring < s.win * 0.7) { rel = +s.ring.toFixed(2); await lift(); phase = 2; } }
    else if (phase && s.mode === 'recover') { await lift(); break; } await p.waitForTimeout(8); }
  s = await state(); console.log(kind.padEnd(6), JSON.stringify({ caught: s.catches - c0, grade: s.grade, why: s.why, letGoAt: rel, window: +(s.win ?? 0).toFixed?.(2), slowSecs: slowAt ? +((Date.now() - slowAt) / 1000).toFixed(1) : null })); await p.waitForFunction(() => __bop.G.player.mode === 'fly', null, { timeout: 8000 }); await p.waitForTimeout(600); }
for (const k of ['tap', 'keep', 'early']) await hunt(k);
{ let t = Date.now(), s, seen = []; await steer(0, 0); while (Date.now() - t < 25000) { s = await state(); if (seen.at(-1) !== s.mode) seen.push(s.mode); if (s.mode === 'perch') break; if (s.mode === 'fly' && s.near && await p.evaluate(() => document.querySelector('.t-perch').classList.contains('ready'))) { await press(P); await p.waitForTimeout(70); await lift(); } await p.waitForTimeout(60); }
  console.log('perch ', seen.join(' > '), ((Date.now() - t) / 1000).toFixed(1) + ' s'); await p.waitForTimeout(1500); await p.screenshot({ path: `shots/th-${panel}-perch.jpg`, type: 'jpeg', quality: 85 }); await press(F); await p.waitForTimeout(300); await lift(); await p.waitForTimeout(500); console.log('flap   ', (await state()).mode); }
console.log(errs.length ? errs : 'no page errors'); await Promise.race([b.close(), new Promise((r) => setTimeout(r, 3000))]); process.exit(0);
