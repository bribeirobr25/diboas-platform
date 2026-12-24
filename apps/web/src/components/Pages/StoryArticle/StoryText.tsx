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
  return parseStoryText(text).map((part, i) => {
    switch (part.kind) {
      case 'text':
        return <Fragment key={i}>{part.text}</Fragment>;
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
