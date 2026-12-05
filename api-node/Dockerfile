# syntax=docker/dockerfile:1
#
# Three stages, one small runtime image:
#   build     → full install + `tsc` → dist/
#   prod-deps → production dependencies only (no TypeScript, Vitest, Oxlint, ...)
#   runtime   → slim Node + dist/ + prod node_modules, running as a non-root user
#
# Build from api-node/:  docker build -t api-node .

ARG NODE_VERSION=26

FROM node:${NODE_VERSION}-slim AS base
# Same pnpm as package.json "packageManager", so the lockfile is read identically.
RUN npm install --global pnpm@11.21.0
WORKDIR /app
# Copy only the manifests first: this layer (and the install below) stays cached until
# dependencies change, so editing src/ doesn't trigger a full reinstall.
COPY package.json pnpm-lock.yaml ./

FROM base AS build
RUN pnpm install --frozen-lockfile
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN pnpm build

FROM base AS prod-deps
RUN pnpm install --frozen-lockfile --prod

FROM node:${NODE_VERSION}-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
# "type": "module" in package.json is what makes Node treat dist/*.js as ES modules.
COPY package.json ./
# The base image ships a `node` user; never run a network service as root.
USER node
EXPOSE 8000
# The slim image has no curl, but Node has fetch(). Liveness only: no database check.
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:8000/healthz').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
# Exec form (a JSON array): Node runs as PID 1 and receives SIGTERM directly from
# `docker stop`. Shell form (`CMD node ...`) would put /bin/sh in between, which does not
# forward the signal, and the container would only stop when SIGKILLed after 10 s.
CMD ["node", "--enable-source-maps", "dist/main.js"]
