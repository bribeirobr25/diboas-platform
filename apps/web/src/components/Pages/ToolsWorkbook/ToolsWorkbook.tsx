/**
 * The page of a free workbook (docs #427, #460): what it is, and two ways to use it. Rendered on the server; the browser
 * code is the download link and the disclosure that opens for a link into it. The closing is compact (docs #456,
 * LUX-13): help, terms of use and the note on screen readers sit in one disclosure after the buttons, word for word;
 * only the education line stays in view. Its own texts come from the resource's block; the lines both pages share (how to
 * use it, the notes, the way back) from the first workbook's, unchanged.
 */
import Image from 'next/image';
import type { SupportedLocale } from '@diboas/i18n/server';
import { LocaleLink } from '@/components/UI/LocaleLink';
import { Disclosure } from '@/components/UI/Disclosure';
import { LucideIcon, ArrowLeft } from '@/components/UI/LucideIcon';
import { ROUTES } from '@/config/routes';
import { RESOURCE_VARIANTS, type Resource } from '@/lib/tools-resources/registry';
import { resourceHeading, resourceText } from '@/lib/tools-resources/texts';
import { DownloadLink } from './DownloadLink';
import styles from './ToolsWorkbook.module.css';

interface ToolsWorkbookProps {
  resource: Resource;
  locale: SupportedLocale;
  messages: Record<string, string>;
}

export function ToolsWorkbook({ resource, locale, messages }: ToolsWorkbookProps) {
  const own = (key: string) => resourceText(resource, messages, key);
  const t = (key: string) => messages[`tools-resources.workbook.${key}`];
  const { cover, files } = resource.editions[locale];
  const { title, subtitle, separator } = resourceHeading(resource, messages);
  const [beforeLink, afterLink] = t('screenReader').split('{learn}');

  return (
    <article className={styles.page}>
      <LocaleLink href={ROUTES.TOOLS} className={styles.back} prefetch={false}>
        <LucideIcon icon={ArrowLeft} size="xs" /> {t('back')}
      </LocaleLink>

      <div
        className={separator === ' ' ? `${styles.layout} ${styles.layoutQuestion}` : styles.layout}
      >
        <Image
          src={cover}
          alt={own('coverAlt')}
          width={720}
          height={1020}
          sizes="(min-width: 768px) 320px, 104px"
          priority
          className={styles.cover}
        />
        <header className={styles.header}>
          <p className={styles.kind}>{own('kind')}</p>
          <h1 className={styles.title}>
            {title}
            {/* A stacked title without its own closing mark gets a pause for screen readers only (R2 audit). */}
            {separator === ' ' && !/[?!.]$/.test(title) ? (
              <span className="sr-only">: </span>
            ) : (
              separator
            )}
            {/* After a question, the subtitle is a sentence of its own: its own line, smaller (docs #460). */}
            <span className={separator === ' ' ? styles.subtitleLine : styles.subtitle}>
              {subtitle}
            </span>
          </h1>
          <p className={styles.badge}>{own('badge')}</p>
        </header>
        <div className={styles.body}>
          <section aria-labelledby="workbook-formats" className={styles.formats}>
            <h2 id="workbook-formats" className={styles.heading}>
              {t('choose')}
            </h2>
            <ul className={styles.options}>
              {RESOURCE_VARIANTS.map((variant) => (
                <li key={variant} className={styles.option}>
                  <DownloadLink
                    href={files[variant].href}
                    label={t(`${variant}.action`)}
                    resource={resource.id}
                    resourceLanguage={locale}
                    variant={variant}
                    // The note on screen readers is read at each button, even with the disclosure closed.
                    describedBy={`workbook-${variant}-facts workbook-${variant}-help workbook-pdf-note`}
                    className={styles.download}
                  />
                  <p id={`workbook-${variant}-facts`} className={styles.facts}>
                    PDF · {Math.round(files[variant].bytes / 1000)} KB · {t('language')}
                  </p>
                  <p id={`workbook-${variant}-help`} className={styles.help}>
                    {t(`${variant}.help`)}
                  </p>
                </li>
              ))}
            </ul>
          </section>
          <Disclosure id="workbook-help" title={t('helpLabel')}>
            <p>{t('inApp')}</p>
            <p>
              {t('free')} {t('personalUse')}
            </p>
            <p id="workbook-pdf-note">
              {beforeLink}
              <LocaleLink href={ROUTES.LEARN} prefetch={false}>
                {messages['common.navigation.landing.learn']}
              </LocaleLink>
              {afterLink}
            </p>
          </Disclosure>
          {/* After the buttons, so that a short phone screen shows the first one above the cookie bar. */}
          {/* A challenge has no separate description: its cover line is the heading's second line (plan L32). */}
          {own('about') ? <p className={styles.about}>{own('about')}</p> : null}
          <div className={styles.notes}>
            <p>{t('education')}</p>
          </div>
        </div>
      </div>
    </article>
  );
}
