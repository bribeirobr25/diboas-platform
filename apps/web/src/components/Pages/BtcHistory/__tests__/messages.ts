/** The btc-history catalogues of one locale, flattened as the page receives them (test helper). */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { flattenMessages } from '@diboas/i18n/server';

const ROOT = path.resolve(__dirname, '../../../../../../../packages/i18n/translations');

export function btcMessages(locale: string): Record<string, string> {
  return Object.assign(
    {},
    ...['btc-history-ui', 'btc-history-stories', 'btc-history-images'].map((ns) =>
      flattenMessages(JSON.parse(readFileSync(path.join(ROOT, locale, `${ns}.json`), 'utf8')), ns)
    )
  );
}
