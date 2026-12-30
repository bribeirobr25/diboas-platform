/**
 * Every read of a resource's own texts, in one place, so the page, the index card, the breadcrumbs and the metadata
 * cannot disagree. Each block is named in full (catalogueReachability reads the keys from these templates).
 *
 * The first workbook keeps its title and subtitle in one approved line ("name: subtitle", docs #427); the second has
 * them as two fields (docs #460), because its title ends in a question mark.
 */
import type { Resource } from './registry';

type Messages = Record<string, string | undefined>;

/** One of the resource's own texts: kind, badge, about, coverAlt, and name or title and subtitle. */
export function resourceText(
  resource: Pick<Resource, 'texts'>,
  messages: Messages,
  key: string
): string {
  const value =
    resource.texts === 'workbook'
      ? messages[`tools-resources.workbook.${key}`]
      : messages[`tools-resources.savingSpace.${key}`];
  return value ?? '';
}

/** Its search and share texts, or undefined where the catalogue has none (the caller falls back to English). */
export function resourceSeo(resource: Pick<Resource, 'seo'>, messages: Messages) {
  return resource.seo === 'seo'
    ? {
        title: messages['tools-resources.seo.title'],
        description: messages['tools-resources.seo.description'],
      }
    : {
        title: messages['tools-resources.savingSpace.seo.title'],
        description: messages['tools-resources.savingSpace.seo.description'],
      };
}

export interface ResourceHeading {
  title: string;
  subtitle: string;
  /** What stands between them in the page's heading: ": " after a plain title, a space after a question. */
  separator: string;
}

export function resourceHeading(
  resource: Pick<Resource, 'texts'>,
  messages: Messages
): ResourceHeading {
  const [title, subtitle] =
    resource.texts === 'workbook'
      ? (resourceText(resource, messages, 'name').split(/: (.*)/s) as [string, string])
      : [resourceText(resource, messages, 'title'), resourceText(resource, messages, 'subtitle')];
  return { title, subtitle: subtitle ?? '', separator: /[?!.]$/.test(title) ? ' ' : ': ' };
}
