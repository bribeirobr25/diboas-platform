'use client';

/**
 * GDPR Deletion Confirmation Page
 *
 * Users arrive here from the deletion confirmation email.
 * Reads the token from the URL and lets them confirm deletion.
 */

import { useState } from 'react';
import { useUrlSecrets } from '@/hooks/useUrlSecrets';
import { useTranslation } from '@diboas/i18n/client';
import { useLocale } from '@/components/Providers';
import { POSITION_STORAGE_KEYS } from '@/lib/waitingList/constants';
import { CookieSettingsButton } from '@/components/CookieConsent/CookieSettingsButton';
import styles from './DeleteConfirm.module.css';
import { NeedsScripts } from '@/components/UI/NeedsScripts';

type DeletionState = 'idle' | 'confirming' | 'success' | 'nothing' | 'expired' | 'error';

export default function DeleteConfirmPage() {
  // 5.864: read once, then the token leaves the address bar.
  const token = useUrlSecrets((params) => params.get('token'));
  const intl = useTranslation();
  const { locale } = useLocale();
  // A missing/malformed token is an invalid-link case, not a system failure —
  // initialise to `expired` (accurate frame) rather than `error` (F-delete-confirm-1).
  const [state, setState] = useState<DeletionState>(token ? 'idle' : 'expired');

  const t = (key: string) => {
    return intl.formatMessage({ id: `waitlist.deletion.${key}` });
  };

  const handleConfirm = async () => {
    if (!token) return;
    setState('confirming');

    try {
      const response = await fetch('/api/waitlist/delete', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
        signal: AbortSignal.timeout(10000),
      });

      const data = await response.json();

      if (response.ok && data.success) {
        // P14 (E11′): the server cannot reach the address the Money Jobs gate kept in this
        // browser; when the deletion lands here, remove it too (blocked storage is not an error).
        try {
          window.localStorage.removeItem(POSITION_STORAGE_KEYS.email);
        } catch {
          /* storage unavailable */
        }
        // P14 review: a consumed link with no waitlist entry deleted only its records; say so.
        setState(data.deleted === false ? 'nothing' : 'success');
      } else if (response.status === 400) {
        setState('expired');
      } else {
        setState('error');
      }
    } catch {
      setState('error');
    }
  };

  return (
    <div className={styles.container}>
      {state === 'idle' ? (
        <>
          <h1 className={styles.title}>{t('confirmTitle')}</h1>
          <p className={styles.bodyText}>{t('confirmBody')}</p>
          <button onClick={handleConfirm} className={`needs-scripts ${styles.confirmButton}`}>
            {t('confirmButton')}
          </button>
          <NeedsScripts className={styles.statusText} />
        </>
      ) : null}

      {state === 'confirming' ? <p className={styles.statusText}>{t('confirming')}</p> : null}

      {state === 'success' ? (
        <>
          <h1 className={styles.titleSuccess}>{t('success')}</h1>
          <p className={styles.statusText}>{t('successBody')}</p>
          <a href={`/${locale}/`} className={styles.backHomeLink}>
            {t('backHome')}
          </a>
        </>
      ) : null}

      {state === 'nothing' ? (
        <>
          <h1 className={styles.titleSuccess}>{t('nothingFound')}</h1>
          <p className={styles.statusText}>{t('nothingFoundBody')}</p>
          <a href={`/${locale}/`} className={styles.backHomeLink}>
            {t('backHome')}
          </a>
        </>
      ) : null}

      {state === 'expired' ? (
        <>
          <h1 className={styles.titleExpired}>{t('expired')}</h1>
          <p className={styles.statusText}>{t('expiredBody')}</p>
          <a href={`/${locale}/`} className={styles.backHomeLink}>
            {t('backHome')}
          </a>
        </>
      ) : null}

      {state === 'error' ? (
        <>
          <h1 className={styles.titleError}>{t('error')}</h1>
          <p className={styles.statusText}>{t('errorBody')}</p>
          <a href={`/${locale}/`} className={styles.backHomeLink}>
            {t('backHome')}
          </a>
        </>
      ) : null}

      {/* W-D1 (D6, F2): the cookie choice can be changed on every page that shows the banner */}
      <p className={styles.cookieSettings}>
        <CookieSettingsButton className={styles.cookieSettingsButton} />
      </p>
    </div>
  );
}
