#!/usr/bin/env bash
# Blue-green deploy on the VM. Usage: deploy.sh <image-tag>
set -euo pipefail

TAG="${1:?usage: deploy.sh <image-tag>}"
APP=/opt/beacon
STATE="$APP/state"
mkdir -p "$STATE"

CUR=$(cat "$STATE/active-color" 2>/dev/null || echo none)
if [ "$CUR" = blue ]; then NEW=green; else NEW=blue; fi
OLD_TAG=$(cat "$STATE/last-good" 2>/dev/null || echo none)

infra() { NGINX_TAG="$TAG" docker compose -p beacon --env-file "$APP/.env" -f "$APP/compose.infra.yaml" "$@"; }
app() { local color=$1 tag=$2; shift 2; COLOR="$color" TAG="$tag" docker compose -p "beacon-$color" --env-file "$APP/.env" -f "$APP/compose.app.yaml" "$@"; }

point_nginx_at() {
  printf 'set $api http://api-%s:3000;\nset $web http://frontend-%s:8080;\n' "$1" "$1" > "$STATE/active-upstream.inc"
  docker exec beacon-nginx nginx -t
  docker exec beacon-nginx nginx -s reload
}

smoke() {
  for i in $(seq 1 10); do
    if curl -fsS --max-time 3 http://127.0.0.1/health > /dev/null \
       && curl -fsS --max-time 3 http://127.0.0.1/version | grep -q "\"commit\":\"$TAG\""; then
      return 0
    fi
    sleep 2
  done
  return 1
}

[ -f "$STATE/active-upstream.inc" ] || printf 'set $api http://api-blue:3000;\nset $web http://frontend-blue:8080;\n' > "$STATE/active-upstream.inc"
chmod 644 "$STATE/active-upstream.inc"

# shared services start once; set FORCE_NGINX=1 to roll out a new nginx image (brief edge restart)
if [ -z "$(docker ps -q -f name=^beacon-nginx$ -f status=running)" ] || [ "${FORCE_NGINX:-0}" = 1 ]; then
  echo "== starting shared services (postgres, redis, nginx)"
  infra pull
  infra up -d --wait --wait-timeout 120
fi

echo "== deploying $TAG as $NEW (active: $CUR, last good: $OLD_TAG)"
app "$NEW" "$TAG" pull
if ! app "$NEW" "$TAG" up -d --wait --wait-timeout 120; then
  echo "!! $NEW never became healthy; $CUR keeps serving"
  app "$NEW" "$TAG" logs --tail 30 || true
  app "$NEW" "$TAG" down || true
  exit 1
fi

precheck() {
  for i in $(seq 1 10); do
    if docker exec beacon-nginx wget -q -T 3 -O /dev/null "http://api-$NEW:3000/health" \
       && docker exec beacon-nginx wget -q -T 3 -O - "http://api-$NEW:3000/version" | grep -q "\"commit\":\"$TAG\""; then
      return 0
    fi
    sleep 2
  done
  return 1
}
echo "== pre-switch check of $NEW (no visitors yet)"
if ! precheck; then
  echo "!! $NEW failed the pre-switch check; $CUR keeps serving, visitors never saw it"
  app "$NEW" "$TAG" down || true
  exit 1
fi
point_nginx_at "$NEW"

if smoke; then
  echo "$OLD_TAG" > "$STATE/prev-good"
  echo "$TAG" > "$STATE/last-good"
  echo "$NEW" > "$STATE/active-color"
  if [ "$CUR" != none ]; then app "$CUR" "$OLD_TAG" down || true; fi
  echo "== DEPLOYED $TAG on $NEW"
else
  echo "!! smoke test failed on $NEW; switching back"
  if [ "$CUR" != none ]; then point_nginx_at "$CUR"; fi
  app "$NEW" "$TAG" down || true
  exit 1
fi