import { useTranslation } from '@diboas/i18n/client';
import styles from './LessonThreeBeat.module.css';

interface LessonParagraphsProps {
  paragraphs: readonly string[];
  /** The paragraph framed as the worked example, when it is in this list. */
  exampleIndex?: number;
}

/** A part's paragraphs, in order; one of them may be the talk's worked example. */
export function LessonParagraphs({ paragraphs, exampleIndex }: LessonParagraphsProps) {
  const intl = useTranslation();
  return (
    <>
      {paragraphs.map((text, i) => {
        const paragraph = (
          <p
            key={text}
            className={styles.beatBody}
            dangerouslySetInnerHTML={renderInlineEmphasis(text)}
          />
        );
        return i === exampleIndex ? (
          <div key={text} className={styles.example} data-lesson-example>
            <p className={styles.exampleCaption}>
              {intl.formatMessage({ id: 'learn.redesign.reading.exampleCaption' })}
            </p>
            {paragraph}
          </div>
        ) : (
          paragraph
        );
      })}
    </>
  );
}

/**
 * Tiny helper to render `**bold**` markers inline.
 * The catalogues carry the markdown-y marker so translators can preserve emphasis without
 * having to know the styling.
 */
export function renderInlineEmphasis(text: string): { __html: string } {
  const escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
  const html = escaped
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>');
  return { __html: html };
}
