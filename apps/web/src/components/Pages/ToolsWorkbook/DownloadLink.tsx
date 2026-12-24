'use client';

import { LucideIcon, Download } from '@/components/UI/LucideIcon';
import { analyticsService } from '@/lib/analytics';
import { RESOURCE_EVENTS } from '@/lib/tools-resources/events';
import type { ResourceVariant } from '@/lib/tools-resources/registry';

interface DownloadLinkProps {
  href: string;
  label: string;
  resource: string;
  /** The file's language. Not `language`: the analytics service writes the browser's own under that name. */
  resourceLanguage: string;
  variant: ResourceVariant;
  describedBy: string;
  className: string;
}

/**
 * A plain link to the file, not a script. `download` saves it under its own name. The server does not force
 * a download, so a browser inside another app, which often cannot save files, can still show it.
 */
export function DownloadLink({
  href,
  label,
  resource,
  resourceLanguage,
  variant,
  describedBy,
  className,
}: DownloadLinkProps) {
  return (
    <a
      href={href}
      download
      className={className}
      aria-describedby={describedBy}
      onClick={() =>
        analyticsService.track({
          name: RESOURCE_EVENTS.DOWNLOAD_CLICKED,
          parameters: { resource, resource_language: resourceLanguage, variant },
        })
      }
    >
      <LucideIcon icon={Download} size="sm" />
      {label}
    </a>
  );
}
