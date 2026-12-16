'use client';

/**
 * Minimal Footer Component
 *
 * A simplified footer variant for landing pages that displays:
 * - Tagline
 * - Product nav links
 * - Legal info (brand name, copyright)
 * - Language switcher
 * - Social media links
 * - The two legal paragraphs, the same two notices in every locale (DR-2026-12-16)
 *
 * "Cookie settings" is not here (DR-2026-12-16 answer 3): the footer's "Cookies" link opens the
 * cookie policy, which holds the button (WITHDRAW-1, `cookieSettingsPlacement.test.ts`).
 */

import { useTranslation } from '@diboas/i18n/client';
import { InstagramIcon, XIcon, YoutubeIcon, LinkedinIcon } from '@/components/UI/SocialIcons';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { LocaleLink } from '@/components/UI';
import { FOOTER_CONFIG } from '@/config/footer';
import { ROUTES } from '@/config/routes';
import styles from './MinimalFooter.module.css';

/**
 * Legal links configuration for minimal footer
 */
const LEGAL_LINKS = [
  {
    id: 'security',
    labelKey: 'common.footer.sections.transparency.links.security',
    href: '/security',
  },
  {
    id: 'privacy',
    labelKey: 'common.footer.sections.transparency.links.privacy',
    href: ROUTES.LEGAL.PRIVACY,
  },
  {
    id: 'terms',
    labelKey: 'common.footer.sections.transparency.links.terms',
    href: ROUTES.LEGAL.TERMS,
  },
  {
    id: 'cookies',
    labelKey: 'common.footer.sections.legal.links.cookies',
    href: ROUTES.LEGAL.COOKIES,
  },
] as const;

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Instagram: InstagramIcon,
  X: XIcon,
  Youtube: YoutubeIcon,
  Linkedin: LinkedinIcon,
};

interface NavLink {
  readonly id: string;
  readonly labelKey: string;
  readonly href: string;
}

interface MinimalFooterProps {
  disclaimerKey?: string;
  taglineKey?: string;
  copyrightKey?: string;
  navLinks?: readonly NavLink[];
  /**
   * The footer's two legal paragraphs (founder ruling as Legal owner, DR-2026-12-16). Only these
   * two keys are read, so any other key passed here never renders (SITE-FOOTER-1).
   */
  disclosureKeys?: {
    readonly general: string;
    readonly ai: string;
  };
  /**
   * Page-specific disclosure i18n keys, rendered after the two paragraphs. `/market` adds its
   * forward-looking analyst-opinion note this way, on that page only. Missing keys are skipped.
   */
  extraDisclosureKeys?: readonly string[];
}

interface SocialIconProps {
  iconName: string;
  label: string;
  href: string;
}

export function MinimalFooter({
  disclaimerKey,
  taglineKey,
  copyrightKey = 'landing-b2c.footer.copyright',
  navLinks,
  disclosureKeys,
  extraDisclosureKeys,
}: MinimalFooterProps) {
  const intl = useTranslation();
  const config = FOOTER_CONFIG;

  const disclosures = disclosureKeys
    ? [disclosureKeys.general, disclosureKeys.ai, ...(extraDisclosureKeys ?? [])]
    : [];

  return (
    // Phase 4 W4 (audit/2026-05-08): removed `aria-label` — `<footer>` at
    // landmark scope has implicit role="contentinfo", and axe's
    // `aria-prohibited-attr` rule flags `aria-label` here as redundant.
    // Screen readers announce "footer" / "content information" without
    // the label, which is appropriate for our single-footer pages.
    <footer className={styles.footer}>
      <div className={styles.container}>
        {/* Tagline */}
        {taglineKey && <p className={styles.tagline}>{intl.formatMessage({ id: taglineKey })}</p>}

        {/* Product Nav Links */}
        {navLinks && navLinks.length > 0 && (
          <nav
            className={styles.productNav}
            aria-label={intl.formatMessage({ id: 'common.accessibility.productNavigation' })}
          >
            {navLinks.map((link) => (
              // W7 audit (2026-05-08, extended 2026-06-01): footer renders on every
              // page, and prefetching every product-nav route from every page generates
              // 81+ "preloaded but not used" browser console warnings per session.
              // These links are secondary navigation, not high-intent CTAs.
              <LocaleLink
                key={link.id}
                href={link.href}
                className={styles.productNavLink}
                prefetch={false}
              >
                {intl.formatMessage({ id: link.labelKey })}
              </LocaleLink>
            ))}
          </nav>
        )}

        {/* Divider */}
        <div className={styles.divider} />

        {/* The two legal paragraphs, then any page-specific note */}
        {disclosures.length > 0 && (
          <div className={styles.disclosures}>
            {disclosures.map((disclosureKey) => {
              const text = intl.formatMessage({ id: disclosureKey });
              if (!text || text === disclosureKey) return null;
              return (
                <p key={disclosureKey} className={styles.disclosureText}>
                  {text}
                </p>
              );
            })}
          </div>
        )}

        {/* Legacy single disclaimer */}
        {!disclosureKeys && disclaimerKey && (
          <div className={styles.disclaimer}>
            <p className={styles.disclaimerText}>{intl.formatMessage({ id: disclaimerKey })}</p>
          </div>
        )}

        {/* Divider */}
        {(disclosures.length > 0 || disclaimerKey) && <div className={styles.divider} />}

        {/* Legal Links Section */}
        <nav
          className={styles.legalLinks}
          aria-label={intl.formatMessage({ id: 'common.accessibility.legalPages' })}
        >
          {LEGAL_LINKS.map((link) => (
            // W7 audit (extended 2026-06-01): legal links (cookies/privacy/terms) are
            // very rarely clicked compared to other footer items; never worth prefetching.
            <LocaleLink
              key={link.id}
              href={link.href}
              className={styles.legalLink}
              prefetch={false}
            >
              {intl.formatMessage({ id: link.labelKey })}
            </LocaleLink>
          ))}
        </nav>

        {/* Divider between legal links and bottom section */}
        <div className={styles.divider} />

        {/* Bottom Section */}
        <div className={styles.bottomSection}>
          <div className={styles.legalInfo}>
            <span className={styles.brandName}>
              {intl.formatMessage({ id: config.legal.brandName })}
            </span>
            <span className={styles.copyright}>{intl.formatMessage({ id: copyrightKey })}</span>
          </div>

          {/* Language Switcher */}
          <div className={styles.footerLanguageSwitcher}>
            <LanguageSwitcher variant="dropdown" size="sm" theme="dark" />
          </div>

          {/* Social Links */}
          <div className={styles.socialSection}>
            <div className={styles.socialIcons}>
              {config.socialLinks.map((social) => (
                <SocialIcon
                  key={social.id}
                  iconName={social.icon}
                  label={intl.formatMessage({ id: social.label })}
                  href={social.href}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}

// Social Icon Component
function SocialIcon({ iconName, label, href }: SocialIconProps) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={styles.socialLink}
      aria-label={label}
    >
      <SocialIconRenderer iconName={iconName} />
    </a>
  );
}

// Static Icon Renderer with Fallback
function SocialIconRenderer({ iconName }: { iconName: string }) {
  const IconComponent = ICON_MAP[iconName];

  if (!IconComponent) {
    return <span className={styles.socialFallback}>{iconName.charAt(0).toUpperCase()}</span>;
  }

  return <IconComponent className={styles.socialIcon} />;
}

export default MinimalFooter;
