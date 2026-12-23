# One service: the API, which also serves the built dashboard.
FROM node:24-slim AS build
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
WORKDIR /repo
RUN corepack enable pnpm
COPY . .
RUN pnpm install --frozen-lockfile --filter "@dictai/api..." --filter "@dictai/web..."
RUN pnpm --filter @dictai/api build && pnpm --filter @dictai/web exec vite build
RUN pnpm --filter @dictai/api deploy --prod --legacy /out \
  && rm -rf /out/dist && cp -r apps/api/dist /out/dist && cp -r apps/web/dist /out/public

FROM node:24-slim
ENV NODE_ENV=production WEB_DIST=/app/public
WORKDIR /app
COPY --from=build --chown=node:node /out .
USER node
# Migrations are idempotent, so applying them on every start is safe.
CMD ["sh", "-c", "node dist/db/migrate.js && exec node dist/index.js"]
