/** The data of a Learn story (docs #387). Texts live in the `stories` namespace under the same ids. */
export type StorySourceLanguage = 'en' | 'pt' | 'es';

export interface StorySource {
  /** Named in the text as `[id]`; the number the reader sees is its position in this list. */
  id: string;
  url: string;
  language: StorySourceLanguage;
}

/** Each has its own component in `StoryArticle/figures`. */
export type StoryFigureId = 'three-changes';

export type StoryBlock =
  | { kind: 'section'; id: string }
  | { kind: 'figure'; id: StoryFigureId }
  | { kind: 'nextStep' }
  | { kind: 'details' };

export interface Story {
  id: string;
  path: string;
  /** Where the story's texts start in the flattened catalogue. */
  messages: string;
  ogType: string;
  blocks: readonly StoryBlock[];
  /** What `<name>…</name>` in the text opens: a site path or the Practice app. */
  links: Readonly<Record<string, string>>;
  sources: readonly StorySource[];
}
