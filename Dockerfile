FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-fund --no-audit
COPY src ./src
COPY tests ./tests
COPY public ./public
COPY auth ./auth
COPY server.mjs tsconfig.json vite.config.ts index.html ./
RUN npm run build && npm run build:private && npm test

FROM node:24-bookworm-slim AS base
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=5s --start-period=3s --retries=3 CMD node -e "fetch('http://127.0.0.1:3000/healthz').then(r=>process.exit(r.ok?0:1))"

FROM base AS private
ENV DATA_DIR=/data
COPY --from=build --chown=node:node /app/dist-private ./dist-private
COPY --chown=node:node server.mjs ./
COPY --chown=node:node auth ./auth
RUN mkdir -p /data && chown node:node /data
USER node
CMD ["node", "server.mjs"]

FROM base AS public
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node static.mjs ./
USER node
CMD ["node", "static.mjs"]
