import { ChevronUp, LucideIcon } from '@/components/UI/LucideIcon';
import { Disclosure } from '@/components/UI/Disclosure';
import { citationId, sourceAnchor } from '@/lib/stories/citations';
import type { Story } from '@/lib/stories/types';
import styles from './StoryArticle.module.css';

interface StorySourcesProps {
  story: Story;
  places: Record<string, string[]>;
  t: (key: string) => string;
  ui: (key: string) => string;
  locale: string;
}

/** The numbered sources, folded at first and opened by a number in the text (docs #456, LUX-09), each starting with a numbered way back to every place that cites it. */
export function StorySources({ story, places, t, ui, locale }: StorySourcesProps) {
  return (
    <Disclosure id="story-sources-title" title={ui('sources')}>
      <p className={`${styles.note} ${styles.sourcesNote}`}>{ui('sourcesNote')}</p>
      <ol className={styles.sources}>
        {story.sources.map((source, i) => (
          <li key={source.id} id={sourceAnchor(source.id)} tabIndex={-1} className={styles.source}>
            {(places[source.id] ?? []).map((place, k) => (
              <a
                key={place}
                href={`#${citationId(source.id, place)}`}
                className={styles.backToText}
                aria-label={ui('backToTextOccurrence')
                  .replace('{n}', String(i + 1))
                  .replace('{occurrence}', String(k + 1))}
              >
                <LucideIcon icon={ChevronUp} size="xs" />
                {k + 1}
              </a>
            ))}
            <a
              href={source.url}
              hrefLang={source.language}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.textLink}
            >
              {t(`sources.${source.id}`)}
            </a>
            {locale.startsWith(source.language) ? null : (
              <span className={styles.language}> ({ui(`languages.${source.language}`)})</span>
            )}
          </li>
        ))}
      </ol>
    </Disclosure>
  );
}
