'use client';

/**
 * Asset History inside a story (docs #415): the same calculation, its figures as equal cards. No chart: a straight line
 * between two points does not belong under "Growth is not a straight line". No sharing, statistics or Practice button.
 */
import { useTranslation } from '@diboas/i18n/client';
import { ExampleNote, ToolExample, type ExampleCard } from '@/components/Sections/ToolExample';
import { gainPercent } from '@/lib/asset-history';
import { formatPercent } from '@/lib/compound-interest';
import { AssetHistoryTool, type AssetResultProps } from './AssetHistoryTool';
import { uncertaintyKey } from './uncertainty';

function ContextualResult({
  result,
  mode,
  assetName,
  assetDescription,
  startMonth,
  startYear,
  endMonth,
  displayCurrency,
  isConverted,
  locale,
  money,
}: AssetResultProps) {
  const intl = useTranslation();
  const t = (key: string, values?: Record<string, string | number>) =>
    intl.formatMessage({ id: `tools-asset-history.${key}` }, values);

  const isLowConfidence = result.confidence === 'LOW';
  const range =
    'rangeLow' in result && result.rangeLow !== undefined && result.rangeHigh !== undefined
      ? `${money(result.rangeLow)} – ${money(result.rangeHigh)}`
      : null;
  const gain = gainPercent(result);
  const invested: ExampleCard = {
    id: 'invested',
    label: t('resultMoment.investedLabel'),
    value: money(result.totalContributed),
    note:
      mode === 'monthlyDca'
        ? t('resultMoment.contributedMonths', { months: result.months })
        : undefined,
  };
  // A window too uncertain for one number shows its range only, as on the tool page.
  const cards: ExampleCard[] =
    isLowConfidence && range
      ? [
          invested,
          { id: 'value', label: `${assetName} · ${startMonth} ${startYear}`, value: range },
        ]
      : [
          invested,
          {
            id: 'value',
            label: t('resultMoment.heroCaption', {
              asset: assetName,
              startMonth,
              startYear,
              gain: `${gain >= 0 ? '+' : ''}${formatPercent(gain, locale)}`,
            }),
            value: money(result.terminalValue),
          },
          ...(range ? [{ id: 'range', label: t('resultMoment.rangeLabel'), value: range }] : []),
        ];
  const confidence = intl.formatMessage({
    id: `tools-shared.confidence.${result.confidence.toLowerCase()}`,
  });
  const uncertainty = uncertaintyKey(result.confidence, range !== null);

  return (
    <ToolExample
      lead={<ExampleNote>{t('contextual.pastNote')}</ExampleNote>}
      cards={cards}
      notes={[
        assetDescription,
        t('contextual.basis', {
          currency: displayCurrency,
          exchange: isConverted ? 'yes' : 'no',
          month: endMonth,
        }),
        intl.formatMessage({ id: 'tools-shared.contextual.compound.costNote' }),
        uncertainty ? `${confidence}. ${t(uncertainty)}` : `${confidence}.`,
        t('resultMoment.pastPerformance'),
      ]}
    />
  );
}

export function AssetHistoryContextual() {
  // Not Bitcoin, the tool page's first choice: the founder chose US shares for this story (2026-12-25). One single
  // amount, because the story invites to compare "a past starting amount with its value today".
  return (
    <AssetHistoryTool
      Result={ContextualResult}
      initialAsset="SP500"
      initialMode="lumpSum"
      isContextual
    />
  );
}
