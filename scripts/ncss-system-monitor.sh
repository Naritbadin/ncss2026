#!/usr/bin/env bash
set -Eeuo pipefail

readonly ALERT_COMMAND="${NCSS_ALERT_COMMAND:-/usr/local/sbin/ncss-send-alert}"
readonly BACKUP_ROOT="${NCSS_BACKUP_ROOT:-/opt/ncss2026/mysql/backups/automatic}"
readonly BACKUP_SERVICE="${NCSS_BACKUP_SERVICE:-ncss-mysql-backup.service}"
readonly DISK_PATH="${NCSS_DISK_PATH:-/opt/ncss2026}"
readonly UPLOAD_ROOT="${NCSS_UPLOAD_ROOT:-/opt/ncss2026/shared/uploads}"
readonly DISK_USAGE_THRESHOLD="${DISK_USAGE_THRESHOLD:-85}"
readonly BACKUP_MAX_AGE_HOURS="${BACKUP_MAX_AGE_HOURS:-36}"
readonly UPLOAD_MIN_FREE_BYTES="${NCSS_UPLOAD_MIN_FREE_BYTES:-32212254720}"

issues=()

if ! [[ "${DISK_USAGE_THRESHOLD}" =~ ^[0-9]+$ ]] || (( DISK_USAGE_THRESHOLD < 1 || DISK_USAGE_THRESHOLD > 100 )); then
  echo "DISK_USAGE_THRESHOLD must be an integer from 1 to 100." >&2
  exit 64
fi
if ! [[ "${BACKUP_MAX_AGE_HOURS}" =~ ^[0-9]+$ ]] || (( BACKUP_MAX_AGE_HOURS < 1 )); then
  echo "BACKUP_MAX_AGE_HOURS must be a positive integer." >&2
  exit 64
fi
if ! [[ "${UPLOAD_MIN_FREE_BYTES}" =~ ^[0-9]+$ ]] || (( UPLOAD_MIN_FREE_BYTES < 1 )); then
  echo "NCSS_UPLOAD_MIN_FREE_BYTES must be a positive integer." >&2
  exit 64
fi

disk_usage="$(df -P "${DISK_PATH}" | awk 'NR == 2 { gsub(/%/, "", $5); print $5 }')"
if [[ -z "${disk_usage}" ]]; then
  issues+=("cannot determine disk usage for ${DISK_PATH}")
elif (( disk_usage >= DISK_USAGE_THRESHOLD )); then
  issues+=("disk usage is ${disk_usage}% on ${DISK_PATH} (threshold ${DISK_USAGE_THRESHOLD}%)")
fi

if ! upload_free_kib="$(df -Pk "${UPLOAD_ROOT}" 2>/dev/null | awk 'NR == 2 { print $4 }')"; then
  upload_free_kib=""
fi
if [[ -z "${upload_free_kib}" ]] || ! [[ "${upload_free_kib}" =~ ^[0-9]+$ ]]; then
  issues+=("cannot determine free space for ${UPLOAD_ROOT}")
else
  upload_free_bytes="$((upload_free_kib * 1024))"
  if (( upload_free_bytes < UPLOAD_MIN_FREE_BYTES )); then
    issues+=("upload storage has ${upload_free_bytes} bytes free (minimum ${UPLOAD_MIN_FREE_BYTES})")
  fi
fi

backup_result="$(systemctl show "${BACKUP_SERVICE}" --property=Result --value 2>/dev/null || true)"
if [[ "${backup_result}" != "success" ]]; then
  issues+=("${BACKUP_SERVICE} result is ${backup_result:-unknown}")
fi

newest_backup_epoch="$({
  find "${BACKUP_ROOT}" -mindepth 2 -maxdepth 2 -type f -name 'ncss2026_prod-*.sql.gz' -printf '%T@\n' 2>/dev/null || true
} | sort -nr | head -n 1)"
if [[ -z "${newest_backup_epoch}" ]]; then
  issues+=("no production backup archive found under ${BACKUP_ROOT}")
else
  now_epoch="$(date +%s)"
  newest_backup_seconds="${newest_backup_epoch%%.*}"
  backup_age_seconds="$((now_epoch - newest_backup_seconds))"
  if (( backup_age_seconds > BACKUP_MAX_AGE_HOURS * 3600 )); then
    issues+=("newest production backup is older than ${BACKUP_MAX_AGE_HOURS} hours")
  fi
fi

if (( ${#issues[@]} > 0 )); then
  message="NCSS 2026 VPS: $(IFS='; '; echo "${issues[*]}")"
  "${ALERT_COMMAND}" "${message}"
  exit 1
fi

echo "NCSS 2026 monitor passed: disk ${disk_usage}%, upload storage above minimum, backup result success, production backup fresh."
