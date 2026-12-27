#!/usr/bin/env bash
set -euo pipefail
[[ "$(id -u)" == 0 && $# == 1 ]] || { echo 'Usage: configure-ci.sh deployment-public-key' >&2; exit 64; }
source_directory="$(cd "$(dirname "$0")" && pwd)"
if ! python3 -c 'import yaml' >/dev/null 2>&1; then
  apt-get -o DPkg::Lock::Timeout=180 update
  apt-get -o DPkg::Lock::Timeout=180 install -y --no-install-recommends python3-yaml
fi
public_key="$1"
ssh-keygen -l -f "$public_key" >/dev/null
id spectra-deploy >/dev/null 2>&1 || useradd --system --no-create-home --home-dir /var/lib/spectra-deploy --shell /bin/bash spectra-deploy
install -d -m 0755 -o root -g root /var/lib/spectra-deploy /var/lib/spectra-deploy/.ssh
install -m 0755 -o root -g root "$source_directory/deploy-production.sh" /usr/local/sbin/spectra-deploy
install -m 0755 -o root -g root "$source_directory/deploy-gateway.sh" /usr/local/sbin/spectra-deploy-gateway
authorized=/var/lib/spectra-deploy/.ssh/authorized_keys
touch "$authorized"
key="$(cat "$public_key")"
line="restrict,command=\"/usr/local/sbin/spectra-deploy-gateway\" $key"
grep -Fqx "$line" "$authorized" || printf '%s\n' "$line" >> "$authorized"
chown root:root "$authorized"
chmod 0644 "$authorized"
printf 'spectra-deploy ALL=(root) NOPASSWD: /usr/local/sbin/spectra-deploy *\n' > /etc/sudoers.d/spectra-deploy
chmod 0440 /etc/sudoers.d/spectra-deploy
visudo -cf /etc/sudoers.d/spectra-deploy
install -d -m 0755 /opt/spectra-pack/downloads /opt/spectra-pack/downloads/desktop
install -d -m 0755 -o 1000 -g 1000 /opt/spectra-pack/cache/images
# Preserve existing package URLs while adopting persistent download storage.
cp -an /opt/spectra-pack/current/public/downloads/. /opt/spectra-pack/downloads/
echo 'Restricted deployment gateway configured; database and live containers unchanged.'
