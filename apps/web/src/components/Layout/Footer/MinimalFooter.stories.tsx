/**
 * MinimalFooter Storybook Stories
 *
 * The footer as the site renders it: the B2C links and the two legal paragraphs (DR-2026-12-16),
 * read from the same config the pages pass.
 */

import type { Meta, StoryObj } from '@storybook/nextjs';
import { MinimalFooter } from './MinimalFooter';
import { B2C_FOOTER_DISCLOSURES, B2C_FOOTER_NAV } from '@/config/landing-b2c';

const meta: Meta<typeof MinimalFooter> = {
  title: 'Layout/MinimalFooter',
  component: MinimalFooter,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component: `
# MinimalFooter

Landing page footer with tagline, product nav links, the two legal paragraphs
(the same in every locale), legal links, language switcher, and social icons.
        `,
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof MinimalFooter>;

/**
 * Default — B2C footer with all options
 */
export const Default: Story = {
  args: {
    taglineKey: 'landing-b2c.footer.tagline',
    navLinks: B2C_FOOTER_NAV,
    disclosureKeys: B2C_FOOTER_DISCLOSURES,
  },
};

/**
 * Minimal — tagline only
 */
export const MinimalVariant: Story = {
  args: {
    taglineKey: 'landing-b2c.footer.tagline',
  },
};

/**
 * With nav links, no disclosures
 */
export const WithNavLinks: Story = {
  args: {
    taglineKey: 'landing-b2c.footer.tagline',
    navLinks: B2C_FOOTER_NAV,
  },
};

/**
 * Business page: its own sentence, the same links and paragraphs
 */
export const B2BVariant: Story = {
  args: {
    taglineKey: 'landing-b2b.footer.tagline',
    navLinks: B2C_FOOTER_NAV,
    disclosureKeys: B2C_FOOTER_DISCLOSURES,
  },
};

/**
 * Mobile Optimized
 */
export const MobileOptimized: Story = {
  args: {
    taglineKey: 'landing-b2c.footer.tagline',
    navLinks: B2C_FOOTER_NAV,
    disclosureKeys: B2C_FOOTER_DISCLOSURES,
  },
  parameters: {
    viewport: { defaultViewport: 'mobile1' },
  },
};
