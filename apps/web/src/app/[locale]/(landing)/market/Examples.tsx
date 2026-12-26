/**
 * The everyday examples (docs #368, PR E): fixed texts that never change with the week, each on one
 * page only. Those with money in them say that their numbers are made up.
 */
import type { MarketTranslate } from '@/lib/market/presentationState';
import styles from './page.module.css';

/** A currency sign and its amount never part at the end of a line. */
const keepMoneyWhole = (text: string) =>
  text.replace(/([$€]) (?=\d)/g, '$1\u00A0').replace(/(\d) (?=€)/g, '$1\u00A0');

/** An approved text separates its paragraphs with an empty line. */
const Paragraphs = ({ text }: { text: string }) => (
  <>
    {keepMoneyWhole(text)
      .split('\n\n')
      .map((p) => (
        <p key={p}>{p}</p>
      ))}
  </>
);

/** Bitcoin, below "What it has to do with your life": closed until the reader asks. It sends no
 *  product event: the events count the week's evidence, and no measurement was asked for this. */
export function GoalExample({ t }: { t: MarketTranslate }) {
  return (
    <details className={styles.example} data-market-example="goal">
      <summary className={styles.exampleToggle}>
        <h3 className={styles.exampleTitle}>
          {t('examples.goalTitle', "Why does Bitcoin's price matter for my goal?")}
        </h3>
      </summary>
      <Paragraphs
        text={t(
          'examples.goal',
          'Imagine you set aside US$1,000 for a trip and put that money in Bitcoin. If its value falls 10%, you have US$900. If it rises 10%, you have US$1,100. The trip is still the same, but the money you have for it can change.\n\nThe numbers are made up, before costs and taxes. This is not a suggestion to put the trip money in Bitcoin, and it says nothing about where the price goes next.'
        )}
      />
    </details>
  );
}

/** Bitcoin, in the row of the big funds, before the bars. */
export function FundExample({ t }: { t: MarketTranslate }) {
  return (
    <div className={styles.example} data-market-example="fund">
      <h4 className={styles.exampleTitle}>
        {t('examples.fundTitle', 'What does money going into and out of the Bitcoin funds mean?')}
      </h4>
      <Paragraphs
        text={t(
          'examples.fund',
          "Think of a fund as a basket that holds Bitcoin. People can own a slice of that basket without having to hold Bitcoin themselves.\n\nIn some weeks more money goes into these funds than comes out. In others it is the other way around. We follow this movement to understand how much interest there is in these funds. It does not mean that Bitcoin's price has to move the same way."
        )}
      />
    </div>
  );
}

/** The Backdrop, inside a condition's row: that row is the fold, so here it is plain text. */
export function ConditionExample({
  id,
  name,
  t,
}: {
  id: 'dollar' | 'rates' | 'liquidity';
  /** The row's own name: a screen reader hears which of the three equal headings this is. */
  name: string;
  t: MarketTranslate;
}) {
  return (
    <div className={styles.example} data-market-example={id}>
      <h4 className={styles.exampleTitle}>
        {t('examples.label', 'And in my life, what does this mean?')}
        <span className="sr-only"> ({name})</span>
      </h4>
      {id === 'dollar' ? (
        <Paragraphs
          text={t(
            'examples.dollar',
            "Think of a trip that costs 1,000 euros. If a euro costs 1.10 US dollars, the trip costs 1,100 US dollars. If a euro goes to 1.20, the same trip costs 1,200, before fees.\n\nThe trip is the same. What changed is how much it costs in US dollars. These numbers are made up to show how exchange rates work; they are not today's rate."
          )}
        />
      ) : id === 'liquidity' ? (
        <Paragraphs
          text={t(
            'examples.money',
            'Think of a farmers market near you. When people have more money in their pockets and in their accounts, some of them spend a little more there. That can mean a better day for the stalls. Others would rather keep that money.\n\nSo knowing that there is more money in the economy helps us understand the setting, but it does not tell us what people will do with it.'
          )}
        />
      ) : (
        <>
          <Paragraphs
            text={t(
              'examples.loan',
              'Interest is the price of using borrowed money. When that price changes, the terms of new loans can change too. It does not necessarily mean that the payments on a loan you already have will be different: that depends on what was agreed.'
            )}
          />
          <h4 className={styles.exampleTitle}>
            {t('examples.bankTitle', "Why isn't the central bank's rate the same as my bank's?")}
          </h4>
          <Paragraphs
            text={t(
              'examples.bank',
              'The central bank sets a reference rate that influences the economy. The bank where you have your account offers loans on its own terms, with its own costs. So when the reference rate changes, it does not mean that every loan changes by the same amount.'
            )}
          />
          <Paragraphs
            text={t(
              'examples.ratesNote',
              'The figure in this row is neither of the two. It is the market yield on 10-year US government bonds: one way of looking at the cost of money.'
            )}
          />
        </>
      )}
    </div>
  );
}
