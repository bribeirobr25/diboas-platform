/** Typed access to the timeline of instant payments (docs #421). The order of `timeline.json` is the order on the page. */
import { defineTimeline } from '@/lib/timelines/define';
import data from './timeline.json';

export const paymentTimeline = defineTimeline('payment-history', data);
