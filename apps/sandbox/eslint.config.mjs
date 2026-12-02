import nextConfig from 'eslint-config-next';

/**
 * diBoaS Sandbox — ESLint flat config (mirrors the apps/web approach:
 * eslint-config-next native flat config, no FlatCompat).
 */
/**
 * `LEDGER-DECIDE-1` (plan P12 D10, S1a; ADR-003): the syntax and globals a ledger decision — and
 * every pure helper on its path — may not use. Shared by both blocks below. The lint is the fast
 * signal; the authority is `decide/__tests__/ledgerDecide1Surface.test.ts`, which resolves every
 * global a file touches with the TypeScript checker and allows only a measured list, however it is
 * spelled.
 */
const LEDGER_PURE_SYNTAX = [
  ["NewExpression[callee.name='Date'][arguments.length=0]", 'no clock reads — use ctx.clock().'],
  ["NewExpression[callee.name='Date']:has(SpreadElement)", 'a spread Date reads the clock.'],
  ["CallExpression[callee.name='Date']", 'Date() reads the clock — use ctx.clock().'],
  [
    "MemberExpression[object.name='Date'][property.name='now']",
    'no clock reads — use ctx.clock().',
  ],
  [
    'MemberExpression[computed=true][object.name=/^(Date|Math)$/]',
    'no computed Date or Math members.',
  ],
  ["MemberExpression[object.name='performance'][property.name='now']", 'no clock reads.'],
  [
    "MemberExpression[object.name='Math'][property.name='random']",
    'no randomness — ids come from ctx.newId().',
  ],
  [
    "MemberExpression[object.name='Object'][property.name=/^(assign|defineProperty|defineProperties|setPrototypeOf)$/]",
    'no mutation through Object.',
  ],
  ["CallExpression[callee.name='fetch']", 'no I/O.'],
  ["CallExpression[callee.name='require']", 'no require() — it defeats the import allow-list.'],
  ['ImportExpression', 'no dynamic import — it defeats the import allow-list.'],
  ['TSImportEqualsDeclaration', 'no import = require() — it defeats the import allow-list.'],
  ['ExportAllDeclaration', 'no re-exports — a pure module must not launder another module.'],
  [
    'ExportNamedDeclaration[source]',
    'no re-exports — a pure module must not launder another module.',
  ],
  [
    "Program > VariableDeclaration[kind!='const']",
    'no module-level let/var — no hidden state between calls.',
  ],
  [
    "ExportNamedDeclaration > VariableDeclaration[kind!='const']",
    'no module-level let/var — no hidden state between calls.',
  ],
  // Re-attack 2026-11-24: forms that hide a global or reach Function without naming one.
  ['[declare=true]', 'no ambient declarations — `declare` hides a real global from every check.'],
  ['TSModuleDeclaration', 'no namespaces or `declare global`.'],
  [
    ':matches(ClassDeclaration, ClassExpression)[superClass]',
    'no class extension — `extends Date` reads the clock.',
  ],
  [
    'TSInstantiationExpression',
    'no instantiation expressions — `new (Date<never>)()` reads the clock.',
  ],
  [
    "MemberExpression[property.name='constructor']",
    'no .constructor access — it reaches Function.',
  ],
  [
    "MemberExpression[property.value='constructor']",
    'no .constructor access — it reaches Function.',
  ],
  [
    "MemberExpression[object.name='Decimal'][property.name!=/^(min|max)$/]",
    'only Decimal.min/max — Decimal.set and Decimal.random are not pure.',
  ],
].map(([selector, message]) => ({ selector, message: `LEDGER-DECIDE-1: ${message}` }));
const LEDGER_PURE_GLOBALS = [
  'window',
  'document',
  'navigator',
  'localStorage',
  'sessionStorage',
  'indexedDB',
  'process',
  'performance',
  'crypto',
  'fetch',
  'globalThis',
  'self',
  'top',
  'frames',
  'parent',
  'opener',
  'location',
  'XMLHttpRequest',
  'WebSocket',
  'EventSource',
  'BroadcastChannel',
  'setTimeout',
  'setInterval',
  'setImmediate',
  'queueMicrotask',
  'requestAnimationFrame',
  'structuredClone',
  'Function',
  'eval',
  'Intl',
  'Reflect',
  'require',
  'module',
  'global',
  'Buffer',
].map((name) => ({
  name,
  message: `LEDGER-DECIDE-1: no ${name} — what a decision needs arrives as intent, env or ctx.`,
}));
/** The pure helpers a decision may import (also held by the surface and reach tests). */
const LEDGER_PURE_HELPERS = [
  'src/lib/growthConstants.ts',
  'src/lib/weeklyCycle.ts',
  'src/lib/advancePlanner.ts',
  'src/i18n/config.ts',
];

export default [
  ...nextConfig,
  {
    ignores: ['.next/**', 'node_modules/**'],
  },
  /**
   * Gate `VIEW-1` — the purity of the view-model seam (docs/domains/practice/
   * ARCHITECTURE.md §2 rule 3).
   *
   * WHY: the seam's whole value is that it is testable with no DOM and no
   * network. A selector that reaches for React, a route, a provider or a
   * formatter is no longer a pure function of its arguments, and the honesty
   * assertions that live in `view/` stop being cheap to write — which is how
   * they end up not being written, and how money arithmetic drifts back into
   * components.
   *
   * `useFormatters` is banned on purpose even though it is harmless-looking: a
   * selector that formats has decided how a value is PRESENTED, which is the
   * component's job. Selectors return display-ready values (fixed-2dp strings),
   * never formatted ones.
   *
   * Orchestration fetches; selectors receive data as arguments.
   */
  {
    files: ['src/view/**/*.ts', 'src/view/**/*.tsx'],
    ignores: ['src/view/**/__tests__/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'react', message: 'VIEW-1: selectors are pure — no React in view/.' },
            { name: 'react-dom', message: 'VIEW-1: selectors are pure — no React in view/.' },
            {
              name: 'react-intl',
              message: "VIEW-1: formatting is the component's job, not the selector's.",
            },
            {
              name: '@/hooks/useFormatters',
              message: 'VIEW-1: selectors return display-ready values, never formatted ones.',
            },
          ],
          patterns: [
            {
              group: ['next', 'next/*'],
              message: 'VIEW-1: no framework in view/ — a selector must not know it is in Next.',
            },
            {
              group: ['@/lib/market', '@/lib/market/*'],
              message: 'VIEW-1: no I/O in view/ — orchestration fetches, selectors receive.',
            },
            {
              group: ['@/lib/ledgerClient', '@/lib/ledger/*'],
              message: 'VIEW-1: no ledger writes from a selector — view/ derives, never mutates.',
            },
            {
              /**
               * ⚑ 2026-09-14 — BYPASS 7, found by probing the gate rather than
               * reading it. The alias form was banned; the RELATIVE form was
               * not, so `import … from '../components/ApyChart'` inside a
               * selector linted CLEAN (proven with a control: `react` in the
               * same file errored, this did not). The lib bans already carried
               * their relative twins; this one did not, which is precisely the
               * asymmetry an author never notices in their own config.
               */
              group: ['@/components/*', '../components/*', '**/components/*'],
              message: 'VIEW-1: the dependency direction is components -> view, never back.',
            },
            /**
             * ⚑ ADDED 2026-09-14 — the auditor's bypasses (AUD-D01), each
             * reproduced on our own ESLint instrument before being fixed. The
             * rule was an import-NAME allowlist, so every path below passed.
             * `@/`-aliased forms were banned while the RELATIVE form of the same
             * module was not.
             */
            {
              group: ['../lib/ledgerClient', '../../lib/ledgerClient', '**/lib/ledgerClient'],
              message:
                'VIEW-1: no ledger writes from a selector — and the RELATIVE path is the same module as `@/lib/ledgerClient` (AUD-D01 bypass 3).',
            },
            {
              group: ['../lib/ledger/*', '../../lib/ledger/*', '**/lib/ledger/*'],
              message: 'VIEW-1: no ledger writes from a selector (relative form).',
            },
            {
              group: ['../lib/market', '../lib/market/*', '**/lib/market', '**/lib/market/*'],
              message: 'VIEW-1: no I/O in view/ (relative form).',
            },
            {
              group: ['node:*', 'fs', 'fs/*', 'path', 'http', 'https', 'net', 'child_process'],
              message:
                'VIEW-1: a selector performs no I/O — no node builtins in view/ (AUD-D01 bypass 2).',
            },
          ],
        },
      ],
      /**
       * The contract VIEW-1 NAMES but could not enforce: no I/O, no clock, no
       * mutation, deterministic. `no-restricted-imports` cannot express any of
       * these, which is why six sabotages produced no diagnostic. Verified
       * before writing: `src/view` (non-test) contains ZERO uses of `fetch`,
       * `import()`, `Date`, `Number(` or a relative import, so none of these
       * bans touches working code. `.toNumber()` — Decimal's own method — is
       * deliberately NOT banned.
       */
      'no-restricted-syntax': [
        'error',
        {
          selector: "CallExpression[callee.name='fetch']",
          message:
            'VIEW-1: no I/O in view/ — orchestration fetches, selectors receive (AUD-D01 bypass 1).',
        },
        {
          selector: 'ImportExpression',
          message:
            'VIEW-1: no dynamic import in view/ — it defeats the static import ban (AUD-D01 bypass 4).',
        },
        {
          selector: "MemberExpression[object.name='Date']",
          message:
            'VIEW-1: a selector is deterministic — no clock reads. Pass the date in (AUD-D01 bypass 5).',
        },
        {
          selector: "NewExpression[callee.name='Date']",
          message: 'VIEW-1: a selector is deterministic — no clock reads.',
        },
        {
          selector: "CallExpression[callee.name='Number']",
          message:
            'VIEW-1/VIEW-2: money is parsed with Decimal inside a try/catch, never through Number() — a float parse discards precision the comparison then claims (5.340).',
        },
      ],
      /**
       * Input mutation: a selector that edits its argument is not a function of
       * it (AUD-D01 bypass 6 — `state.amount += 1` produced no diagnostic).
       */
      'no-param-reassign': ['error', { props: true }],
    },
  },

  /**
   * Gate `LEDGER-DECIDE-1` — the ledger's decisions are pure (plan P12 D10, S1a; ADR-003).
   *
   * `src/lib/ledger/decide/**` holds each command's preconditions and composition. A decision
   * reads state, draws ids and reads the clock ONLY through the `ctx` it is given, so the browser
   * today and a server later (S2b) apply the same rules. Imports are an ALLOW-LIST: other
   * decisions, the pure helpers, `decimal.js`, and only the named exports of the three domain
   * packages (their barrels also export a localStorage store and network providers); every other
   * package, any subpath, and any `..` after a named segment (`./../core`, `@/lib/ledger/decide/../core`)
   * is refused. Inline ESLint directives are ignored here. `ledgerDecide1.test.ts` plants every
   * banned form and a clean control; `ledgerDecide1Surface.test.ts` is the spelling-proof backstop.
   */
  {
    files: ['src/lib/ledger/decide/**/*.{ts,tsx,mts,cts,js,mjs,cjs}'],
    ignores: ['src/lib/ledger/decide/**/__tests__/**'],
    linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: 'error' },
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@diboas/banking',
              allowImportNames: ['computeExitFee', 'LedgerEvent', 'LedgerState'],
              message:
                'LEDGER-DECIDE-1: from @diboas/banking a decision imports only the named pure exports.',
            },
            {
              name: '@diboas/investing',
              allowImportNames: ['isValidRuleSplit', 'Proposal'],
              message:
                'LEDGER-DECIDE-1: from @diboas/investing a decision imports only the named pure exports.',
            },
            {
              name: '@diboas/defi',
              allowImportNames: [
                'StrategyId',
                'getStrategy',
                'PROTOCOL_RETURN_MODEL',
                'ProtocolApyHistory',
                'ProtocolPriceHistory',
              ],
              message:
                'LEDGER-DECIDE-1: from @diboas/defi a decision imports only the named pure exports.',
            },
          ],
          patterns: [
            {
              // Every bare package except the allowed ones, by exact name (a subpath is refused).
              regex: '^(?![./@])(?!decimal\\.js$)',
              message:
                'LEDGER-DECIDE-1: a decision imports no package but decimal.js and the three domain packages.',
            },
            {
              regex: '^@(?!/|diboas/(banking|investing|defi)$)',
              message:
                'LEDGER-DECIDE-1: a decision imports no package but decimal.js and the three domain packages.',
            },
            {
              // `..` after a named segment walks back out of an allowed path.
              regex: '(^|/)(?!\\.\\.?(/|$))[^/]+/(.*/)?\\.\\.(/|$)',
              message: 'LEDGER-DECIDE-1: no `..` after a named path segment.',
            },
            {
              regex: '^\\./(.*/)?\\.\\.(/|$)',
              message: 'LEDGER-DECIDE-1: no `./..` spellings.',
            },
            {
              // A regex, not a glob: gitignore negation cannot re-include a file under an excluded parent.
              regex:
                '^@/(?!lib/ledger/decide(/|$)|lib/(growthConstants|weeklyCycle|advancePlanner)$|i18n/config$)',
              message:
                'LEDGER-DECIDE-1: a decision imports only other decisions and the pure helpers (growthConstants, weeklyCycle, advancePlanner, i18n/config).',
            },
            {
              // Exactly one level up is lib/ledger/: the adapters and the core (they write).
              regex: '^\\.\\./(?!\\.\\./)',
              message:
                'LEDGER-DECIDE-1: lib/ledger/* outside decide/ are the adapters and the core (they write); a decision never imports them.',
            },
            {
              regex: '^\\.\\./\\.\\./(?!\\.\\./)(?!(growthConstants|weeklyCycle|advancePlanner)$)',
              message:
                'LEDGER-DECIDE-1: from lib/ a decision imports only the pure helpers (relative form).',
            },
            {
              regex: '^\\.\\./\\.\\./\\.\\./',
              message:
                'LEDGER-DECIDE-1: a decision imports nothing from outside lib/ (relative form).',
            },
          ],
        },
      ],
      'no-restricted-syntax': ['error', ...LEDGER_PURE_SYNTAX],
      'no-restricted-globals': ['error', ...LEDGER_PURE_GLOBALS],
      'no-param-reassign': ['error', { props: true }],
    },
  },

  /**
   * `LEDGER-DECIDE-1`, part 2: the pure helpers a decision may import hold to the same syntax and
   * globals (their package imports are pinned by name in the surface test, which also refuses a
   * re-export). A new helper on a decision's path must be added here, to the reach test's
   * allow-list and to the surface test's helper list.
   */
  {
    files: LEDGER_PURE_HELPERS,
    linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: 'error' },
    rules: {
      'no-restricted-syntax': ['error', ...LEDGER_PURE_SYNTAX],
      'no-restricted-globals': ['error', ...LEDGER_PURE_GLOBALS],
      'no-param-reassign': ['error', { props: true }],
    },
  },

  /**
   * Gate `VIEW-2` — money arithmetic stays out of components (docs/domains/
   * practice/ARCHITECTURE.md §2 rule 2, Consolidated Handoff §9.2).
   *
   * SEQUENCING, ruled and deliberate: this lands `warn`, the six
   * `VALID · PRESERVE` money surfaces migrate behind `view/`, and only then does
   * it flip to `error` — before I-2 may merge. A warn state is NOT enforcement;
   * the interval is bounded to the I-1f migration slice. Turning it to `error`
   * first would break preserved screens, which is why the plan sequenced it.
   *
   * SCOPE, narrowed from the plan's shorthand after reading what components
   * actually import. Banning `@diboas/banking` or `@/lib/ledgerClient` wholesale
   * would break eleven files for no honesty gain, because components rightly
   * import TYPES (`GoalState`, `LedgerState`, `LedgerEvent`), fee CONSTANTS
   * (`FEE_RATES`, `EXIT_FEE_FLOOR`) and ACTIONS (`setRecurring`, `pauseGoal`,
   * `exitPosition`…). What must not happen in a component is COMPUTING money.
   * So the ban is: `decimal.js` outright, and the money helpers by NAME.
   *
   * `splitEntry` is the worked example of why this gate exists: it is called
   * inside a JSX prop at `GoalDetailScreen:730`, deriving the invested amount
   * mid-render — the shape that produced `5.230` (a net amount beside a gross
   * CTA). `allocateByRule` is the same class in `RulesBuilderScreen`.
   *
   * State READS are untouched: `useLedger()` is a read-only hook and components
   * must keep using it. This gate is about arithmetic, not access.
   */
  {
    files: ['src/components/**/*.ts', 'src/components/**/*.tsx'],
    ignores: ['src/components/**/__tests__/**', 'src/components/**/*.stories.tsx'],
    rules: {
      /**
       * ⚑ INVERTED 2026-09-14 (AUD-D02). This was `warn` for ALL components with
       * `error` for nine NAMED files — so a brand-new component got only a
       * warning, which the auditor demonstrated. Severity is now `error` by
       * default and the three I-5 `REPLACE` surfaces are listed as `warn`
       * exceptions BELOW. Default-deny, named exceptions — not the reverse.
       */
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'decimal.js',
              message:
                'VIEW-2: components do not compute money. Derive it in `view/` and receive a display string.',
            },
            {
              /**
               * ⚑ NARROWED 2026-09-14 to `previewExit` ALONE. This listed all
               * four helpers, which was harmless at `warn` and became a build
               * error the moment severity was inverted — promoting a DELIBERATE
               * exception into a failure. `splitEntry`, `previewGoalStop` and
               * `previewPositionStop` are the PASS-IN helpers: components hand
               * them to `selectEntrySplit` / `selectExitPreview` so the domain
               * function keeps one owner while the arithmetic leaves the
               * component. `previewExit` stays banned outright because nothing
               * passes it anywhere. The exception is enforced by the now
               * ALIAS-AWARE `view/__tests__/passInPattern.test.ts`, not by trust.
               */
              name: '@/lib/ledgerClient',
              importNames: ['previewExit'],
              message:
                'VIEW-2: exit previews are money derivations — compose them in `view/`. The three pass-in helpers are permitted and guarded by passInPattern.test.ts.',
            },
            {
              name: '@diboas/investing',
              /**
               * ⚑ `allocateByRule` is deliberately ABSENT from this list. It is
               * one of the four PASS-IN helpers: `RulesBuilderScreen` hands it to
               * `selectRulesPreview` (`allocate: allocateByRule`) and never calls
               * it, so the domain function keeps one owner while the arithmetic
               * leaves the component. Banning it here contradicted the exception
               * the block below documents — my own over-ban, caught when the
               * inverted severity turned it into a build error. The exception is
               * enforced by `view/__tests__/passInPattern.test.ts`, which is now
               * ALIAS-AWARE (AUD-D02): `splitEntry as calc; calc(…)` fails it.
               */
              importNames: [
                'replayEarnings',
                'replayLegged',
                'dailyFactorFromApyPercent',
                'ratesForSpan',
                'priceFactorsForSpan',
                'apyFactorsForSpan',
                'blendDatedSeries',
                'financialFreedomTarget',
                'emergencyFundTarget',
                'suggestedMonthlyContribution',
                'monthsToTarget',
                'monthlyNeeded',
                'rollingAverageRange',
                'weightedSeries',
              ],
              message:
                'VIEW-2: allocation, accrual and goal arithmetic belong in `view/`; the component renders the result.',
            },
            {
              /**
               * ⚑ ADDED 2026-09-14 (AUD-D02 bypass 2). `computeExitFee` imported
               * from `@diboas/banking` produced NO diagnostic. Verified first:
               * components import only FEE_RATES, EXIT_FEE_FLOOR and TYPES from
               * this package today, so naming the three money FUNCTIONS costs
               * nothing and closes the hole.
               */
              name: '@diboas/banking',
              importNames: ['computeAddMoneyFee', 'computeExitFee', 'computeStrategyEntryFee'],
              message:
                'VIEW-2: fee arithmetic belongs behind a selector. Constants (FEE_RATES, EXIT_FEE_FLOOR) and types remain fine.',
            },
          ],
        },
      ],
      /**
       * ⚑ AUD-D02 bypass 1: `Number(principal) + Number(accrued)` in a component
       * produced no diagnostic — native float arithmetic on money, which is the
       * exact class VIEW-2 names. Banned as a SHAPE: a Number() call on either
       * side of an arithmetic operator.
       */
      'no-restricted-syntax': [
        'error',
        {
          selector: "BinaryExpression[operator=/^[-+*/]$/] > CallExpression[callee.name='Number']",
          message:
            'VIEW-2: money is not derived with native float arithmetic in a component. Derive it in `view/` and receive a display string (AUD-D02).',
        },
      ],
    },
  },

  /**
   * Gate `VIEW-2` at `error` — the MIGRATED surfaces (Consolidated Handoff §9.2,
   * Strategy review §8: "then = ERROR").
   *
   * Why a second block rather than flipping the rule above: three surfaces are
   * deliberately NOT migrated. `GoalNewScreen`, `GoalsListScreen` and
   * `StrategyPicker` are classified `REPLACE` for I-5 (`GL-01`, `GL-02`, the
   * Money Job Workspace), so migrating their internals now would be work the
   * plan explicitly sequences later — and flipping them to `error` would either
   * block the build or force three `eslint-disable` comments, which is a gate
   * that lies. They stay at `warn`: honest, visible debt.
   *
   * Everything migrated in I-1f is held at `error` here, so a regression in a
   * finished surface FAILS rather than warns. That is what makes the flip real:
   * a warn state is not enforcement.
   *
   * ⚑ THE PASS-IN EXCEPTION, and why it is the only coherent answer.
   * `splitEntry`, `allocateByRule`, `previewGoalStop` and `previewPositionStop`
   * are imported solely to be HANDED to a selector (`selectEntrySplit`,
   * `selectRulesPreview`, `selectExitPreview`) so the DOMAIN function keeps one
   * owner while the arithmetic leaves the component. None is called in a
   * component body.
   *
   * The alternative — having the selector import them itself — is closed by
   * `VIEW-1`, which bans `@/lib/ledger*` inside `view/**` to keep selectors
   * pure and I/O-free. So the choice is: name these four narrowly here, or
   * weaken one of the two gates. They are named.
   *
   * ⚠️ An exception is only safe while it stays an exception. `view/__tests__/
   * passInPattern.test.ts` asserts that each of these four appears in a
   * component ONLY as a value passed to a `select*(...)` call — never invoked
   * directly. Without that, this list would be the escape hatch that hollows
   * out the rule it sits inside.
   *
   * `previewExit` stays banned outright: nothing passes it anywhere, so there
   * is no pattern to permit.
   */
  {
    /**
     * ⚑ INVERTED 2026-09-14. This used to be the nine MIGRATED surfaces held at
     * `error` while everything else warned. It is now the three surfaces
     * classified `REPLACE` for I-5 (`GL-01`, `GL-02`, the Money Job Workspace),
     * held at `warn` as honest, visible debt — while every other component,
     * including any new one, errors by default above.
     */
    files: [
      'src/components/GoalNewScreen.tsx',
      'src/components/GoalsListScreen.tsx',
      'src/components/StrategyPicker.tsx',
    ],
    rules: {
      /**
       * ⚑ The syntax rule must be `warn` here too. It is `error` by default in
       * the block above, and these three surfaces are I-5 `REPLACE` debt — so
       * leaving it at error broke the build on `GoalNewScreen` the moment it was
       * added, which is the same over-ban as the pass-in names. Honest, visible
       * debt: a warning that names the class, not a failure that blocks work the
       * plan sequences later.
       */
      'no-restricted-syntax': [
        'warn',
        {
          selector: "BinaryExpression[operator=/^[-+*/]$/] > CallExpression[callee.name='Number']",
          message:
            'VIEW-2 (I-5 REPLACE surface): native float arithmetic on money — registered debt, migrates with this surface.',
        },
      ],
      'no-restricted-imports': [
        'warn',
        {
          paths: [
            {
              name: 'decimal.js',
              message:
                'VIEW-2 (I-5 REPLACE surface): this surface computes money today. Registered debt — migrates with the surface.',
            },
            {
              name: '@/lib/ledgerClient',
              importNames: ['previewExit'],
              message:
                'VIEW-2 (error): exit previews are money derivations — compose them in `view/`.',
            },
          ],
        },
      ],
    },
  },
  /**
   * Q0 — the Playwright harness (`e2e/`, `playwright.config.ts`). A Playwright
   * fixture receives a callback named `use`, which `react-hooks/rules-of-hooks`
   * reads as React's `use()` hook — a false positive, so the rule is off for
   * these files and nowhere else.
   */
  {
    files: ['e2e/**/*.ts', 'playwright.config.ts'],
    rules: {
      'react-hooks/rules-of-hooks': 'off',
      /**
       * `5.604`: a text locator breaks whenever accessibility work repeats a
       * visible label for assistive tech (an `srOnly` copy beside an
       * `aria-hidden` original). Three harness tests failed in CI that way.
       * Locate by role, label or test id; their accessible names are the
       * unambiguous target.
       */
      'no-restricted-syntax': [
        'error',
        {
          selector: "CallExpression[callee.property.name='getByText']",
          message:
            'Locate by role, label or test id, not by text: a11y work can repeat visible text for assistive tech (5.604).',
        },
      ],
    },
  },
];
