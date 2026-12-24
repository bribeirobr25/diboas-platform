import { Fragment } from 'react';
import { LocaleLink } from '@/components/UI/LocaleLink';
import { citationId, sourceAnchor } from '@/lib/stories/citations';
import { parseStoryText } from '@/lib/stories/richText';
import type { Story } from '@/lib/stories/types';
import styles from './StoryArticle.module.css';

interface StoryTextProps {
  text: string;
  /** The paragraph's name, part of the id of each citation in it. */
  place: string;
  story: Story;
  /** "Source {n}" in the page's language: what a citation is called when spoken. */
  sourceName: string;
}

/** One paragraph of a story: emphasis, links by name, and one small numbered link per cited source. */
export function StoryText({ text, place, story, sourceName }: StoryTextProps) {
  const parts = parseStoryText(text);
  // The last word before a number stays on the number's line: a number alone on a line reads as a mistake.
  const split = (value: string) => value.match(/^(.*\s)?(\S+\s*)$/s) ?? [value, value, ''];
  return parts.map((part, i) => {
    const before = parts[i - 1];
    switch (part.kind) {
      case 'text':
        return (
          <Fragment key={i}>
            {parts[i + 1]?.kind === 'sources' ? split(part.text)[1] : part.text}
          </Fragment>
        );
      case 'emphasis':
        return <em key={i}>{part.text}</em>;
      case 'link':
        return (
          <LocaleLink
            key={i}
            href={story.links[part.name]}
            className={styles.textLink}
            prefetch={false}
          >
            {part.text}
          </LocaleLink>
        );
      case 'sources':
        return (
          <span key={i} className={styles.citations}>
            {before?.kind === 'text' ? split(before.text)[2] : null}
            {part.ids.map((id) => {
              const n = String(story.sources.findIndex((s) => s.id === id) + 1);
              return (
                <a
                  key={id}
                  id={citationId(id, place)}
                  href={`#${sourceAnchor(id)}`}
                  className={styles.citation}
                  aria-label={sourceName.replace('{n}', n)}
                >
                  {n}
                </a>
              );
            })}
          </span>
        );
    }
  });
}
