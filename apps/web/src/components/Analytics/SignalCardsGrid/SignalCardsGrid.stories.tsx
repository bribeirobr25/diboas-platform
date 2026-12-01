import type { Meta, StoryObj } from '@storybook/nextjs';
import { SignalCardsGrid } from './SignalCardsGrid';
import signals from '@/lib/analytics-sdk/fixtures/signals.json';

const flatGroups = signals.groups.map((g) => ({
  ...g,
  title: g.title.en,
  summary: g.summary.en,
  signals: g.signals.map((s) => ({ ...s, title: s.title.en, summary: s.summary.en })),
}));

const meta = {
  title: 'Market/SignalCardsGrid',
  component: SignalCardsGrid,
  parameters: { layout: 'padded' },
  args: {
    groups: flatGroups as never,
    unavailableLabel: 'Unavailable',
  },
} satisfies Meta<typeof SignalCardsGrid>;
export default meta;

type Story = StoryObj<typeof meta>;

// The editorial layout is always a single-column table (C2-S G1 removed the column
// variants: the grid never honoured them).
export const Default: Story = {};
