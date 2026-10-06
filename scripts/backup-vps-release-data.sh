#!/usr/bin/env bash
# Manual, coordinated snapshot. Does not stop/start services or modify live data.
set -Eeuo pipefail
umask 077
(( EUID == 0 )) || { echo 'Run with sudo.' >&2; exit 1; }
[[ -e /var/www/ncss-maintenance/enabled ]] || { echo 'Enable maintenance first.' >&2; exit 1; }
app_state="$(systemctl is-active ncss2026 || true)"
[[ "${app_state}" == inactive ]] || { echo 'Stop ncss2026 first so database and upload files cannot change during this backup.' >&2; exit 1; }
readonly upload_root=/opt/ncss2026/shared/uploads
[[ -d "${upload_root}" && ! -L "${upload_root}" ]] || { echo 'Expected persistent uploads directory missing or symlinked.' >&2; exit 1; }
for command in docker tar gzip sha256sum df du flock; do command -v "${command}" >/dev/null; done
exec 9>/run/lock/ncss2026-release-backup.lock
flock -n 9 || { echo 'Another release backup is running.' >&2; exit 75; }
free_kib="$(df -Pk /opt/ncss2026 | awk 'NR==2 {print $4}')"
upload_kib="$(du -sk "${upload_root}" | awk '{print $1}')"
db_kib="$(docker exec ncss2026-mysql sh -c '
  export MYSQL_PWD="$(cat "$MYSQL_ROOT_PASSWORD_FILE")"
  exec mysql -uroot --batch --skip-column-names -e "SELECT CEIL(COALESCE(SUM(data_length+index_length),0)/1024) FROM information_schema.tables WHERE table_schema=0x6e637373323032365f70726f64"
')"
[[ "${free_kib}" =~ ^[0-9]+$ && "${upload_kib}" =~ ^[0-9]+$ && "${db_kib}" =~ ^[0-9]+$ ]]
(( free_kib > upload_kib + db_kib * 3 + 31457280 )) || { echo 'Insufficient space for snapshot plus 30 GiB reserve.' >&2; exit 1; }
install -d -m 0700 /opt/ncss2026/mysql/backups/manual-snapshots
snapshot="$(mktemp -d /opt/ncss2026/mysql/backups/manual-snapshots/snapshot-XXXXXXXX)"
trap 'echo "Snapshot path: ${snapshot}. App remains stopped; verify backup result before restarting."' EXIT
docker exec ncss2026-mysql sh -c '
  export MYSQL_PWD="$(cat "$MYSQL_ROOT_PASSWORD_FILE")"
  exec mysqldump -uroot --single-transaction --quick --routines --triggers --events --hex-blob --no-tablespaces --set-gtid-purged=OFF ncss2026_prod
' | gzip > "${snapshot}/database.sql.gz"
tar -czf "${snapshot}/uploads.tar.gz" -C /opt/ncss2026/shared uploads
readlink -f /opt/ncss2026/current > "${snapshot}/release.txt"
date -u +%FT%TZ > "${snapshot}/created-at.txt"
gzip -t "${snapshot}/database.sql.gz"
tar -tzf "${snapshot}/uploads.tar.gz" >/dev/null
(cd "${snapshot}" && sha256sum database.sql.gz uploads.tar.gz release.txt created-at.txt > SHA256SUMS && sha256sum -c SHA256SUMS)
touch "${snapshot}/COMPLETE"
echo 'Coordinated database + uploads snapshot verified. No Google Drive transfer was performed.'
