/**
 * Every read of a resource's own texts, in one place, so the page, the index card, the breadcrumbs and the metadata
 * cannot disagree. Each block is named in full (catalogueReachability reads the keys from these templates).
 *
 * The first workbook keeps its title and subtitle in one approved line ("name: subtitle", docs #427); the others have
 * them as two fields, the subtitle a sentence below the title (docs #460, #480, #458 to #462). A challenge's texts sit under
 * `challenges.<id>`: the template below names the namespace and one segment, which is what catalogueReachability
 * counts, and a test keeps those blocks equal to the registry's challenges, both ways.
 */
import type { Resource } from './registry';

type Messages = Record<string, string | undefined>;

/** One of the resource's own texts: kind, badge, about, coverAlt, and name or title and subtitle. */
export function resourceText(
  resource: Pick<Resource, 'texts' | 'id'>,
  messages: Messages,
  key: string
): string {
  const value =
    resource.texts === 'workbook'
      ? messages[`tools-resources.workbook.${key}`]
      : resource.texts === 'savingSpace'
        ? messages[`tools-resources.savingSpace.${key}`]
        : resource.texts === 'oneAmount'
          ? messages[`tools-resources.oneAmount.${key}`]
          : messages[`tools-resources.challenges.${resource.id}.${key}`];
  return value ?? '';
}

/** Its search and share texts, or undefined where the catalogue has none (the caller falls back to English). */
export function resourceSeo(resource: Pick<Resource, 'seo' | 'id'>, messages: Messages) {
  if (resource.seo === 'seo')
    return {
      title: messages['tools-resources.seo.title'],
      description: messages['tools-resources.seo.description'],
    };
  if (resource.seo === 'savingSpace.seo')
    return {
      title: messages['tools-resources.savingSpace.seo.title'],
      description: messages['tools-resources.savingSpace.seo.description'],
    };
  if (resource.seo === 'oneAmount.seo')
    return {
      title: messages['tools-resources.oneAmount.seo.title'],
      description: messages['tools-resources.oneAmount.seo.description'],
    };
  return {
    title: messages[`tools-resources.challenges.${resource.id}.seo.title`],
    description: messages[`tools-resources.challenges.${resource.id}.seo.description`],
  };
}

export interface ResourceHeading {
  title: string;
  subtitle: string;
  /** What stands between them in the page's heading: ": " when joined on one line, a space when stacked. */
  separator: string;
}

export function resourceHeading(
  resource: Pick<Resource, 'texts' | 'id' | 'headingStyle'>,
  messages: Messages
): ResourceHeading {
  const [title, subtitle] =
    resource.headingStyle === 'joined'
      ? (resourceText(resource, messages, 'name').split(/: (.*)/s) as [string, string])
      : [resourceText(resource, messages, 'title'), resourceText(resource, messages, 'subtitle')];
  return {
    title,
    subtitle: subtitle ?? '',
    separator: resource.headingStyle === 'joined' ? ': ' : ' ',
  };
}
