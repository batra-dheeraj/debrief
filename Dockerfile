# One service: the API, which also serves the built dashboard.
FROM node:24-slim AS build
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
WORKDIR /repo
RUN corepack enable pnpm
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @debrief/api build && pnpm --filter @debrief/web exec vite build
# Offer the extension as a download, built for this site. Skipped unless WXT_UPLOAD_ORIGIN is set.
ARG PUBLIC_API_URL WEB_URL WXT_UPLOAD_ORIGIN
RUN if [ -n "$WXT_UPLOAD_ORIGIN" ]; then \
    WXT_API_URL="$PUBLIC_API_URL" WXT_WEB_URL="$WEB_URL" pnpm --filter @debrief/extension exec wxt zip \
    && mkdir -p apps/web/dist/downloads \
    && cp apps/extension/.output/*-chrome.zip apps/web/dist/downloads/debrief-extension.zip; fi
RUN pnpm --filter @debrief/api deploy --prod --legacy /out \
  && rm -rf /out/dist && cp -r apps/api/dist /out/dist && cp -r apps/web/dist /out/public

FROM node:24-slim
ENV NODE_ENV=production WEB_DIST=/app/public
WORKDIR /app
COPY --from=build --chown=node:node /out .
USER node
# Migrations are idempotent, so applying them on every start is safe.
CMD ["sh", "-c", "node dist/db/migrate.js && exec node dist/index.js"]
