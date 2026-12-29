import type { Meta, StoryObj } from '@storybook/nextjs';
import { EtfWeekChart } from './EtfWeekChart';

const row = (day: number, amount: string, direction: 'out' | 'in' | null, width: number) => ({
  session: `2026-11-0${day}`,
  day: `November ${day}`,
  amount,
  direction,
  width,
});

const meta = {
  title: 'Market/EtfWeekChart',
  component: EtfWeekChart,
  parameters: { layout: 'padded' },
  args: {
    chart: {
      title: 'Money in and out of the big Bitcoin funds, day by day: November 2 – 6',
      total: 'Over the week, $325.3 million more came out than went in.',
      rows: [
        row(2, '-100.0', 'out', 50),
        row(3, '-50.5', 'out', 25.3),
        row(4, '+25.2', 'in', 12.6),
        row(5, '0.0', null, 0),
        row(6, '-200.0', 'out', 100),
      ],
      shortWeek: null,
      source: 'Source: example figures.',
      labels: {
        day: 'Day',
        moreOut: 'More out',
        moreIn: 'More in',
        difference: 'Difference, in millions of US dollars',
      },
    },
  },
} satisfies Meta<typeof EtfWeekChart>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
