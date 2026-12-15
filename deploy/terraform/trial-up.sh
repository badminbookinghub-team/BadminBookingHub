#!/usr/bin/env bash
# Starts the trial environment (D-37): applies the `trial` stack, points the GitHub variables at the
# new instance, waits for the host bootstrap, deploys `main`, creates the first Admin and loads the
# starting configuration (trial:config, D-36).
# Needs: terraform, aws (signed in), gh (signed in), npm; `base` applied once; and
# trial/secrets.auto.tfvars with duckdns_token. Run from the repository root or anywhere.
set -euo pipefail

TF=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$TF/../.." && pwd)
REF=${BBH_DEPLOY_REF:-dev}

tf() { terraform -chdir="$1" "${@:2}"; }

if [ ! -f "$TF/base/terraform.tfstate" ]; then
  echo "trial-up: apply the base stack first (terraform -chdir=deploy/terraform/base apply)" >&2
  exit 1
fi

echo "== 1. Terraform: trial stack"
tf "$TF/trial" init -input=false > /dev/null
tf "$TF/trial" apply -input=false "$@"

region=$(tf "$TF/base" output -raw region)
instance=$(tf "$TF/trial" output -raw instance_id)
app_url=$(tf "$TF/trial" output -raw app_url)

echo "== 2. GitHub repository variables"
gh variable set AWS_REGION --body "$region"
gh variable set AWS_DEPLOY_ROLE_ARN --body "$(tf "$TF/base" output -raw deploy_role_arn)"
gh variable set ECR_REGISTRY --body "$(tf "$TF/base" output -raw ecr_registry)"
gh variable set EC2_INSTANCE_ID --body "$instance"
gh variable set APP_URL --body "$app_url"

# Runs a shell command on the instance through SSM and prints its output; fails if it fails.
ssm_run() {
  local id status
  id=$(aws ssm send-command --region "$region" --instance-ids "$instance" \
    --document-name AWS-RunShellScript --comment "$1" \
    --parameters "$(jq -n --arg c "$2" '{commands: [$c], executionTimeout: ["1800"]}')" \
    --query Command.CommandId --output text)
  for _ in $(seq 1 180); do
    sleep 10
    status=$(aws ssm get-command-invocation --region "$region" --command-id "$id" \
      --instance-id "$instance" --query Status --output text 2> /dev/null || echo Pending)
    case "$status" in Pending | InProgress | Delayed) continue ;; *) break ;; esac
  done
  aws ssm get-command-invocation --region "$region" --command-id "$id" --instance-id "$instance" \
    --query '[StandardOutputContent, StandardErrorContent]' --output text | tail -20
  [ "$status" = Success ]
}

echo "== 3. Waiting for the SSM agent and the host bootstrap"
for _ in $(seq 1 60); do
  online=$(aws ssm describe-instance-information --region "$region" \
    --filters "Key=InstanceIds,Values=$instance" --query 'InstanceInformationList[0].PingStatus' \
    --output text 2> /dev/null || true)
  [ "$online" = Online ] && break
  sleep 10
done
ssm_run "bbh bootstrap" "cloud-init status --wait > /dev/null; grep -q 'bbh bootstrap finished' /var/log/bbh-bootstrap.log || { tail -40 /var/log/bbh-bootstrap.log; exit 1; }"

echo "== 4. Deploying $REF"
# `gh workflow run deploy.yml` only works once deploy.yml is on the default branch, so re-run the
# deploy job of the latest CI run on $REF instead (it deploys the commit that CI tested).
run=$(gh run list --workflow ci.yml --branch "$REF" --event push --limit 1 \
  --json databaseId --jq '.[0].databaseId')
job=$(gh run view "$run" --json jobs --jq '.jobs[] | select(.name | startswith("deploy")) | .databaseId')
gh run rerun "$run" --job "$job"
sleep 15
gh run watch "$run" --exit-status --interval 20 > /dev/null
sha=$(gh run view "$run" --json headSha --jq .headSha)

echo "== 5. First Admin (create-admin, module 13)"
registry=$(tf "$TF/base" output -raw ecr_registry)
ssm_run "bbh create-admin" "cd /opt/bbh && IMAGE_TAG=$sha ECR_REGISTRY=$registry docker compose -p bbh --env-file .env -f docker-compose.prod.yml run --rm create-admin"

echo "== 6. Starting configuration (trial:config, D-36)"
BBH_URL=$app_url BBH_ADMIN_EMAIL=$(tf "$TF/trial" output -raw admin_email) \
  BBH_ADMIN_PASSWORD=$(tf "$TF/trial" output -raw admin_password) \
  npm --prefix "$ROOT" run -s trial:config -w @bbh/api

echo "Trial is up: $app_url"
echo "Admin: $(tf "$TF/trial" output -raw admin_email) (PA4 Table 2.5-B password)"
