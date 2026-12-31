/**
 * SEO Constants
 * Semantic Naming: No hardcoding - all SEO values centralized
 * Code Reusability: Shared across all pages
 */

import { BRAND_CONFIG } from '@/config/brand';
import { ASSET_PATHS } from '@/config/assets';
import { DATE_FORMATS, CURRENCY_CONFIG } from '@/config/formats';

export const SEO_DEFAULTS = {
  // Site-wide defaults
  siteName: BRAND_CONFIG.NAME,
  siteUrl:
    process.env.NEXT_PUBLIC_BASE_URL ||
    `https://${process.env.NEXT_PUBLIC_SITE_DOMAIN || 'diboas.com'}`,
  defaultImage: ASSET_PATHS.SEO.DEFAULT_OG,
  twitterHandle: BRAND_CONFIG.TWITTER_HANDLE,

  // Default metadata
  defaultTitle: `${BRAND_CONFIG.NAME} - ${BRAND_CONFIG.TAGLINE}`,
  titleTemplate: `%s | ${BRAND_CONFIG.NAME}`,
  defaultDescription: `Open access and fair opportunities for everyone. Goal-driven wealth building. Your money, your wallet, your control.`,
  defaultKeywords: [
    'goal-driven investing',
    'wealth building',
    'digital dollar savings',
    'free money transfers',
    'non-custodial wallet',
    'financial platform',
    'earn more than bank',
    'side-pocket savings',
  ],

  // Technical SEO
  defaultRobots: 'index, follow',
  defaultViewport: 'width=device-width, initial-scale=1',
  defaultCharset: 'utf-8',

  // Open Graph defaults
  ogType: 'website' as const,
  ogLocale: 'en_US',

  // Structured data defaults
  organization: {
    name: BRAND_CONFIG.COMPANY_NAME,
    legalName: BRAND_CONFIG.LEGAL_NAME,
    foundingDate: BRAND_CONFIG.FOUNDING_DATE,
    address: {
      streetAddress: BRAND_CONFIG.ADDRESS.STREET,
      addressLocality: BRAND_CONFIG.ADDRESS.CITY,
      addressRegion: BRAND_CONFIG.ADDRESS.STATE,
      postalCode: BRAND_CONFIG.ADDRESS.ZIP,
      addressCountry: BRAND_CONFIG.ADDRESS.COUNTRY,
    },
    contactPoint: {
      ...(BRAND_CONFIG.SUPPORT_PHONE ? { telephone: BRAND_CONFIG.SUPPORT_PHONE } : {}),
      contactType: 'customer service',
      availableLanguage: ['English', 'Portuguese', 'Spanish', 'German'],
    },
    sameAs: [BRAND_CONFIG.TWITTER_URL, BRAND_CONFIG.LINKEDIN_URL, BRAND_CONFIG.GITHUB_URL],
  },
} as const;

/**
 * Page-specific SEO configurations
 * Only includes pages that exist in the (landing) route group.
 * Marketing pages removed 2026-04-04.
 */
export const PAGE_SEO_CONFIG = {
  home: {
    title: 'Financial Freedom Made Simple',
    description: 'See what $1,000 becomes in a year when you have access to fair opportunities.',
    keywords: ['goal-driven investing', 'wealth building', 'earn interest on savings'],
  },
  about: {
    title: 'About diBoaS - Our Mission and Vision',
    description:
      'Built because one grandmother deserved better. Now everyone does. Free transfers, real growth.',
    keywords: ['about diBoaS', 'financial inclusion', 'fair access wealth building'],
  },
  business: {
    title: 'diBoaS for Business - Enterprise Financial Solutions',
    description:
      'Stop losing 2-3% on every card payment. Put idle cash to work. Free payments, instant transfers.',
    keywords: ['business treasury', 'reduce card fees', 'idle cash yield'],
  },
  // 2026-05-13: renamed from 'daily-market' to 'market' (route + key parity).
  // Title is intentionally bare (no `| diBoaS` suffix) — see V4 comment around
  // line 143 below: the `titleTemplate` at line 20 already appends the brand,
  // so including it here would render `... | diBoaS | diBoaS`. Per-locale
  // override happens via the `market.seo.*` translation namespace; this
  // English string is the fallback when generateMetadata cannot resolve the
  // translation (e.g., SSR boundary or missing namespace).
  market: {
    title: 'Adelaide Market',
    description:
      'Calm macro intelligence for the financial markets, starting with Bitcoin. Understand the environment, not the next candle.',
    keywords: [
      'adelaide market',
      'market macro',
      'bitcoin macro',
      'macro regime',
      'btc environment',
      'calm finance',
    ],
  },
  // M3c (Market Macro activation, 2026-08-12): the per-view pages. Keys are
  // nested-route keys — sitemap KEY_TO_PATH + validate-seo KEY_TO_ROUTE map
  // them to /market/<slug>.
  'market-bitcoin': {
    title: 'Bitcoin Macro Environment',
    description:
      'The Bitcoin macro environment, read calmly: one weekly score from eleven signals. Understand the environment, not the next price move.',
    keywords: ['bitcoin macro', 'btc environment', 'macro regime', 'adelaide market'],
  },
  'market-backdrop': {
    title: 'The Macro Backdrop',
    description:
      'Dollar, rates and liquidity: the conditions behind the markets, read calmly every week.',
    keywords: ['macro backdrop', 'market macro', 'dollar index', 'adelaide market'],
  },
  help: {
    title: 'Help Center - Support & Resources',
    description:
      'Everything you need to know about diBoaS, how it works, fees, safety, and getting started. Clear answers, no jargon.',
    keywords: ['help', 'support', 'FAQ', 'getting started'],
  },
  protocols: {
    title: "The DeFi protocols we've researched",
    description:
      "The decentralized finance protocols diBoaS has researched, with each one's audits, track record and past problems. Being listed is not a recommendation.",
    keywords: ['protocol transparency', 'protocols researched', 'protocol audits'],
  },
  security: {
    title: 'Security - How diBoaS Is Designed to Protect Your Money',
    description:
      'How diBoaS is designed to protect your money: your wallet, your keys, a non-custodial architecture. diBoaS is pre-launch: no real-money features are live.',
    keywords: ['non-custodial security', 'your keys your money', 'wallet protection'],
  },
  share: {
    title: 'Share diBoaS - Invite Friends',
    description: 'Share diBoaS with friends and family and earn rewards together.',
    keywords: ['share', 'referral', 'invite friends'],
  },
  'legal/terms': {
    title: 'Legal & Compliance - Terms and Conditions',
    description: 'Read our terms of service, privacy policy, and compliance information.',
    keywords: ['terms of use', 'user agreement', 'legal terms'],
  },
  'legal/privacy': {
    title: 'Privacy Policy - Data Protection and Privacy',
    description: 'Learn how we protect your privacy and handle your personal data.',
    keywords: ['privacy policy', 'data protection', 'privacy rights'],
  },
  'legal/cookies': {
    title: 'Cookie Policy - Cookie Usage and Preferences',
    description: 'Information about how we use cookies and how to manage your cookie preferences.',
    keywords: ['cookie policy', 'cookies', 'tracking preferences'],
  },
  // V4 (audit/2026-05-08 visual review): titles intentionally omit
  // `| diBoaS` — the `titleTemplate: \`%s | ${BRAND_CONFIG.NAME}\`` at
  // line 20 already appends it. Including it here produced
  // `... | diBoaS | diBoaS` in the rendered <title>. These English
  // strings act as the fallback only — V2 wires per-locale lookups in
  // `lib/learn/lessonMetadata.ts` that take precedence.
  // English fallbacks of learn.json `seo.*` and learn-library.json `seo.<area>.*` (docs #412).
  learn: {
    title: 'Learn about money: conversations, stories and tools',
    description:
      'Explore simple conversations about money, real financial history and educational tools to understand saving, purchasing power and risk.',
    keywords: ['how money works', 'financial literacy', 'budgeting basics', 'learn about money'],
  },
  'learn/conversations': {
    title: 'Eleven conversations about money in everyday life',
    description:
      'Short, plain conversations about goals, interest, saving, budgets and debt. Read them in any order, with examples and free educational tools.',
    keywords: ['money conversations', 'money basics', 'saving and debt', 'learn about money'],
  },
  'learn/stories': {
    title: 'Money stories: real events and what they changed',
    description:
      'Real stories about gold, Bitcoin, payments, currency reforms, hyperinflation and interest, with sources, plus invented examples and imagined dollar scenarios.',
    keywords: ['money stories', 'history of money', 'inflation stories', 'learn about money'],
  },
  // btc-history (plan P18, D-A11): "Bitcoin: The Human Story". English fallback only: the localized title and
  // description are the btc-history-ui catalogue's page.* (btcHistorySeo.test.ts keeps these literals equal to them).
  'learn/bitcoin-history': {
    title: 'Bitcoin: The Human Story',
    description:
      'An independent interactive story of Bitcoin, its history and its effects on society. No price predictions. No taking sides.',
    keywords: ['bitcoin history', 'bitcoin timeline', 'history of bitcoin', 'learn bitcoin'],
  },
  // Gold history (docs #392). English fallback only: the localized texts are the gold-history catalogue's page.*
  // (timelineSeo.test.ts keeps these literals equal to them).
  'learn/gold-history': {
    title: "Gold history: from an ancient crown to today's markets",
    description:
      'From a royal crown to money, reserves and modern markets: 22 short stories about gold, with sources. No price predictions or investment recommendations.',
    keywords: ['gold history', 'history of gold', 'gold standard history', 'gold and money'],
  },
  // Payment history (docs #421). English fallback only: the localized texts are the payment-history catalogue's page.*
  // (timelineSeo.test.ts keeps these literals equal to them).
  'learn/payment-history': {
    title: 'Instant payments: a global history',
    description:
      'Nine short stories with sources, from money sent by phone to SPEI, UPI, Pix and FedNow. And why money can reach you before the banks have settled up.',
    keywords: ['instant payments', 'history of payments', 'fast payment systems', 'Pix UPI FedNow'],
  },
  // Financial crises (docs #422). English fallback only: the localized texts are the financial-crises catalogue's page.*
  // (timelineSeo.test.ts keeps these literals equal to them).
  'learn/financial-crises': {
    title: 'Financial crises in history: twelve true stories',
    description:
      'From a London lender in 1866 to Credit Suisse in 2023: what happened, what it meant for ordinary people and what was done. With sources, no predictions.',
    keywords: [
      'financial crisis history',
      'bank runs',
      'list of financial crises',
      'banking crisis explained',
    ],
  },
  // Learn stories (docs #387). English fallback only: the localized texts are the stories catalogue's
  // (storyRegistration.test.ts keeps these literals equal to them).
  'learn/monetary-reforms': {
    title: 'Currency reforms: what happens when countries change their money?',
    description:
      'Brazil, Argentina and Zimbabwe: three true stories of how money can change, and why it matters for our plans. With sources, without predictions.',
    keywords: ['currency reform', 'Plano Real', 'corralito', 'Zimbabwe Gold ZiG'],
  },
  'learn/franklin-compound-interest': {
    title: 'Benjamin Franklin and compound interest: a 200-year gift',
    description:
      'In 1790, Benjamin Franklin left two cities money for a two-hundred-year plan to help young tradesmen. What can it teach us about interest and time?',
    keywords: [
      'Benjamin Franklin',
      'Franklin trust',
      'compound interest history',
      'interest on interest',
    ],
  },
  'learn/growth-is-not-a-straight-line': {
    title: 'Why a 20% gain does not undo a 20% loss',
    description:
      "If money loses 20% and then gains 20%, does it come back to where it started? Let's work it out together.",
    keywords: [
      'percentage loss and gain',
      'market value and interest',
      'why percentages do not cancel out',
      'learn about saving',
    ],
  },
  'learn/germany-hyperinflation-1923': {
    title: "Germany's 1923 hyperinflation: what happened to purchasing power?",
    description:
      "In Germany in 1923, even a wage paid today could buy less by the next day. Let's look at what happened and why money needs to hold its value.",
    keywords: [
      'Germany hyperinflation 1923',
      'Rentenmark',
      'purchasing power',
      'price of bread 1923',
    ],
  },
  'learn/dollar-role-scenarios': {
    title: "What if the US dollar's global role changed?",
    description:
      "Understand the dollar's role in trade, reserves and debt, what has actually changed, four possible scenarios and what they could mean for prices and loans.",
    keywords: [
      'role of the US dollar',
      'reserve currency',
      'exchange rates and prices',
      'dollar scenarios',
    ],
  },
  'learn/stablecoins': {
    title: 'What are stablecoins? How they work and their risks',
    description:
      'A token that aims to be worth a dollar is not a dollar in the bank. See what stands behind it, who can exchange it and what can go wrong.',
    keywords: ['what is a stablecoin', 'stablecoin risks', 'what is USDC', 'digital dollar token'],
  },
  'learn/hyperinflation-history': {
    title: 'Hyperinflation explained: Germany, Hungary and Zimbabwe',
    description:
      'What happens when prices run away from wages? Three true stories of hyperinflation, how people coped and how each one ended. Without predictions.',
    keywords: [
      'what is hyperinflation',
      'hyperinflation Hungary',
      'hyperinflation Zimbabwe',
      'causes of hyperinflation',
    ],
  },
  'learn/phone-banking': {
    title: 'Digital bank, fintech or payment app: the difference',
    description:
      'Two apps can show the same balance and stand for different promises. See who holds the money, what it costs and what happens if the company fails.',
    keywords: [
      'digital bank vs fintech',
      'payment app safety',
      'deposit guarantee',
      'payment account',
    ],
  },
  'learn/compound-interest': {
    title: 'How compound interest works, with an example',
    description:
      'What happens when interest earns interest? A plain example with $1,000, and a calculator to try your own numbers. Illustrative rates, not a forecast.',
    keywords: [
      'compound interest',
      'interest on interest',
      'how money grows',
      'learn about saving',
    ],
  },
  'learn/money-objective': {
    title: 'Saving for a goal: how much is that per month?',
    description:
      'A name, an amount and a date make a goal easier to picture. One example: a $600 trip, $200 already saved, and how much the rest would be per month.',
    keywords: ['savings goal', 'naming your money', 'goal planning', 'learn saving'],
  },
  'learn/pay-yourself-first': {
    title: 'What does “pay yourself first” mean?',
    description:
      'Where the expression helps and where it does not: essential bills come first, and in some months there is nothing left to put aside. With a simple example.',
    keywords: ['pay yourself first meaning', 'saving and bills', 'when to save', 'learn saving'],
  },
  'learn/ten-percent': {
    title: 'Saving 10%: what does it mean in practice?',
    description:
      'One well-known source of the idea of saving a tenth, what 10% is in real amounts, and why it is an example and not a rule that everyone must follow.',
    keywords: ['save 10%', 'what is a percentage', 'how much to save', 'learn saving'],
  },
  'learn/seventy-percent': {
    title: 'Income and expenses: understanding your budget',
    description:
      'What is left when required expenses are paid, and what happens when they rise? Two small calculations, and why 70% is an example and not a limit.',
    keywords: ['income and expenses', 'spending gap', 'budget basics', 'learn budgeting'],
  },
  'learn/clearing-debt': {
    title: 'How interest affects the cost of debt',
    description:
      'How interest makes a debt grow, shown with $100 at a fixed 25% a year, and why interest you avoid is a lower cost and not a return.',
    keywords: [
      'interest on debt',
      'credit card interest',
      'cost of borrowing',
      'learn debt basics',
    ],
  },
  'learn/putting-it-together': {
    title: 'Money basics: savings, goals and debt',
    description:
      'Six ideas about money and one made-up month: $1,000 comes in, $850 is needed, then a $150 bill arrives. There is no single right way to split it.',
    keywords: [
      'money basics',
      'personal finance basics',
      'financial literacy series',
      'learn about money',
    ],
  },
  // An extra talk (docs #465): title and description equal its English catalogue.
  'learn/where-saving-can-come-from': {
    title: 'Where could money to save come from?',
    description:
      'Compare everyday choices without giving up what you enjoy. Explore possible savings, with no pressure to set money aside.',
    keywords: ['everyday spending', 'saving money', 'subscriptions', 'spare money'],
  },
  // An extra talk (docs #465): title and description equal its English catalogue.
  'learn/saving-at-your-pace': {
    title: 'Which way of saving money suits you?',
    description:
      'Explore four simple ways to start saving: equal steps, different amounts, a date or small actions at your own pace.',
    keywords: ['ways of saving', 'saving goal', 'equal steps', 'flexible amounts'],
  },
  // An extra talk (docs #482): title and description equal its English catalogue.
  'learn/received-money': {
    title: 'Received some extra money? Think about what it could do',
    description:
      'Explore money received or expected, set aside what the coming months may need, and see what might be left for other plans.',
    keywords: ['extra money', 'inheritance', 'bonus', 'emergency fund'],
  },
  // An extra talk (docs #482): title and description equal its English catalogue.
  'learn/money-paths': {
    title: 'Pay upfront, in installments or settle a debt: how to compare',
    description:
      'Compare different uses of the same money: total cost, payments, time, money available and uncertain returns. No single answer fits everybody.',
    keywords: ['pay upfront', 'installments', 'pay off a debt', 'compare costs'],
  },
  // Phase 6C — Money Tools (Tier 1): purpose-grouped landing + 4 calculators.
  // Per-locale titles/descriptions resolve via each route's `generateMetadata`
  // (tools-shared.json + tools-{slug}.json); these English strings are fallback only.
  tools: {
    title: 'Money Tools: free calculators and free workbook',
    description:
      'Free calculators for retirement, an emergency fund and savings goals, and a free PDF workbook with exercises about everyday money.',
    keywords: ['money tools', 'financial calculators', 'savings calculator'],
  },
  // The free workbook (docs #427): `tools-resources.json` in four languages; these are the English fallback.
  'tools/resources/adelaide-money-workbook': {
    title: 'Conversations with Adelaide: free money workbook (PDF)',
    description:
      'A free 12-page PDF workbook with ten conversations and exercises about everyday money. Fill it in on your device or print it. No sign-up.',
    keywords: ['money workbook', 'free budgeting workbook', 'printable money worksheets'],
  },
  // The second free workbook (docs #460): `tools-resources.json` › savingSpace.seo in four languages; English fallback.
  'tools/resources/where-could-this-money-come-from': {
    title: 'Where could this money come from? A free workbook (PDF)',
    description:
      'A workbook of conversations and simple comparisons to see whether small changes could make room for saving without giving up what matters.',
    keywords: ['saving workbook', 'where to find money to save', 'free savings worksheet'],
  },
  // The third free workbook (docs #480): `tools-resources.json` › oneAmount.seo in four languages; English fallback.
  'tools/resources/one-amount-different-paths': {
    title: 'One amount, different paths: a free workbook (PDF)',
    description:
      'A workbook for thinking calmly about one amount of money: the bills, the unexpected, and different uses compared over the same time frame, with made-up examples.',
    keywords: ['money workbook', 'what to do with extra money', 'free money worksheet'],
  },
  // The four Challenges with Adelaide (docs #458 to #462): tools-resources.json › challenges.<id>.seo; English fallback.
  'tools/resources/a-little-at-a-time': {
    title: 'A little at a time: free savings challenge (PDF)',
    description: 'Break a goal into small deposits that fit your life. At your own pace.',
    keywords: ['saving challenge', 'free saving plan', 'printable saving tracker'],
  },
  'tools/resources/at-my-own-pace': {
    title: 'At my own pace: free savings challenge (PDF)',
    description: 'Choose between different amounts, depending on what fits your life.',
    keywords: ['saving challenge', 'free saving plan', 'printable saving tracker'],
  },
  'tools/resources/a-plan-to-get-there': {
    title: 'A plan to get there: free savings challenge (PDF)',
    description: 'Choose a date and find a pace that works for your goal.',
    keywords: ['saving challenge', 'free saving plan', 'printable saving tracker'],
  },
  'tools/resources/four-weeks-to-get-started': {
    title: 'Four weeks to get started: free money challenge (PDF)',
    description:
      'Four small conversations to think about money more calmly, without needing a goal.',
    keywords: ['saving challenge', 'free saving plan', 'printable saving tracker'],
  },
  // Calculator 12 (plan L29) — Payment Paths
  'tools/payment-paths': {
    title: 'Pay Now or in Installments Calculator',
    description:
      'Compare paying now with paying in installments, for a purchase or a debt: costs, starting money left and income used. Free calculator from diBoaS.',
    keywords: [
      'pay now or in installments',
      'installment calculator',
      'debt settlement comparison',
    ],
  },
  // Tool #11 (2026-07-11) — Money Jobs, the /tools entry point (NEW_TOOL_PROPOSAL.md)
  'tools/money-jobs': {
    title: 'Money Jobs Calculator',
    description:
      'Give every part of your monthly money a job. See what stays ready, what protects you, and what can work. Free calculator from diBoaS.',
    keywords: ['money jobs calculator', 'budget split calculator', 'money allocation'],
  },
  'tools/compound-interest': {
    title: 'Compound Interest Calculator',
    description:
      'Free compound interest calculator. Pick an amount, a cadence, and a timeframe. See bank vs diBoaS side-by-side.',
    keywords: ['compound interest calculator', 'savings calculator', 'investment growth'],
  },
  'tools/retirement': {
    title: 'Retirement Calculator',
    description:
      'See what your monthly savings could become at 65. Free retirement calculator from diBoaS.',
    keywords: ['retirement calculator', 'retirement savings', 'retirement planning'],
  },
  'tools/emergency-fund': {
    title: 'Emergency Fund Calculator',
    description:
      'See how fast you can save 6 months of expenses. Free emergency fund calculator from diBoaS.',
    keywords: ['emergency fund calculator', 'savings goal', 'rainy day fund'],
  },
  'tools/goal-savings': {
    title: 'Goal-Based Savings Calculator',
    description:
      'Plan toward any number. Pick a goal and timeframe; see bank vs diBoaS side-by-side.',
    keywords: ['savings goal calculator', 'goal-based savings', 'savings planner'],
  },
  // Phase 6D — Money Tools (Tier 2)
  'tools/inflation-impact': {
    title: 'Inflation Impact Calculator',
    description:
      'See what your cash loses to inflation each year, and what it could become if it worked instead. Free calculator from diBoaS.',
    keywords: ['inflation calculator', 'purchasing power calculator', 'inflation impact'],
  },
  'tools/time-to-target': {
    title: 'Time-to-Target Calculator',
    description:
      'When will you reach your savings goal? See years to target across bank, conservative, historical, and optimistic yields.',
    keywords: ['time to target calculator', 'savings goal calculator', 'when will I reach'],
  },
  'tools/currency-depreciation': {
    title: 'Currency Depreciation Calculator',
    description:
      'See what happens to your local currency over time. Compare cash, a bank account, and a diBoaS strategy (a yearly scenario based on the long-run S&P 500; not a forecast).',
    keywords: [
      'currency depreciation calculator',
      'inflation hedge',
      'local currency vs digital dollar',
    ],
  },
  // Phase 6E — Money Tools (Tier 3 B2B)
  'tools/card-fees': {
    title: 'Card Fee Savings Calculator',
    description:
      'Free B2B card fee savings calculator. See how much your business pays processors per year.',
    keywords: ['card processing fee calculator', 'business card fees', 'merchant fee calculator'],
  },
  'tools/idle-cash': {
    title: 'Idle Cash Yield Calculator',
    description:
      'Free B2B idle cash yield calculator. Compare what your business cash earns at the bank vs at diBoaS.',
    keywords: ['idle cash calculator', 'business cash yield', 'corporate treasury yield'],
  },
  // Phase E (2026-05-16) — Asset history retrospective tool
  'tools/asset-history': {
    title: 'Asset History Calculator',
    description:
      'See how Bitcoin, stocks, gold, and bonds actually performed since 2010 or 2016, lump sum and monthly DCA.',
    keywords: [
      'asset history calculator',
      'BTC vs stocks',
      'historical performance calculator',
      'retrospective DCA',
    ],
  },
} as const;

// Structured data templates
export const STRUCTURED_DATA_TEMPLATES = {
  breadcrumbSeparator: ' › ',
  dateFormat: DATE_FORMATS.ISO,
  priceRange: '$$',
  currencyCode: CURRENCY_CONFIG.DEFAULT,
} as const;
