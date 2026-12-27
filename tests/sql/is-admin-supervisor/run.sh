#!/usr/bin/env bash
# Teste da migration 20261224230000_is_admin_sem_supervisor num Postgres DESCARTÁVEL (nunca produção).
# Uso: tests/sql/is-admin-supervisor/run.sh <dir dos binários do Postgres> <pasta de trabalho nova>
#   ex.: run.sh /usr/lib/postgresql/16/bin ~/projetos/_tmp/claude/is-admin-pg16/run1
# Sobe um cluster próprio (initdb na pasta dada, só socket Unix, porta alta), aplica a fixture, roda os casos
# ANTES, aplica a migration real 2 vezes, roda os casos DEPOIS, aplica o rollback e compara com
# expected-before/after.txt (o rollback precisa reproduzir expected-before.txt).
# A pasta de trabalho não é apagada no fim (fica para inspeção).
set -euo pipefail
PG_BIN=${1:?informe o diretório dos binários do Postgres}
WORK=${2:?informe uma pasta de trabalho nova}
PORT=${PORT:-55432}
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../../.." && pwd)
MIG="$ROOT/supabase/migrations/20261224230000_is_admin_sem_supervisor.sql"
RB="$ROOT/supabase/rollbacks/20261224230000_rollback.sql"
unset PGHOST PGPORT PGUSER PGDATABASE PGPASSWORD PGOPTIONS DATABASE_URL SUPABASE_DB_URL
[ -e "$WORK" ] && { echo "pasta de trabalho já existe: $WORK" >&2; exit 2; }
mkdir -p "$WORK"
"$PG_BIN/initdb" -D "$WORK/data" -A trust -U postgres --no-sync >"$WORK/initdb.log"
"$PG_BIN/pg_ctl" -D "$WORK/data" -w -l "$WORK/server.log" \
  -o "-c listen_addresses='' -k $WORK -p $PORT -c fsync=off" start >/dev/null
trap '"$PG_BIN/pg_ctl" -D "$WORK/data" -m fast stop >/dev/null' EXIT
psql() { "$PG_BIN/psql" -h "$WORK" -p "$PORT" -U postgres -d postgres -X -q -v ON_ERROR_STOP=1 "$@"; }
psql -c 'select version()' -At
psql -f "$HERE/fixture.sql" >/dev/null
psql -A -F ' | ' -P footer=off -f "$HERE/cases.sql" >"$WORK/before.txt"
psql -f "$MIG" >/dev/null
psql -f "$MIG" >/dev/null   # segunda aplicação: precisa passar sem erro
psql -A -F ' | ' -P footer=off -f "$HERE/cases.sql" >"$WORK/after.txt"
psql -f "$RB" >/dev/null   # rollback precisa devolver o estado de antes
psql -A -F ' | ' -P footer=off -f "$HERE/cases.sql" >"$WORK/rollback.txt"
st=0
diff -u "$HERE/expected-before.txt" "$WORK/before.txt" || st=1
diff -u "$HERE/expected-after.txt" "$WORK/after.txt" || st=1
diff -u "$HERE/expected-before.txt" "$WORK/rollback.txt" || st=1
[ $st -eq 0 ] && echo "OK: antes e depois iguais ao esperado; migration aplicada 2 vezes sem erro; rollback volta ao estado de antes"
exit $st
