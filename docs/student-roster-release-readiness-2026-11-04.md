# Student roster release readiness — 4 November 2026

This is rehearsal evidence, not approval to commit, tag, migrate production, or deploy. The last operator-confirmed VPS release is v2.8.0 (migration 034). Recheck the live baseline immediately before release.

## Candidate

- Admin room roster ordering with preview and confirmation; numbers are reassigned 1…N in one transaction.
- Admin-reviewed age-15 student prefix changes; no automatic change.
- Migration 035 records in-year number changes and snapshots the number on submitted attendance records. Daily historical reports use the saved number; monthly summaries label the number at month end.
- Local admin acceptance passed. `verify:release` passed after the migration hardening; `verify:workflows` passed 20/20 on the isolated `_test` database before the migration-only hardening. Runtime dependency audit reported zero vulnerabilities.

## Populated VPS-clone rehearsal

Target: `ncss2026_restore_20261006_test`, accessed only through the localhost PuTTY database tunnel. This is the previously restored October 6 snapshot, upgraded to migration 034 during the v2.8.0 rehearsal. It is **not** a fresh copy of current production.

- Latest migration: 034 before, 035 after.
- Student rows: 362 before and after. Attendance rows: 4,640 before and after.
- Historical attendance number frozen: 4,441 rows; number not recoverable from existing data: 199 rows.

Migration 035 applied successfully; a second manifest run reported `completed: []`. `CHECK TABLE` returned `OK` for `student_attendance_records` and `student_number_changes`. Transactional integration smoke passed at migration 035. No production database, service, release symlink, or upload file was changed.

Of the 199 unresolved historical numbers, 163 belong to matching enrollments whose number was already NULL, while 36 have no matching enrollment or dated enrollment-history row. The migration intentionally leaves these unknown rather than guessing. Earlier same-day number changes that were never recorded cannot be reconstructed.

## Gates still required before VPS release

1. Review and commit the worktree, then obtain separate approval for push/tag and production deployment.
2. Recheck live release, schema version, disk, database and uploads. Take a **fresh coordinated database+uploads snapshot** at deployment time and verify its checksums; the October 6 clone is not a current backup.
3. Keep public maintenance enabled while the candidate is built/activated and migration 035 is applied. The installed `ncss-deploy` restarts the app but does not migrate; do not expose the candidate app to users before migration and authenticated smoke checks.
4. Run the migration from the candidate Linux release on VPS, require a second no-op run, then verify local/public health, private uploads, role guards, daily historical numbers, and both new admin menus before reopening the site.

Do not drop the restored clone or its source snapshot as part of this rehearsal. Cleanup requires a separately reviewed exact target.
