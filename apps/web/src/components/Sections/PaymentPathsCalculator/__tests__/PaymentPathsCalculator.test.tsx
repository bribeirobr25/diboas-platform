// @vitest-environment happy-dom
/**
 * Calculator 12's page in the browser's terms (plan L29 §4): the accessibility findings of the B2 audit, each pinned.
 * The missing field is named at the field; a problem inside the details opens them; one live region, quiet on load;
 * a month field says it wants a whole number; the results table keeps explicit table roles for the phone layout.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadPageNamespaces } from '@/lib/i18n/pageNamespaceLoader';
import { PaymentPathsCalculator } from '../PaymentPathsCalculator';

vi.mock('@/components/Providers', () => ({ useLocale: () => ({ locale: 'en' }) }));
vi.mock('@/hooks/useCalculatorAnalytics', () => ({ useCalculatorAnalytics: () => {} }));

async function renderPage() {
  const messages = await loadPageNamespaces('en', ['tools-payment-paths', 'tools-shared']);
  const view = render(
    <IntlProvider
      locale="en"
      messages={messages}
      onError={(e) => {
        throw e;
      }}
    >
      <PaymentPathsCalculator />
    </IntlProvider>
  );
  const t = (key: string) => messages[`tools-payment-paths.${key}`];
  return { ...view, t };
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('the Payment Paths page (audit of B2)', () => {
  it('should name the missing number of payments at its field, tied to its message', async () => {
    const { t } = await renderPage();
    const months = screen.getByRole('textbox', { name: t('input.N') });
    fireEvent.change(months, { target: { value: '' } });
    expect(months.getAttribute('aria-invalid')).toBe('true');
    const message = document.getElementById(`${months.id}-error`);
    expect(message?.textContent).toBe(t('errors.missing'));
    expect(months.getAttribute('aria-describedby')).toContain(`${months.id}-error`);
  });

  it('should say a month field wants a whole number, not an amount', async () => {
    const { t } = await renderPage();
    const months = screen.getByRole('textbox', { name: t('input.N') });
    fireEvent.change(months, { target: { value: '1,5' } });
    fireEvent.blur(months);
    expect(document.getElementById(`${months.id}-error`)?.textContent).toBe(t('errors.count'));
  });

  it('should open the details when the problem is inside them, and say when details are in use', async () => {
    const { t } = await renderPage();
    const toggle = screen.getByRole('button', { name: t('details.toggle') });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);
    const extra = screen.getByRole('textbox', { name: t('details.costLater') });
    fireEvent.change(extra, { target: { value: '100' } });
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByText(t('details.inUse'))).toBeTruthy();
    // An unreadable amount in the closed details opens them, so it can be seen.
    fireEvent.click(toggle);
    fireEvent.change(extra, { target: { value: '1,00,0' } });
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
  });

  it('should keep one live region, silent on load, that speaks the difference after a change', async () => {
    vi.useFakeTimers();
    const { container, t } = await renderPage();
    const live = container.querySelectorAll('[aria-live], [role="status"], [role="log"]');
    expect(live).toHaveLength(1);
    await act(async () => {
      vi.advanceTimersByTime(2000);
    });
    expect(live[0].textContent).toBe('');
    const payment = screen.getByRole('textbox', { name: t('input.p') });
    fireEvent.change(payment, { target: { value: '500' } });
    await act(async () => {
      vi.advanceTimersByTime(2000);
    });
    expect(live[0].textContent).toMatch(
      /costs USD\s1,000\.00 more than paying now, over the full term\./
    );
  });

  it('should ask again for a confirmation once the value it was given on changes (Dot, 8236730478)', async () => {
    const { t } = await renderPage();
    const payment = screen.getByRole('textbox', { name: t('input.p') });
    fireEvent.change(payment, { target: { value: '0' } });
    const zero = screen.getByRole('checkbox', { name: t('input.zeroConfirm') }) as HTMLInputElement;
    fireEvent.click(zero);
    expect(zero.checked).toBe(true);
    fireEvent.change(payment, { target: { value: '00' } });
    fireEvent.change(payment, { target: { value: '0' } });
    expect(
      (screen.getByRole('checkbox', { name: t('input.zeroConfirm') }) as HTMLInputElement).checked
    ).toBe(false);

    fireEvent.click(screen.getByRole('checkbox', { name: t('input.partialPeriod') }));
    const horizon = screen.getByRole('textbox', { name: t('input.H') });
    fireEvent.change(horizon, { target: { value: '6' } });
    const repeat = () =>
      screen.getByRole('checkbox', { name: /^For this example, I assume/ }) as HTMLInputElement;
    fireEvent.click(repeat());
    expect(repeat().checked).toBe(true);
    fireEvent.change(horizon, { target: { value: '12' } });
    expect(repeat().checked).toBe(false);
  });

  it('should keep PostHog autocapture out of the whole calculator, results included', async () => {
    const { container } = await renderPage();
    const root = container.firstElementChild!;
    expect(root.classList.contains('ph-no-capture')).toBe(true);
    expect(root.contains(screen.getByRole('table'))).toBe(true);
  });

  it('should give the results explicit table roles, which a phone layout of blocks would drop', async () => {
    await renderPage();
    const table = screen.getByRole('table');
    expect(table.getAttribute('role')).toBe('table');
    for (const row of table.querySelectorAll('tr')) expect(row.getAttribute('role')).toBe('row');
    for (const cell of table.querySelectorAll('td')) expect(cell.getAttribute('role')).toBe('cell');
  });
});
