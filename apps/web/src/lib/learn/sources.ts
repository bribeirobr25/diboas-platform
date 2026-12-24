/**
 * The references the talks list under "Sources and further reading" (docs #393). Labels are
 * localized (`learn.redesign.sourceLabels.<id>`); the pages themselves are in English. Which talk
 * lists which source, and in what order, is owned by the registry (`lesson.sources`).
 */
export const LESSON_SOURCES = {
  s1: 'https://www.investor.gov/introduction-investing/investing-basics/glossary/compound-interest',
  s2: 'https://www.investor.gov/introduction-investing/general-resources/news-alerts/alerts-bulletins/investor-bulletins-47',
  s3: 'https://www.investor.gov/introduction-investing/getting-started/asset-allocation?view=full',
  s4: 'https://www.consumerfinance.gov/owning-a-home/prepare/assess-your-spending/',
  s5: 'https://www.consumerfinance.gov/an-essential-guide-to-building-an-emergency-fund/',
  s6: 'https://files-prod.consumerfinance.gov/f/documents/cfpb_my-new-money-goal-planning_worksheet.pdf',
  s7: 'https://www.consumerfinance.gov/ask-cfpb/if-i-pay-off-my-credit-card-balance-when-it-is-due-is-the-company-allowed-to-charge-me-interest-for-that-month-en-48/',
  s8: 'https://www.consumerfinance.gov/ask-cfpb/what-is-a-credit-card-interest-rate-what-does-apr-mean-en-44/',
  s9: 'https://www.penguinrandomhouse.com/authors/233902/george-s-clason/',
} as const;

export type LessonSourceId = keyof typeof LESSON_SOURCES;
