# v2.6.2 — UX and correctness fixes

- Correct homeroom date validation and historical rosters, including transferred students.
- Align attendance outputs and exclude draft results.
- Preserve assignee selections while searching work and incoming-document forms.
- Improve Thai date filters, announcement navigation, calendar and mobile usability.
- Harden work-detail access, profile-image handling and PWA updates.

Release preparation approved 8 September 2026. Local build, lint, typecheck, 212 unit tests, dedicated test integration (028), 150 route/access checks and targeted UI regressions passed. Migration manifest, performance budgets and assets passed. See predeploy-remediation-2026-09-08.md for limitations. No new migration relative to v2.6.1; latest remains 028.

VPS execution is not yet verified. Confirm current v2.6.1 and health/storage. Under maintenance, stop the app (not MySQL) and run scripts/backup-vps-release-data.sh for a coordinated database/uploads snapshot. Require COMPLETE and verified checksums; retain its exact path.

Deploy immutable v2.6.2 using ncss-deploy. Confirm no pending migrations with npm run db:migrate as ncss. Verify local health, release symlink, MySQL, upload write paths and timers before disabling maintenance. Verify public health and user workflows afterwards. No Google Drive transfer or automatic destructive restore is authorized by this runbook.
