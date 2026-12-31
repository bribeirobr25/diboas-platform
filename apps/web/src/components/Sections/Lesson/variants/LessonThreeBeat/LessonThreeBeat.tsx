'use client';

import { useEffect, useRef } from 'react';
import { useTranslation } from '@diboas/i18n/client';
import { isValidLocale, type SupportedLocale } from '@diboas/i18n/config';
import { analyticsService } from '@/lib/analytics';
import {
  LESSON_EVENTS,
  getNextLiveLesson,
  getPairedLiveLesson,
  getPrevLiveLesson,
  getSeriesLessons,
  readMessageArray,
  type LessonExample,
  type LessonMetadata,
} from '@/lib/learn';
import { beat3LinkTool, beat3Panel, hasBeat3Tool } from '@/lib/learn/beat3Tool';
import { LocaleLink } from '@/components/UI/LocaleLink';
import { ROUTES } from '@/config/routes';
import { SectionContainer } from '@/components/Sections/SectionContainer';
import { LessonHero } from '@/components/UI/LessonHero';
import { LessonProgressBar } from '@/components/UI/LessonProgressBar';
import { AllTalksLink } from './AllTalksLink';
import { LessonParagraphs, renderInlineEmphasis } from './LessonParagraphs';
import { LessonSources } from './LessonSources';
import { DisclaimerNote } from '@/components/UI/DisclaimerNote';
import { PairedNav } from '@/components/UI/PairedNav';
// From its own file: the barrel would bring the whole calculator, which loads only when its panel opens.
import { CalculatorVignettes } from '@/components/Sections/CompoundInterestCalculator/variants/CalculatorDefault/CalculatorVignettes';
import { ToolPanel } from '@/components/Sections/ToolPanel';
import { TalkQuizFactory } from '@/components/Sections/TalkQuiz';
import { SectionErrorBoundary } from '@/lib/errors/SectionErrorBoundary';
import { PANELS } from '@/lib/tools/panels';
import styles from './LessonThreeBeat.module.css';

interface LessonThreeBeatProps {
  /** The registry entry: namespace, blocks, spine, video, read time. */
  lesson: LessonMetadata;
  enableAnalytics?: boolean;
  /**
   * The page path of the talk's free resource (`blocks.resource`), resolved on the server so this client component never
   * imports the registry; null renders no link (plan L34 §9.3).
   */
  resourceHref?: string | null;
}

const BEAT_IDS = ['beat1', 'beat2', 'beat3'] as const;

/**
 * Three-beat talk variant (Phase 1 refactor, learn redesign plan 2026-07-15).
 *
 * Namespace, paragraph counts, and block composition all come from the lesson
 * registry entry: copy is read from `lesson.namespace` with until-exhausted
 * arrays (the JSON is the single source of truth for paragraph counts), and
 * `lesson.blocks` decides whether Beat 2 shows the vignette cluster and
 * which calculator Beat 3 opens in place (docs #415).
 */
export function LessonThreeBeat({
  lesson,
  enableAnalytics = true,
  resourceHref = null,
}: LessonThreeBeatProps) {
  const intl = useTranslation();
  const locale: SupportedLocale = isValidLocale(intl.locale) ? intl.locale : 'en';

  const ns = lesson.namespace;
  const lessonId = lesson.id;

  const t = (key: string) => intl.formatMessage({ id: `${ns}.${key}` });

  // Until-exhausted array reading: the flattened catalog (intl.messages)
  // decides the paragraph count, so copy edits never desync from the code
  // (the Phase-0 B-0 bug class, retired for good).
  const tArray = (key: string): string[] =>
    readMessageArray(intl.messages as Record<string, unknown>, `${ns}.${key}`, (id) =>
      intl.formatMessage({ id })
    );

  const lessonViewedRef = useRef(false);
  useEffect(() => {
    if (!enableAnalytics || lessonViewedRef.current) return;
    lessonViewedRef.current = true;
    analyticsService.track({
      name: LESSON_EVENTS.LESSON_VIEWED,
      parameters: {
        lessonId,
        locale,
        readTimeMinutes: lesson.readTimeMinutes,
        timestamp: Date.now(),
      },
    });
  }, [enableAnalytics, lessonId, lesson.readTimeMinutes, locale]);

  // The end row (docs #456 LUX-04): the talk before and after, or all talks where there is none. Wire names stay
  // stable; `target` tells the links apart.

  const handleNextTalkCta = () => {
    if (!enableAnalytics) return;
    analyticsService.track({
      name: LESSON_EVENTS.CTA_SECONDARY_CLICKED,
      parameters: { lessonId, locale, target: 'next-talk', timestamp: Date.now() },
    });
  };

  const handlePrevTalkCta = () => {
    if (!enableAnalytics) return;
    analyticsService.track({
      name: LESSON_EVENTS.CTA_SECONDARY_CLICKED,
      parameters: { lessonId, locale, target: 'prev-talk', timestamp: Date.now() },
    });
  };

  const handleAllTalksCta = (position: 'top' | 'end') => {
    if (!enableAnalytics) return;
    analyticsService.track({
      name: LESSON_EVENTS.CTA_SECONDARY_CLICKED,
      parameters: { lessonId, locale, target: 'all-talks', position, timestamp: Date.now() },
    });
  };

  // An extra talk (docs #465) is unnumbered and pairs with its partner; a core talk walks the spine.
  const extra = lesson.kind === 'extra';
  const talkNumber = getSeriesLessons().findIndex((talk) => talk.id === lessonId) + 1;
  const nextTalk = extra ? getPairedLiveLesson(lesson, 'next') : getNextLiveLesson(lesson);
  const prevTalk = extra ? getPairedLiveLesson(lesson, 'prev') : getPrevLiveLesson(lesson);

  // B-4a: the lesson -> tool funnel edge.
  // The Beat-3 tool slot (plan L30): a panel, a link to a live tool page, or none yet.
  const panelTool = beat3Panel(lesson);
  const linkTool = beat3LinkTool(lesson);
  const toolHref = panelTool ? PANELS[panelTool].href : linkTool ? `/tools/${linkTool}` : null;
  const trackTool = (inline?: true, href: string | null = toolHref) => {
    if (!enableAnalytics) return;
    analyticsService.track({
      name: LESSON_EVENTS.TOOL_DEEPLINK_CLICKED,
      parameters: {
        lessonId,
        locale,
        tool: (href ?? '').replace('/tools/', ''),
        ...(inline ? { inline } : {}),
        timestamp: Date.now(),
      },
    });
  };
  const handleToolDeepLink = () => trackTool();
  // Talk 6's quiet link to calculator 12 counts as leaving for that tool, not for its own panel's (B3 audit).
  const relatedHref = lesson.blocks.relatedTool ? `/tools/${lesson.blocks.relatedTool}` : null;
  const handleRelatedLink = () => trackTool(undefined, relatedHref);
  // Counted once, however often the reader opens and closes the panel.
  const panelOpenedRef = useRef(false);
  const handlePanelOpen = () => {
    if (panelOpenedRef.current) return;
    panelOpenedRef.current = true;
    trackTool(true);
  };

  // B-4b: LESSON_COMPLETED fires when the end row becomes >=50% visible, once per mount (the KPI definition in
  // lib/learn/constants).
  const ctaGroupRef = useRef<HTMLDivElement | null>(null);
  const completedRef = useRef(false);
  useEffect(() => {
    if (!enableAnalytics) return;
    const el = ctaGroupRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting || completedRef.current) continue;
          completedRef.current = true;
          analyticsService.track({
            name: LESSON_EVENTS.LESSON_COMPLETED,
            parameters: { lessonId, locale, timestamp: Date.now() },
          });
          observer.disconnect();
        }
      },
      { threshold: 0.5 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [enableAnalytics, lessonId, locale]);

  const beat1Body = tArray('beat1.body');
  const beat2Intro = tArray('beat2.intro');
  const beat2Outro = tArray('beat2.outro');
  // Without a tool the talk says how to explore on paper instead (#482's fallback): `beat3.introNoTool`.
  const beat3Intro = tArray(hasBeat3Tool(lesson) ? 'beat3.intro' : 'beat3.introNoTool');
  const beat3Wrap = tArray('beat3.wrap');

  const beatLabels = [t('beat1.title'), t('beat2.title'), t('beat3.title')];

  const showVignettes = lesson.blocks.beat2Media === 'calculatorVignettes';

  const { example } = lesson.blocks;
  const allTalks = {
    href: ROUTES.LEARN_CONVERSATIONS,
    label: intl.formatMessage({ id: 'learn.talkNav.all' }),
    onClick: () => handleAllTalksCta('end'),
  };
  const exampleAt = (beat: LessonExample['beat'], list: LessonExample['list']) =>
    example?.beat === beat && example.list === list ? example.index : undefined;

  return (
    <article className={styles.lesson}>
      <LessonHero
        title={t('lesson.h1')}
        back={<AllTalksLink onClick={() => handleAllTalksCta('top')} />}
        badge={
          extra
            ? intl.formatMessage({ id: 'learn.arc.extraBadge' })
            : intl.formatMessage({ id: 'learn.arc.badge' }, { n: talkNumber })
        }
        intro={intl.formatMessage({ id: `learn.arc.${lessonId}.line` })}
        readTime={t('lesson.readTime')}
        video={lesson.video}
        locale={locale}
        illustrationSrc={lesson.illustration}
        illustrationFocusY={lesson.illustrationFocusY}
        illustrationAlt=""
        videoAriaLabel={t('lesson.h1')}
        youtubeVideoId={lesson.youtube?.[locale]}
        youtubeLessonId={lessonId}
        youtubeVideoLocale={locale}
        enableAnalytics={enableAnalytics}
      />

      <LessonProgressBar
        lessonId={lessonId}
        beatIds={BEAT_IDS}
        beatLabels={beatLabels}
        heading={intl.formatMessage({ id: 'learn.redesign.reading.contents' })}
        progressLabel={intl.formatMessage({ id: 'common.accessibility.lessonProgress' })}
        locale={locale}
        enableAnalytics={enableAnalytics}
      />

      {/* BEAT 1 */}
      <SectionErrorBoundary sectionId="lesson-beat-1" sectionType="lesson">
        <SectionContainer
          variant="standard"
          padding="standard"
          as="section"
          className={styles.part}
        >
          <div id="beat1" className={styles.beat}>
            <h2 className={styles.beatTitle}>{t('beat1.title')}</h2>
            <LessonParagraphs paragraphs={beat1Body} exampleIndex={exampleAt('beat1', 'body')} />
          </div>
        </SectionContainer>
      </SectionErrorBoundary>

      {/* BEAT 2 */}
      <SectionErrorBoundary sectionId="lesson-beat-2" sectionType="lesson">
        <SectionContainer
          variant="standard"
          padding="standard"
          as="section"
          className={styles.part}
        >
          <div id="beat2" className={styles.beat}>
            <h2 className={styles.beatTitle}>{t('beat2.title')}</h2>
            <LessonParagraphs paragraphs={beat2Intro} exampleIndex={exampleAt('beat2', 'intro')} />
            {showVignettes && (
              <>
                <p className={styles.habitsLine}>{t('beat2.habitsLine')}</p>
                <p
                  className={styles.beatBody}
                  // V-4 (visual pass, 2026-07-16): this string carries the
                  // approved *repeat* emphasis; without the helper the
                  // asterisks rendered literally in all 4 locales.
                  dangerouslySetInnerHTML={renderInlineEmphasis(t('beat2.vignettesIntro'))}
                />
                <CalculatorVignettes />
                <DisclaimerNote variant="projection">
                  {t('beat2.vignettesDisclaimer')}
                </DisclaimerNote>
                <p className={styles.brandCallback}>{t('beat2.vignettesOutro')}</p>
                <p className={styles.beatBody}>{t('beat2.habitsRecap')}</p>
              </>
            )}
            <LessonParagraphs paragraphs={beat2Outro} />
          </div>
        </SectionContainer>
      </SectionErrorBoundary>

      {/* BEAT 3 */}
      <SectionErrorBoundary sectionId="lesson-beat-3" sectionType="lesson">
        <SectionContainer
          variant="standard"
          padding="standard"
          as="section"
          className={styles.part}
        >
          <div id="beat3" className={styles.beat}>
            <h2 className={styles.beatTitle}>{t('beat3.title')}</h2>
            <LessonParagraphs paragraphs={beat3Intro} exampleIndex={exampleAt('beat3', 'intro')} />

            {/* Every talk names the conflict of interest and that it is not advice
             * (REAL_TALK.md section 10; founder 2026-12-24). One shared line, so no talk can lose it. */}
            <p className={styles.disclosure}>
              {intl.formatMessage({ id: 'learn.redesign.reading.disclosure' })}
            </p>

            {/* The tool moment: the panel opens in place (docs #415). Below it the brand callback and a question, the
             * same in every talk. */}
            {panelTool ? (
              <ToolPanel tool={panelTool} onOpen={handlePanelOpen} onLeave={handleToolDeepLink} />
            ) : linkTool ? (
              <p className={styles.toolLink}>
                <LocaleLink
                  href={`/tools/${linkTool}`}
                  prefetch={false}
                  onClick={handleToolDeepLink}
                >
                  {t('beat3.toolLink')}
                </LocaleLink>
              </p>
            ) : null}
            {lesson.blocks.relatedTool ? (
              <p className={styles.toolLink}>
                <LocaleLink
                  href={`/tools/${lesson.blocks.relatedTool}`}
                  prefetch={false}
                  onClick={handleRelatedLink}
                >
                  {t('beat3.relatedToolLink')}
                </LocaleLink>
              </p>
            ) : null}
            <p className={styles.brandCallback}>{t('beat3.toolTagline')}</p>
            <p className={styles.afterCalculator}>{t('beat3.afterTool')}</p>

            <LessonParagraphs paragraphs={beat3Wrap} />
            {/* The talk's free resource, after the closing paragraphs (docs #482): a plain link, no event. */}
            {resourceHref ? (
              <p className={styles.toolLink}>
                <LocaleLink href={resourceHref} prefetch={false}>
                  {t('beat3.resourceLink')}
                </LocaleLink>
              </p>
            ) : null}
          </div>
        </SectionContainer>
      </SectionErrorBoundary>

      {/* Outside #beat3, which holds the tool. The folded quiz, share and sources come BEFORE the end row: the
       * LESSON_COMPLETED sentinel keeps meaning "reached the end". */}
      <SectionErrorBoundary sectionId="lesson-closing" sectionType="lesson">
        <SectionContainer
          variant="standard"
          padding="standard"
          as="section"
          className={styles.part}
        >
          <div className={styles.beat}>
            {lesson.blocks.quiz ? (
              <TalkQuizFactory lesson={lesson} enableAnalytics={enableAnalytics} />
            ) : null}

            <LessonSources sources={lesson.sources} />

            <div ref={ctaGroupRef}>
              <PairedNav
                label={intl.formatMessage({ id: 'learn.talkNav.label' })}
                left={
                  prevTalk
                    ? {
                        href: `/learn/${prevTalk.slug}`,
                        label: intl.formatMessage({ id: 'learn.talkNav.previous' }),
                        title: intl.formatMessage({ id: `learn.arc.${prevTalk.id}.title` }),
                        onClick: handlePrevTalkCta,
                      }
                    : allTalks
                }
                right={
                  nextTalk
                    ? {
                        href: `/learn/${nextTalk.slug}`,
                        label: intl.formatMessage({ id: 'learn.talkNav.next' }),
                        title: intl.formatMessage({ id: `learn.arc.${nextTalk.id}.title` }),
                        onClick: handleNextTalkCta,
                      }
                    : // Never "All talks" twice: an extra talk with no live partner on either side shows it once.
                      extra && !prevTalk
                      ? undefined
                      : allTalks
                }
              />
            </div>
          </div>
        </SectionContainer>
      </SectionErrorBoundary>
    </article>
  );
}
