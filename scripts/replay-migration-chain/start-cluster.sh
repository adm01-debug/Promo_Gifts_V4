#!/bin/bash
# Sobe um cluster PostgreSQL local descartavel para o replay das migrations.
# Nao toca em nenhum banco Supabase. Roda como root (precisa de `su postgres`).
set -euo pipefail

PGROOT="${PGREPLAY_DIR:-/tmp/pgreplay}"
PORT="${PGREPLAY_PORT:-55432}"
PGBIN="${PGBIN:-/usr/lib/postgresql/17/bin}"

"$PGBIN/pg_ctl" --version >/dev/null

su postgres -c "$PGBIN/pg_ctl -D $PGROOT/data stop -m fast" >/dev/null 2>&1 || true
rm -rf "$PGROOT/data" "$PGROOT/sql"
mkdir -p "$PGROOT/data" "$PGROOT/sql" "$PGROOT/sock" "$PGROOT/log"
chown -R postgres:postgres "$PGROOT"

su postgres -c "$PGBIN/initdb -D $PGROOT/data -U postgres --auth=trust --encoding=UTF8 --locale=C" >/dev/null
su postgres -c "$PGBIN/pg_ctl -D $PGROOT/data -l $PGROOT/log/pg.log \
  -o \"-k $PGROOT/sock -p $PORT -c listen_addresses=''\" start" >/dev/null
sleep 2

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
for f in bootstrap.sql extra.sql; do
  cp "$HERE/$f" "$PGROOT/sql/$f"
  chown postgres:postgres "$PGROOT/sql/$f"
done

echo "cluster de pe em $PGROOT/sock:$PORT"
echo "proximo passo: python3 $HERE/truth.py && python3 $HERE/rebuild.py"
