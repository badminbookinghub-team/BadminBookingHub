# API image (spec 18 §2). Build from the repository root:
#   docker build -f deploy/api.Dockerfile -t bbh-api .
# DECISIONS D-11: Node 22 LTS.

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY src/api/package.json src/api/
COPY src/web/package.json src/web/
RUN npm ci --workspace @bbh/api --include-workspace-root
COPY src/api src/api
RUN npm run build --workspace @bbh/api

FROM node:22-alpine AS runtime
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000 \
    TZ=Asia/Ho_Chi_Minh
WORKDIR /app
COPY package.json package-lock.json ./
COPY src/api/package.json src/api/
COPY src/web/package.json src/web/
RUN npm ci --workspace @bbh/api --omit=dev && npm cache clean --force
# Same relative layout as the repository: dist/adapters/pg/migrate.js finds ../../../migrations.
COPY --from=build /app/src/api/dist src/api/dist
COPY src/api/migrations src/api/migrations
WORKDIR /app/src/api
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/v1/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "dist/server.js"]
