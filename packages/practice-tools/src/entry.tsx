/** The website's calculators for the static Practice page (register `5.1165`). See README.md. */
import { Component, type ComponentType, type ReactNode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { IntlProvider } from 'react-intl';
import type { SupportedLocale } from '@diboas/i18n/config';
import { EmergencyFundCalculator } from '@/components/Sections/EmergencyFundCalculator';
import { fillScenarioCopy } from '@/lib/compound-interest/scenarioCopy';
import texts from 'virtual:texts';
import css from 'virtual:css';
import { PageLocale } from './standIns';

const TOOLS: Record<string, ComponentType> = {
  'emergency-fund': () => <EmergencyFundCalculator presentation="contextual" />,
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
 * be drawn; `onLater` is called if it breaks afterwards.
 */
function open(host: HTMLElement, id: string, locale: string, onLater?: () => void) {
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
            <Tool />
            <Drawn then={done} />
          </PageLocale.Provider>
        </IntlProvider>
      </Guard>
    );
  });
}

Object.assign(globalThis, { diboasTools: { open, ids: Object.keys(TOOLS) } });
