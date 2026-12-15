/**
 * The shapes of the btc-history data that `scripts/btc-history/sync.mjs` writes into `data/` (plan P18, D-A3).
 * diBoaS depends on these shapes, not on btc-history's code (P3, the sync seam).
 */
export type RecordKind = 'history' | 'milestone' | 'proposal';

export interface TimelineEvent {
  id: string;
  kind: RecordKind;
  /** A year as written in the data: "2009", "≈2028" or "Undated". */
  year: string;
  /** The image record shown for this story (a key of `images.json`). */
  art: number;
  /** The colour room the story is shown in. */
  theme: string;
  developing: boolean;
  /** Whether the catalogue carries an `assumption` line for this story. */
  hasAssumption: boolean;
  /** Stable topic key; its label is `btc-history-ui.topics.<topicKey>`. */
  topicKey: string;
  /** Section keys in order; heading `btc-history-ui.headings.<key>`, body `…stories.events.<id>.sections.<key>`. */
  sectionKeys: string[];
  sources: string[];
}

export interface TimelineSource {
  id: string;
  name: string;
  url: string;
}

export interface ReadingPath {
  id: string;
  members: string[];
}

export interface TimelineData {
  metadata: { cutoff: string; reviewedAt: string };
  events: TimelineEvent[];
  sources: TimelineSource[];
  paths: ReadingPath[];
}

interface ImageBase {
  id: string;
  /** The base path; files are `<src without extension>-<width>.webp`. */
  src: string;
}
export interface CompleteImage extends ImageBase {
  registry: 'complete';
  type: string;
  labelKey: string;
  fit?: 'cover' | 'contain';
  position?: string;
  width?: number;
  height?: number;
  page?: string;
  licenseUrl?: string;
}
export interface DocumentaryImage extends ImageBase {
  registry: 'documentary';
  kind: string;
  labelKey: string;
  page: string;
  licenseUrl?: string;
}
export interface PilotImage extends ImageBase {
  registry: 'pilot';
  scene: boolean;
}
export type ImageRecord = CompleteImage | DocumentaryImage | PilotImage;

export interface ImageVariant {
  width: number;
  height: number;
  widths: number[];
}

export interface ImagesData {
  images: Record<string, ImageRecord>;
  variants: Record<string, ImageVariant>;
}

export type ImageContext = 'carousel' | 'dialog' | 'archive';
export type Overlay = 'story' | 'archive';
