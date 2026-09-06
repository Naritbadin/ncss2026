# Operations feedback — verification and release gates

Updated: 2026-09-07 (Asia/Bangkok). App verification is local; isolated database tests run through the SSH tunnel on VPS. Release preparation is authorized. Production remains v2.5.0 pending operator deployment. Historical operator notes below are chronological evidence; the current gates at the end supersede their earlier pending states.

## Implemented review findings

- **R1:** total attachment quota includes existing + new files under a document-row lock: 10 files, 10 MiB each, 50 MiB total.
- **R2:** work edit preserves its source document even outside the latest 300 choices.
- **R3:** bounded DOCX ZIP/required XML and DOC CFB/FIB validation rejects fake headers and encrypted Word. Supported: PDF/DOC/DOCX/JPG/PNG/WebP. Structural validation is not antivirus scanning.
- **R4:** document/work directories have 25-row pagination, total counts and stable sorting.
- **R5:** failed file deletion creates a durable cleanup job in the metadata-deletion transaction. Admin can inspect/retry; daily maintenance retries too. No false claim that the file is gone.
- **S1:** explicit admin-managed membership at `/work/groups`; shared read scope across list/detail/private downloads/popup. No department-name inference.
- **S2:** urgency has schema, validation, form and display support.
- **S3:** archive includes every status under the reader's scope.
- **S4:** visible scheduled work appears in authorized staff's daily popup, with per-work/day dismissal; hidden work and private work for students are excluded.
- **Save feedback:** work edits/create/delete return confirmation then load fresh server data, with a short-lived confirmation toast carried across the page load. This avoids the form/router transition hang and stale partial refresh reproduced in the local production build. Failed submissions stay on the form.

Migration **027** adds urgency, group membership, cleanup queue and work popup dismissals. Applied to dev, dedicated clean test and isolated populated restore databases. Production remains at 021 according to operator evidence.

Migration **028** adds the student attendance status “กิจกรรม”. It counts as attendance while remaining visible as its own status in selection, summaries, exports and reports. Dependency security updates are constrained to compatible releases: Next.js 15.5.25, mysql2 3.24.3, eslint-config-next 15.5.25 and patched PostCSS transitive dependencies. Production remains at 021 pending deployment of v2.6.1.

## Test evidence

- **2026-09-07 final `npm run verify:release` passed (exit 0):** lint, typecheck, 210 unit tests, 27-migration manifest, dedicated test integration at 027, release configuration, production build, performance budget for 69 routes, image assets and PDF assets. This supersedes the earlier note that the full command had not been rerun.
- **2026-09-07 v2.6.1 final `npm run verify:release` passed (exit 0):** lint, typecheck, 211 unit tests, 28-migration manifest, dedicated test integration at 028, release configuration, Next.js 15.5.25 production build, performance budget for 69 routes, image assets and PDF assets. `npm audit` reports zero known vulnerabilities across production and development dependencies.
- **2026-09-07 migration 028 populated rehearsal passed:** upgraded isolated `ncss2026_restore_20260906_test` from 027 to 028, then integration smoke passed at 028. Student and user counts remain 362 and 28; production was not modified.

- Full unit suite: **210/210 passed**, zero skipped. Safe feedback tests rerun after the final feedback change: 3/3 passed.
- Lint, TypeScript, production build and migration manifest passed: **27 migrations**, 20 required schema tables. Static checks are not clean-database integration.
- Performance passed for **69 routes**. Image/PDF assets and static release configuration passed in this round, not evidence of actual VPS settings.
- Public browser E2E: **4/4 passed** (login accessibility/responsiveness, anonymous redirects, PWA/security headers, health contract).
- Trainee: **50 browser checks passed** across mobile/tablet/desktop and denied routes; expired placement redirects to inactive and denies private downloads. Synthetic fixture removed. Report: `C:/Users/naris/AppData/Local/Temp/ncss2026-ui-role-qa/2026-09-03T14-40-19-773Z/report.json`.
- Prior four-role matrix: 206 checks passed for admin/executive/teacher/student; retained evidence, not newly rerun after every edit.
- Operations hardening browser regression **passed end to end**: old saved link, 301 documents/251 archived works, validation and saved confirmation, concurrent quota, fake Word rejection, urgency, denied/allowed group downloads, daily work popup dismissal, forced filesystem-delete failure and successful durable retry. Run: `node scripts/qa-operations-hardening.mjs`, 2026-09-03; synthetic records/files removed in finally.
- Document workflow rerun **passed**: create, private file upload/download, assigned teacher access, inherited work assignee, permanent deletion and physical file removal.
- Work lifecycle rerun **passed**: complete/hide, archive lookup, unhide, reopen and admin deletion; reflects the new scheduled-work popup without changing the real admin's dismissal records.
- **2026-09-06 clean database integration passed:** verified `ncss2026_release_test` had zero tables, bootstrapped baseline and applied migrations 001–027, reran the migration runner with `completed: []`, then ran integration smoke with `integration: passed, migration: 027`, including concurrent receipt reservations and work state transitions. Both child processes explicitly used the dedicated test URL; the app's dev URL was not changed. The existing `ncss2026_test` (51 tables) and production were not modified.
- `verify:release` previously failed closed when the dedicated integration DB was absent. That missing-database gate is now resolved by the executed tests above; the full release command was not rerun in this step.

## Remaining gates

**2026-09-07 populated upgrade rehearsal passed:** connected to isolated `ncss2026_restore_20260906_test` through the test account, recorded counts for all 53 original tables, applied 022–027, reran with no pending migrations, and ran integration smoke successfully at 027. Students remain 362 and users 28. Only expected row-count changes were schema_migrations 21→27 and staff_positions 8→9; every other original table's count was unchanged. These are row-count checks, not a full field-by-field comparison. Production and the app's environment URL were unchanged. Clean bootstrap and populated upgrade gates are both resolved. Refresh the production backup immediately before eventual deployment because the website remains writable after this rehearsal.

Operator evidence 2026-09-07: both Nginx upload limits changed to 60m, `nginx -t` passed, reload succeeded, service active and public health healthy. Original config preserved at `/var/backups/ncss2026-nginx.BDlNB7vY`. Nginx configuration gate resolved; actual authenticated large upload remains a post-deploy check. Next: upgrade rehearsal on the populated restore database (021 → 027), distinct from the already-passed clean database migration test.

Operator evidence 2026-09-07: `/opt/ncss2026/shared/uploads` now exists with owner/group ncss:ncss, mode 0750, and the ncss writable check passes. Nginx source `/etc/nginx/sites-enabled/ncss2026` contains two `client_max_body_size 20m` directives for the school hosts. Changing those to 60m and validating/reloading remains pending; actual application-service sandbox upload verification will follow deployment.

Operator evidence received 2026-09-07: SQL `CHECK TABLE` on the isolated restore database returned `status OK` for all 53 tables. The pasted output ends immediately after those checks, without upload-directory or Nginx configuration-location results; those later steps are not assumed completed.

Restore evidence supplied by operator on 2026-09-06: isolated `ncss2026_restore_20260906_test` imported successfully from the verified production dump using an account scoped to that database. Result: 53 tables, latest migration 021, 362 students, 28 users. This proves the SQL dump can be imported and basic counts read; full table checks, upgrade rehearsal on this restored dataset, and attachment restore are not established by these counts. Original production was not overwritten. The restore database and dedicated localhost user remain for follow-up checks.

Operator evidence 2026-09-06: backup `/opt/ncss2026/mysql/backups/automatic/20260906T165628Z` verified SHA-256 and gzip for dev/prod/test; service and health remain healthy. Effective Nginx dump shows 20m limits associated with both school hostnames; candidate requires 60m, so this configuration remains pending. Restore is not yet verified. No uploads archive exists because the persistent directory was absent.

VPS evidence supplied by the operator on 2026-09-06: current release v2.5.0; service active and local health healthy; latest production migration 021; 53 InnoDB tables totaling approximately 4.28 MiB; 167 GiB free; persistent uploads directory absent. Service reports User=ncss, ProtectSystem=full, ReadWritePaths=current/.next/cache. Nginx syntax passes and three timers are scheduled. This confirms migration 022–027 are pending, but does not establish effective upload limits or filesystem write access. Operator authorized continuing with website available: do not use the maintenance/stopped-app snapshot script unchanged. First verify an online InnoDB backup and restore separately; inventory any existing file sources before claiming a paired file backup.

1. **Database gates resolved:** clean integration and populated 021–028 upgrade rehearsal passed. Keep dedicated test credentials separate from app credentials.
2. **Release authorized:** operator authorized release preparation on 2026-09-07. Remote CI and the final release verification result must be recorded separately from prior tests.
3. **VPS preflight mostly resolved:** 167 GiB free, persistent directory ncss:ncss 0750 and writable, Nginx 60m validated/reloaded. Actual authenticated upload under the application service remains a post-deploy gate.
4. **Backup:** SQL backup integrity and isolated restore passed. No pre-existing persistent uploads were available to restore; do not claim attachment restore was tested. Refresh backup immediately before deployment. Future backups must include uploads as a coordinated pair with the database.
5. **Deployment pending:** operator will deploy v2.6.1 through PuTTY. Run all pending migrations 022–028, verify repeat has no pending migrations, and check public health plus authenticated workflows. The existing deploy script does not migrate. See [release runbook](./operations-feedback-release-runbook.md).

## Operational notes

- Mutating workflow QA is guarded to local host + dev, uses synthetic fixtures and removes them after each run. Production data/files were not modified.
- Local production preview uses port 3000 and explicit workspace `.local/uploads`; keep the SSH tunnel on 13306 open. Source changes need rebuilding.
- Final preview runtime is the bundled Node 24.19.0. The partial-refresh defect was also reproduced under Node 25.6.1, so a Node runtime switch alone was not its fix.
- Never run next dev and next build against the same .next directory concurrently.
- Manual paired snapshot and read-only VPS preflight scripts are prepared and shell-syntax checked, not executed on VPS. No Google Drive transfer configured.
