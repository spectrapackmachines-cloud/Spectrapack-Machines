#!/usr/bin/env bash
set -euo pipefail
# This dedicated SSH key can request a production commit deployment only.
if [[ "${SSH_ORIGINAL_COMMAND:-}" =~ ^deploy\ ([0-9a-f]{40})$ ]]; then
  exec sudo -n /usr/local/sbin/spectra-deploy "${BASH_REMATCH[1]}"
fi
printf 'Only deployment of a production commit is permitted.\n' >&2
exit 64
