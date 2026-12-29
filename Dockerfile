FROM node:24-bookworm-slim AS base
RUN npm install --global pnpm@11.3.0

FROM base AS build
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/connectors/package.json packages/connectors/
COPY packages/factory/package.json packages/factory/
COPY packages/database/package.json packages/database/
COPY packages/contracts/package.json packages/contracts/
COPY packages/sdk/package.json packages/sdk/
RUN pnpm install --frozen-lockfile --ignore-scripts
COPY apps apps
COPY packages packages
RUN pnpm run build && CI=true pnpm install --prod --frozen-lockfile --ignore-scripts

FROM base
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /app /app
COPY scripts scripts
RUN chmod -R a+rX /app/apps /app/packages /app/scripts /app/package.json /app/pnpm-lock.yaml /app/pnpm-workspace.yaml
USER node
CMD ["node", "apps/api/server.js"]

