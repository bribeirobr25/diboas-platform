'use client';

import { useEffect, useId, useLayoutEffect, useRef, useState, type ComponentType } from 'react';
import { useTranslation } from '@diboas/i18n/client';
import { isValidLocale, type SupportedLocale } from '@diboas/i18n/config';
import { LocaleLink } from '@/components/UI/LocaleLink';
import { LucideIcon, ChevronDown } from '@/components/UI/LucideIcon';
import { SectionErrorBoundary } from '@/lib/errors/SectionErrorBoundary';
import { markEntry, markOf } from '@/lib/navigation/entryMark';
import { PANELS, type NotCalculated, type PanelTool } from '@/lib/tools/panels';
import { PANEL_TOOLS, type PanelToolProps } from './panelTools';
import styles from './ToolPanel.module.css';

const NO_ANSWER_MS = 15_000;
/** The second click of a double click on "Close" lands on what moved up in its place. */
const DOUBLE_CLICK_MS = 350;

/**
 * Where a page was left for the complete tool. On the way Back the calculator is closed again and the page shorter, so
 * the browser's own memory of the place would end below the story. A story window keeps its place itself.
 */
let left: { tool: PanelTool; mark: string } | null = null;

type PanelState = 'closed' | 'loading' | 'failed' | 'open';

interface ToolPanelProps {
  tool: PanelTool;
  /** What a history story tells and the calculator does not calculate. */
  notCalculated?: NotCalculated;
  onOpen?: () => void;
  /** The reader leaves for the complete tool. */
  onLeave?: () => void;
}

/** A calculator that opens right below its button, and closes again (docs #415). */
export function ToolPanel({ tool, notCalculated, onOpen, onLeave }: ToolPanelProps) {
  const intl = useTranslation();
  const locale: SupportedLocale = isValidLocale(intl.locale) ? intl.locale : 'en';
  const t = (key: string) => intl.formatMessage({ id: `tools-shared.contextual.${key}` });
  const label = t(`open.${tool}`);

  const regionId = useId();
  const toggleRef = useRef<HTMLButtonElement>(null);
  const retryRef = useRef<HTMLButtonElement>(null);
  // A button is dead until the scripts run, which takes seconds on a slow phone, and for ever without them. Until
  // then the same words are a link to the tool page.
  const [isReady, setIsReady] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const linkHadFocus = useRef(false);
  useEffect(() => {
    linkHadFocus.current = panelRef.current?.contains(document.activeElement) ?? false;
    setIsReady(true);
  }, []);
  useLayoutEffect(() => {
    if (isReady && linkHadFocus.current) toggleRef.current?.focus({ preventScroll: true });
  }, [isReady]);
  useLayoutEffect(() => {
    const button = toggleRef.current;
    if (!isReady || !button || left?.tool !== tool || left.mark !== markOf()) return;
    left = null;
    return keepAtThird(button);
  }, [isReady, tool]);
  const [state, setState] = useState<PanelState>('closed');
  const [Tool, setTool] = useState<ComponentType<PanelToolProps> | null>(null);
  const request = useRef(0);
  const timeouts = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const openedAtTop = useRef(0);
  const stopSwallowing = useRef<(() => void) | undefined>(undefined);
  const returnToToggle = useRef(false);

  const forget = () => {
    request.current += 1;
    clearTimeout(timer.current);
  };
  useEffect(
    () => () => {
      forget();
      stopSwallowing.current?.();
    },
    []
  );

  /** "Try again" goes away: a reader who stands on it must not lose the place. */
  const leaveRetry = () => {
    if (retryRef.current && retryRef.current === document.activeElement)
      toggleRef.current?.focus({ preventScroll: true });
  };

  const load = () => {
    forget();
    const mine = request.current;
    setState('loading');
    // An answer after the limit is still welcome, so only the message changes here.
    timer.current = setTimeout(() => {
      timeouts.current += 1;
      setState('failed');
    }, NO_ANSWER_MS);
    PANEL_TOOLS[tool]().then(
      (component) => {
        if (mine !== request.current) return;
        forget();
        leaveRetry();
        setTool(() => component);
        setState('open');
      },
      () => {
        if (mine !== request.current) return;
        forget();
        timeouts.current = 0;
        setState('failed');
      }
    );
  };

  const retry = () => {
    // The browser hands back a request that never ends for as long as the page lives; only a new page asks again.
    if (timeouts.current >= 2) {
      window.location.reload();
      return;
    }
    leaveRetry();
    load();
  };

  const toggle = () => {
    if (state !== 'closed') {
      forget();
      setState('closed');
      return;
    }
    openedAtTop.current = toggleRef.current?.getBoundingClientRect().top ?? 0;
    onOpen?.();
    load();
  };

  const closeFromEnd = () => {
    stopSwallowing.current?.();
    stopSwallowing.current = swallowClicks(DOUBLE_CLICK_MS);
    returnToToggle.current = true;
    forget();
    setState('closed');
  };

  // From the end of the panel, the reader goes back to the button, at the height where they pressed it.
  useLayoutEffect(() => {
    if (state !== 'closed' || !returnToToggle.current) return;
    returnToToggle.current = false;
    const button = toggleRef.current;
    if (!button) return;
    button.focus({ preventScroll: true });
    scrollerOf(button).scrollBy({
      top: button.getBoundingClientRect().top - openedAtTop.current,
      behavior: 'instant',
    });
  }, [state]);

  const leave = () => {
    const mark = toggleRef.current?.closest('[role="dialog"]') ? undefined : markEntry();
    left = mark ? { tool, mark } : null;
    onLeave?.();
  };

  const isOpen = state !== 'closed';
  const { href } = PANELS[tool];
  const words = (
    <>
      {label}
      <LucideIcon icon={ChevronDown} size="sm" className={styles.arrow} />
    </>
  );

  return (
    <div ref={panelRef} className={styles.panel}>
      {isReady ? (
        <button
          ref={toggleRef}
          type="button"
          className={styles.toggle}
          aria-expanded={isOpen}
          aria-controls={isOpen ? regionId : undefined}
          // The second click of a double click would close what the first one opened.
          onClick={(event) => (event.detail > 1 ? undefined : toggle())}
        >
          {words}
        </button>
      ) : (
        <LocaleLink href={href} className={styles.toggle} prefetch={false}>
          {words}
        </LocaleLink>
      )}

      {isOpen ? (
        <div id={regionId} role="region" aria-label={label} className={styles.region}>
          <p className={styles.lead}>{t('lead')}</p>
          {notCalculated === undefined ? null : (
            <p className={styles.note}>
              {notCalculated === 'cases'
                ? t('recentDataCases')
                : intl.formatMessage(
                    { id: 'tools-shared.contextual.recentData' },
                    // Text, or the year would be grouped like an amount: "1,944".
                    { year: String(notCalculated) }
                  )}
            </p>
          )}
          <div role="status" className={state === 'loading' ? styles.loading : undefined}>
            {state === 'loading' ? <p className={styles.note}>{t('loading')}</p> : null}
            {state === 'failed' ? <p className={styles.note}>{t('error')}</p> : null}
          </div>
          {state === 'failed' ? (
            <button ref={retryRef} type="button" className={styles.toggle} onClick={retry}>
              {t('retry')}
            </button>
          ) : null}
          {state === 'open' && Tool ? (
            <SectionErrorBoundary
              sectionId={`tool-panel-${tool}`}
              sectionType="ToolPanel"
              fallback={CrashedTool}
            >
              <Tool locale={locale} />
            </SectionErrorBoundary>
          ) : null}
          <div className={styles.end}>
            <LocaleLink href={href} className={styles.fullTool} prefetch={false} onClick={leave}>
              {t('fullTool')}
            </LocaleLink>
            <button type="button" className={styles.toggle} onClick={closeFromEnd}>
              {t('close')}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** In the page's language; the boundary's own message is English only. */
function CrashedTool() {
  const intl = useTranslation();
  return (
    <p className={styles.note} role="alert">
      {intl.formatMessage({ id: 'tools-shared.contextual.error' })}
    </p>
  );
}

/** For a moment a click does nothing, wherever it lands: no link followed, no focus taken away. */
function swallowClicks(ms: number): () => void {
  const swallow = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
  };
  const stop = () => {
    clearTimeout(timer);
    document.removeEventListener('mousedown', swallow, true);
    document.removeEventListener('click', swallow, true);
  };
  const timer = setTimeout(stop, ms);
  document.addEventListener('mousedown', swallow, true);
  document.addEventListener('click', swallow, true);
  return stop;
}

/** Puts an element a third down the window, and once more after the browser has put back the place it remembers. */
function keepAtThird(element: HTMLElement): () => void {
  const place = () =>
    window.scrollBy({
      top: element.getBoundingClientRect().top - window.innerHeight / 3,
      behavior: 'instant',
    });
  place();
  const frame = requestAnimationFrame(place);
  return () => cancelAnimationFrame(frame);
}

/** The part of the page that scrolls around an element: a story window's own, or the page. */
function scrollerOf(element: HTMLElement): Element {
  for (let node = element.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if ((overflowY === 'auto' || overflowY === 'scroll') && node.scrollHeight > node.clientHeight)
      return node;
  }
  return document.scrollingElement ?? document.documentElement;
}
