'use client';
/** "Gold: the story of a metal people value" (docs #392): 22 short stories on the shared timeline. */
import { goldTimeline } from '@/lib/gold-history/data';
import { StoryTimeline } from '../StoryTimeline';

export function GoldHistoryPage() {
  return <StoryTimeline timeline={goldTimeline} />;
}
