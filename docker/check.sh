#!/bin/bash
# In-house fork: run inside the dev container (docker/docker-compose.check.yml), from /usr/src/app.
#   docker/check.sh api    rebuild the server, regenerate the OpenAPI spec and the TypeScript SDK
#   docker/check.sh server type-check, lint and unit-test the server
#   docker/check.sh web    svelte-check and type-check the web
#   docker/check.sh weblint lint the web (slow, memory-hungry: run it alone)
#   docker/check.sh all    api, then server and web
# Each step prints OK/FAIL and, on failure, the end of its log (/tmp/<step>.log).
set -o pipefail
cd /usr/src/app
failed=0

step() {
  local name=$1
  shift
  local started=$SECONDS
  if "$@" >"/tmp/$name.log" 2>&1; then
    echo "OK   $name $((SECONDS - started))s"
  else
    echo "FAIL $name $((SECONDS - started))s (tail of /tmp/$name.log)"
    tail -${TAIL:-40} "/tmp/$name.log"
    failed=1
  fi
}

api() {
  step server-build bash -c "cd server && pnpm build"
  step open-api-spec bash -c "cd server && node ./dist/bin/sync-open-api.js"
  step sdk-generate mise exec npm:oazapfts -- oazapfts --optimistic --argumentStyle=object --useEnumType --allSchemas open-api/immich-openapi-specs.json packages/sdk/src/fetch-client.ts
  step sdk-build pnpm --filter @immich/sdk build
}

server() {
  step server-check bash -c "cd server && pnpm check"
  step server-lint bash -c "cd server && pnpm lint"
  step server-test bash -c "cd server && pnpm test --run"
}

web() {
  step web-svelte bash -c "cd web && pnpm check:svelte"
  step web-ts bash -c "cd web && pnpm check:typescript"
}

weblint() {
  step web-lint bash -c "cd web && pnpm exec eslint . --max-warnings 0 --concurrency 1"
}

case "${1:-all}" in
  api) api ;;
  server) server ;;
  web) web ;;
  weblint) weblint ;;
  all) api && server && web ;;
  *) echo "usage: docker/check.sh [api|server|web|weblint|all]" && exit 2 ;;
esac
exit $failed
