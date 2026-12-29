import { describe, expect, it } from 'vitest';
import { parseStoryText } from '../richText';

describe('story text', () => {
  it('should split emphasis, named links and sources from the text around them', () => {
    expect(parseStoryText('A *b* <gold1971>c d</gold1971>, e. [real-plan,zig-imf] F.')).toEqual([
      { kind: 'text', text: 'A ' },
      { kind: 'emphasis', text: 'b' },
      { kind: 'text', text: ' ' },
      { kind: 'link', name: 'gold1971', text: 'c d' },
      { kind: 'text', text: ', e. ' },
      { kind: 'sources', ids: ['real-plan', 'zig-imf'] },
      { kind: 'text', text: ' F.' },
    ]);
  });

  it('should read marks that touch each other or the ends of the text', () => {
    expect(parseStoryText('*a*[b]')).toEqual([
      { kind: 'emphasis', text: 'a' },
      { kind: 'sources', ids: ['b'] },
    ]);
  });

  it('should leave plain text whole and an unknown or broken mark visible', () => {
    for (const text of [
      'Plain, R$ 1 (2001–02).',
      '<a href="x">y</a>',
      '<zig>open',
      '[Not a source]',
    ])
      expect(parseStoryText(text)).toEqual([{ kind: 'text', text }]);
  });
});
