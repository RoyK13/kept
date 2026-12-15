#!/usr/bin/env bash
# Runs the pgTAP database tests against a plain Postgres, for machines without Docker.
# With Docker you can use `npx supabase test db` instead.
#
#   DATABASE_URL=postgres://kept:kept@localhost:5432/postgres scripts/db/test.sh
#
# The role in DATABASE_URL must be a superuser; a scratch database "kept_test" is created and dropped.
set -euo pipefail
cd "$(dirname "$0")/../.."
: "${DATABASE_URL:?Set DATABASE_URL to a superuser connection string}"

DB=kept_test
TEST_URL="${DATABASE_URL%/*}/$DB"

psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -q -c "drop database if exists $DB" -c "create database $DB"
psql "$TEST_URL" -X -v ON_ERROR_STOP=1 -q -f scripts/db/supabase-shim.sql
for f in supabase/migrations/*.sql; do
  echo "applying $f"
  psql "$TEST_URL" -X -v ON_ERROR_STOP=1 -q -f "$f"
done
psql "$TEST_URL" -X -v ON_ERROR_STOP=1 -q -c "create extension if not exists pgtap"

fail=0
ran=0
for f in supabase/tests/database/*.sql; do
  echo "== $f"
  out=$(psql "$TEST_URL" -X -tA -f "$f" 2>&1) || true
  echo "$out"
  ran=$((ran + 1))
  if echo "$out" | grep -qE '^(not ok|# Looks like|psql:.*ERROR)'; then fail=1; fi
  if ! echo "$out" | grep -q '^ok '; then fail=1; fi
done
psql "$DATABASE_URL" -X -q -c "drop database if exists $DB"
[ "$ran" -gt 0 ] || { echo "no test files found"; exit 1; }
[ "$fail" -eq 0 ] && echo "DB TESTS PASSED" || { echo "DB TESTS FAILED"; exit 1; }
