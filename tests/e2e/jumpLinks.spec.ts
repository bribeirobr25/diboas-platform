/**
 * Register 5.1176: after an in-page link, another page and Back, the reader sees the page the address names. Next's
 * router ignores an address entry it did not write, so the old page stayed on screen.
 */
import { test, expect, type Page } from '@playwright/test';
import { settled } from './helpers/settled';

/** Without the fragment: a talk removes it shortly after it opens (`ScrollToHash`). */
const where = (page: Page) =>
  page.evaluate(() => [location.pathname, document.querySelector('h1')?.textContent]);

const JOURNEYS = [
  {
    name: 'a part of a talk',
    page: '/en/learn/money-objective',
    title: 'What is this money for?',
    jump: 'nav a[href="#beat2"], a[href="#beat2"]',
    target: '#beat2',
    away: 'a[href$="/learn/pay-yourself-first"]',
    other: 'Making space for a goal',
  },
  {
    name: 'a source number in a story',
    page: '/en/learn/monetary-reforms',
    title: 'When countries change their money',
    jump: 'a[id^="cite-tv-camara"]',
    target: '#source-tv-camara',
    away: 'article a[href$="/learn/germany-hyperinflation-1923"]',
    other: "When tomorrow's groceries cost more",
  },
];

for (const j of JOURNEYS)
  test(`should come back to the right page after ${j.name}`, async ({ page }) => {
    await page.goto(j.page);
    await settled(page);
    let loads = 0;
    page.on('load', () => (loads += 1));
    await page.locator(j.jump).first().click();
    await expect(page.locator(j.target)).toBeInViewport();
    // The jump itself is unchanged: the browser still marks its target.
    expect(await page.evaluate(() => document.querySelector(':target')?.id)).toBe(
      j.target.slice(1)
    );
    await page.locator(j.away).first().click();
    await expect(page.locator('h1')).toHaveText(j.other);

    await page.goBack();
    await expect(page.locator('h1')).toHaveText(j.title);
    expect(await where(page)).toEqual([j.page, j.title]);
    await page.goBack();
    await expect.poll(() => where(page)).toEqual([j.page, j.title]);
    await page.goForward();
    await page.goForward();
    await expect(page.locator('h1')).toHaveText(j.other);
    expect(loads).toBe(0);
  });
