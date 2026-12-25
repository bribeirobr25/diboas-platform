'use client';

/**
 * Asset History on its tool page: the result as a card with a chart, a way to share it, and the way to the App. The
 * fields, the calculation and the states are `AssetHistoryTool`.
 *
 * Audit M6 calm-framing (BTC 2010–2012 LOW, BTC 2013+ MEDIUM, others HIGH): a loss is drawn in the error tone; a
 * LOW-confidence window is neutral and, for monthly amounts, shows the RANGE as its headline, never one precise number.
 */
import { useTranslation } from '@diboas/i18n/client';
import { PRACTICE_APP_URL } from '@/config/practiceApp';
import { ResultMoment, type ResultMomentSupportingPoint } from '@/components/Sections/ResultMoment';
import type { DivergenceSeries } from '@/components/UI/DivergenceChart';
import { useResultShare } from '@/hooks/useResultShare';
import { formatPercent } from '@/lib/compound-interest';
import { gainPercent } from '@/lib/asset-history';
import { AssetHistoryTool, type AssetResultProps } from '../../AssetHistoryTool';

/** Sharing a loss is drawn in error red, a LOW-confidence result in neutral: never a green "win". */
type Tone = 'positive' | 'negative' | 'neutral';

function StandardResult({
  result,
  mode,
  assetName,
  startMonth,
  startYear,
  displayCurrency,
  locale,
  money,
}: AssetResultProps) {
  const intl = useTranslation();
  const t = (key: string, values?: Record<string, string | number>) =>
    intl.formatMessage({ id: `tools-asset-history.${key}` }, values);
  const tShared = (key: string) => intl.formatMessage({ id: `tools-shared.${key}` });

  const contributed = result.totalContributed;
  const gain = gainPercent(result);
  const isLowConfidence = result.confidence === 'LOW';
  const tone: Tone = isLowConfidence ? 'neutral' : gain >= 0 ? 'positive' : 'negative';
  const range =
    'rangeLow' in result && result.rangeLow !== undefined && result.rangeHigh !== undefined
      ? `${money(result.rangeLow)} – ${money(result.rangeHigh)}`
      : null;

  // No `years` passed, so the yield-specific line of the shared picture is left out: this is the past, not a projection.
  const resultShare = useResultShare({
    toolKey: 'asset-history',
    value: result.terminalValue,
    currency: displayCurrency,
    locale,
    tone,
    shareText: t('resultMoment.shareText', { value: money(result.terminalValue) }),
    shareTitle: tShared('resultMoment.shareTitle'),
  });

  const note = isLowConfidence
    ? t('output.uncertaintyLow')
    : result.confidence === 'MEDIUM'
      ? t('output.uncertaintyMedium')
      : t('resultMoment.pastPerformance');
  const disclaimer = `${tShared(`confidence.${result.confidence.toLowerCase()}`)}. ${note}`;
  // P19 B2: the result card opens the App (play money) instead of the home waitlist.
  const cta = {
    headline: tShared('resultMoment.appCtaHeadline'),
    body: tShared('resultMoment.appCtaBody'),
    label: intl.formatMessage({ id: 'common.navigation.openApp' }),
    href: PRACTICE_APP_URL,
  };
  const investedPoint: ResultMomentSupportingPoint = {
    id: 'invested',
    label: t('resultMoment.investedLabel'),
    value: money(contributed),
    note:
      mode === 'monthlyDca'
        ? t('resultMoment.contributedMonths', { months: result.months })
        : undefined,
    variant: 'muted',
  };

  // LOW and monthly: the range IS the headline. No count-up point, no chart implying a single path, nothing to share.
  if (isLowConfidence && range) {
    return (
      <ResultMoment
        eyebrow={t('resultMoment.eyebrow')}
        headlineValue={result.terminalValue}
        headlineFormatter={money}
        headlineTone="neutral"
        headlineOverride={range}
        headlineCaption={`${assetName} · ${startMonth} ${startYear}`}
        supportingPoints={[investedPoint]}
        disclaimer={disclaimer}
        cta={cta}
      />
    );
  }

  const series: DivergenceSeries[] = [
    {
      id: 'invested',
      label: tShared('resultMoment.chartInvested'),
      values: [contributed, contributed],
      variant: 'muted',
    },
    {
      id: 'value',
      label: tShared('resultMoment.chartValue'),
      values: [contributed, result.terminalValue],
      variant: 'primary',
    },
  ];
  const points: ResultMomentSupportingPoint[] = range
    ? [
        investedPoint,
        { id: 'range', label: t('resultMoment.rangeLabel'), value: range, variant: 'muted' },
      ]
    : [investedPoint];

  return (
    <ResultMoment
      eyebrow={t('resultMoment.eyebrow')}
      headlineValue={result.terminalValue}
      headlineFormatter={money}
      headlineTone={tone}
      headlineCaption={t('resultMoment.heroCaption', {
        asset: assetName,
        startMonth,
        startYear,
        gain: `${gain >= 0 ? '+' : ''}${formatPercent(gain, locale)}`,
      })}
      chart={{
        series,
        xCaptions: [`${startMonth} ${startYear}`, t('resultMoment.chartToday')],
        formatValue: money,
        ariaLabel: t('resultMoment.chartAria', { asset: assetName, startYear }),
      }}
      supportingPoints={points}
      disclaimer={disclaimer}
      cta={cta}
      share={{
        onShare: resultShare.share,
        label: tShared('resultMoment.shareButton'),
        copiedLabel: tShared('resultMoment.shareCopied'),
        copied: resultShare.copied,
      }}
    />
  );
}

export function AssetHistoryCalculatorDefault() {
  return <AssetHistoryTool Result={StandardResult} />;
}

export default AssetHistoryCalculatorDefault;
