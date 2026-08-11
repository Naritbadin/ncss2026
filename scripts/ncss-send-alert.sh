#!/usr/bin/env bash
set -Eeuo pipefail

readonly ENV_FILE="${NCSS_MONITOR_ENV_FILE:-/etc/ncss2026/monitoring.env}"

if [[ -r "${ENV_FILE}" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "${ENV_FILE}"
  set +a
fi

message="${*:-NCSS 2026 monitoring alert}"
webhook_url="${ALERT_WEBHOOK_URL:-}"

if [[ -z "${webhook_url}" ]]; then
  logger -p daemon.err -t ncss-monitor -- "${message}"
  echo "ALERT_WEBHOOK_URL is not configured; alert was written to the system journal." >&2
  exit 2
fi

payload="$({ ALERT_MESSAGE="${message}" python3 - <<'PY'
import json
import os
import socket

print(json.dumps({
    "source": "ncss2026-vps",
    "host": socket.gethostname(),
    "message": os.environ["ALERT_MESSAGE"],
}, ensure_ascii=False))
PY
})"

curl \
  --fail \
  --silent \
  --show-error \
  --connect-timeout 10 \
  --max-time 20 \
  --header "Content-Type: application/json" \
  --data "${payload}" \
  "${webhook_url}" > /dev/null
