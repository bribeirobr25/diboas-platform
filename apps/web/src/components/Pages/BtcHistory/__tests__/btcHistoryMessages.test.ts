/**
 * Message safety for the btc-history catalogues (plan P18, D-A19). btc-history renders its texts raw; diBoaS formats
 * them through react-intl. Every interface message must format in every language with the placeholders English uses,
 * and every story and image text must come out exactly as written (no `{`, `<`, `'` or `#` that ICU would rewrite).
 */
import { createIntl, createIntlCache } from 'react-intl';
import { describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALES } from '@diboas/i18n/server';
import { btcMessages } from './messages';

const ARG = /\{\s*([A-Za-z_]\w*)\s*[,}]/g;
const argsOf = (message: string) =>
  [...new Set([...message.matchAll(ARG)].map((m) => m[1]))].sort();
const english = btcMessages('en');
const uiKeys = Object.keys(english).filter((k) => k.startsWith('btc-history-ui.'));
const rawKeys = Object.keys(english).filter((k) => !k.startsWith('btc-history-ui.'));
// A value for every placeholder: plural and number arguments take 2, everything else a word.
const valuesFor = (message: string) =>
  Object.fromEntries(
    argsOf(message).map((a) => [
      a,
      /count|total|n$|number/i.test(a) ||
      new RegExp(`\\{\\s*${a}\\s*,\\s*(plural|number|select)`).test(message)
        ? 2
        : 'x',
    ])
  );

describe.each(SUPPORTED_LOCALES)('btc-history messages in %s', (locale) => {
  const messages = btcMessages(locale);
  const intl = createIntl(
    {
      locale,
      messages,
      onError: (err) => {
        throw err;
      },
    },
    createIntlCache()
  );

  it('should hold the same keys as English', () => {
    expect(Object.keys(messages).sort()).toEqual(Object.keys(english).sort());
  });

  it('should format every interface message with the placeholders English uses', () => {
    const wrong: string[] = [];
    for (const id of uiKeys) {
      if (argsOf(messages[id]).join() !== argsOf(english[id]).join())
        wrong.push(`${id}: ${argsOf(messages[id])}`);
      expect(() => intl.formatMessage({ id }, valuesFor(english[id])), id).not.toThrow();
    }
    expect(wrong).toEqual([]);
  });

  it('should render every story and image text exactly as written', () => {
    // As the page calls them (no values: react-intl's fast path) and through the full ICU parse (any values), so a
    // later call that passes values cannot rewrite a story either.
    const changed = rawKeys.filter(
      (id) =>
        intl.formatMessage({ id }) !== messages[id] ||
        intl.formatMessage({ id }, {}) !== messages[id]
    );
    expect(changed).toEqual([]);
    expect(rawKeys.length).toBeGreaterThan(1000);
  });
});

it('should catch a rewritten text and a dropped placeholder (detector self-test)', () => {
  const intl = createIntl({
    locale: 'en',
    messages: { a: "the '{x}' sign", b: 'plain', c: 'needs {x}' },
    onError: (err) => {
      throw err;
    },
  });
  // The full parse rewrites ICU-active text and refuses a missing value; plain text survives both paths.
  expect(intl.formatMessage({ id: 'a' }, {})).not.toBe("the '{x}' sign");
  expect(() => intl.formatMessage({ id: 'c' }, {})).toThrow();
  expect(intl.formatMessage({ id: 'b' })).toBe('plain');
  expect(intl.formatMessage({ id: 'b' }, {})).toBe('plain');
  expect(argsOf('{a} and {n, plural, one {#} other {#}}')).toEqual(['a', 'n']);
  expect(argsOf('no placeholder')).toEqual([]);
});
