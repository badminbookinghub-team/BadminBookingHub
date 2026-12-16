#!/usr/bin/env bash
# Nightly PostgreSQL backup (spec 18 §5, ADR-004 consequence, D-33).
# Installed by ec2-bootstrap.sh as /opt/bbh/backup.sh and run by cron at 02:30.
# Writes a custom-format pg_dump into /var/backups/bbh and keeps 7 days.
set -euo pipefail

BBH_DIR=${BBH_DIR:-/opt/bbh}
BACKUP_DIR=${BACKUP_DIR:-/var/backups/bbh}
KEEP_DAYS=${KEEP_DAYS:-7}

set -a
# shellcheck disable=SC1091
. "$BBH_DIR/.env"
set +a

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
target="$BACKUP_DIR/bbh-$(date +%Y%m%d-%H%M%S).dump"

# Found by Compose labels: the prod Compose file needs IMAGE_TAG, which cron does not have.
container=$(docker ps -q --filter label=com.docker.compose.project=bbh \
  --filter label=com.docker.compose.service=db)
if [ -z "$container" ]; then
  echo "backup: the db container is not running" >&2
  exit 1
fi

docker exec "$container" pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc > "$target.partial"
mv "$target.partial" "$target"
chmod 600 "$target"
find "$BACKUP_DIR" -name 'bbh-*.dump' -mtime +"$KEEP_DAYS" -delete
echo "backup: $target"
