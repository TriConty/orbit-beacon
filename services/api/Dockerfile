FROM node:22.21.1-alpine3.22 AS dependencies

WORKDIR /app

COPY package.json package-lock.json ./

RUN npm ci --omit=dev && npm cache clean --force


FROM node:22.21.1-alpine3.22 AS runtime

ENV NODE_ENV=production

WORKDIR /app

COPY --from=dependencies --chown=node:node /app/node_modules ./node_modules

COPY --chown=node:node package.json package-lock.json ./
COPY --chown=node:node src ./src
COPY --chown=node:node migrations ./migrations

ARG GIT_SHA=unknown
ARG BUILD_TIME=unknown
ARG GITHUB_USER=unknown
ENV GIT_SHA=$GIT_SHA BUILD_TIME=$BUILD_TIME GITHUB_USER=$GITHUB_USER

USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 CMD ["node", "-e", "fetch('http://127.0.0.1:3000/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]

CMD ["node", "src/index.js"]