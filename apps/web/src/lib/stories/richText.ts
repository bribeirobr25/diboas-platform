/**
 * The small markup of a story's text: `*emphasis*`, `<name>link</name>` and `[source,source]`. It gives parts, never
 * HTML, so a text cannot inject markup. An unknown mark stays visible and storyContent.test.ts refuses it.
 */
export type TextPart =
  | { kind: 'text'; text: string }
  | { kind: 'emphasis'; text: string }
  | { kind: 'link'; name: string; text: string }
  | { kind: 'sources'; ids: string[] };

const MARK = /\*([^*]+)\*|<([a-z][a-z0-9]*)>([^<]+)<\/\2>|\[([a-z0-9-]+(?:,[a-z0-9-]+)*)\]/g;

export function parseStoryText(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let from = 0;
  for (const match of text.matchAll(MARK)) {
    if (match.index > from) parts.push({ kind: 'text', text: text.slice(from, match.index) });
    const [all, emphasis, name, linkText, ids] = match;
    if (emphasis) parts.push({ kind: 'emphasis', text: emphasis });
    else if (name) parts.push({ kind: 'link', name, text: linkText });
    else parts.push({ kind: 'sources', ids: ids.split(',') });
    from = match.index + all.length;
  }
  if (from < text.length) parts.push({ kind: 'text', text: text.slice(from) });
  return parts;
}
