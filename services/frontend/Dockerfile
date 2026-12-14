
# Stage 1: Build frontend files
FROM node:22.21.1-alpine3.22 AS build

WORKDIR /app

COPY src ./src
COPY build.js ./

RUN node build.js


# Stage 2: Runtime
FROM node:22.21.1-alpine3.22 AS runtime

ENV NODE_ENV=production

WORKDIR /app

COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node serve.js ./

USER node

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD ["node", "-e", "fetch('http://127.0.0.1:8080/').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]

CMD ["node", "serve.js"]
