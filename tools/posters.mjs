// node tools/posters.mjs [bird ...] [--candidates] : renders the live picker panels and saves public/posters/{eagle,hawk,owl,harris}.jpg (720x1280).
// --candidates writes several frames per bird to shots/poster-<id>-<n>.jpg for choosing the values in PICK.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

// phase: wingbeat (radians) for the flying birds. wait: extra settle seconds, moves the prey.
// time: world clock at the shutter. It fixes bank, camera drift, head tilt and where the owl's sound ring is (away from the bird here).
// zoom: tightens the lens a little over the live picker so the bird reads large on a small card.
const PICK = { eagle: { phase: 2.6, wait: 0, time: 6.5, zoom: 1.14 }, hawk: { phase: 2.6, wait: 0.5, time: 7, zoom: 1.14 }, owl: { phase: 0, wait: 0.9, time: 12, zoom: 1.32 }, harris: { phase: 0, wait: 0.6, time: 9, zoom: 1.32 } };
const RATE = { eagle: 10, hawk: 14, owl: 13, harris: 14 }, DT = 1 / 30, candidates = process.argv.includes('--candidates');

mkdirSync('public/posters', { recursive: true }); mkdirSync('shots', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 2880, height: 1280 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  await page.goto((process.env.BASE || 'http://localhost:5199') + '/?q=ultra&shot=1');
  await page.waitForFunction(() => window.__ready, null, { timeout: 60000 }).catch(() => { throw new Error('game did not become ready: ' + errors.slice(0, 3).join(' | ')); });
  await page.addStyleTag({ content: '#ui{visibility:hidden!important}#ui *{visibility:hidden!important;transition:none!important}' });
  await page.evaluate((zoom) => { __bop.G.manual = true; for (const [id, z] of Object.entries(zoom)) { const h = __bop.W[id].env.hero; h.fov = 2 * Math.atan(Math.tan((h.fov || 40) * Math.PI / 360) / z) * 180 / Math.PI; } }, Object.fromEntries(Object.entries(PICK).map(([id, p]) => [id, p.zoom])));

  const shoot = async (id, phase, wait) => {
    const rect = await page.evaluate(([id, phase, wait, rate, dt, time]) => {
      const B = window.__bop; B.G.hover = id; B.W[id].t = time - 2.5 - wait - dt;
      for (let i = 0; i < Math.round((2.5 + wait) / dt); i++) B.step(dt);
      const w = B.W[id]; if (!w.env.hero.perched) w.bird.pose.flapPhase = phase - dt * rate; B.step(dt);
      const r = document.querySelector(`.panel[data-bird="${id}"]`).getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    }, [id, phase, wait, RATE[id], DT, PICK[id].time]);
    // crop to 9:16 inside the panel, then let the browser resample and encode
    const width = Math.min(rect.width, rect.height * 9 / 16), height = width * 16 / 9;
    const png = await page.screenshot({ clip: { x: rect.x + (rect.width - width) / 2, y: rect.y + (rect.height - height) / 2, width, height } });
    const out = await page.evaluate(async (b64) => {
      const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
      const c = document.createElement('canvas'); c.width = 720; c.height = 1280; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, 720, 1280);
      let q = 0.82, url = c.toDataURL('image/jpeg', q);
      while ((url.length - 23) * 0.75 > 248000 && q > 0.4) url = c.toDataURL('image/jpeg', (q -= 0.03));
      return { data: url.slice(23), q };
    }, png.toString('base64'));
    return { buf: Buffer.from(out.data, 'base64'), q: out.q, rect };
  };

  const only = process.argv.slice(2).filter((a) => PICK[a]);
  for (const id of only.length ? only : Object.keys(PICK)) {
    if (candidates) {
      for (let n = 0; n < 4; n++) {
        const s = await shoot(id, [0, 1.2, 2.6, 4.4][n], id === 'owl' ? n * 0.9 : 0);
        writeFileSync(`shots/poster-${id}-${n}.jpg`, s.buf);
      }
      console.log(id, 'candidates saved');
    } else {
      const s = await shoot(id, PICK[id].phase, PICK[id].wait);
      writeFileSync(`public/posters/${id}.jpg`, s.buf);
      console.log(`${id}.jpg ${(s.buf.length / 1000).toFixed(0)} KB q=${s.q.toFixed(2)} panel ${Math.round(s.rect.width)}x${Math.round(s.rect.height)}`);
    }
  }
  if (errors.length) console.log('page errors:', [...new Set(errors)].slice(0, 4).join('\n'));
} finally {
  await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 3000))]);
}
process.exit(0);
