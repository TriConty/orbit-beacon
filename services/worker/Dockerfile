# Stage 1: Install production dependencies
FROM node:22.21.1-alpine3.22 AS dependencies

WORKDIR /app

COPY package.json package-lock.json ./

RUN npm ci --omit=dev && npm cache clean --force


# Stage 2: Production runtime
FROM node:22.21.1-alpine3.22 AS runtime

ENV NODE_ENV=production

WORKDIR /app

# Copy installed dependencies
COPY --from=dependencies --chown=node:node /app/node_modules ./node_modules

# Copy application files
COPY --chown=node:node package.json package-lock.json ./
COPY --chown=node:node src ./src

# Run as a non-root user
USER node

# Check PostgreSQL and Redis connectivity
HEALTHCHECK --interval=30s --timeout=10s --start-period=10s --retries=3 \
  CMD ["node", "src/healthcheck.js"]

# Start the worker
CMD ["node", "src/index.js"]