# syntax=docker/dockerfile:1

FROM oven/bun:1.5.0-alpine AS base
WORKDIR /app
COPY package.json bun.lock bunfig.toml ./
COPY patches ./patches

FROM base AS builder
RUN --mount=type=cache,id=bun-cache,target=/root/.bun/install/cache \
    bun install --frozen-lockfile
COPY . .
RUN bun run build

FROM base AS prod-deps
RUN --mount=type=cache,id=bun-cache,target=/root/.bun/install/cache \
    bun install --production --frozen-lockfile

FROM oven/bun:1.5.0-alpine AS production
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3333
WORKDIR /app
COPY --from=builder --chown=bun:bun /app/build ./
COPY --from=prod-deps --chown=bun:bun /app/node_modules ./node_modules
USER bun
EXPOSE 3333
CMD ["bun", "bin/server.js"]
