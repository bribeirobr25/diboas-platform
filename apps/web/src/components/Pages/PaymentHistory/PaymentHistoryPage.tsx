'use client';
/** "How money began to arrive in seconds" (docs #421): nine short stories on the shared timeline. */
import { paymentTimeline } from '@/lib/payment-history/data';
import { StoryTimeline } from '../StoryTimeline';

export function PaymentHistoryPage() {
  return <StoryTimeline timeline={paymentTimeline} />;
}
