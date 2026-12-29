/** The data of a Learn story (docs #387). Texts live in the `stories` namespace under the same ids. */
import type { OGPageType } from '@/lib/og';
import type { NotCalculated, PanelTool } from '@/lib/tools/panels';

export type StorySourceLanguage = 'en' | 'pt' | 'es' | 'de';

export interface StorySource {
  /** Named in the text as `[id]`; the number the reader sees is its position in this list. */
  id: string;
  url: string;
  language: StorySourceLanguage;
}

/** Each has its own component in `StoryArticle/figures`. */
export type StoryFigureId =
  | 'three-changes'
  | 'growing-balance'
  | 'changing-value'
  | 'fixed-interest'
  | 'bread-price'
  | 'currency-jobs'
  | 'exchange-example'
  | 'token-path'
  | 'token-example'
  | 'two-promises'
  | 'two-services'
  | 'two-speeds'
  | 'three-cases';

/** The calculator a story's last part names, to open right below it (docs #415). */
export interface StoryTool {
  tool: PanelTool;
  notCalculated?: NotCalculated;
}

export type StoryBlock =
  | {
      kind: 'section';
      id: string;
      /** A figure placed after the paragraph with this position (0 = the first). */
      figure?: { id: StoryFigureId; after: number };
      /** The paragraphs that have a small heading above them, by position (`sections.<id>.heads.<position>`). */
      heads?: readonly number[];
      /** A small note below the section's text (`sections.<id>.note`). */
      note?: true;
      /** The paragraphs are closed until the reader opens `sections.<id>.summary`. The heading stays. */
      folded?: true;
    }
  | { kind: 'figure'; id: StoryFigureId }
  /** One per story. */
  | { kind: 'nextStep'; tool?: undefined }
  | ({ kind: 'nextStep' } & StoryTool)
  | { kind: 'details' };

/** An archive picture. Alt text and caption are `photos.<id>.*` in the catalogue. */
interface StoryPictureBase {
  id: string;
  /**
   * `opening`: beside the opening on a wide screen, after the first section on a narrow one. `lead`: after the title.
   * Otherwise after the paragraph with this position of a section.
   */
  place: 'opening' | 'lead' | { section: string; after: number };
  file: string;
  width: number;
  height: number;
  sha256: string;
  /** The size of the verified original, when the served file was made from it (plan L25): never smaller than the file. */
  sourceWidth?: number;
  sourceHeight?: number;
  /** What the holder says about reuse, and why the picture may be shown. */
  rights: string;
}

/** A photograph, print or scan, with the line Bitcoin History writes under it: credit · licence · Original source. */
export interface StoryArchivePhoto extends StoryPictureBase {
  kind: 'photo';
  /** The holder's page for the picture. */
  source: string;
  /** The holder's own words, never translated. */
  credit: string;
  /** The language of the credit. */
  language: 'en' | 'de' | 'pt';
  /** The licence's name, or a rights statement written in the reader's language (`lib/timelines/licences.ts`). */
  licenceName: string;
  /** The licence's page, where it has one. */
  licence?: string;
  /** Served as the holder's own file (`unoptimized`); `photos.<id>.changes` says what others changed before us. */
  unchanged?: true;
}

/** A picture made with AI for the page: its caption says so in four languages and the line under it says "AI generated". */
export interface StoryIllustration extends StoryPictureBase {
  kind: 'illustration';
}

export type StoryPhotoData = StoryArchivePhoto | StoryIllustration;

export interface Story {
  id: string;
  path: string;
  /** Where the story's texts start in the flattened catalogue. */
  messages: string;
  ogType: OGPageType;
  /** Where and when, under the title (`period`). */
  period?: true;
  photos?: readonly StoryPhotoData[];
  blocks: readonly StoryBlock[];
  /** What `<name>…</name>` in the text opens: a site path or the Practice app. */
  links: Readonly<Record<string, string>>;
  sources: readonly StorySource[];
}
