'use client';
/** "When money stopped flowing" (docs #422): twelve short stories on the shared timeline. */
import { crisesTimeline } from '@/lib/financial-crises/data';
import { StoryTimeline } from '../StoryTimeline';

export function FinancialCrisesPage() {
  return <StoryTimeline timeline={crisesTimeline} />;
}
