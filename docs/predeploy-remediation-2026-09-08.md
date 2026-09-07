# Predeploy remediation — 8 September 2026

The R1–R8 findings in `predeploy-review-2026-09-07.md` have been corrected locally. Original findings remain as historical evidence.

## Fixes

- R1: MySQL date boundaries normalized by the homeroom classroom query.
- R2: selected assignees persist in React state and hidden fields while searching; counts update live.
- R3: work filters reuse the Thai date normalizer, including Thai digits.
- R4: daily classroom selection uses the requested date rather than the current month.
- R5/R6: one shared report roster preserves transferred students and excludes draft results.
- R7: screen, CSV, print, PDF and exception lists share report SQL; historical editing retains saved session membership and selected-year scope.
- R8: announcement clear-search removes query/page, preserves month, and empty later pages retain a back link.

## Verification after power interruption

- Local production build, lint and typecheck passed.
- Unit tests: 212 passed, no failures/skips.
- Integration passed on dedicated `_test` at migration 028 using `node --env-file=.env.local database/scripts/integration-smoke.mjs`. A previous invocation without env was skipped and is not counted as a pass.
- Rolled-back regression fixtures cover driver dates, transfers, future enrollment, drafts, inactive-year editing roster, teacher scope and academic-year boundaries.
- `node scripts/qa-predeploy-regressions.mjs` passed selection/search/deselection in work and incoming-document creation forms, plus announcement clear/back navigation. No form submissions.
- Migration manifest (28), release configuration, performance budgets (69 routes), image assets (27), PDF assets (7 templates / 4 fonts), and whitespace checks passed.
- Mobile: 28 passed. Desktop: 111 passed. Authorization: 11 passed. Total: 150 passed. Route checks do not exercise every write action; no eligible trainee fixture was included.
- Mobile evidence: `C:/Users/naris/AppData/Local/Temp/ncss2026-ui-role-qa/2026-09-07T22-58-59-613Z/report.json`.
- Authorization evidence: `C:/Users/naris/AppData/Local/Temp/ncss2026-ui-role-qa/2026-09-07T23-00-18-803Z/report.json`.
- Local health reports database reachable and storage ready.

No production changes, push, merge, tag or deployment performed. User acceptance of real form saves/historical reports and fresh VPS readiness/backup checks remain necessary before release.
