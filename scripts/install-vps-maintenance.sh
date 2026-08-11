#!/usr/bin/env bash

set -Eeuo pipefail

if [[ "${EUID}" -ne 0 ]]; then
  echo "Run this command with sudo." >&2
  exit 1
fi

source_dir="/opt/ncss2026/current/scripts/systemd"
unit_dir="/etc/systemd/system"

for unit in \
  ncss2026-maintenance@.service \
  ncss2026-audit-retention.timer \
  ncss2026-health-check.timer; do
  install -o root -g root -m 0644 "${source_dir}/${unit}" "${unit_dir}/${unit}"
done

systemctl daemon-reload
systemctl enable --now \
  ncss2026-audit-retention.timer \
  ncss2026-health-check.timer

systemctl list-timers \
  ncss2026-audit-retention.timer \
  ncss2026-health-check.timer \
  --all \
  --full \
  --no-pager
