/**
 * What stands in for the website's surroundings inside the Practice page: the language comes from
 * the page, and nothing is counted, logged or announced. `build.mjs` points the website's imports
 * of those modules here.
 */
import { createContext, useContext } from 'react';
import type { SupportedLocale } from '@diboas/i18n/config';

export { SegmentedControl } from '@/components/UI/SegmentedControl';
export { UsdEquivalentBadge } from '@/components/UI/UsdEquivalentBadge';

export const PageLocale = createContext<{ locale: SupportedLocale }>({ locale: 'en' });
export const useLocale = () => useContext(PageLocale);

export const useCalculatorAnalytics = () => {};

const silent = () => {};
export const Logger = { debug: silent, info: silent, warn: silent, error: silent };

export const applicationEventBus = { emit: silent };
export const ApplicationEventType = { CALCULATOR_DEPRECIATION_CLAMPED: 'clamped' };
