// node tools/load.mjs [q] : cold load of the picker with a CPU profile, prints the time to ready and the costliest functions
import { chromium } from 'playwright';
const q = process.argv[2] || 'high', b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1200, height: 700 } }), c = await p.context().newCDPSession(p); await c.send('Profiler.enable'); await c.send('Profiler.start');
const t = Date.now(); await p.goto((process.env.BASE || 'http://localhost:5199') + `/?q=${q}`); await p.waitForFunction(() => window.__ready, null, { timeout: 45000, polling: 100 }); console.log('ready ms', Date.now() - t);
const { profile } = await c.send('Profiler.stop'), dt = profile.timeDeltas, by = new Map(profile.nodes.map((n) => [n.id, n])), self = {}; profile.samples.forEach((s, i) => { const f = by.get(s).callFrame, k = `${f.functionName || '(anon)'} ${f.url.split('/').pop().split('?')[0]}:${f.lineNumber + 1}`; self[k] = (self[k] || 0) + dt[i] / 1000; });
console.log(Object.entries(self).sort((x, y) => y[1] - x[1]).slice(0, 26).map(([k, v]) => v.toFixed(0).padStart(6) + ' ' + k).join('\n')); await Promise.race([b.close(), new Promise((r) => setTimeout(r, 3000))]); process.exit(0);
