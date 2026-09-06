#!/usr/bin/env bash
# Read-only checks: never displays environment values or database credentials.
set -Eeuo pipefail
(( EUID == 0 )) || { echo 'Run with sudo.' >&2; exit 1; }
readonly upload_root=/opt/ncss2026/shared/uploads
[[ -d "${upload_root}" && ! -L "${upload_root}" ]] || { echo 'Persistent upload directory missing or symlinked.' >&2; exit 1; }
sudo -u ncss test -r "${upload_root}"
sudo -u ncss test -w "${upload_root}"
sudo -u ncss test -x "${upload_root}"
free_kib="$(df -Pk "${upload_root}" | awk 'NR==2 {print $4}')"
[[ "${free_kib}" =~ ^[0-9]+$ ]] && (( free_kib >= 31457280 )) || { echo 'Upload volume has less than 30 GiB free.' >&2; exit 1; }
echo "Upload directory permissions passed; free space: ${free_kib} KiB"
nginx -t
echo 'Verify the effective Nginx server/location for 2026.ncss.ac.th permits client_max_body_size 60m; nginx -t alone does not verify that limit.'
echo 'Verify UPLOAD_ROOT in the service environment is /opt/ncss2026/shared/uploads (never a release-relative path).'
echo 'This does not certify actual request size, service sandbox write access, backup restoration, or migration status.'
