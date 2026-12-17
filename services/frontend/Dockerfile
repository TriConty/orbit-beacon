# Stage 1: build the static files
FROM node:22.21.1-alpine3.22 AS build
WORKDIR /app
COPY src ./src
COPY build.js ./
RUN node build.js

# Stage 2: serve them with a small non-root Nginx
FROM nginxinc/nginx-unprivileged:1.30.6-alpine
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --retries=3 CMD wget -q -O /dev/null http://127.0.0.1:8080/ || exit 1
