#!/bin/sh
# Regenerate packages/supabase/src/database.types.ts from the local Docker DB
# using postgres-meta. Requires the docker-compose.yml stack's db service to be
# running (project name defaults to nmtbeta; override with COMPOSE_PROJECT).
set -e
cd "$(dirname "$0")/.."
PROJECT="${COMPOSE_PROJECT:-nmtbeta}"
PW=$(grep '^POSTGRES_PASSWORD=' .env.docker | cut -d= -f2-)
DB_CONTAINER=$(docker compose -p "$PROJECT" --env-file .env.docker ps -q db)
if [ -z "$DB_CONTAINER" ]; then
  echo "db container for project $PROJECT is not running" >&2
  exit 1
fi
NET=$(docker inspect -f '{{range $k,$v := .NetworkSettings.Networks}}{{$k}} {{end}}' "$DB_CONTAINER" | awk '{print $1}')
OUT=packages/supabase/src/database.types.ts
TMP="$OUT.tmp"
docker run --rm --network "$NET" \
  -e PG_META_DB_URL="postgresql://postgres:$PW@db:5432/postgres" \
  -e PG_META_GENERATE_TYPES=typescript \
  -e PG_META_GENERATE_TYPES_INCLUDED_SCHEMAS=public \
  supabase/postgres-meta:v0.91.0 > "$TMP"
if ! grep -q "export type Database" "$TMP"; then
  echo "type generation failed:" >&2
  head -20 "$TMP" >&2
  rm -f "$TMP"
  exit 1
fi
mv "$TMP" "$OUT"
echo "types written to $OUT"
