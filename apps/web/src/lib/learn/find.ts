/** The Learn area's search (docs #412), as pure functions: the server renders the first answer, the browser the next. */
import type { LibraryKind } from './library';

/** Neutral ids: they stand in the address in every language. In display order. */
export const LIBRARY_TOPICS = [
  'planning',
  'saving',
  'debt',
  'buying',
  'payments',
  'digital',
] as const;
export type LibraryTopic = (typeof LIBRARY_TOPICS)[number];

export const RESULTS_PER_PAGE = 12;
const LONGEST_QUESTION = 80;

export interface LibraryEntry {
  kind: LibraryKind;
  id: string;
  href: string;
  topic: LibraryTopic;
  title: string;
  body: string;
  /** What stands above the title: which talk, how long, or that the numbers are invented. */
  label: string;
  /** Words a reader may search for that the card does not say, with the kind in singular and plural. Never shown. */
  words: string;
  /** Set on a story that is a timeline to explore. */
  timeline?: true;
}

export interface Question {
  q: string;
  topic: LibraryTopic | '';
  page: number;
}

/** Small letters without accents: "inflacao" finds "inflação". */
const fold = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
const wordsOf = (text: string) => fold(text).match(/[\p{L}\p{N}]+/gu) ?? [];

const begins = (own: string, asked: string) => own.startsWith(asked);
/** Another form of the same word: up to three letters may follow ("debts", "budgeting"). */
const nearly = (own: string, asked: string) =>
  begins(own, asked) ||
  (own.length >= 4 && asked.length - own.length <= 3 && asked.startsWith(own));

/**
 * The entries that hold every word of the question at the start of one of theirs, in library order; those found only
 * through their topic's name come last. Only when there are none, other forms of the words count too: "metal" must not
 * bring every "meta". Small words ("the", "sobre", "how") are passed over, unless there is nothing else.
 */
export function findEntries(
  entries: readonly LibraryEntry[],
  { q, topic }: Pick<Question, 'q' | 'topic'>,
  topicNames: Record<LibraryTopic, string>,
  smallWords: string
): LibraryEntry[] {
  const small = new Set(wordsOf(smallWords));
  const all = wordsOf(q);
  // Only signs, such as "?" or "€".
  if (q.trim() && all.length === 0) return [];
  const important = all.filter((word) => !small.has(word));
  const asked = important.length > 0 ? important : all;
  const inTopic = entries.filter((entry) => !topic || entry.topic === topic);
  for (const meets of [begins, nearly]) {
    const holds = (words: string[]) => asked.every((word) => words.some((own) => meets(own, word)));
    const own: LibraryEntry[] = [];
    const byTopic: LibraryEntry[] = [];
    for (const entry of inTopic) {
      const words = wordsOf(`${entry.title} ${entry.body} ${entry.label} ${entry.words}`);
      if (holds(words)) own.push(entry);
      else if (holds([...words, ...wordsOf(topicNames[entry.topic])])) byTopic.push(entry);
    }
    if (own.length + byTopic.length > 0) return [...own, ...byTopic];
  }
  return [];
}

/** The topics worth offering: those with two entries or more. */
export const offeredTopics = (entries: readonly LibraryEntry[]): LibraryTopic[] =>
  LIBRARY_TOPICS.filter((topic) => entries.filter((e) => e.topic === topic).length > 1);

/** The question in an address or a history entry. Whatever is not known there is passed over. */
export function readQuestion(params: Pick<URLSearchParams, 'get'>): Question {
  // "Clear filters" without scripts sends the form again, with the word in it.
  if (params.get('clear')) return { q: '', topic: '', page: 1 };
  const topic = LIBRARY_TOPICS.find((id) => id === params.get('topic')) ?? '';
  const page = params.get('page') ?? '';
  return {
    q: (params.get('q') ?? '').slice(0, LONGEST_QUESTION),
    topic,
    page: /^[1-9]\d{0,3}$/.test(page) ? Number(page) : 1,
  };
}

/** The question as `readQuestion` reads it; empty when nothing is asked. */
export function writeQuestion({ q, topic, page }: Question): string {
  const params = new URLSearchParams();
  if (q.trim()) params.set('q', q.trim());
  if (topic) params.set('topic', topic);
  if (page > 1) params.set('page', String(page));
  return params.toString();
}
