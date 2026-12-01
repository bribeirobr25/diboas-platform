# @diboas/test-support

Test-only helpers for the repository's source-scanning guards. Never imported by runtime code; a
devDependency of `apps/web`, `apps/sandbox`, `packages/banking` and `packages/defi`.

- `stripComments(text, fileName?)` — removes comments by the TypeScript parser, never by regex: a
  `//` inside a string or a URL is code. Pass the file name for `.tsx` sources.
- `parseSource(text, fileName)` — a parsed source file with parent pointers.
- `jsxTexts(text, fileName)` — each JSX element's whole rendered text (own-line text, inline tags,
  `{' '}` and literal expressions joined; entities decoded; any other expression read as `{x}`)
  plus every string attribute, read by the parser. The GENIUS wall's JSX read (C2-S G7, `5.921`).
- `sourceLiterals(text, fileName)` — every string literal and template, read by the parser (`${…}`
  as `{x}`, entities decoded); a stray backtick in a comment cannot shift it.
- `decodeEntities(text)` — HTML/JSX character references decoded.

Every source-scanning test strips comments through this package (register `5.623`); a test that
defines its own `//` comment regex fails `apps/sandbox/src/test/__tests__/stripComments.test.ts`.
