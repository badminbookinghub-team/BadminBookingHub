#!/usr/bin/env bash
# One-time EC2 host setup (spec 18 §5, PA3 §3.5). Run as root on Ubuntu 24.04 through SSM or a
# console shell, from a checkout or a copy of the deploy/ folder:
#   sudo ./ec2-bootstrap.sh
# Requires /opt/bbh/.env (deploy/.env.prod.example) with BBH_DOMAIN (CERTBOT_EMAIL is optional).
# Safe to run again: every step checks what is already there.
set -euo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
BBH_DIR=/opt/bbh
DATA_DIR=/var/lib/bbh/postgres

if [ "$(id -u)" -ne 0 ]; then
  echo "ec2-bootstrap: run as root" >&2
  exit 1
fi

echo "== 1. Packages: Docker Engine + Compose plugin, NGINX, Certbot, AWS CLI"
if ! command -v docker > /dev/null; then
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  # shellcheck disable=SC1091
  codename=$(. /etc/os-release && echo "$VERSION_CODENAME")
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $codename stable" \
    > /etc/apt/sources.list.d/docker.list
fi
apt-get update
apt-get install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin nginx certbot gettext-base unzip
if ! command -v aws > /dev/null; then
  tmp=$(mktemp -d)
  curl -fsSL "https://awscli.amazonaws.com/awscli-exe-linux-$(uname -m).zip" -o "$tmp/awscliv2.zip"
  unzip -q "$tmp/awscliv2.zip" -d "$tmp"
  "$tmp/aws/install"
  rm -rf "$tmp"
fi
systemctl enable --now docker nginx

echo "== 2. Folders and the production environment file"
install -d -m 0755 "$BBH_DIR"
install -d -m 0700 "$DATA_DIR"
if [ ! -f "$BBH_DIR/.env" ]; then
  echo "ec2-bootstrap: create $BBH_DIR/.env from .env.prod.example first (chmod 600)" >&2
  exit 1
fi
chmod 600 "$BBH_DIR/.env"
set -a
# shellcheck disable=SC1091
. "$BBH_DIR/.env"
set +a
: "${BBH_DOMAIN:?BBH_DOMAIN missing in $BBH_DIR/.env}"

echo "== 2b. DuckDNS name (D-34, only when DUCKDNS_TOKEN is set)"
if [ -n "${DUCKDNS_TOKEN:-}" ]; then
  install -m 0750 "$HERE/duckdns-update.sh" "$BBH_DIR/duckdns-update.sh"
  "$BBH_DIR/duckdns-update.sh"
  cat > /etc/cron.d/bbh-duckdns <<CRON
SHELL=/bin/bash
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
*/5 * * * * root $BBH_DIR/duckdns-update.sh >> /var/log/bbh-duckdns.log 2>&1
CRON
  chmod 644 /etc/cron.d/bbh-duckdns
  # Let's Encrypt must resolve the name to this host before the HTTP-01 challenge.
  for _ in $(seq 1 30); do
    if getent ahostsv4 "$BBH_DOMAIN" > /dev/null; then break; fi
    sleep 5
  done
fi

echo "== 3. Let's Encrypt certificate for $BBH_DOMAIN"
if [ ! -f "/etc/letsencrypt/live/$BBH_DOMAIN/fullchain.pem" ]; then
  # The default site still serves /var/www/html on port 80 for the HTTP-01 challenge.
  # CERTBOT_EMAIL is optional: without it Let's Encrypt sends no expiry notices.
  if [ -n "${CERTBOT_EMAIL:-}" ]; then
    account=(--email "$CERTBOT_EMAIL")
  else
    account=(--register-unsafely-without-email)
  fi
  certbot certonly --webroot -w /var/www/html -d "$BBH_DOMAIN" \
    "${account[@]}" --agree-tos --non-interactive \
    --deploy-hook "systemctl reload nginx"
fi
systemctl enable --now certbot.timer

echo "== 4. NGINX site (NFR-05)"
# shellcheck disable=SC2016
envsubst '${BBH_DOMAIN}' < "$HERE/nginx.conf" > /etc/nginx/sites-available/bbh
ln -sf /etc/nginx/sites-available/bbh /etc/nginx/sites-enabled/bbh
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl reload nginx

echo "== 5. Nightly backup at 02:30 (ADR-004)"
install -m 0750 "$HERE/backup.sh" "$BBH_DIR/backup.sh"
cat > /etc/cron.d/bbh-backup <<CRON
SHELL=/bin/bash
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
30 2 * * * root $BBH_DIR/backup.sh >> /var/log/bbh-backup.log 2>&1
CRON
chmod 644 /etc/cron.d/bbh-backup

echo "Bootstrap done. The first deployment comes from the Deploy workflow (or run remote-deploy.sh)."
