FROM nginxinc/nginx-unprivileged:1.30.6-alpine
USER root
RUN apk upgrade --no-cache && apk del --no-cache nginx-module-geoip nginx-module-image-filter nginx-module-njs nginx-module-xslt && apk add --no-cache -X https://nginx.org/packages/alpine/v$(cut -d. -f1,2 /etc/alpine-release)/main nginx=1.30.9-r1
USER 101
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY active-upstream.inc /etc/nginx/active-upstream.inc
COPY error.html /usr/share/nginx/html/error.html
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --retries=3 CMD wget -q -O /dev/null http://127.0.0.1:8080/nginx-health || exit 1
