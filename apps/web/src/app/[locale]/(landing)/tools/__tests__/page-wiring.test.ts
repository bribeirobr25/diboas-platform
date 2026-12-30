/**
 * Phase 7 §7.3 — Page-wiring smoke tests for all 10 tools (plus the lesson).
 *
 * Per the 2026-05-23 tools trace (§9.1, local-only, deleted 2026-10-29), this was the highest-value test gap: a
 * silent drop of `engine="tool"` or `enablePathDependent` would NOT break any
 * existing engine-level unit test (the engines stay green; they just stop
 * being called). The component-level page-wiring smoke is the only thing
 * that catches it.
 *
 * Implementation: read each page.tsx as source and assert the key wiring
 * tokens are present. This is a static-analysis test (no rendering) — it
 * catches "did this page drop the engine prop?" without paying the cost of a
 * full Next.js test harness. Brittle to file restructure on purpose: if the
 * page.tsx layout changes, this test forces the maintainer to revisit the
 * wiring intentionally.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { SUPPORTED_LOCALES } from '@diboas/i18n/server';
import { compoundToolSettings } from '@/lib/tools/panels';

// Tests run with cwd = apps/web by default (per vitest config in package.json).
const PAGES_DIR = resolve(process.cwd(), 'src/app/[locale]/(landing)/tools');

function pageSource(slug: string): string {
  return readFileSync(resolve(PAGES_DIR, slug, 'page.tsx'), 'utf-8');
}

/** Two tool pages share their settings with the panels in talks and stories (docs #415). */
const usesSharedSettings = (slug: 'compound-interest' | 'goal-savings') => {
  it('takes engine, slider limit and first numbers from the settings the panels use', () => {
    expect(pageSource(slug)).toContain(`{...compoundToolSettings('${slug}', locale)}`);
    for (const locale of SUPPORTED_LOCALES) {
      const settings = compoundToolSettings(slug, locale);
      expect(settings.engine).toBe('tool');
      expect(settings.recurringSliderMax).toBeGreaterThan(settings.initialInput.amount);
      expect(settings.initialInput.locale).toBe(locale);
    }
  });
};

describe('Tool page-wiring smoke tests', () => {
  describe('compound-interest', () => {
    const src = pageSource('compound-interest');
    usesSharedSettings('compound-interest');
    it('does NOT pass enablePathDependent', () => {
      expect(src).not.toMatch(/enablePathDependent/);
    });
  });

  describe('retirement', () => {
    const src = pageSource('retirement');
    it('passes engine="tool"', () => {
      expect(src).toMatch(/engine="tool"/);
    });
    it('does NOT pass enablePathDependent', () => {
      expect(src).not.toMatch(/enablePathDependent/);
    });
    it('passes recurringSliderMax (C6)', () => {
      expect(src).toMatch(/recurringSliderMax/);
    });
  });

  describe('goal-savings', () => {
    const src = pageSource('goal-savings');
    usesSharedSettings('goal-savings');
    it('passes enablePathDependent (the ONE tool that does)', () => {
      expect(src).toMatch(/enablePathDependent/);
    });
    it('hides the retrospective toggle for USD locale (C8)', () => {
      // C8 close: `enablePathDependent={locale !== 'en'}` — the !== 'en' check
      // is the load-bearing token.
      expect(src).toMatch(/locale\s*!==\s*['"]en['"]/);
    });
  });

  describe('emergency-fund', () => {
    const src = pageSource('emergency-fund');
    it('renders EmergencyFundCalculator', () => {
      expect(src).toMatch(/EmergencyFundCalculator/);
    });
  });

  describe('payment-paths', () => {
    const src = pageSource('payment-paths');
    it('renders PaymentPathsCalculator', () => {
      expect(src).toMatch(/PaymentPathsCalculator/);
    });
  });

  describe('time-to-target', () => {
    const src = pageSource('time-to-target');
    it('renders TimeToTargetCalculator', () => {
      expect(src).toMatch(/TimeToTargetCalculator/);
    });
  });

  describe('inflation-impact', () => {
    const src = pageSource('inflation-impact');
    it('renders InflationImpactCalculator', () => {
      expect(src).toMatch(/InflationImpactCalculator/);
    });
  });

  describe('currency-depreciation', () => {
    const src = pageSource('currency-depreciation');
    it('renders CurrencyDepreciationCalculator', () => {
      expect(src).toMatch(/CurrencyDepreciationCalculator/);
    });
  });

  describe('card-fees', () => {
    const src = pageSource('card-fees');
    it('renders CardFeesCalculator', () => {
      expect(src).toMatch(/CardFeesCalculator/);
    });
  });

  describe('idle-cash', () => {
    const src = pageSource('idle-cash');
    it('renders IdleCashCalculator', () => {
      expect(src).toMatch(/IdleCashCalculator/);
    });
  });

  describe('asset-history', () => {
    const src = pageSource('asset-history');
    it('renders AssetHistoryCalculator', () => {
      expect(src).toMatch(/AssetHistoryCalculator/);
    });
  });

  describe('tools index', () => {
    const src = readFileSync(resolve(PAGES_DIR, 'page.tsx'), 'utf-8');
    it('imports SHIPPED_TOOLS from lib/tools (NOT a local literal)', () => {
      expect(src).toMatch(/SHIPPED_TOOLS/);
      expect(src).toMatch(/from\s+['"]@\/lib\/tools['"]/);
      // The local literal `const SHIPPED_TOOLS = [...]` MUST NOT be defined
      // here anymore (Phase 4 §4.2 consolidated it to lib/tools).
      expect(src).not.toMatch(/const\s+SHIPPED_TOOLS\s*:\s*ReadonlyArray/);
    });
    it('uses explicit VALID_AUDIENCES allowlist (C41)', () => {
      expect(src).toMatch(/VALID_AUDIENCES/);
    });
  });
});

describe('Lesson page-wiring smoke test (out-of-/tools scope but shares the engine)', () => {
  it('LessonThreeBeat renders CompoundInterestCalculator WITHOUT engine="tool"', () => {
    const src = readFileSync(
      resolve(
        process.cwd(),
        'src/components/Sections/Lesson/variants/LessonThreeBeat/LessonThreeBeat.tsx'
      ),
      'utf-8'
    );
    expect(src).toMatch(/CompoundInterestCalculator/);
    // The lesson MUST NOT use engine="tool" — that would silently flip the
    // lesson to the hedged engine and produce non-pedagogical numbers.
    expect(src).not.toMatch(/engine="tool"/);
  });
});
