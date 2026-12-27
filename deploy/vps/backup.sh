#!/usr/bin/env bash
set -euo pipefail
umask 077
release="${1:-/opt/spectra-pack/current}"
release="$(readlink -f "$release")"
case "$release" in /opt/spectra-pack/releases/*) ;; *) echo 'Invalid release path' >&2; exit 1;; esac
cd "$release"
destination="/var/backups/spectra-pack/$(date -u +%Y%m%dT%H%M%S)-$$"
install -d -m 0700 "$destination"
docker compose -f deploy/vps/compose.yml exec -T db pg_dump -U spectra_owner -d spectra --format=custom --no-owner > "$destination/database.dump"
docker compose -f deploy/vps/compose.yml exec -T db pg_dumpall -U spectra_owner --roles-only > "$destination/roles.sql"
asset_directories=(storage)
if [ -d /opt/spectra-pack/downloads ]; then asset_directories+=(downloads); fi
tar -czf "$destination/storage.tar.gz" -C /opt/spectra-pack "${asset_directories[@]}"
configuration_files=(.env.production .env.database .env.postgrest .env.worker deploy/vps)
if [ -f .env ]; then configuration_files+=(.env); fi
tar -czf "$destination/configuration.tar.gz" "${configuration_files[@]}"
(cd "$destination" && sha256sum database.dump roles.sql storage.tar.gz configuration.tar.gz > SHA256SUMS)
printf 'BACKUP_COMPLETE %s\n' "$destination"
