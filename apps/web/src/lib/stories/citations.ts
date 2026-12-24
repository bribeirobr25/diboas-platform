/** Which paragraphs of a story cite a source, so that each citation has a way there and a way back. */
import { readMessageArray } from '@/lib/learn/i18nArrays';
import { parseStoryText } from './richText';
import type { Story } from './types';

export const citationId = (source: string, place: string) => `cite-${source}-${place}`;
export const sourceAnchor = (source: string) => `source-${source}`;

/** The section paragraphs in reading order, each with the name of its place (`brazil-0`). */
export function storyParagraphs(story: Story, messages: Record<string, string>) {
  return story.blocks.flatMap((block) =>
    block.kind === 'section'
      ? readMessageArray(
          messages,
          `${story.messages}.sections.${block.id}.body`,
          (id) => messages[id]
        ).map((text, i) => ({ section: block.id, place: `${block.id}-${i}`, text }))
      : []
  );
}

/** For each source, the places that cite it, in reading order. */
export function citedPlaces(story: Story, messages: Record<string, string>) {
  const places: Record<string, string[]> = {};
  for (const { place, text } of storyParagraphs(story, messages))
    for (const part of parseStoryText(text))
      if (part.kind === 'sources') for (const id of part.ids) (places[id] ??= []).push(place);
  return places;
}
