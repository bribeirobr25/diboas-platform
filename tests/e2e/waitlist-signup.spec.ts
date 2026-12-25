/**
 * Waitlist signup — happy-path E2E test.
 *
 * Phase 4.3.c (audit/2026-05-08): smoke test that exercises the full UI
 * flow without touching the database. The `POST /api/waitlist/signup`
 * call is intercepted via `page.route()` and a deterministic stub
 * response is returned, so the test runs against the production build
 * without needing DATABASE_URL, encryption keys, or any other secret.
 *
 * Scope: verifies the form renders, validates client-side, submits, and
 * shows the confirmation. Does NOT verify the persistence layer — that
 * lives in `apps/web/src/app/api/waitlist/__tests__/signup.test.ts`
 * (route-level, with mocked store) and the contract tests in
 * `apps/web/src/lib/waitingList/__tests__/WaitlistApplicationService.test.ts`.
 */

import { test, expect, type Page } from '@playwright/test';
import { WAITLIST_SOURCES } from '../../apps/web/src/lib/waitingList/store/types';

/**
 * ⛑ `5.979` · WAITLIST-SOURCE-1 guard 8. This stub answered 200 to ANY body, so every modal
 * signup could be refused in production (an unaccepted `source`) while this test stayed
 * green. Every stub now checks the posted source against the one list the server uses.
 */
function expectListedSource(body: Record<string, unknown>) {
  if (body.source !== undefined) {
    expect(WAITLIST_SOURCES as readonly unknown[]).toContain(body.source);
  }
}

test.describe('Waitlist signup — happy path', () => {
  /* What each stubbed request posted, so a test can assert the exact source its form sends
     (WAITLIST-SOURCE-1, kept honest after the Dream Mode modal's test went with it, P13 PR-2). */
  let posted: Record<string, unknown>[] = [];

  test.beforeEach(async ({ page }) => {
    posted = [];
    // Stub the signup API. The real handler runs through CSRF, rate
    // limiting, encryption, and DB writes — all of which require env
    // vars / external services. The stub keeps the test hermetic.
    await page.route('**/api/waitlist/signup', async (route) => {
      const request = route.request();
      // Sanity: the email, and `gdprAccepted: true` (the join notice replaced the emails box, W-D1).
      const body = request.postDataJSON() as Record<string, unknown>;
      expect(body.email).toBeTruthy();
      expect(body.gdprAccepted).toBe(true);
      expectListedSource(body);
      posted.push(body);

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          position: 421,
          referralCode: 'DIBOAS-E2E1',
          referralUrl: 'https://diboas.com/?ref=DIBOAS-E2E1',
          tier: 'founding_member',
        }),
      });
    });

    // Stub the stats endpoint so the section deterministically renders
    // VersionA (founding-member spots remaining) regardless of real
    // counter state.
    await page.route('**/api/waitlist/stats**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          totalSignups: 100,
          foundingMemberSpotsRemaining: 1100,
          foundingMemberCap: 1200,
        }),
      });
    });
  });

  // P19 B2 (founder 2026-12-15): the home page's waitlist is hidden, so its sign-up case went with
  // it. The business form is the one left on the site, and it now carries that case's checks:
  // no consent box, the optional note box unticked, and the confirmation showing the position.
  test('submits the business page waitlist form, posts landing_b2b and shows confirmation', async ({
    page,
  }) => {
    await page.goto('/en/business#waitlist');
    const waitlistSection = page.locator('#waitlist');
    await waitlistSection.waitFor({ state: 'visible', timeout: 15_000 });
    // W-D1 (F5, G1): no consent box, an email is enough; the optional note box stays unticked.
    await expect(waitlistSection.locator('input[name="gdprAccepted"]')).toHaveCount(0);
    await expect(waitlistSection.locator('input[name="noteConsent"]').first()).not.toBeChecked();
    await waitlistSection.locator('input[name="email"]').first().fill('e2e+b2b@example.com');
    await waitlistSection.locator('form button[type="submit"]').first().click();
    await expect(waitlistSection.getByText('421')).toBeVisible({ timeout: 10_000 });
    expect(posted).toHaveLength(1);
    expect(posted[0]!.source).toBe('landing_b2b');
    expect(posted[0]).not.toHaveProperty('attributionConsent');
  });

  // HUMAN-CHECK-1 (5.1182): the first request used to fail and the automatic second try waited for
  // ever, so the button stayed on "loading" and nothing was sent.
  for (const [name, play] of [
    ['is blocked', 'abort'],
    ['loads but never answers', 'empty'],
  ] as const) {
    test(`signs up once when the robot check ${name}`, async ({ page }) => {
      let asked = 0;
      await page.route('**/149e9513-*/**', (route) => {
        asked += 1;
        return play === 'abort'
          ? route.abort()
          : route.fulfill({ status: 200, contentType: 'text/javascript', body: '' });
      });
      await page.goto('/en/business#waitlist');
      const waitlistSection = page.locator('#waitlist');
      await waitlistSection.waitFor({ state: 'visible', timeout: 15_000 });
      await waitlistSection.locator('input[name="email"]').first().fill('e2e+check@example.com');
      await waitlistSection.locator('form button[type="submit"]').first().click();
      await expect(waitlistSection.getByText('421')).toBeVisible({ timeout: 10_000 });
      expect(asked).toBeGreaterThan(0);
      expect(posted).toHaveLength(1);
    });
  }

  test('posts tool_money_jobs from the Money Jobs gate', async ({ page }) => {
    await page.goto('/en/tools/money-jobs');
    // the gate appears under a computed split; enter an amount if the page opens without one
    const gate = page.locator('form[class*="gateForm"]').first();
    if (!(await gate.isVisible())) {
      const amount = page
        .locator('input[inputmode="decimal"], input[inputmode="numeric"], input[type="number"]')
        .first();
      await amount.fill('3000');
      await amount.press('Tab');
    }
    await gate.waitFor({ state: 'visible', timeout: 15_000 });
    await gate.locator('input[name="email"]').fill('e2e+gate@example.com');
    // no consent box; the gate's note box (campaign links only) stays unticked
    await expect(gate.locator('input[name="noteConsent"]')).not.toBeChecked();
    await gate.locator('button[type="submit"]').click();
    await expect.poll(() => posted.length, { timeout: 10_000 }).toBe(1);
    expect(posted[0]!.source).toBe('tool_money_jobs');
  });
});
