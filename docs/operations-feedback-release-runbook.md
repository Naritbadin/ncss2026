# Operations feedback release runbook

Prepared 2026-09-03. This is a procedure, not evidence of VPS execution. Release tag and production migration baseline must be confirmed at release approval. No Google Drive automation is included.

## Operator-specific preparation update — 2026-09-07

The operator requested that the website stay available during preparation. Online InnoDB SQL backup integrity, isolated restore of all 53 original tables, and the populated upgrade from 021 through 028 have passed. Release v2.6.1 includes migration 028 for student attendance activity status and compatible dependency security updates. The previously absent persistent uploads directory is now initialized; there were no existing persistent files to restore. Both Nginx limits are now 60m. See the release checklist for evidence paths.

Do not run the stopped-app snapshot procedure below unchanged for this online preparation. Refresh the SQL backup immediately before deployment; if any persistent uploads have appeared in the meantime, obtain a coordinated file/database snapshot before proceeding. The maintenance procedure below remains the recommended deployment procedure, not an action already performed or blanket permission to interrupt the website. Deployment entails a service restart even when the maintenance page is not used. Never leave the new app serving normal traffic while migrations are pending: stage/build and run the candidate migration runner before activation, or agree a short maintenance window. The existing `ncss-deploy` activates before migrations, so it must not be used alone for this schema-changing release.

## Gates before scheduling downtime

1. Complete local acceptance and dedicated clean `_test` database integration. Never bootstrap dev/prod. Missing integration configuration is a blocked gate, not a pass.
2. Inspect the actual current release and applied `schema_migrations` on VPS. If production remains v2.5.0, migrations 022–028 are pending. Run the manifest-based migration runner once under maintenance; do not manually skip or rewrite historical checksums.
3. Set the production service `UPLOAD_ROOT` to `/opt/ncss2026/shared/uploads`, outside all releases. Ensure ownership and the systemd write-path sandbox allow user `ncss` to write there. Migration 024/026/027 and private files are part of the release.
4. Run the reviewed `scripts/preflight-vps-uploads.sh` with sudo. It is read-only. Separately inspect the effective Nginx server/location for this domain (`client_max_body_size 60m`; example in `ops/nginx-upload-size.conf.example`) and test a real authenticated upload. Syntax checks alone do not verify this limit.
5. Plan adequate maintenance time and at least 30 GiB remaining free space after the snapshot. Close local development clients which could write to production; no alternate writer may modify production during backup/restore.

## Coordinated backup

- Enable the existing maintenance page and stop the `ncss2026` application service. Do not stop MySQL.
- Run `sudo bash /absolute/path/to/reviewed/scripts/backup-vps-release-data.sh` from the candidate source location. This script refuses to run unless maintenance is enabled and the app is inactive; it never stops/restarts services by itself.
- Record the exact generated snapshot directory. A usable snapshot contains `COMPLETE`, `SHA256SUMS`, `database.sql.gz`, `uploads.tar.gz`, `release.txt`, and `created-at.txt`. Verify `sha256sum -c SHA256SUMS`, `gzip -t database.sql.gz`, and `tar -tzf uploads.tar.gz` inside that exact directory.
- If uploads do not exist yet on the first image-enabled release, explicitly initialize the intended persistent directory with correct ownership before this step; do not silently snapshot a guessed directory.
- Treat the snapshot as sensitive student/staff data. Keep restrictive permissions and transfer only to the owner's approved storage. Neither verification nor this script copies anything to Google Drive.
- Failure leaves the app stopped and maintenance enabled. Inspect the failure and available space before deciding whether to restart the old app; never remove an unverified backup automatically.

## Deploy and validate

1. Deploy only the approved immutable tag using the existing deployment procedure. If that deploy script restarts the app, stop it again before migrating; keep public maintenance enabled.
2. With the candidate selected, run `sudo -u ncss bash -lc 'cd /opt/ncss2026/current && npm run db:migrate'`. Require success through 028, then rerun to confirm no pending migrations.
3. Start the app, check local health and MySQL health, confirm release symlink, persistent upload root, timers, and storage health. Test a private upload/download and a forbidden-role denial before opening to users.
4. Disable maintenance only after these pass. Check public health and user flows. Record backup path, tag/commit, migrations and acceptance results in the release record.

## Rollback / restore drill

Do not treat switching the application symlink as a complete data rollback. Old code may not understand the new trainee role or updated schema, and restoring only the DB can leave file metadata mismatched with uploads.

First rehearse on a disposable isolated database and restore directory, with no credentials granting production access: verify hashes, inspect archive member paths, extract uploads into the isolated directory, import the paired SQL into the isolated DB, then check attachment counts, sample download hashes and role access. A successful archive listing is not a restore drill.

For an actual rollback: enable maintenance, stop all writers, preserve a fresh snapshot of the failed state, and choose either a tested forward fix or a coordinated restore of the matching DB + uploads + application release. Resolve and verify all exact target paths/database names before any overwrite. Restore commands must be prepared for the confirmed snapshot and targets and approved separately; this document intentionally contains no generic destructive restore command. Any writes since the snapshot would be lost and must be explicitly accepted.
