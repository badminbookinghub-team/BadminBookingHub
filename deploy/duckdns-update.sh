#!/usr/bin/env bash
# Points the DuckDNS name in BBH_DOMAIN at this host's public IPv4 (D-34, trial environment).
# Installed by ec2-bootstrap.sh as /opt/bbh/duckdns-update.sh and run by cron every 5 minutes.
# Reads DUCKDNS_TOKEN from /opt/bbh/.env (mode 600), so the token is never on a command line.
set -euo pipefail

BBH_DIR=${BBH_DIR:-/opt/bbh}

set -a
# shellcheck disable=SC1091
. "$BBH_DIR/.env"
set +a

: "${BBH_DOMAIN:?BBH_DOMAIN missing in $BBH_DIR/.env}"
: "${DUCKDNS_TOKEN:?DUCKDNS_TOKEN missing in $BBH_DIR/.env}"

case "$BBH_DOMAIN" in
  *.duckdns.org) subdomain=${BBH_DOMAIN%.duckdns.org} ;;
  *)
    echo "duckdns-update: BBH_DOMAIN is not a duckdns.org name" >&2
    exit 1
    ;;
esac

# An empty ip= lets DuckDNS use the address the request comes from (the Elastic IP).
answer=$(curl -fsS --max-time 20 -K - <<CURL
url = "https://www.duckdns.org/update?domains=${subdomain}&token=${DUCKDNS_TOKEN}&ip="
CURL
)
if [ "$answer" != "OK" ]; then
  echo "duckdns-update: DuckDNS answered '$answer'" >&2
  exit 1
fi
echo "duckdns-update: $BBH_DOMAIN updated"
