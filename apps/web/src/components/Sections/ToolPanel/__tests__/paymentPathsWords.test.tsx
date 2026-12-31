/**
 * Calculator 12 inside talk D (gate TOOL-PANEL-1, plan L29 B3): drawn with exactly the texts its talk page sends, in
 * four languages, through both modes, every choice and the details. A missing text throws (the provider is strict); no
 * raw id, placeholder or selling word shows; the panel sends no analytics event; one link, to the complete tool.
 *
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { SUPPORTED_LOCALES, type SupportedLocale } from '@diboas/i18n/server';

const { where } = vi.hoisted(() => ({ where: { locale: 'en' } }));
vi.mock('@/lib/analytics', () => ({ analyticsService: { track: vi.fn() } }));
vi.mock('@/components/Providers', () => ({ useLocale: () => where }));
vi.mock('@/components/UI/LocaleLink', () => ({
  LocaleLink: ({ href, children }: React.PropsWithChildren<{ href: string }>) => (
    <a href={href}>{children}</a>
  ),
}));

import { analyticsService } from '@/lib/analytics';
import { loadPanelMessages } from '@/lib/tools/panelMessages';
import { ToolPanel } from '..';
import { EVERYWHERE, NEVER, OPEN, withTexts, words } from './panelSupport';

const texts: Record<string, Record<string, string>> = {};
beforeAll(async () => {
  for (const l of SUPPORTED_LOCALES) texts[l] = await loadPanelMessages(l, 'payment-paths');
});
afterEach(() => {
  cleanup();
  vi.mocked(analyticsService.track).mockClear();
});

const openPanel = async (l: SupportedLocale) => {
  where.locale = l;
  withTexts(l, texts[l], <ToolPanel tool="payment-paths" />);
  fireEvent.click(screen.getByRole('button', { name: OPEN['payment-paths'][l] }));
  const region = await screen.findByRole('region', { name: OPEN['payment-paths'][l] });
  await within(region).findByRole('table');
  return region;
};

const clean = (region: Element) => {
  for (const text of words(region)) {
    expect(text).not.toMatch(NEVER);
    expect(text).not.toMatch(/\{\w+[,}]|^tools-[a-z]/);
  }
};

describe.each(SUPPORTED_LOCALES)('Payment Paths in talk D, in %s', (l) => {
  it('should show the comparison, its disclaimer and the panel words, and send no event', async () => {
    const region = await openPanel(l);
    for (const text of EVERYWHERE[l]) expect(region.textContent).toContain(text);
    expect(region.textContent).toContain(texts[l]['tools-payment-paths.disclaimer']);
    expect(
      within(region)
        .getAllByRole('link')
        .map((a) => a.getAttribute('href'))
    ).toEqual(['/tools/payment-paths']);
    clean(region);
    expect(analyticsService.track).not.toHaveBeenCalled();
  });

  it('should keep every state worded, in both modes, every choice and the details', async () => {
    const region = await openPanel(l);
    const t = (key: string) => texts[l][`tools-payment-paths.${key}`];
    fireEvent.click(within(region).getByRole('button', { name: t('details.toggle') }));
    for (const name of ['funding.income', 'funding.mixed', 'funding.unknown', 'funding.money'])
      fireEvent.click(within(region).getAllByRole('radio', { name: t(name) })[0]);
    fireEvent.click(within(region).getByRole('checkbox', { name: t('input.partialPeriod') }));
    clean(region);
    fireEvent.click(within(region).getByRole('button', { name: t('mode.debt') }));
    for (const name of ['debt.principalOnly', 'debt.unknown', 'debt.full'])
      // The same words ("not sure yet") answer two questions, each in its own fieldset: the first is the debt's.
      fireEvent.click(within(region).getAllByRole('radio', { name: t(name) })[0]);
    expect(within(region).getByRole('table')).toBeTruthy();
    clean(region);
    expect(analyticsService.track).not.toHaveBeenCalled();
  });
});
