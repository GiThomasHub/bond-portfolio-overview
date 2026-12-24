#!/usr/bin/env bash
# Spielt alle Migrationen in eine frische Datenbank ein und prüft die Zugriffsregeln.
# Braucht ein laufendes Postgres 16+ und psql; Verbindung über die üblichen PG*-Variablen.
set -euo pipefail
cd "$(dirname "$0")/.."
db="bpo_test_$$"
psql -v ON_ERROR_STOP=1 -qd postgres -c "create database $db"
trap 'psql -qd postgres -c "drop database if exists $db" >/dev/null' EXIT
run() { PGOPTIONS="--client-min-messages=warning -c role=$1" psql -v ON_ERROR_STOP=1 -X -q -d "$db" -o /dev/null -f "$2"; }
run none supabase/tests/local_stub.sql
for f in supabase/migrations/*.sql; do echo "Migration: $f"; run migrator "$f"; done
run none supabase/tests/rls.sql
echo "Zugriffsregeln: alle Tests bestanden"
