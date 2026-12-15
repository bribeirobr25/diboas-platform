// Measure data/image-sizes.json (plan P18, D-A8; port of btc-history scripts/measure-image-sizes.mjs): for every
// displayed image, in the carousel (as the current story), the story dialog and the archive, the width in CSS px at
// which the whole picture is painted, at both edges of every viewport band, on the diBoaS page.
// Run against a production server after changing images, the page CSS or its layout:
//   pnpm --filter web build && pnpm --filter web start   (in another shell)
//   node apps/web/scripts/btc-history/measure-image-sizes.mjs [--base http://localhost:3000]
// Measured in Chromium at device pixel ratio 1; the browser multiplies `sizes` by the ratio itself.
import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { paintedWidth } from './painted.mjs';
import { sizesFingerprint } from './fingerprint.mjs';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DATA = path.join(WEB, 'src/lib/btc-history/data');
const read = (f) => JSON.parse(readFileSync(path.join(DATA, f), 'utf8'));

// The bands and contexts live in a TypeScript module; this reads them from its source so the two cannot drift.
function bandsFromSource() {
  const src = readFileSync(path.join(WEB, 'src/lib/btc-history/images.ts'), 'utf8');
  const block = src.slice(src.indexOf('export const BANDS'), src.indexOf('export const CONTEXTS'));
  const bands = [];
  for (const m of block.matchAll(/media:\s*'([^']*)',\s*samples:\s*\[([\s\S]*?)\]\s*,?\s*\}/g)) {
    bands.push({
      media: m[1],
      samples: [...m[2].matchAll(/\[\s*(\d+),\s*(\d+)\s*\]/g)].map((s) => [
        Number(s[1]),
        Number(s[2]),
      ]),
    });
  }
  if (bands.length < 5 || bands.at(-1).media !== '')
    throw new Error(`Could not read BANDS from images.ts (${bands.length})`);
  return bands;
}

export async function measureImageSizes(url, { log = () => {} } = {}) {
  const BANDS = bandsFromSource();
  const CONTEXTS = ['carousel', 'dialog', 'archive'];
  const { events } = read('timeline.json');
  const { images, variants } = read('images.json');
  const shown = events.map((e) => ({ id: e.id, src: images[e.art].src }));
  const natural = Object.fromEntries(
    shown.map((s) => [s.id, [variants[s.src].width, variants[s.src].height]])
  );
  const result = Object.fromEntries(
    shown.map((s) => [s.src, Object.fromEntries(CONTEXTS.map((c) => [c, BANDS.map(() => 0)]))])
  );
  const record = (id, context, band, width) => {
    const src = shown.find((s) => s.id === id).src;
    result[src][context][band] = Math.max(result[src][context][band], width);
  };
  const browser = await chromium.launch();
  const measureImg = (page, selector, id) =>
    page.evaluate(
      ([sel, nat, fn]) => {
        const img = document.querySelector(sel);
        return img ? new Function(`return (${fn})`)()(img, nat) : 0;
      },
      [selector, natural[id], paintedWidth.toString()]
    );
  // A timeout throws: measuring an image that never loaded would silently record a wrong width.
  const loaded = (page, selector) =>
    page.waitForFunction(
      (sel) => {
        const i = document.querySelector(sel);
        return !!i && i.complete && i.getBoundingClientRect().width > 0;
      },
      selector,
      { timeout: 30000 }
    );
  async function measure(band, [width, height]) {
    const context = await browser.newContext({
      viewport: { width, height },
      reducedMotion: 'reduce',
    });
    try {
      const page = await context.newPage();
      await page.goto(`${url}#event-${shown[0].id}`);
      await page.waitForSelector('#history-title');
      await page.evaluate(() => document.fonts.ready);
      for (const { id } of shown) {
        await page.evaluate((i) => (location.hash = `#event-${i}`), id);
        await page.waitForFunction(
          (i) =>
            document.querySelector('.journey-ruler [aria-selected="true"]')?.id ===
            `event-tab-${i}`,
          id
        );
        await loaded(page, '.cinema-object.is-current img');
        record(id, 'carousel', band, await measureImg(page, '.cinema-object.is-current img', id));
      }
      for (const { id } of shown) {
        await page.evaluate((i) => (location.hash = `#story-${i}`), id);
        await page.waitForFunction(
          (i) =>
            document.querySelector('dialog.evidence-room[open] #evidence-room-title') &&
            location.hash === `#story-${i}`,
          id
        );
        await loaded(page, 'dialog.evidence-room[open] .room-art img');
        record(
          id,
          'dialog',
          band,
          await measureImg(page, 'dialog.evidence-room[open] .room-art img', id)
        );
      }
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('dialog[open]'));
      await page.locator('.cinema-toolbar button[aria-haspopup="dialog"]').click();
      await page.waitForSelector('dialog.archive-dialog[open]');
      const rows = await page.locator('.archive-row').count();
      if (rows !== shown.length) throw new Error(`Archive shows ${rows} rows`);
      for (let i = 0; i < rows; i++) {
        const sel = `.archive-row:nth-child(${i + 1}) .archive-thumbnail img`;
        await page.locator(`.archive-row:nth-child(${i + 1})`).scrollIntoViewIfNeeded();
        const visible = await page.evaluate((s) => {
          const img = document.querySelector(s);
          return !!img && getComputedStyle(img.closest('.archive-thumbnail')).display !== 'none';
        }, sel);
        if (visible) await loaded(page, sel);
        record(
          shown[i].id,
          'archive',
          band,
          visible ? await measureImg(page, sel, shown[i].id) : 0
        );
      }
      log(`  measured ${width}×${height}`);
    } finally {
      await context.close();
    }
  }
  try {
    const jobs = BANDS.flatMap((b, i) => b.samples.map((vp) => [i, vp]));
    let next = 0;
    // One retry per viewport, so a slow moment on a busy machine does not abort the whole run.
    await Promise.all(
      Array.from({ length: 4 }, async () => {
        while (next < jobs.length) {
          const [band, vp] = jobs[next++];
          await measure(band, vp).catch(() => measure(band, vp));
        }
      })
    );
  } finally {
    await browser.close();
  }
  // Whole pixels, rounding up except for the last tenth (sub-pixel layout varies a hair between builds).
  for (const src in result)
    for (const c of CONTEXTS)
      result[src][c] = result[src][c].map((w) => Math.max(0, Math.ceil(w - 0.1)));
  return result;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const at = process.argv.indexOf('--base');
  const base = at > 0 ? process.argv[at + 1] : 'http://localhost:3000';
  const sizes = await measureImageSizes(`${base}/en/learn/bitcoin-history`, { log: console.log });
  writeFileSync(
    path.join(DATA, 'image-sizes.json'),
    JSON.stringify({ fingerprint: sizesFingerprint(), sizes }) + '\n'
  );
  console.log(`Wrote data/image-sizes.json (${Object.keys(sizes).length} images).`);
}
