# Deployment (spec 18, PA3 §3.5, D-33, D-34)

One EC2 instance (c7i-flex.large, Ubuntu 24.04) runs NGINX and Certbot on the host, and the `web`, `api`
and `db` containers through Docker Compose. GitHub Actions builds the images, pushes them to ECR and
starts the deployment through SSM. There is no SSH and there are no stored AWS keys.

| File | Purpose |
|---|---|
| `api.Dockerfile`, `web.Dockerfile`, `web-nginx.conf` | Images (spec 18 §2) |
| `docker-compose.prod.yml` | Production stack, plus the `migrate` and `create-admin` tools (§3) |
| `nginx.conf` | Host NGINX template for NFR-05 (§4) |
| `ec2-bootstrap.sh` | One-time host setup (§5) |
| `duckdns-update.sh` | Keeps a DuckDNS name on this host (D-34) |
| `backup.sh` | Nightly `pg_dump`, 7 days kept (ADR-004) |
| `remote-deploy.sh` | Run on EC2 by SSM for each deployment (§6) |
| `.env.prod.example` | Template for `/opt/bbh/.env` |
| `terraform/` | AWS resources as code, and `trial-up.sh` / `trial-down.sh` (D-37) |

## AWS resources (Terraform, D-37)
Region `ap-southeast-1` (D-34). The resources are code in `terraform/`, split in two stacks. Their state stays
on the operator's machine (git-ignored).

| Stack | Resources | Lifetime |
|---|---|---|
| `terraform/base` | ECR `bbh-api` and `bbh-web` (last 10 images), GitHub OIDC provider, deploy role `bbh-github-deploy`, instance role and profile `bbh-ec2` | Applied once and kept (only image storage is billed) |
| `terraform/trial` | Security group `bbh-web` (80 and 443), Elastic IP, EC2 `c7i-flex.large` Ubuntu 24.04 with 30 GiB encrypted gp3 and IMDSv2 | Started and stopped on demand (billed by the hour) |

Once:

```sh
aws login                                   # an account allowed to manage these resources
terraform -chdir=deploy/terraform/base init
terraform -chdir=deploy/terraform/base apply
echo 'duckdns_token = "<token>"' > deploy/terraform/trial/secrets.auto.tfvars   # git-ignored
```

Start the trial (about 15 minutes): `deploy/terraform/trial-up.sh`. It applies `trial`, sets the GitHub
variables, waits for the host bootstrap, deploys `main`, creates the first Admin `admin@example.com` / `abc12345` (PA4 Table 2.5-B) and runs `trial:config`
(D-36).

Stop it: `deploy/terraform/trial-down.sh`. The database goes with the instance. While the trial is off,
pushes to `main` skip the deploy job. Let's Encrypt allows 5 certificates for the same name per week.

## GitHub (once)
- **Environment `production`:** deployment branches limited to `main`.
- **Repository variables:** `AWS_REGION`, `AWS_DEPLOY_ROLE_ARN`, `ECR_REGISTRY` (`<account>.dkr.ecr.<region>.amazonaws.com`), `EC2_INSTANCE_ID` and `APP_URL` (`https://<domain>`).
- **Branch protection (D-10):** on `main`, require a pull request and the `verify` and `docker-images` checks of CI.

## Host bootstrap (by hand, without Terraform)
1. Copy the `deploy/` folder to the instance.
2. Write `/opt/bbh/.env` from `.env.prod.example`:
   - mode 600;
   - a long random `POSTGRES_PASSWORD`;
   - `DUCKDNS_TOKEN` only for a DuckDNS name.
3. Run `sudo ./ec2-bootstrap.sh`. It installs the packages, updates DuckDNS, gets the Let's Encrypt certificate, installs the NGINX site and sets up the backup.

## Deployments
A push to `main` runs CI. When CI succeeds, `deploy.yml`:
- builds the images at that commit and pushes them to ECR;
- runs `remote-deploy.sh` through SSM, which pulls the images, migrates, restarts the containers and waits for the health check;
- checks `${APP_URL}/api/v1/health`.

`workflow_dispatch` redeploys the current commit.

## First Admin (once, after the first deployment)
Run through SSM or a shell on the instance:

```sh
cd /opt/bbh
IMAGE_TAG=<deployed sha> ECR_REGISTRY=<registry> docker compose -p bbh --env-file .env \
  -f docker-compose.prod.yml run --rm \
  -e ADMIN_FULL_NAME='…' -e ADMIN_PHONE='09…' -e ADMIN_EMAIL='…' -e ADMIN_PASSWORD='…' create-admin
```

## Restore a backup

```sh
docker exec -i "$(docker ps -q --filter label=com.docker.compose.service=db)" \
  pg_restore -U bbh -d bbh --clean --if-exists < /var/backups/bbh/bbh-<stamp>.dump
```
