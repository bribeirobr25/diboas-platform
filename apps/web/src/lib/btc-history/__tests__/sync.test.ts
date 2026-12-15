/**
 * Gate BTC-SYNC-1 (plan P18, D-A3b): btc-history content enters diBoaS only through
 * apps/web/scripts/btc-history/sync.mjs. Every synced file (catalogues ×4, data, WebP images) must hash to what
 * data/SOURCE.json recorded, so a hand edit fails here; and the commit that last changed SOURCE.json must name the
 * btc-history commit it came from. The message check needs the real commit: in a shallow CI checkout whose boundary is
 * that commit, it is skipped (and says so); it runs in full locally and wherever the history is present.
 */
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  assetPath,
  CATALOGUES,
  catalogueCopy,
  check,
  contained,
  DATA_DIR,
  IMAGE_DIR,
  LOCALES,
  REPO_ROOT,
  sync,
  SOURCE_FILE,
  LEFT_OUT_UI_KEYS,
  checkLeftOut,
} from '../../../../scripts/btc-history/sync.mjs';
import source from '../data/SOURCE.json';

const git = (...args: string[]) =>
  execFileSync('git', ['-C', REPO_ROOT, ...args], { encoding: 'utf8' }).trim();

describe('BTC-SYNC-1 · btc-history content arrives only through the sync', () => {
  it('should find every synced file exactly as SOURCE.json recorded it', () => {
    expect(Object.keys(source.files).length).toBeGreaterThan(900);
    expect(check()).toEqual([]);
  });

  it('should record a full btc-history commit id', () => {
    expect(source.source).toBe('btc-history');
    expect(source.commit).toMatch(/^[0-9a-f]{40}$/);
  });

  it('should name the btc-history commit in the commit that last changed SOURCE.json', () => {
    const last = git('log', '-1', '--format=%H', '--', SOURCE_FILE);
    if (!last) return; // not yet committed (a working tree before the first sync commit)
    const shallow = git('rev-parse', '--is-shallow-repository') === 'true';
    // Absolute: `--git-path` alone is relative to the repository root, not to this test's directory.
    const boundary = shallow && git('rev-parse', '--path-format=absolute', '--git-path', 'shallow');
    if (boundary && readFileSync(boundary, 'utf8').includes(last)) {
      console.warn(
        `BTC-SYNC-1: ${last.slice(0, 12)} is the shallow boundary; commit-message check skipped`
      );
      return;
    }
    expect(git('log', '-1', '--format=%B', last)).toContain(
      `btc-history@${source.commit.slice(0, 12)}`
    );
  });

  it('should leave out the listed keys and whole groups, and stop when btc-history drops one', () => {
    const ui = {
      page: { title: 'T', titleWithStory: 'x', noscript: 'x' },
      carousel: {
        historicalPhoto: 'x',
        dateAndCreditShown: 'x',
        aiIllustration: 'x',
        plainEnglish: 'x',
        evidenceIncluded: 'x',
        keep: 'k',
      },
      dialog: { historicalPhotoCredit: 'x', aiIllustration: 'x', precision: 'x', reviewed: 'r' },
      boundary: { history: 'x' },
      meta: { spacing: 'x' },
      imageLabels: { photograph: 'x' },
      toolbar: { brand: 'b' },
    };
    const copy = JSON.parse(catalogueCopy('btc-history-ui', JSON.stringify(ui), 'test').toString());
    // The founder's removals of 2026-12-15 (plan P18 §14) leave whole groups out, not empty ones.
    expect(copy).toEqual({
      page: { title: 'T' },
      carousel: { keep: 'k' },
      dialog: { reviewed: 'r' },
      toolbar: { brand: 'b' },
    });
    expect(LEFT_OUT_UI_KEYS).toEqual(expect.arrayContaining(['boundary', 'meta', 'imageLabels']));
    const missingKey = { ...ui, page: { title: 'T', titleWithStory: 'x' } };
    expect(() => catalogueCopy('btc-history-ui', JSON.stringify(missingKey), 'test')).toThrow(
      /page.noscript is gone/
    );
    const { imageLabels: _gone, ...missingGroup } = ui;
    expect(() => catalogueCopy('btc-history-ui', JSON.stringify(missingGroup), 'test')).toThrow(
      /imageLabels is gone/
    );
    expect(catalogueCopy('btc-history-stories', '{"a":1}\n', 'test').toString()).toBe('{"a":1}\n');
  });

  it('should refuse a malformed leave-out list with its own message', () => {
    expect(() => checkLeftOut(['a.b.c'])).toThrow(/nested deeper/);
    expect(() => checkLeftOut(['meta', 'meta'])).toThrow(/listed twice/);
    expect(() => checkLeftOut(['meta', 'meta.browse'])).toThrow(/listed whole/);
    expect(() => checkLeftOut(LEFT_OUT_UI_KEYS)).not.toThrow();
  });

  it('should record only repo-relative paths inside the three synced places, and leave nothing unrecorded there', () => {
    const allowed = [`${DATA_DIR}/`, `${IMAGE_DIR}/`, 'packages/i18n/translations/'];
    for (const rel of Object.keys(source.files)) {
      expect(path.isAbsolute(rel) || rel.split('/').includes('..'), rel).toBe(false);
      expect(
        allowed.some((a) => rel.startsWith(a)),
        rel
      ).toBe(true);
    }
    // Not recorded by design: SOURCE.json itself and image-sizes.json (guarded by its own fingerprint).
    const notRecorded = new Set([SOURCE_FILE, `${DATA_DIR}/image-sizes.json`]);
    const dataFiles = readdirSync(path.join(REPO_ROOT, DATA_DIR)).map((f) => `${DATA_DIR}/${f}`);
    const catalogueFiles = LOCALES.flatMap((l: string) =>
      CATALOGUES.map((c: string) => `packages/i18n/translations/${l}/${c}.json`)
    );
    expect(
      [...dataFiles, ...catalogueFiles].filter((f) => !notRecorded.has(f) && !(f in source.files))
    ).toEqual([]);
  });

  it('should refuse image paths that leave the asset folder and a draft written into the repository', () => {
    expect(assetPath('/assets/complete/16.png')).toBe('complete/16.png');
    for (const bad of [
      '/assets/../../.github/x.jpg',
      'complete/16.png',
      '/assets/a//b.png',
      '/assets/.x/y.png',
    ])
      expect(() => assetPath(bad), bad).toThrow(/refused image path/);
    expect(contained(IMAGE_DIR, `${IMAGE_DIR}/complete/16-120.webp`)).toContain(IMAGE_DIR);
    expect(() => contained(IMAGE_DIR, `${IMAGE_DIR}/../../../package.json`)).toThrow(/outside/);
    expect(() =>
      sync({ from: REPO_ROOT, draft: true, out: path.join(REPO_ROOT, 'draft-out') })
    ).toThrow(/outside the repository/);
  });
});
