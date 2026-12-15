# Deployment (spec 18, PA3 §3.5, D-33, D-34)

One EC2 instance (t3.medium, Ubuntu 24.04) runs NGINX and Certbot on the host, and the `web`, `api`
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

## AWS resources (once)
Region `ap-southeast-1` (D-34).

1. **ECR:** repositories `bbh-api` and `bbh-web`, each with a lifecycle rule that keeps the last 10 images.
2. **OIDC:** identity provider `token.actions.githubusercontent.com` (audience `sts.amazonaws.com`).
3. **Deploy role `bbh-github-deploy`:**
   - Trust: the `sub` of the GitHub environment `production`.
   - This repository uses GitHub's immutable subject: `repo:badminbookinghub-team@342774796/BadminBookingHub@1417216217:environment:production`.
   - `gh api repos/<owner>/<repo>/actions/oidc/customization/sub` shows the prefix.
   - Permissions: push to the two ECR repositories, `ssm:SendCommand` on the instance and on the document `AWS-RunShellScript`, and `ssm:GetCommandInvocation`.
4. **Instance role `bbh-ec2`:** `AmazonSSMManagedInstanceCore` and `AmazonEC2ContainerRegistryReadOnly`.
5. **Security group `bbh-web`:** inbound 80 and 443 from anywhere, nothing else.
6. **EC2:**
   - t3.medium (c7i-flex.large on an AWS Free plan account, D-34), Ubuntu 24.04, 30 GiB encrypted gp3, IMDSv2 required, instance profile `bbh-ec2`.
   - An Elastic IP, so the DNS name keeps pointing at it.

## GitHub (once)
- **Environment `production`:** deployment branches limited to `main`.
- **Repository variables:** `AWS_REGION`, `AWS_DEPLOY_ROLE_ARN`, `ECR_REGISTRY` (`<account>.dkr.ecr.<region>.amazonaws.com`), `EC2_INSTANCE_ID` and `APP_URL` (`https://<domain>`).
- **Branch protection (D-10):** on `main`, require a pull request and the `verify` and `docker-images` checks of CI.

## Host bootstrap (once)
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
