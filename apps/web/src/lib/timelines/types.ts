/**
 * The data of a story timeline (/learn/gold-history, /learn/payment-history, /learn/financial-crises). Its texts live in the catalogue named by
 * `namespace`, under the same story ids; the content test of each timeline holds the two together.
 */
export type TimelineNamespace = 'gold-history' | 'payment-history' | 'financial-crises';
/** Learn articles a story can lead to. */
export type TimelineArticle = 'monetary-reforms' | 'bitcoin-history';
export type TimelineTool = 'currency' | 'inflation';

interface TimelinePictureFile {
  file: string;
  width: number;
  height: number;
  /** Checksum of the served file; the media test re-hashes it. */
  sha256: string;
}
/** Drawn for the page: always labelled as not historical. */
export interface TimelineDrawing extends TimelinePictureFile {
  kind: 'drawing';
}
/** A museum object, photograph or document, served as the holder gave it, with the rights read at the holder. */
export interface TimelineOriginal extends TimelinePictureFile {
  kind: 'original';
  source: string;
  license: string;
  /** Where the licence has its own page. */
  licenseUrl?: string;
  credit: string;
}
/** Size of the file a derived picture was made from: never drawn larger than this (plan L25). */
interface TimelineDerived {
  sourceWidth: number;
  sourceHeight: number;
}
/**
 * A photograph or scan, made smaller and converted to WebP for the web (plan L25, docs #464). Shown as Bitcoin History
 * shows its pictures: author · licence (a link where it has a page) · original source.
 */
export interface TimelinePhoto extends TimelinePictureFile, TimelineDerived {
  kind: 'photo';
  source: string;
  license: string;
  licenseUrl?: string;
  /** The author or holder, as the holder asks to be named (with the work's title where the licence wants it). */
  credit: string;
}
/** An illustration generated with AI for the page, said so under it ("AI generated") and in its caption. */
export interface TimelineIllustration extends TimelinePictureFile, TimelineDerived {
  kind: 'illustration';
}

export type TimelineImage =
  TimelineDrawing | TimelineOriginal | TimelinePhoto | TimelineIllustration;

export interface TimelineEvent {
  id: string;
  /** Period, topic and terms are keys of the same groups in the timeline's catalogue. */
  period: string;
  topic: string;
  /** Glossary terms the story uses, explained once inside it. */
  terms: string[];
  record: 'historical' | 'report';
  /** First year of the record; negative before the common era. */
  year: number;
  approximate: boolean;
  /** Named in the language of the source. */
  sources: { name: string; url: string }[];
  image: TimelineImage;
  /** Ids of related stories on the same page. */
  related: string[];
  /** A Learn article that tells more; `TimelineStoryDialog` knows its address and title. */
  article?: TimelineArticle;
  /** A Money Tool that belongs to it; it opens inside the story (`TIMELINE_PANELS`). */
  tool?: TimelineTool;
}

export interface TimelineDefinition {
  /** The catalogue of its texts, and its palette in `StoryTimeline.module.css`. */
  namespace: TimelineNamespace;
  /** In the order of the page. */
  events: readonly TimelineEvent[];
  eventIds: readonly string[];
  periods: readonly string[];
  topics: readonly string[];
  /** The day somebody last checked the collection against its sources. */
  reviewedAt: string;
}
