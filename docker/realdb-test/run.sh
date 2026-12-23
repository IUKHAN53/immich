#!/usr/bin/env bash
# Tests the image immich-inhouse:test on a COPY of the live database. Read-only on the server; no photo files are copied.
# Usage: bash run.sh user@server   (from this folder; needs ssh access to the server that runs Immich). Afterwards: docker compose down -v; rm -f immich-live.sql.gz keys.json
set -euo pipefail
ssh -o BatchMode=yes "${1:?usage: bash run.sh user@server}" 'docker exec immich_postgres sh -c "pg_dump -U \"\$POSTGRES_USER\" -d \"\$POSTGRES_DB\" --no-owner --no-acl" | gzip -1' > immich-live.sql.gz
docker compose up -d database
until docker compose exec -T database psql -U postgres -d immich -Atc "select 1" >/dev/null 2>&1; do sleep 2; done; sleep 3
zcat immich-live.sql.gz | sed "s/SELECT pg_catalog.set_config('search_path', '', false);/SELECT pg_catalog.set_config('search_path', 'public, pg_catalog', true);/g" | docker compose exec -T database psql -U postgres -d immich -q > restore.log 2>&1
echo "restore errors: $(grep -c ERROR restore.log || true)"
python make-keys.py
docker compose up -d
until curl -fsS -m 3 http://127.0.0.1:2285/api/server/ping >/dev/null 2>&1; do sleep 2; done
# empty storage folders, so the storage page works without photo files
docker compose exec -T server sh -c 'for d in thumbs upload backups library profile encoded-video; do mkdir -p /data/$d && touch /data/$d/.immich; done'
python check.py
