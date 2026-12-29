#!/usr/bin/env bash
# Testes de permissão contra o ESQUEMA REAL: baseline de produção + migrations posteriores,
# num Postgres descartável (pg-descartavel). Cada arquivo NN_*.sql roda em transação e desfaz tudo.
#
#   tests/sql/esquema-real/run.sh                    # sobe o banco, carrega, testa e apaga
#   MANTER=1 tests/sql/esquema-real/run.sh           # não apaga (imprime PGURL para reusar)
#   PGURL=postgresql://supabase_admin@127.0.0.1:PORTA/postgres run.sh 02_*.sql   # banco já carregado
#
# Nunca aponte PGURL para um banco real. Saída 0 sem FAIL, 1 com FAIL, 2 erro de execução.
set -u
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$DIR/../../.." && pwd)"
IMAGEM="${IMAGEM:-supabase/postgres:17.6.1.171}"
export PGPASSWORD="${PGPASSWORD:-postgres}"
NOME=""

apagar() { [ -n "$NOME" ] && [ -z "${MANTER:-}" ] && pg-descartavel apagar "$NOME" >/dev/null; }
trap apagar EXIT

carrega() {
  psql "$PGURL" -X -q -v ON_ERROR_STOP=1 -f "$DIR/preparo.sql" || return 1
  local base ledger log
  base="$(ls "$REPO"/supabase/baseline/*_baseline_schema.sql | sort | tail -1)"
  ledger="${base%_baseline_schema.sql}_ledger_versions.json"
  log="$(mktemp)"
  psql "$PGURL" -X -q -f "$base" >"$log" 2>&1
  # Migrations que o baseline ainda não contém. Falha de uma delas é tolerada (algumas dependem
  # de dados de produção), mas sempre impressa: o esquema testado fica sem ela.
  local f
  for f in $(python3 -I -c '
import json, os, re, sys
ledger = json.load(open(sys.argv[1]))["versions"]
vistas = {str(v.get("version") if isinstance(v, dict) else v) for v in ledger}
for nome in sorted(os.listdir(sys.argv[2])):
    m = re.match(r"^(\d+)_.+\.sql$", nome)
    if m and m.group(1) not in vistas and m.group(1) > "20261200000000":
        print(os.path.join(sys.argv[2], nome))
' "$ledger" "$REPO/supabase/migrations"); do
    psql "$PGURL" -X -q -v ON_ERROR_STOP=1 -1 -f "$f" >"$log" 2>&1 ||
      echo "AVISO migration não carregada: $(basename "$f"): $(grep -m1 ERROR "$log" | sed 's/^psql:[^ ]* //')"
  done
  rm -f "$log"
}

if [ -z "${PGURL:-}" ]; then
  command -v pg-descartavel >/dev/null || { echo "ERRO: sem PGURL e sem pg-descartavel" >&2; exit 2; }
  NOME="esquema-real-$$"
  url="$(pg-descartavel subir --imagem "$IMAGEM" --nome "$NOME" --horas 2 --tamanho 4g --so-url)" || exit 2
  PGURL="${url/postgres:postgres@/supabase_admin@}"
  for _ in $(seq 1 60); do psql "$PGURL" -Atc 'select 1 from auth.users limit 0' >/dev/null 2>&1 && break; sleep 1; done
  sleep 3
  carrega || exit 2
  [ -n "${MANTER:-}" ] && echo "PGURL=$PGURL"
fi

# O dump não traz as políticas de storage: 03_*.sql refaz, dentro da própria transação, tudo o que
# as migrations declaram sobre storage.
TMP="$(mktemp -d)"
trap 'apagar; rm -rf "$TMP"' EXIT
grep -l 'storage\.\(objects\|buckets\)' "$REPO"/supabase/migrations/*.sql | sort | while read -r f; do
  sed -E 's/^[[:space:]]*(BEGIN|COMMIT|ROLLBACK|START TRANSACTION)[[:space:]]*;//I' "$f"
  printf '\n;\n'
done >"$TMP/storage.sql"

if [ $# -gt 0 ]; then ARQS=("$@"); else ARQS=("$DIR"/[0-9][0-9]_*.sql); fi
rc=0 passou=0 falhou=0
for f in "${ARQS[@]}"; do
  [ -f "$f" ] || f="$DIR/$f"
  saida="$(cd "$DIR" && psql "$PGURL" -X -q -At -v ON_ERROR_STOP=1 -v storage="$TMP/storage.sql" -f "$f" 2>/dev/null)" || {
    echo "ERRO $(basename "$f"): rode psql \"\$PGURL\" -f $f para ver"
    rc=2
    continue
  }
  linhas="$(grep -E '^(PASS|FAIL)\|' <<<"$saida")"
  [ -n "$linhas" ] || { echo "ERRO $(basename "$f"): nenhuma verificação rodou"; rc=2; continue; }
  sed "s/^/$(basename "$f" .sql)|/" <<<"$linhas"
  passou=$((passou + $(grep -c '^PASS' <<<"$linhas")))
  falhou=$((falhou + $(grep -c '^FAIL' <<<"$linhas")))
done
echo "PLACAR: PASS=$passou FAIL=$falhou"
[ "$rc" -ne 0 ] && exit "$rc"
[ "$falhou" -gt 0 ] && exit 1
exit 0
