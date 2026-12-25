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
}

export interface Question {
  q: string;
  topic: LibraryTopic | '';
  page: number;
}

/** Small letters without accents: "inflacao" finds "inflação". */
const fold = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
const wordsOf = (text: string) => fold(text).match(/[\p{L}\p{N}]+/gu) ?? [];

/**
 * The entries that hold every word of the question at the start of one of theirs, in library order; those found only
 * through their topic's name come last. Small words ("the", "sobre") are passed over, unless there is nothing else.
 */
export function findEntries(
  entries: readonly LibraryEntry[],
  { q, topic }: Pick<Question, 'q' | 'topic'>,
  topicNames: Record<LibraryTopic, string>,
  smallWords: string
): LibraryEntry[] {
  const small = new Set(wordsOf(smallWords));
  const all = wordsOf(q);
  const important = all.filter((word) => !small.has(word));
  const asked = important.length > 0 ? important : all;
  const holds = (text: string) => {
    const words = wordsOf(text);
    return asked.every((word) => words.some((w) => w.startsWith(word)));
  };
  const own: LibraryEntry[] = [];
  const byTopic: LibraryEntry[] = [];
  for (const entry of entries) {
    if (topic && entry.topic !== topic) continue;
    const text = `${entry.title} ${entry.body} ${entry.label} ${entry.words}`;
    if (holds(text)) own.push(entry);
    else if (holds(`${text} ${topicNames[entry.topic]}`)) byTopic.push(entry);
  }
  return [...own, ...byTopic];
}

/** The topics worth offering: those with two entries or more. */
export const offeredTopics = (entries: readonly LibraryEntry[]): LibraryTopic[] =>
  LIBRARY_TOPICS.filter((topic) => entries.filter((e) => e.topic === topic).length > 1);

/** The question in an address. Whatever is not known there is passed over. */
export function readQuestion(params: Pick<URLSearchParams, 'get'>): Question {
  const topic = LIBRARY_TOPICS.find((id) => id === params.get('topic')) ?? '';
  const page = params.get('page') ?? '';
  return {
    q: (params.get('q') ?? '').slice(0, LONGEST_QUESTION),
    topic,
    page: /^[1-9]\d{0,3}$/.test(page) ? Number(page) : 1,
  };
}

/** The part of the address a question makes, with its `?`; empty when nothing is asked. */
export function writeQuestion({ q, topic, page }: Question): string {
  const params = new URLSearchParams();
  if (q.trim()) params.set('q', q.trim());
  if (topic) params.set('topic', topic);
  if (page > 1) params.set('page', String(page));
  const text = params.toString();
  return text ? `?${text}` : '';
}
