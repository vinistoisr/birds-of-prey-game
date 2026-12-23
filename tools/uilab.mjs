// node tools/uilab.mjs <outdir> [state,state] [desk,port,land] : screenshots of ui-lab.html, plus overlap and DOM-churn numbers
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const [out = 'shots/uilab', list = 'hud,target,alert,catch,pause,picker', views = 'desk,port,land'] = process.argv.slice(2);
const VIEWS = {
  desk: { viewport: { width: 1280, height: 720 } },
  port: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
  land: { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
};
mkdirSync(out, { recursive: true });
const BOXES = ['.gauge > svg', '.flow-word', '.sense', '.mode', '.low-note', '.counts', '.next', '.task', '.flight', '.top-btns', '.prompt.on', '.hint.on', '.card', '.award', '.stick', '.pad .tbtn', '.toast', '.aim .land.ground', '.ground-edge', '.stalk .mood', '.stalk .cover-dist', '.reticle .dist', '.reticle .note'];
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  for (const v of views.split(',')) {
    const x = await b.newContext(VIEWS[v]);
    for (const state of list.split(',')) {
      const p = await x.newPage(), errs = [];
      p.on('pageerror', (e) => errs.push(e.message));
      p.on('console', (m) => m.type() === 'error' && errs.push(m.text().slice(0, 200)));
      await p.goto(`${process.env.BASE || 'http://localhost:5199'}/ui-lab.html?s=${state}&bird=${process.env.BIRD || 'eagle'}`);
      await p.waitForFunction(() => window.ui, null, { timeout: 15000 });
      await p.evaluate(() => document.fonts.ready);
      await p.waitForTimeout(700);
      await p.screenshot({ path: `${out}/${v}-${state}.jpg`, type: 'jpeg', quality: 88 });
      const r = await p.evaluate(async (sel) => {
        const seen = [];
        for (const q of sel) for (const e of document.querySelectorAll(q)) {
          const c = e.getBoundingClientRect();
          if (c.width && c.height && e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) seen.push({ q, e, c });
        }
        const hits = [];
        for (let i = 0; i < seen.length; i++) for (let j = i + 1; j < seen.length; j++) {
          const a = seen[i], z = seen[j];
          if (a.e.contains(z.e) || z.e.contains(a.e) || (a.q === z.q)) continue;
          const w = Math.min(a.c.right, z.c.right) - Math.max(a.c.left, z.c.left), h = Math.min(a.c.bottom, z.c.bottom) - Math.max(a.c.top, z.c.top);
          if (w > 1 && h > 1) hits.push(`${a.q} x ${z.q} ${Math.round(w)}x${Math.round(h)}`);
        }
        const off = seen.filter((s) => s.c.left < -1 || s.c.right > innerWidth + 1 || s.c.top < -1 || s.c.bottom > innerHeight + 1).map((s) => `off screen ${s.q}`);
        let muts = 0;
        const hud = document.querySelector('.hud');
        const mo = new MutationObserver((l) => { muts += l.length; });
        mo.observe(hud, { subtree: true, childList: true, attributes: true, characterData: true });
        await new Promise((done) => { let n = 0; const f = () => (++n < 40 ? requestAnimationFrame(f) : done()); f(); });
        mo.disconnect();
        return { hits: [...hits, ...off], muts };
      }, BOXES);
      console.log(v, state, r.hits.join('; ') || 'clear', r.muts ? `MUTATIONS ${r.muts}` : '', errs.join(' | '));
      await p.close();
    }
    await x.close();
  }
} finally {
  await b.close();
}
