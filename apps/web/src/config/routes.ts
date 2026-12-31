/**
 * Routes Configuration
 *
 * Centralized route definitions for the application.
 * Marketing page routes removed 2026-04-04 (marketing pages deleted).
 * Only landing-group pages remain.
 */

export const ROUTES = {
  // Home & Core
  HOME: '/',

  // Interactive Features
  CALCULATOR: '/#calculator',
  MARKET: '/market',
  TOOLS: '/tools',
  TOOLS_CALCULATORS: '/tools?view=calculators',
  TOOLS_WORKBOOK: '/tools/resources/adelaide-money-workbook',
  TOOLS_SAVING_SPACE_WORKBOOK: '/tools/resources/where-could-this-money-come-from',
  TOOLS_ONE_AMOUNT_WORKBOOK: '/tools/resources/one-amount-different-paths',
  TOOLS_CHALLENGE_A_LITTLE_AT_A_TIME: '/tools/resources/a-little-at-a-time',
  TOOLS_CHALLENGE_AT_MY_OWN_PACE: '/tools/resources/at-my-own-pace',
  TOOLS_CHALLENGE_A_PLAN_TO_GET_THERE: '/tools/resources/a-plan-to-get-there',
  TOOLS_CHALLENGE_FOUR_WEEKS: '/tools/resources/four-weeks-to-get-started',

  // Landing Page Links
  BUSINESS_LANDING: '/business',

  // About & Info
  ABOUT: '/about',
  PROTOCOLS: '/protocols',
  SECURITY: '/security',
  HELP: '/help',
  SHARE: '/share',

  // Learn Center
  LEARN: '/learn',
  LEARN_CONVERSATIONS: '/learn/conversations',
  LEARN_STORIES: '/learn/stories',
  LEARN_COMPOUND_INTEREST: '/learn/compound-interest',
  LEARN_BITCOIN_HISTORY: '/learn/bitcoin-history',
  LEARN_GOLD_HISTORY: '/learn/gold-history',
  LEARN_PAYMENT_HISTORY: '/learn/payment-history',
  LEARN_FINANCIAL_CRISES: '/learn/financial-crises',
  LEARN_MONETARY_REFORMS: '/learn/monetary-reforms',
  LEARN_FRANKLIN: '/learn/franklin-compound-interest',
  LEARN_GROWTH: '/learn/growth-is-not-a-straight-line',
  LEARN_GERMANY_1923: '/learn/germany-hyperinflation-1923',
  LEARN_DOLLAR_ROLE: '/learn/dollar-role-scenarios',
  LEARN_STABLECOINS: '/learn/stablecoins',
  LEARN_PHONE_BANKING: '/learn/phone-banking',
  LEARN_HYPERINFLATION_HISTORY: '/learn/hyperinflation-history',

  // Legal
  LEGAL: {
    TERMS: '/legal/terms',
    PRIVACY: '/legal/privacy',
    COOKIES: '/legal/cookies',
  },
} as const;

/**
 * Helper function to get route by path
 * Useful for reverse lookups and route matching
 */
export const getRouteById = (id: string): string | undefined => {
  const flatRoutes: Record<string, string> = {};

  const flatten = (obj: Record<string, unknown>, prefix = ''): void => {
    Object.entries(obj).forEach(([key, value]) => {
      if (typeof value === 'string') {
        flatRoutes[prefix + key] = value;
      } else if (value && typeof value === 'object') {
        flatten(value as Record<string, unknown>, `${prefix}${key}_`);
      }
    });
  };

  flatten(ROUTES);
  return flatRoutes[id];
};

/**
 * Type for route paths
 */
export type RoutePath = (typeof ROUTES)[keyof typeof ROUTES] | string;
