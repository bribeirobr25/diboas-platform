import type { Page } from '@playwright/test';
import { expect, test } from './harness';

/**
 * V23.1 (step 23, plan P44 v3) in the browser, for Dot's #629 findings.
 * F-LA-01: typing in the catalogue search no longer writes an identical history entry per keystroke (WebKit refused more
 * than 100 in 10 s and the list went stale); counted here on any engine, and the match shows, and Back restores the query.
 * F-V23-03: "not saved" after an unknown save that did not land is shown in the panel's own visible notice, announced once,
 * and the goal form's field keeps its focus, value and selection. The route case is in practice-v20-opportunities-audit
 * (D2, D3).
 */
test.beforeAll(async ({ server }) => {
  await server.stop();
  await server.start({ PRACTICE_V20: '' });
});
test.afterAll(async ({ server }) => {
  await server.stop();
  await server.start();
});
const COUNT = `(()=>{const r=history.replaceState.bind(history);window.__rs=0;history.replaceState=function(...a){window.__rs++;return r(...a)}})()`;
const UNKNOWN = (landed: boolean) =>
  `(()=>{const c0=commit7;window.__once=1;commit7=async function(raw,changes){if(window.__once&&Object.keys(changes).includes('op1')){window.__once=0;${landed ? 'await c0(raw,changes);' : ''}throw Object.assign(Error('slow'),{unknown:true})}return c0(raw,changes)}})()`;
const ready = (p: Page) =>
  p.waitForFunction(() => typeof gate194 === 'undefined' || gate194 !== 'opening', null, {
    timeout: 15_000,
  });
const settle = (p: Page) =>
  p.waitForFunction(() => !busy && (typeof op10busy === 'undefined' || !op10busy), null, {
    timeout: 10_000,
  });

test('V23.1 · F-LA-01: 120 fast keystrokes in the catalogue search write no history entry; the match shows; Back and Forward keep route and query', async ({
  page,
}) => {
  const errs: string[] = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript(COUNT);
  await page.goto('/en');
  await ready(page);
  await page.locator('#nav22-catalog').click();
  await expect.poll(() => page.evaluate(() => R.s)).toBe('catalog');
  const box = page.locator('#app .search input[type="search"]');
  await box.click();
  const before = await page.evaluate(() => (window as any).__rs);
  await box.pressSequentially('a'.repeat(120));
  // V23 wrote 120 identical entries here (the witness is in practiceV20.v231.test.ts); the entry was written on arrival
  expect((await page.evaluate(() => (window as any).__rs)) - before).toBe(0);
  // the real wire7: the query is never in the history entry
  expect(await page.evaluate(() => JSON.stringify(history.state))).not.toContain('aaaa');
  // slow control: typing at a person's pace writes nothing either
  await box.fill('');
  const slow = await page.evaluate(() => (window as any).__rs);
  await box.pressSequentially('bank', { delay: 120 });
  expect((await page.evaluate(() => (window as any).__rs)) - slow).toBe(0);
  await box.fill('');
  await box.pressSequentially('petro');
  const hit = page.locator('#matches [data-click^="enterAsset("]');
  await expect(hit.first()).toBeVisible();
  const n = await hit.count();
  // open the match and come back: the last query and its list are back
  await hit.first().click();
  await expect.poll(() => page.evaluate(() => R.s)).toBe('asset');
  await page.goBack();
  await expect.poll(() => page.evaluate(() => R.s)).toBe('catalog');
  await expect(page.locator('#app .search input[type="search"]')).toHaveValue('petro');
  await expect(page.locator('#matches [data-click^="enterAsset("]')).toHaveCount(n);
  expect(await page.evaluate(() => JSON.stringify(history.state))).not.toContain('petro');
  // Forward and Back again: route and query stay consistent
  await page.goForward();
  await expect.poll(() => page.evaluate(() => R.s)).toBe('asset');
  await page.goBack();
  await expect.poll(() => page.evaluate(() => R.s)).toBe('catalog');
  await expect(page.locator('#app .search input[type="search"]')).toHaveValue('petro');
  await expect(page.locator('#matches [data-click^="enterAsset("]')).toHaveCount(n);
  expect(errs).toEqual([]);
});

test('V23.1 · F-V23-03 panel: a not-landed save says "not saved" in the panel\'s visible notice, once; the goal form keeps focus, value and selection', async ({
  page,
}) => {
  const errs: string[] = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto('/en');
  await ready(page);
  await page.locator('#nav22-goals').click();
  await page.locator('#new22').click();
  await expect.poll(() => page.evaluate(() => R.s)).toBe('form');
  await page.locator('#label').fill('Lisbon trip');
  // the opportunities panel inside the goal form
  await page.locator('#o10-t').click();
  await expect(page.locator('#o10-p')).toBeVisible();
  await expect(page.locator('#o10-p #o10-m')).toHaveCount(1);
  await page.evaluate((src) => eval(src), UNKNOWN(false));
  await page.locator('#o10-new').click();
  await page.locator('#o10-nt').fill('30');
  await page.locator('#o10-at').fill('12');
  await page.evaluate(() => op10('save'));
  await settle(page);
  const notsv = await page.evaluate(() => t10('notsv'));
  // still unknown: nothing said yet
  expect(await page.evaluate(() => (att10 as any)?.op)).toBe('new');
  expect(await page.locator('#o10-p #o10-m').innerText()).not.toBe(notsv);
  // the person is typing in the goal form when the page reads again
  await page.locator('#label').focus();
  await page.evaluate(() => ($('label') as HTMLInputElement).setSelectionRange(2, 6));
  await page.evaluate(() => refresh193(true));
  await expect.poll(() => page.evaluate(() => att10 === null)).toBe(true);
  await expect(page.locator('#o10-p #o10-m')).toBeVisible();
  await expect(page.locator('#o10-p #o10-m')).toHaveText(notsv);
  expect(await page.evaluate(() => $('say192').textContent)).toBe('');
  expect(
    await page.evaluate(() => {
      const e = document.activeElement as HTMLInputElement;
      return [e.id, e.value, e.selectionStart, e.selectionEnd];
    })
  ).toEqual(['label', 'Lisbon trip', 2, 6]);
  // a real later repaint of the panel (paint10, what fp10check and settle10 call) keeps the notice
  await page.evaluate(() =>
    ($('o10-w') as HTMLElement).firstElementChild?.setAttribute('data-old', '1')
  );
  await expect(page.locator('#o10-w [data-old]')).toHaveCount(1);
  await page.evaluate(() => {
    paint10();
  });
  await expect(page.locator('#o10-w [data-old]')).toHaveCount(0);
  await expect(page.locator('#o10-p #o10-m')).toHaveText(notsv);
  expect(errs).toEqual([]);
});

declare const gate194: any,
  busy: any,
  op10busy: any,
  op10: any,
  t10: any,
  refresh193: any,
  paint10: any,
  $: any;
declare let R: any, att10: any;
