# @diboas/test-support

Test-only helpers for the repository's source-scanning guards. Never imported by runtime code; a
devDependency of `apps/web`, `apps/sandbox`, `packages/banking` and `packages/defi`.

- `stripComments(text, fileName?)` — removes comments by the TypeScript parser, never by regex: a
  `//` inside a string or a URL is code. Pass the file name for `.tsx` sources.
- `parseSource(text, fileName)` — a parsed source file with parent pointers.
- `runtimeImports(text, fileName)` — what a file loads when it runs, in every spelling; types and comments left out.
- `jsxTexts(text, fileName)` — each JSX element's whole rendered text plus every string attribute,
  read by the parser: own-line text, inline tags, `{' '}` and literal expressions joined, entities
  decoded, an unknown value read as `{x}`. One entry per READING: each way a `? :`, `&&`, `||`,
  `??`, `+`, array or `.join` can come out. The GENIUS wall's JSX read (C2-S G7, `5.921`; `5.1060`).
- `sourceLiterals(text, fileName)` — every string literal, template, `+` chain and spelled-out
  `.join`, with the same readings; a stray backtick in a comment cannot shift it.
- `decodeEntities(text)` — HTML/JSX character references (all 253 JSX names), decoded once.

What these readers do NOT read is listed in `src/sourceText.ts`. They are tested directly in
`apps/sandbox/src/test/__tests__/sourceText.test.ts` (`5.1056`): what an element shows, against the
TypeScript compiler's own output; the rest, against expectations written by hand.

Every source-scanning test strips comments through this package (register `5.623`); a test that
defines its own `//` comment regex fails `apps/sandbox/src/test/__tests__/stripComments.test.ts`.
