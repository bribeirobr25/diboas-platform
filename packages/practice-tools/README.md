# @diboas/practice-tools

The website's own calculators (`apps/web`), packed into one file, `dist/tools.js`, that the
Practice page loads when somebody opens a calculator. Nothing is copied: same component, same
formulas, same rates, same texts.

- **It is a package so that a website change reaches Practice.** The hosting skips an app's build
  when neither the app nor a workspace package it uses has changed. This package names `web`, so a
  corrected rate or text on the website also rebuilds Practice.
- `src/entry.tsx` lists the calculators and draws one into a shadow root:
  `diboasTools.open(host, id, locale, onLater, country)` resolves with a function that removes it, and rejects if it
  cannot be drawn. `country` is the one to begin with, where a calculator has a choice. A tab opened before a release may load a newer file, so **keep that call
  compatible**.
- `src/standIns.tsx` replaces the website's providers, statistics, logging and events. The build
  **stops** if code of those kinds ends up in the file.
- `turbo.json` builds the three packages it needs, not the whole website.

- `OWN_TEXTS` in `build.mjs` holds the few sentences that Practice says differently, in four
  languages. A key that no longer exists on the website stops the build.

**To add a calculator:** give it `presentation="contextual"` on the website, add it to `TOOLS` in
`src/entry.tsx` and its texts to `TEXTS` in `build.mjs`, and its id and states to
`apps/sandbox/src/__tests__/practiceTools.test.ts`, which draws it in four languages.
