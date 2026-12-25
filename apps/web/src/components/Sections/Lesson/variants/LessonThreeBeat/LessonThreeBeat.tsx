'use client';

import { useEffect, useRef } from 'react';
import { useTranslation } from '@diboas/i18n/client';
import { isValidLocale, type SupportedLocale } from '@diboas/i18n/config';
import { analyticsService } from '@/lib/analytics';
import {
  LESSON_EVENTS,
  getNextLiveLesson,
  getPrevLiveLesson,
  getSeriesLessons,
  readMessageArray,
  type LessonExample,
  type LessonMetadata,
} from '@/lib/learn';
import { PRACTICE_APP_URL } from '@/config/practiceApp';
import { SectionContainer } from '@/components/Sections/SectionContainer';
import { LessonHero } from '@/components/UI/LessonHero';
import { LessonProgressBar } from '@/components/UI/LessonProgressBar';
import { AllTalksLink } from './AllTalksLink';
import { LessonParagraphs, renderInlineEmphasis } from './LessonParagraphs';
import { LessonSources } from './LessonSources';
import { DisclaimerNote } from '@/components/UI/DisclaimerNote';
import { CTAButtonLink } from '@/components/UI/CTAButtonLink';
import { LocaleLink } from '@/components/UI/LocaleLink';
import {
  CalculatorVignettes,
  CompoundInterestCalculator,
} from '@/components/Sections/CompoundInterestCalculator';
import { ToolPanel } from '@/components/Sections/ToolPanel';
import { TalkQuizFactory } from '@/components/Sections/TalkQuiz';
import { LucideIcon, ArrowLeft, ArrowRight } from '@/components/UI/LucideIcon';
import { SectionErrorBoundary } from '@/lib/errors/SectionErrorBoundary';
import styles from './LessonThreeBeat.module.css';

// Calculator import note (2026-06-01): formerly wrapped in
// `dynamic(() => import(...), { ssr: false })` to defer Beat 3's interactive
// chunk. The wrap caused the calculator to render as an empty `<template>`
// placeholder on both dev and production — verified via `curl` on
// https://diboas.com/en/learn/compound-interest where the calculator labels
// were missing from the HTML and the dynamic chunk failed to swap the
// placeholder. Per `CLAUDE.md` "Lazy-loaded calculator pattern" + Next.js 16
// guidance, direct import from a `'use client'` component is the correct
// pattern — Next.js App Router code-splits client components automatically
// at the route level. The named export `CompoundInterestCalculator` is the
// canonical entry point (the file also re-exports as `default` for legacy
// consumers; knip's duplicate-export flag is expected per CLAUDE.md).

interface LessonThreeBeatProps {
  /** The registry entry: namespace, blocks, spine, video, read time. */
  lesson: LessonMetadata;
  enableAnalytics?: boolean;
}

const BEAT_IDS = ['beat1', 'beat2', 'beat3'] as const;

/**
 * Three-beat talk variant (Phase 1 refactor, learn redesign plan 2026-07-15).
 *
 * Namespace, paragraph counts, and block composition all come from the lesson
 * registry entry: copy is read from `lesson.namespace` with until-exhausted
 * arrays (the JSON is the single source of truth for paragraph counts), and
 * `lesson.blocks` decides whether Beat 2 shows the vignette cluster and
 * whether Beat 3 embeds the calculator (Talk 1) or links out to a tool.
 */
export function LessonThreeBeat({ lesson, enableAnalytics = true }: LessonThreeBeatProps) {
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

  // Phase 2 CTA order (F-3 education-first): primary anchors back to the
  // Beat-3 tool, the next-talk link renders only when the next talk is live
  // (D-2 drip), and the App link (P19: was the waitlist) takes the tertiary slot
  // with its play-money note. Wire names stay stable; `target` disambiguates.
  const handlePrimaryCta = () => {
    if (!enableAnalytics) return;
    analyticsService.track({
      name: LESSON_EVENTS.CTA_PRIMARY_CLICKED,
      parameters: { lessonId, locale, target: 'calculator', timestamp: Date.now() },
    });
  };

  const handleNextTalkCta = () => {
    if (!enableAnalytics) return;
    analyticsService.track({
      name: LESSON_EVENTS.CTA_SECONDARY_CLICKED,
      parameters: { lessonId, locale, target: 'next-talk', timestamp: Date.now() },
    });
  };

  // P19 B2 (founder 2026-12-15): the tertiary link opens the App, which runs on play money,
  // instead of the home waitlist the founder hid. No signup source is held: it could not cross
  // to the App's origin.
  const handleAppCta = () => {
    if (!enableAnalytics) return;
    analyticsService.track({
      name: LESSON_EVENTS.CTA_SECONDARY_CLICKED,
      parameters: { lessonId, locale, target: 'app', timestamp: Date.now() },
    });
  };

  const handlePrevTalkCta = () => {
    if (!enableAnalytics) return;
    analyticsService.track({
      name: LESSON_EVENTS.CTA_SECONDARY_CLICKED,
      parameters: { lessonId, locale, target: 'prev-talk', timestamp: Date.now() },
    });
  };

  const handleToolsHubCta = () => {
    if (!enableAnalytics) return;
    analyticsService.track({
      name: LESSON_EVENTS.CTA_SECONDARY_CLICKED,
      parameters: { lessonId, locale, target: 'tools', timestamp: Date.now() },
    });
  };

  const handleAllTalksCta = (position: 'top' | 'end') => {
    if (!enableAnalytics) return;
    analyticsService.track({
      name: LESSON_EVENTS.CTA_SECONDARY_CLICKED,
      parameters: { lessonId, locale, target: 'all-talks', position, timestamp: Date.now() },
    });
  };

  const talkNumber = getSeriesLessons().findIndex((talk) => talk.id === lessonId) + 1;
  const nextTalk = getNextLiveLesson(lesson);
  const prevTalk = getPrevLiveLesson(lesson);

  // B-4a: the lesson -> tool funnel edge.
  const { beat3Tool } = lesson.blocks;
  const toolHref =
    beat3Tool.kind === 'toolCard'
      ? beat3Tool.href
      : beat3Tool.kind === 'toolPanel'
        ? `/tools/${beat3Tool.tool}`
        : '/tools/compound-interest';
  const handleToolDeepLink = () => {
    if (!enableAnalytics) return;
    analyticsService.track({
      name: LESSON_EVENTS.TOOL_DEEPLINK_CLICKED,
      parameters: {
        lessonId,
        locale,
        tool: toolHref.replace('/tools/', ''),
        timestamp: Date.now(),
      },
    });
  };

  // B-4b: LESSON_COMPLETED fires when the end-of-content CTA group becomes
  // >=50% visible, once per mount (the KPI definition in lib/learn/constants).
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
  const beat3Intro = tArray('beat3.intro');
  const beat3Wrap = tArray('beat3.wrap');

  const beatLabels = [t('beat1.title'), t('beat2.title'), t('beat3.title')];

  const showVignettes = lesson.blocks.beat2Media === 'calculatorVignettes';
  const embedsCalculator = beat3Tool.kind === 'embeddedCalculator';

  const { example, ownClosingTitle } = lesson.blocks;
  const exampleAt = (beat: LessonExample['beat'], list: LessonExample['list']) =>
    example?.beat === beat && example.list === list ? example.index : undefined;

  return (
    <article className={styles.lesson}>
      <LessonHero
        title={t('lesson.h1')}
        back={<AllTalksLink onClick={() => handleAllTalksCta('top')} />}
        badge={intl.formatMessage({ id: 'learn.arc.badge' }, { n: talkNumber })}
        intro={intl.formatMessage({ id: `learn.arc.${lessonId}.line` })}
        readTime={t('lesson.readTime')}
        video={lesson.video}
        locale={locale}
        illustrationSrc={lesson.illustration}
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

            {embedsCalculator ? (
              <>
                <CompoundInterestCalculator variant="default" enableAnalytics={enableAnalytics} />
                <p className={styles.brandCallback}>{t('beat3.calculatorTagline')}</p>
                <p className={styles.afterCalculator}>{t('beat3.afterCalculator')}</p>
                <p className={styles.toolDeepLink}>
                  {intl.formatMessage(
                    { id: `${ns}.beat3.toolDeepLink` },
                    {
                      // react-intl rich-text chunks callback. The callback's
                      // return element needs an explicit `key` because
                      // react-intl appends the result to a children array
                      // without auto-keying (v6.4.7 behavior — confirmed
                      // warning gone with this key).
                      link: (chunks: React.ReactNode) => (
                        <LocaleLink
                          key="tool-deep-link"
                          href={toolHref}
                          prefetch={false}
                          onClick={handleToolDeepLink}
                        >
                          {chunks}
                        </LocaleLink>
                      ),
                    }
                  )}
                </p>
              </>
            ) : (
              /* Phase 4 (RV-9): the toolCard talks' tool moment. The approved
               * copy defines toolDeepLink (the card), toolTagline (the brand
               * callback), and afterTool; the card is the C5 payoff so it
               * gets the prominent treatment. Same TOOL_DEEPLINK wire name. */
              <>
                {beat3Tool.kind === 'toolPanel' ? (
                  <ToolPanel
                    tool={beat3Tool.tool}
                    label={t('beat3.toolToggle')}
                    onOpen={handleToolDeepLink}
                  />
                ) : (
                  <LocaleLink
                    className={styles.toolCard}
                    href={toolHref}
                    prefetch={false}
                    onClick={handleToolDeepLink}
                  >
                    {intl.formatMessage(
                      { id: `${ns}.beat3.toolDeepLink` },
                      {
                        link: (chunks: React.ReactNode) => (
                          <span key="tool-card-cta" className={styles.toolCardCta}>
                            {chunks} <LucideIcon icon={ArrowRight} size="xs" />
                          </span>
                        ),
                      }
                    )}
                  </LocaleLink>
                )}
                <p className={styles.brandCallback}>{t('beat3.toolTagline')}</p>
                <p className={styles.afterCalculator}>{t('beat3.afterTool')}</p>
              </>
            )}

            <LessonParagraphs paragraphs={beat3Wrap} />
          </div>
        </SectionContainer>
      </SectionErrorBoundary>

      {/* Outside #beat3, so "back to the calculator" lands on the part that holds the tool,
       * which no longer holds the ending too. Quiz and sources come BEFORE the CTA group: the LESSON_COMPLETED
       * sentinel keeps meaning "reached the end". */}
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

            <h2 className={styles.closingTitle}>
              {ownClosingTitle
                ? t('beat3.closingTitle')
                : intl.formatMessage({ id: 'learn.redesign.reading.explore' })}
            </h2>
            <div className={styles.ctaGroup} ref={ctaGroupRef}>
              {/* Hash-only href: CTAButtonLink wraps internal hrefs in plain
               * next/link, so `#beat3` scrolls same-page natively without
               * locale-prefix mangling (verified in the Phase-2 spec). */}
              <CTAButtonLink
                href="#beat3"
                variant="primary"
                className={styles.ctaPrimary}
                onClick={handlePrimaryCta}
              >
                {t('beat3.cta.primary')}
              </CTAButtonLink>
              {!nextTalk && lesson.next ? (
                <p className={styles.ctaFallback}>{t('beat3.cta.secondary')}</p>
              ) : null}
            </div>

            {/* P-3 (talk-page polish): the two-slot spine navigation. Left =
             * previous live talk (the first talk has none).
             * Right = next live talk (drip-gated), or the tools hub on the
             * last talk (D-P3-1). Sits BELOW the CTA group so the
             * education-first hierarchy is untouched. */}
            <nav
              className={styles.talkNav}
              aria-label={intl.formatMessage({ id: 'learn.talkNav.label' })}
            >
              {prevTalk ? (
                <LocaleLink
                  href={`/learn/${prevTalk.slug}`}
                  className={styles.talkNavLink}
                  onClick={handlePrevTalkCta}
                  prefetch={false}
                >
                  <LucideIcon icon={ArrowLeft} size="xs" />
                  {intl.formatMessage(
                    { id: `${ns}.beat3.cta.prev` },
                    { title: intl.formatMessage({ id: `learn.arc.${prevTalk.id}.title` }) }
                  )}
                </LocaleLink>
              ) : null}
              {nextTalk ? (
                <LocaleLink
                  href={`/learn/${nextTalk.slug}`}
                  className={`${styles.talkNavLink} ${styles.talkNavNext}`}
                  onClick={handleNextTalkCta}
                  prefetch={false}
                >
                  {intl.formatMessage(
                    { id: `${ns}.beat3.cta.next` },
                    { title: intl.formatMessage({ id: `learn.arc.${nextTalk.id}.title` }) }
                  )}
                  <LucideIcon icon={ArrowRight} size="xs" />
                </LocaleLink>
              ) : !lesson.next ? (
                <LocaleLink
                  href="/tools"
                  className={`${styles.talkNavLink} ${styles.talkNavNext}`}
                  onClick={handleToolsHubCta}
                  prefetch={false}
                >
                  {t('beat3.cta.toolsHub')}
                  <LucideIcon icon={ArrowRight} size="xs" />
                </LocaleLink>
              ) : null}
            </nav>
            <AllTalksLink onClick={() => handleAllTalksCta('end')} />

            {/* Optional and last (docs #413): the way on through the talks comes first. */}
            <div>
              <LocaleLink
                href={PRACTICE_APP_URL}
                className={styles.ctaTertiary}
                onClick={handleAppCta}
                prefetch={false}
              >
                {intl.formatMessage({ id: 'learn.redesign.reading.practice' })}
              </LocaleLink>
              <p className={styles.ctaNote}>
                {intl.formatMessage({ id: 'learn.redesign.reading.practiceNote' })}
              </p>
            </div>
          </div>
        </SectionContainer>
      </SectionErrorBoundary>
    </article>
  );
}
