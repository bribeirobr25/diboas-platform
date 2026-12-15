/**
 * Gate BTC-SYNC-1 (plan P18, D-A3b): btc-history content enters diBoaS only through
 * apps/web/scripts/btc-history/sync.mjs. Every synced file (catalogues ×4, data, WebP images) must hash to what
 * data/SOURCE.json recorded, so a hand edit fails here; and the commit that last changed SOURCE.json must name the
 * btc-history commit it came from. The message check needs the real commit: in a shallow CI checkout whose boundary is
 * that commit, it is skipped (and says so); it runs in full locally and wherever the history is present.
 */
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import {
  catalogueCopy,
  check,
  REPO_ROOT,
  SOURCE_FILE,
  STANDALONE_ONLY_UI_KEYS,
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
    const boundary = shallow && git('rev-parse', '--git-path', 'shallow');
    if (boundary && execFileSync('cat', [boundary], { encoding: 'utf8' }).includes(last)) {
      console.warn(
        `BTC-SYNC-1: ${last.slice(0, 12)} is the shallow boundary; commit-message check skipped`
      );
      return;
    }
    expect(git('log', '-1', '--format=%B', last)).toContain(
      `btc-history@${source.commit.slice(0, 12)}`
    );
  });

  it('should leave the standalone-only interface keys out, and stop when btc-history drops one', () => {
    const ui = {
      page: { title: 'T', titleWithStory: 'x', noscript: 'x' },
      carousel: { historicalPhoto: 'x', dateAndCreditShown: 'x', keep: 'k' },
      dialog: { historicalPhotoCredit: 'x' },
    };
    const copy = JSON.parse(catalogueCopy('btc-history-ui', JSON.stringify(ui), 'test').toString());
    expect(copy).toEqual({ page: { title: 'T' }, carousel: { keep: 'k' }, dialog: {} });
    expect(STANDALONE_ONLY_UI_KEYS).toHaveLength(5);
    const missing = { ...ui, page: { title: 'T', titleWithStory: 'x' } };
    expect(() => catalogueCopy('btc-history-ui', JSON.stringify(missing), 'test')).toThrow(
      /page.noscript is gone/
    );
    expect(catalogueCopy('btc-history-stories', '{"a":1}\n', 'test').toString()).toBe('{"a":1}\n');
  });
});
