import { chromium } from '@playwright/test';
const out = process.argv[2], B = 'http://127.0.0.1:3213';
const b = await chromium.launch(); const errs = [];
for (const [l, w, h] of [['en', 1440, 900], ['de', 390, 844], ['de', 768, 1024], ['pt-BR', 390, 844], ['es', 320, 640]]) {
  const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  const p = await c.newPage(); p.on('console', (m) => m.type() === 'error' && errs.push(l + w + m.text().slice(0, 200))); p.on('pageerror', (e) => errs.push(String(e)));
  const n = `${l}-${w}`;
  await p.goto(`${B}/${l}/learn/payment-history`); await p.waitForTimeout(700);
  const accept = p.locator('[role=dialog]:not([aria-modal=true]) button').first(); if (await accept.count()) await accept.click().catch(() => {});
  await p.screenshot({ path: `${out}/${n}-top.png` });
  await p.locator('#timeline-current').scrollIntoViewIfNeeded(); await p.evaluate(() => document.getElementById('history').scrollIntoView()); await p.waitForTimeout(300);
  await p.screenshot({ path: `${out}/${n}-stage.png` });
  await p.goto(`${B}/${l}/learn/payment-history#story-pix`); await p.waitForTimeout(700); await p.screenshot({ path: `${out}/${n}-pix.png` });
  await p.evaluate(() => { const d = document.querySelector('[aria-modal=true]'); for (const e of d.querySelectorAll('*')) if (e.scrollHeight > e.clientHeight + 50 && getComputedStyle(e).overflowY !== 'visible') e.scrollTop = 1e5; }); await p.waitForTimeout(200);
  await p.screenshot({ path: `${out}/${n}-pixend.png` });
  const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); console.log(n, 'overflow', wide);
  await c.close();
}
console.log(errs); await b.close();
