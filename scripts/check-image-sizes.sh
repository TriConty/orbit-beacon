#!/usr/bin/env sh
# Fails if an image is bigger than its limit (unpacked filesystem size in MB)
set -eu
export MSYS_NO_PATHCONV=1   # stops Git Bash on Windows rewriting "/"
fail=0

check() {
  out=$(docker run --rm --user 0 --entrypoint du "$1" -sxk /)
  mb=$(( (${out%%[!0-9]*} + 512) / 1024 ))
  if [ "$mb" -le "$2" ]; then
    echo "OK    $1: ${mb} MB (limit $2 MB)"
  else
    echo "FAIL  $1: ${mb} MB (limit $2 MB)"
    fail=1
  fi
}

check "${API_IMAGE:-orbit-beacon-api}" 200
check "${WORKER_IMAGE:-orbit-beacon-worker}" 200
check "${FRONTEND_IMAGE:-orbit-beacon-frontend}" 70
check "${NGINX_IMAGE:-orbit-beacon-nginx}" 70
exit $fail
