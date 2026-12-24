/** The data of /learn/gold-history (docs #392). Texts live in the `gold-history` catalogue under the same story ids. */
export type GoldPeriod = 'ancient' | 'early' | 'mining' | 'monetary' | 'markets' | 'today';
export type GoldTopic =
  'culture' | 'money' | 'trade' | 'mining' | 'markets' | 'reserves' | 'industry';
export type GoldTerm = 'troyOunce' | 'officialReserve' | 'benchmark';
/** Learn articles a gold story can lead to. */
export type GoldArticle = 'monetary-reforms';
export type GoldTool = 'currency' | 'inflation';

interface GoldPicture {
  file: string;
  width: number;
  height: number;
  /** Checksum of the served file; the media test re-hashes it. */
  sha256: string;
}
/** Drawn for this page: always labelled as not historical. */
export interface GoldDrawing extends GoldPicture {
  kind: 'drawing';
}
/** A museum object, photograph or document, with the rights read at the institution that holds it. */
export interface GoldOriginal extends GoldPicture {
  kind: 'original';
  source: string;
  license: string;
  credit: string;
}
export type GoldImage = GoldDrawing | GoldOriginal;

export interface GoldEvent {
  id: string;
  period: GoldPeriod;
  topic: GoldTopic;
  record: 'historical' | 'report';
  /** First year of the record; negative before the common era. */
  year: number;
  approximate: boolean;
  /** Glossary terms the story uses, explained once inside it. */
  terms: GoldTerm[];
  /** Named in the language of the source. */
  sources: { name: string; url: string }[];
  image: GoldImage;
  /** Ids of related stories on this page. */
  related: string[];
  /** A Learn article that tells more; `GoldStoryDialog` knows its address and title. */
  article?: GoldArticle;
  tool: GoldTool | null;
}
