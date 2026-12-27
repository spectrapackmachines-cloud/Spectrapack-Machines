#!/usr/bin/env bash
set -euo pipefail
release=/opt/spectra-pack/current
marker=/opt/spectra-pack/published-20261226
[ ! -f "$marker" ] || exit 0
for server in ns14.wixdns.net ns15.wixdns.net; do
  addresses="$(dig +time=3 +tries=1 +short @"$server" spectrapackmachines.com A | grep -E '^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$' | sort -u || true)"
  if [ "$addresses" != '89.116.21.78' ]; then
    printf 'Waiting for authoritative website DNS: %s\n' "$server"
    exit 0
  fi
  www_target="$(dig +time=3 +tries=1 +short @"$server" www.spectrapackmachines.com CNAME | tr '[:upper:]' '[:lower:]')"
  if [ "$www_target" != 'spectrapackmachines.com.' ]; then
    printf 'Waiting for authoritative www CNAME: %s\n' "$server"
    exit 0
  fi
done
cd "$release"
ready="$(docker compose -f deploy/vps/compose.yml exec -T db psql -U spectra_owner -d spectra -At <<'SQL'
SELECT coalesce((SELECT (value->>'readyForCutover')::boolean FROM auth.migration_state WHERE key='initial_import'),false)
 AND NOT EXISTS(SELECT 1 FROM auth.users WHERE encrypted_password='');
SQL
)"
[ "$ready" = t ] || { echo 'Account migration is not ready'; exit 1; }
docker compose -f deploy/vps/compose.yml up -d --no-build caddy
for attempt in $(seq 1 18); do
  if curl --fail --silent --show-error --connect-timeout 5 --max-time 10 --resolve spectrapackmachines.com:443:89.116.21.78 https://spectrapackmachines.com/api/health >/dev/null 2>&1; then
    docker compose -f deploy/vps/compose.yml --profile live up -d --no-build worker
    docker compose -f deploy/vps/compose.yml exec -T db psql -U spectra_owner -d spectra -v ON_ERROR_STOP=1 <<'SQL'
INSERT INTO auth.migration_state(key,value) VALUES ('cutover_complete',jsonb_build_object('at',now(),'host','89.116.21.78','database','postgresql')) ON CONFLICT(key) DO NOTHING;
SQL
    date -u +%Y-%m-%dT%H:%M:%SZ > "$marker"
    echo 'HTTPS publication complete; local workers enabled.'
    exit 0
  fi
  sleep 3
done
echo 'DNS points to this VPS; HTTPS is still being provisioned.'
exit 1
