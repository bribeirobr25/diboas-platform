# Practice V24 — visual-shell refresh

**Status:** visual plan approved for implementation; draft and not released. V23.1 is the behavioral baseline. This increment is a visual and accessibility refresh only, separate from later functional proposals.

## Approved visual direction

Mobile-first, desktop-friendly. Preserve the existing bottom navigation on mobile and desktop. No sidebar in either layout; use the available width for readable, responsive content rather than adding navigation or features.

## Invariants

- Preserve all current routes, user journeys, entry variants, data and persistence contracts, calculation results, catalogue constraints, credit and outside-wealth separation, goal/challenge/plan lifecycle, translations, and existing error/recovery behavior. No feature additions or product-rule changes.
- Prefer shared CSS and design tokens, with minimal semantic HTML changes only where required for responsive layouts or accessibility. Do not fork styles per screen or introduce new dependencies without a demonstrated need. Preserve existing controls, focus, keyboard and screen-reader behavior; no cosmetic replacement may conceal an action, warning or state.
- Scope every Practice screen and responsive state, using the existing source and runtime as the authority. Candidate visual examples are direction, not a feature specification. Keep the existing app and release deployable while the draft is evaluated.

## Mandatory plan gate

Complete a detailed implementation plan, run synthetic plan-risk simulations with representative states and negative controls, correct findings, and obtain independent plan review. The amended plan and evidence were independently reviewed and approved on 1 January 2027 for implementation of the visual scope only. Candidate validation and release review remain mandatory. Synthetic tests operate only in an isolated non-production context.

## Implementation and verification sequence (after plan approval)

1. Pin and run the actual current baseline; enumerate the screens, routes, state transitions and controls before modifying styles. Record current visual snapshots and exact behavior fixtures.
2. Define a coherent, responsive visual system and implement progressively; establish a consistent desktop/mobile hierarchy without changing the route, action, state or data contracts. Review empty/populated/loading/error and long translated/numeric cases.
3. Run baseline/candidate parity across existing journeys, real browser desktop/mobile, all four locales and supported markets/currencies, including negative inputs, interrupted/resumed flows, reflow, focus, contrast and reduced motion. Verify no changed calculations or persistence payloads. Validate against the existing architecture and quality gates; if hosted CI is unavailable, execute the corresponding checks locally against the exact head and record the actual results. Do not bypass protections.
4. Independent plan and implementation review, screenshot comparison and regression evidence before marking ready. Keep this pull request in draft until the candidate is verified and ready for review. Deployment is separate from the candidate delivery; do not activate unverified code.
