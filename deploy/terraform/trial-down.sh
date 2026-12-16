#!/usr/bin/env bash
# Stops the trial environment (D-37): destroys the `trial` stack (instance, volume with the trial
# data, Elastic IP, security group) and removes EC2_INSTANCE_ID, so pushes to main skip the deploy.
# The base stack (ECR images, OIDC, roles) stays.
set -euo pipefail

TF=$(cd "$(dirname "$0")" && pwd)

terraform -chdir="$TF/trial" destroy -input=false "$@"
gh variable delete EC2_INSTANCE_ID 2> /dev/null || true
echo "Trial is down."
