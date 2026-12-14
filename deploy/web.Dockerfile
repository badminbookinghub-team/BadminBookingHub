# Web image (spec 18 §2): the Vite build served by an unprivileged NGINX on port 8080.
# Build from the repository root:
#   docker build -f deploy/web.Dockerfile -t bbh-web .

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY src/api/package.json src/api/
COPY src/web/package.json src/web/
RUN npm ci --workspace @bbh/web --include-workspace-root
COPY src/web src/web
RUN npm run build --workspace @bbh/web

FROM nginxinc/nginx-unprivileged:stable-alpine AS runtime
COPY deploy/web-nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/src/web/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --retries=3 \
  CMD ["wget", "-q", "-O", "/dev/null", "http://127.0.0.1:8080/"]
