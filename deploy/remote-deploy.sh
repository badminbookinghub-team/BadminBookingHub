#!/usr/bin/env bash
# Runs on EC2 through SSM (spec 18 §6, PA3 §3.5 deployment steps 4 – 6).
# Usage: remote-deploy.sh <image-tag> <ecr-registry> <aws-region>
set -euo pipefail

IMAGE_TAG=${1:?image tag (commit SHA) required}
ECR_REGISTRY=${2:?ECR registry required}
AWS_REGION=${3:?AWS region required}
BBH_DIR=${BBH_DIR:-/opt/bbh}
export IMAGE_TAG ECR_REGISTRY

if [ ! -f "$BBH_DIR/.env" ]; then
  echo "remote-deploy: $BBH_DIR/.env is missing (see deploy/.env.prod.example)" >&2
  exit 1
fi

compose() {
  docker compose -p bbh --env-file "$BBH_DIR/.env" -f "$BBH_DIR/docker-compose.prod.yml" "$@"
}

echo "== Step 4: pull images $IMAGE_TAG"
aws ecr get-login-password --region "$AWS_REGION" |
  docker login --username AWS --password-stdin "$ECR_REGISTRY"
compose pull api web

echo "== Step 5: database migrations"
compose up -d --wait db
compose run --rm migrate

echo "== Step 6: restart containers"
compose up -d --remove-orphans api web

echo "== Waiting for the api health check"
for _ in $(seq 1 30); do
  status=$(docker inspect --format '{{.State.Health.Status}}' "$(compose ps -q api)" 2>/dev/null || true)
  if [ "$status" = "healthy" ]; then
    echo "api is healthy"
    docker image prune -af --filter "until=168h" > /dev/null
    exit 0
  fi
  sleep 2
done

echo "remote-deploy: the api did not become healthy" >&2
compose logs --tail 100 api >&2
exit 1
