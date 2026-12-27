#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
[[ "$(id -u)" == 0 ]] || { echo 'Root deployment service required.' >&2; exit 1; }
[[ $# == 1 && "$1" =~ ^[0-9a-f]{40}$ ]] || { echo 'Expected one commit SHA.' >&2; exit 64; }
sha="$1"
base=/opt/spectra-pack
repository=spectrapackmachines-cloud/Spectrapack-Machines
domain=spectrapackmachines.com
exec 9>/run/lock/spectra-deploy.lock
flock -w 900 9
free_mb="$(df -Pm "$base" | awk 'NR==2 {print $4}')"
(( free_mb >= 3072 )) || { echo 'Insufficient free disk space for a safe deployment.' >&2; exit 1; }
head_sha="$(curl --fail --silent --show-error --retry 2 --max-time 30 \
  -H 'Accept: application/vnd.github+json' -H 'Cache-Control: no-cache' \
  "https://api.github.com/repos/$repository/commits/main" | python3 -c 'import json,sys; print(json.load(sys.stdin)["sha"])')"
if [[ "$head_sha" != "$sha" ]]; then
  echo 'Skipped superseded commit; the latest main commit owns production.'
  exit 0
fi
previous="$(readlink -f "$base/current")"
case "$previous" in "$base"/releases/*) ;; *) echo 'Invalid current release.' >&2; exit 1;; esac
release="$base/releases/${sha}-$(date -u +%Y%m%dT%H%M%S)-$$"
install -d -m 0755 "$release" "$base/downloads"
install -d -m 0755 -o 1000 -g 1000 "$base/cache/images"
archive="$release/source.tar.gz"
curl --fail --silent --show-error --location --retry 2 --max-time 180 \
  "https://codeload.github.com/$repository/tar.gz/$sha" -o "$archive"
python3 - "$archive" "$release" <<'PY'
import pathlib, sys, tarfile
archive, destination = sys.argv[1], pathlib.Path(sys.argv[2])
with tarfile.open(archive) as source:
    for entry in source:
        parts = pathlib.PurePosixPath(entry.name).parts
        if len(parts) <= 1:
            continue
        entry.name = str(pathlib.PurePosixPath(*parts[1:]))
        if entry.issym() or entry.islnk():
            raise ValueError('Release archives must not contain links')
        source.extract(entry, destination, filter='data')
PY
for name in .env.production .env.database .env.postgrest .env.worker; do
  install -m 0600 "$previous/$name" "$release/$name"
done
grep -q '^DATABASE_PROVIDER=postgresql$' "$release/.env.production" || { echo 'VPS PostgreSQL configuration required.' >&2; exit 1; }
python3 - "$release/.env.production" "$sha" <<'PY'
import pathlib,sys
path = pathlib.Path(sys.argv[1])
lines = [line for line in path.read_text().splitlines() if not line.startswith('APP_RELEASE_SHA=')]
path.write_text('\n'.join(lines) + '\nAPP_RELEASE_SHA=' + sys.argv[2] + '\n')
PY
printf 'SPECTRA_WEB_IMAGE=spectra-pack-web:%s\n' "$sha" > "$release/.env"
compose_at() { local directory="$1"; shift; (cd "$directory" && docker compose -f deploy/vps/compose.yml "$@"); }
activated=0
metadata_promoted=0
rollback() {
  local failure=$?
  trap - ERR
  set +e
  if (( activated )); then
    echo 'Deployment failed; restoring the previous application release.' >&2
    ln -s "$previous" "$base/current.rollback.$$"
    mv -Tf "$base/current.rollback.$$" "$base/current"
    compose_at "$previous" --profile live up -d --no-deps --wait --wait-timeout 90 web worker
    compose_at "$previous" up -d --no-deps caddy
  fi
  if (( metadata_promoted )); then python3 "$release/deploy/vps/downloads.py" rollback "$release" "$base/downloads"; fi
  printf 'DEPLOYMENT_FAILED %s\n' "$sha" >&2
  exit "$failure"
}
trap rollback ERR
python3 "$release/deploy/vps/downloads.py" stage "$release" "$base/downloads"
bash "$release/deploy/vps/backup.sh" "$previous"
compose_at "$release" build web
docker run --rm --entrypoint caddy -v "$release/deploy/vps/Caddyfile:/etc/caddy/Caddyfile:ro" caddy:2-alpine \
  validate --config /etc/caddy/Caddyfile --adapter caddyfile
# Persistent downloads are ready before the new update notice becomes visible.
activated=1
compose_at "$release" up -d --no-deps caddy
ln -s "$release" "$base/current.next.$$"
mv -Tf "$base/current.next.$$" "$base/current"
compose_at "$release" --profile live up -d --no-deps --wait --wait-timeout 90 web worker
compose_at "$release" exec -T web node - < "$release/deploy/vps/check-runtime.cjs"
health="$(curl --fail --silent --show-error --retry 3 --retry-delay 2 --max-time 20 \
  --resolve "$domain:443:127.0.0.1" "https://$domain/api/health")"
python3 - "$sha" "$health" <<'PY'
import json,sys
health=json.loads(sys.argv[2])
assert health.get('status') == 'ok' and health.get('release') == sys.argv[1], 'New application/database health check failed'
PY
metadata_promoted=1
python3 "$release/deploy/vps/downloads.py" promote "$release" "$base/downloads"
printf '%s\n' "$sha" > "$base/deployed-commit"
date -u +%FT%TZ > "$release/deployed-at"
trap - ERR
printf 'DEPLOYMENT_OK %s\n' "$sha"
