#!/usr/bin/env bash

set -Eeuo pipefail

APP_ROOT="/opt/ncss2026"
APP_USER="ncss"
APP_GROUP="ncss"
REPOSITORY_URL="https://github.com/Naritbadin/ncss2026.git"
SERVICE_NAME="ncss2026"
HEALTH_URL="http://127.0.0.1:3000/api/health"

usage() {
  echo "Usage: sudo ncss-deploy vMAJOR.MINOR.PATCH" >&2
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

version="$1"
release_dir="${APP_ROOT}/releases/${version}"
current_link="${APP_ROOT}/current"
shared_env="${APP_ROOT}/shared/.env.production"
upload_root="${APP_ROOT}/shared/uploads"
next_link="${APP_ROOT}/.current-next"

for command in curl flock git npm systemctl; do
  if ! command -v "${command}" >/dev/null 2>&1; then
    echo "Missing required command: ${command}" >&2
    exit 1
  fi
done

if [[ ! -f "${shared_env}" ]]; then
  echo "Missing shared environment file: ${shared_env}" >&2
  exit 1
fi

if [[ -e "${release_dir}" ]]; then
  echo "Release already exists: ${release_dir}" >&2
  exit 1
fi

install -d -o "${APP_USER}" -g "${APP_GROUP}" -m 0750 "${upload_root}"

exec 9>/run/lock/ncss2026-deploy.lock
if ! flock -n 9; then
  echo "Another NCSS deployment is already running." >&2
  exit 1
fi

cleanup() {
  rm -f "${next_link}"
}
trap cleanup EXIT

previous_release="$(readlink -f "${current_link}" 2>/dev/null || true)"

echo "Deploying ${version}"
echo "This script does not run database migrations."

sudo -u "${APP_USER}" git clone \
  --branch "${version}" \
  --depth 1 \
  "${REPOSITORY_URL}" \
  "${release_dir}"

sudo -u "${APP_USER}" ln -s \
  "../../shared/.env.production" \
  "${release_dir}/.env.production"

sudo -u "${APP_USER}" bash -c \
  "cd '${release_dir}' && npm ci && npm run build"

sudo -u "${APP_USER}" ln -s \
  "releases/${version}" \
  "${next_link}"
mv -Tf "${next_link}" "${current_link}"
chown -h "${APP_USER}:${APP_GROUP}" "${current_link}"

systemctl daemon-reload
systemctl restart "${SERVICE_NAME}"

if wait_for_health; then
  echo "Deployment ${version} is healthy."
  echo "Current release: $(readlink -f "${current_link}")"
  exit 0
fi

echo "Health check failed for ${version}." >&2

if [[ -n "${previous_release}" && -d "${previous_release}" ]]; then
  echo "Rolling back to ${previous_release}." >&2
  sudo -u "${APP_USER}" ln -s "${previous_release}" "${next_link}"
  mv -Tf "${next_link}" "${current_link}"
  chown -h "${APP_USER}:${APP_GROUP}" "${current_link}"
  systemctl daemon-reload
  systemctl restart "${SERVICE_NAME}"
  if wait_for_health; then
    echo "Rollback is healthy. Failed release kept at ${release_dir} for inspection." >&2
  else
    echo "Rollback completed, but the health check is still failing." >&2
  fi
else
  echo "No previous release is available for automatic rollback." >&2
fi

exit 1
