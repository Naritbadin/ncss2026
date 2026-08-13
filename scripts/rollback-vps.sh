#!/usr/bin/env bash

set -Eeuo pipefail

APP_ROOT="/opt/ncss2026"
APP_USER="ncss"
APP_GROUP="ncss"
SERVICE_NAME="ncss2026"
HEALTH_URL="http://127.0.0.1:3000/api/health"
ROLLBACK_LINK="${APP_ROOT}/.current-rollback"

usage() {
  echo "Usage: sudo /opt/ncss2026/current/scripts/rollback-vps.sh vMAJOR.MINOR.PATCH" >&2
}

wait_for_health() {
  for _ in {1..15}; do
    if curl --fail --silent --show-error "${HEALTH_URL}" >/dev/null; then
      return 0
    fi
    sleep 2
  done
  return 1
}

if [[ "${EUID}" -ne 0 ]]; then
  echo "Run this command with sudo." >&2
  exit 1
fi

if [[ "$#" -ne 1 ]] || [[ ! "$1" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  usage
  exit 1
fi

for command in curl flock readlink systemctl; do
  if ! command -v "${command}" >/dev/null 2>&1; then
    echo "Missing required command: ${command}" >&2
    exit 1
  fi
done

target_version="$1"
target_release="${APP_ROOT}/releases/${target_version}"
current_link="${APP_ROOT}/current"
current_release="$(readlink -f "${current_link}" 2>/dev/null || true)"

if [[ ! -d "${target_release}" ]]; then
  echo "Rollback target does not exist: ${target_release}" >&2
  exit 1
fi

if [[ -z "${current_release}" || ! -d "${current_release}" ]]; then
  echo "Current release cannot be resolved: ${current_link}" >&2
  exit 1
fi

if [[ "${current_release}" == "${target_release}" ]]; then
  echo "Release ${target_version} is already current."
  exit 0
fi

exec 9>/run/lock/ncss2026-deploy.lock
if ! flock -n 9; then
  echo "Another NCSS deployment or rollback is already running." >&2
  exit 75
fi

cleanup() {
  rm -f "${ROLLBACK_LINK}"
}
trap cleanup EXIT

echo "Rolling back from ${current_release} to ${target_release}"
echo "This command changes application code only; it does not roll back database data or schema."

sudo -u "${APP_USER}" ln -s "${target_release}" "${ROLLBACK_LINK}"
mv -Tf "${ROLLBACK_LINK}" "${current_link}"
chown -h "${APP_USER}:${APP_GROUP}" "${current_link}"
systemctl restart "${SERVICE_NAME}"

if wait_for_health; then
  echo "Rollback ${target_version} is healthy."
  echo "Current release: $(readlink -f "${current_link}")"
  exit 0
fi

echo "Health check failed after rollback; restoring ${current_release}." >&2
sudo -u "${APP_USER}" ln -s "${current_release}" "${ROLLBACK_LINK}"
mv -Tf "${ROLLBACK_LINK}" "${current_link}"
chown -h "${APP_USER}:${APP_GROUP}" "${current_link}"
systemctl restart "${SERVICE_NAME}"

if wait_for_health; then
  echo "Original release restored and healthy." >&2
else
  echo "Original release restored, but the health check is still failing." >&2
fi

exit 1
