#!/bin/sh
# Run scripts/db-security-check.sql against a local Docker DB.
#   COMPOSE_PROJECT=nmtbeta scripts/db-security-check.sh
#   COMPOSE_PROJECT=nmtrel COMPOSE_FILE=docker-compose.prod.yml ENV_FILE=/path/test.env scripts/db-security-check.sh
# Exits non-zero if any check FAILs. Makes no persistent changes (rollback).
set -e
cd "$(dirname "$0")/.."
PROJECT="${COMPOSE_PROJECT:-nmtbeta}"
ENV_FILE="${ENV_FILE:-.env.docker}"
DC="docker compose -p $PROJECT -f ${COMPOSE_FILE:-docker-compose.yml} --env-file $ENV_FILE"
fail=0

OUT=$(mktemp)
if $DC exec -T db psql -U postgres -d postgres -X -q -t -A -v ON_ERROR_STOP=1 -f - < scripts/db-security-check.sql >"$OUT" 2>&1; then
  :
else
  fail=1
fi
grep -v '^$' "$OUT" || true
rm -f "$OUT"

# authenticator (PostgREST login role) must accept POSTGRES_PASSWORD over TCP,
# i.e. db-init synced it (the old bootstrap hard-coded 'postgres').
PW=$(grep '^POSTGRES_PASSWORD=' "$ENV_FILE" | cut -d= -f2-)
if $DC exec -T -e PGPASSWORD="$PW" db psql -h db -U authenticator -d postgres -X -tAc "select 1" >/dev/null 2>&1; then
  echo "PASS  authenticator login with POSTGRES_PASSWORD"
else
  echo "FAIL  authenticator login with POSTGRES_PASSWORD"
  fail=1
fi
if [ "$PW" != "postgres" ]; then
  if $DC exec -T -e PGPASSWORD=postgres db psql -h db -U authenticator -d postgres -X -tAc "select 1" >/dev/null 2>&1; then
    echo "FAIL  authenticator still accepts the default password"
    fail=1
  else
    echo "PASS  authenticator rejects the default password"
  fi
fi

if [ "$fail" -ne 0 ]; then
  echo "db-security-check: FAILED" >&2
  exit 1
fi
echo "db-security-check: all checks passed"
