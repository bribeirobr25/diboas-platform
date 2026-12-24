'use client';

import { useTranslation } from '@diboas/i18n/client';

/**
 * Said in place of a control that does nothing without scripts. Give that control the class `needs-scripts`, which hides
 * it then: a form sent without scripts would do nothing with the reader's email (NO-SCRIPT-1).
 */
export function NeedsScripts({ className }: { className?: string }) {
  const intl = useTranslation();
  return (
    <noscript>
      <p className={className}>{intl.formatMessage({ id: 'common.needsScripts' })}</p>
    </noscript>
  );
}
