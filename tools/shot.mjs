// node tools/shot.mjs "<url path>" out.png [width height waitMs] ; several shots: repeat groups separated by "--"
import { chromium } from 'playwright';
const groups = [[]]; for (const a of process.argv.slice(2)) a === '--' ? groups.push([]) : groups.at(-1).push(a);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader=false'] });
await Promise.all(groups.map(async ([path, out, w = 1280, h = 720, wait = 1500]) => {
  const p = await b.newPage({ viewport: { width: +w, height: +h } }); const errs = []; p.on('console', (m) => { if (m.type() === 'error' || /SHADER|WebGL/.test(m.text())) errs.push(m.text().slice(0, 700)); }); p.on('pageerror', (e) => errs.push('PAGE ' + e.stack?.slice(0, 500)));
  await p.goto((process.env.BASE || 'http://localhost:5199') + path); const bad = () => errs.some((e) => /^PAGE|status of 5|SHADER|^\w*Error/.test(e));
  const t0 = Date.now(); let ready = false; while (Date.now() - t0 < 25000 && !(ready = await p.evaluate(() => !!window.__ready)) && !bad()) await p.waitForTimeout(120); if (!ready) { errs.push('never became ready'); wait = 200; }
  await p.waitForTimeout(+wait); await p.screenshot({ path: out }); console.log(out, await p.evaluate(() => document.getElementById('e')?.textContent || ''), errs.length ? 'ERRORS:\n' + [...new Set(errs)].slice(0, 6).join('\n') : 'ok'); await p.close();
}));
await Promise.race([b.close(), new Promise((r) => setTimeout(r, 3000))]); process.exit(0);
