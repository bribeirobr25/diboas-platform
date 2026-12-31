/** The website's calculators for the static Practice page (register `5.1165`). See README.md. */
import { Component, type ComponentType, type ReactNode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { IntlProvider } from 'react-intl';
import type { SupportedLocale } from '@diboas/i18n/config';
import { EmergencyFundCalculator } from '@/components/Sections/EmergencyFundCalculator';
import { InflationImpactCalculator } from '@/components/Sections/InflationImpactCalculator';
import { MoneyJobsContextual } from '@/components/Sections/MoneyJobsCalculator/MoneyJobsContextual';
import { fillScenarioCopy } from '@/lib/compound-interest/scenarioCopy';
import { comparePaths, CONTRACT, holdOnly, simulateKept } from '@/lib/payment-paths';
import texts from 'virtual:texts';
import css from 'virtual:css';
import { PageLocale } from './standIns';

const TOOLS: Record<string, ComponentType<{ country?: SupportedLocale }>> = {
  'emergency-fund': () => <EmergencyFundCalculator presentation="contextual" />,
  'inflation-impact': ({ country }) => (
    <InflationImpactCalculator presentation="contextual" initialCountry={country} />
  ),
  'money-jobs': () => <MoneyJobsContextual isShort />,
};

/** A calculator that fails while drawing must reach the page's message, not leave an empty box. */
class Guard extends Component<{ children: ReactNode; onFail: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFail();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function Drawn({ then }: { then: () => void }) {
  useEffect(then, [then]);
  return null;
}

/** A missing text would show its key: better the page's own error message. */
function refuse(error: Error): never {
  throw error;
}

/**
 * Draws calculator `id` into `host`. Resolves with a function that removes it. Rejects if it cannot
 * be drawn; `onLater` is called if it breaks afterwards. `country` is the one a calculator with a
 * choice of countries begins with, named by its language as on the website.
 */
function open(
  host: HTMLElement,
  id: string,
  locale: string,
  onLater?: () => void,
  country?: string
) {
  return new Promise<() => void>((resolve, reject) => {
    const Tool = Object.hasOwn(TOOLS, id) ? TOOLS[id] : undefined;
    if (!Tool || !Object.hasOwn(texts, locale)) {
      reject(new Error('unknown calculator or language'));
      return;
    }
    const shadow = host.shadowRoot ?? host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = css;
    const box = document.createElement('div');
    box.lang = locale;
    shadow.replaceChildren(style, box);
    const root = createRoot(box);
    const at = locale as SupportedLocale;
    const from =
      country && Object.hasOwn(texts, country) ? (country as SupportedLocale) : undefined;
    let drawn = false;
    const fail = () => {
      if (drawn) onLater?.();
      else reject(new Error('the calculator could not be drawn'));
    };
    const done = () => {
      drawn = true;
      resolve(() => root.unmount());
    };
    root.render(
      <Guard onFail={fail}>
        <IntlProvider locale={at} messages={fillScenarioCopy(texts[at], at)} onError={refuse}>
          <PageLocale.Provider value={{ locale: at }}>
            <Tool country={from} />
            <Drawn then={done} />
          </PageLocale.Provider>
        </IntlProvider>
      </Guard>
    );
  });
}

/**
 * The Payment Paths engine (plan L29, owner decision C), additive: pure functions, the same code the website's
 * calculator runs. `compute` decodes its input at runtime first, so a malformed call is a typed refusal. Practice uses
 * it from increments 9 and 10 (#470, #469) on; `open` and `ids` are unchanged.
 */
const paymentPaths = { contract: CONTRACT, compute: comparePaths, holdOnly, simulateKept };

Object.assign(globalThis, { diboasTools: { open, ids: Object.keys(TOOLS), paymentPaths } });
