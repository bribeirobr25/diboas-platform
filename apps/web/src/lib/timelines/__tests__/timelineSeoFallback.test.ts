/** A timeline whose catalogue cannot be read still has a title and a description: the English ones. */
import { describe, expect, it, vi } from 'vitest';
import { PAGE_SEO_CONFIG } from '@/lib/seo/constants';
import { generateTimelineMetadata } from '../metadata';

vi.mock('@diboas/i18n/server', async (original) => ({
  ...(await original<typeof import('@diboas/i18n/server')>()),
  loadMessages: async () => ({}),
}));

describe('search texts of a timeline without its catalogue', () => {
  it.each(['gold-history', 'payment-history', 'financial-crises'] as const)(
    'should fall back to English on %s',
    async (namespace) => {
      const meta = await generateTimelineMetadata(namespace, 'de');
      const { title, description } = PAGE_SEO_CONFIG[`learn/${namespace}`];
      expect([meta.title, meta.description]).toEqual([title, description]);
    }
  );
});
