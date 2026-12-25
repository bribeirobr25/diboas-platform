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
export interface StoryPhotoData {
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
  /** The holder's page for the picture. */
  source: string;
  credit: string;
  /** The language of the credit. */
  language: 'en' | 'de';
  /**
   * Address of a Creative Commons licence. Such a picture is served as its original file, and `photos.<id>.changes` says
   * what others changed.
   */
  licence?: string;
  /** What the holder says about reuse, and why the picture may be shown. */
  rights: string;
}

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
