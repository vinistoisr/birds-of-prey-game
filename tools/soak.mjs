// node tools/soak.mjs <bird> <startCatches> [simSeconds] [timing error, share of ring] : an imperfect bot plays for a while; reports catches, misses, energy
import { chromium } from 'playwright';
const [id = 'eagle', c0 = '0', secs = '150', slop = '0.12'] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 320, height: 180 } }); const errs = []; p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); }); p.on('pageerror', (e) => errs.push('PAGE ' + e.stack?.slice(0, 500)));
const T0 = Date.now(); await p.goto((process.env.BASE || 'http://localhost:5199') + `/?bird=${id}&q=low&shot=1&fixed=1`); while (Date.now() - T0 < 40000 && !(await p.evaluate(() => window.__ready)) && !errs.length) await p.waitForTimeout(150);
const out = await p.evaluate(([c0, secs, slop]) => {
  const B = window.__bop, G = B.G, pl = G.player; G.manual = true; pl.catches = c0; G.bot = {};
  const log = { grades: {}, why: {}, minE: 1e9, caught: 0, miss: 0, starvedAt: null, hiddenShare: 0, dives: 0 }; let was = '', at = 0, off = [0, 0], n = 0, hid = 0; const start = performance.now(); let bumps = 0, low = 1e9; const on0 = pl.on; pl.on = (e, d) => { if (e === 'bump') bumps++; on0(e, d); };
  const g = () => (Math.random() + Math.random() + Math.random() - 1.5) / 0.75;
  let i = 0; for (; i < secs * 30 && performance.now() - start < 45000; i++) {
    if (G.state !== 'play') { log.starvedAt = +(i / 30).toFixed(0); break; }
    const m = pl.mode, L = pl.herd.list; G.bot = {}; for (const q of L) { n++; if (q.hidden) hid++; }
    if (m === 'fly') { let best = null, bd = 1e9; for (const q of L) { if (q.caught || q.hidden) continue; const d = q.pos.distanceTo(pl.pos); if (d < bd && d > 25) { bd = d; best = q; } } if (best) { const a = Math.atan2(best.pos.x - pl.pos.x, best.pos.z - pl.pos.z) - pl.yaw, e = Math.atan2(Math.sin(a), Math.cos(a)); G.bot.x = Math.max(-1, Math.min(1, -e * 1.6)); } G.bot.y = pl.pos.y < 26 ? 0.3 : -0.15; if (pl.target && !pl.carry && i % 20 === 0) B.inp.dive = true; }
    if (m === 'slow') { const D = pl.dive; if (was !== 'slow') { at = slop * g(); off = [g() * 0.25, g() * 0.25]; log.dives++; } const dx = D.p.pos.x + off[0] - D.aim.x, dz = D.p.pos.z + off[1] - D.aim.z, f = new B.THREE.Vector3(); B.camera.getWorldDirection(f); f.y = 0; f.normalize(); G.bot.x = Math.max(-1, Math.min(1, (dx * -f.z + dz * f.x) * 3)); G.bot.y = Math.max(-1, Math.min(1, (dx * f.x + dz * f.z) * 3)); G.bot.hold = D.ring > 0.13 + at; }
    if (was === 'slow' && m === 'recover') { const D = pl.dive; log.grades[D.grade || 'Miss'] = (log.grades[D.grade || 'Miss'] || 0) + 1; if (D.why) log.why[D.why] = (log.why[D.why] || 0) + 1; }
    was = m; log.minE = Math.min(log.minE, Math.round(pl.energy)); B.step(1 / 30);
  }
  log.bumps = bumps; log.simSecs = +(i / 30).toFixed(0); log.caught = pl.catches - c0; log.miss = pl.misses; log.day = pl.day; log.energy = Math.round(pl.energy); log.hiddenShare = +(hid / n).toFixed(2); return log;
}, [+c0, +secs, +slop]);
console.log(id, 'from catch', c0, JSON.stringify(out), errs.length ? 'ERRORS ' + errs.slice(0, 3).join(' | ') : 'no errors', ((Date.now() - T0) / 1000).toFixed(0) + 's');
await Promise.race([b.close(), new Promise((r) => setTimeout(r, 3000))]); process.exit(0);
