#!/usr/bin/env bash
# Executa a bateria de testes da esteira Bronze -> Prata -> Ouro contra uma CÓPIA do banco.
#
#   run.sh [banco] [arquivo.sql ...]
#
#   banco   número da cópia exclusiva (ex.: 6 => ~/projetos/_tmp/claude/pp_0812/qw.sh 6) ou nome de banco
#           (ex.: restore_w6, vai direto pelo docker exec). Sem argumento: "qw.sh 6".
#   arquivo se omitido, roda todos os NN_*.sql da pasta, em ordem.
#
# Variáveis:
#   PSQL_CMD   comando psql completo (lê SQL da entrada padrão); sobrepõe o "banco".
#   CONTAINER  container do Postgres quando o "banco" é um nome (padrão: restore_promo_gifts_v4_backup_2026_12_02_100252).
#   APLICAR    arquivos .sql (migrations de PRs ainda não aplicadas) aplicados DENTRO da transação de cada teste,
#              antes dos cenários, para validar o "depois". Nunca vão para o banco: cada teste termina em ROLLBACK.
#
# Cada arquivo roda em BEGIN ... ROLLBACK e imprime linhas "PASS|FAIL|SKIP | fornecedor | cenário | detalhe".
# Este script nunca grava nada no banco. Código de saída: 0 sem FAIL, 1 com FAIL, 2 erro de execução.
set -u
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
QW="${QW:-$HOME/projetos/_tmp/claude/pp_0812/qw.sh}"
CONTAINER="${CONTAINER:-restore_promo_gifts_v4_backup_2026_12_02_100252}"
BANCO="${1:-6}"
[ $# -ge 1 ] && shift

if [ -n "${PSQL_CMD:-}" ]; then
  read -r -a PSQL <<<"$PSQL_CMD"
elif [[ "$BANCO" =~ ^[0-9]+$ ]]; then
  PSQL=("$QW" "$BANCO")
else
  PSQL=(docker exec -i "$CONTAINER" psql -U supabase_admin -d "$BANCO" -X -q)
fi

if [ $# -gt 0 ]; then ARQS=("$@"); else mapfile -t ARQS < <(cd "$DIR" && ls [0-9][0-9]_*.sql); fi

# Expande "\ir _lib.sql" no texto (o psql roda dentro do container e não enxerga esta pasta).
# Se APLICAR estiver definido, as migrations entram antes da biblioteca, sem BEGIN/COMMIT próprios.
expande() {
  awk -v dir="$DIR" -v aplicar="${APLICAR:-}" '
    function emite(f,   l, up) {
      while ((getline l < f) > 0) {
        up = toupper(l); gsub(/[ \t\r]/, "", up)
        if (up == "BEGIN;" || up == "COMMIT;" || up == "STARTTRANSACTION;") continue
        print l
      }
      close(f)
    }
    /^\\ir[ \t]+_[a-z_]+\.sql[ \t]*$/ {
      if ($2 == "_lib.sql") {
        n = split(aplicar, a, " ")
        for (i = 1; i <= n; i++) if (a[i] != "") emite(a[i])
      }
      emite(dir "/" $2); next
    }
    # Outros "\ir <caminho>.sql" (ex.: migration reexecutada pelos testes 32 e 33): caminho relativo a esta pasta.
    /^\\ir[ \t]+[^ \t]+\.sql[ \t]*$/ {
      f = dir "/" $2
      if ((getline l < f) < 0) { printf "DO $ir$ BEGIN RAISE EXCEPTION %crun.sh: \\\\ir não encontrou %s%c; END $ir$;\n", 39, $2, 39; next }
      close(f); emite(f); next
    }
    { print }
  ' "$1"
}

TMP="$(mktemp -d "${TMPDIR:-/tmp}/esteira.XXXXXX")"
trap 'rm -rf "$TMP"' EXIT
: >"$TMP/todas.txt"
rc=0
for f in "${ARQS[@]}"; do
  [ -f "$f" ] || f="$DIR/$f"
  nome="$(basename "$f")"
  # seguro: o arquivo precisa terminar em ROLLBACK e nunca ter COMMIT
  if grep -qiE '^[[:space:]]*COMMIT[[:space:]]*;' "$f" || ! grep -qiE '^[[:space:]]*ROLLBACK[[:space:]]*;' "$f"; then
    echo "ERRO|$nome|arquivo sem ROLLBACK ou com COMMIT: recusado" >&2; rc=2; continue
  fi
  if [ -n "${APLICAR:-}" ] && grep -qiE '^[[:space:]]*COMMIT[[:space:]]*;' ${APLICAR}; then
    echo "ERRO|APLICAR contém COMMIT: recusado" >&2; exit 2
  fi
  expande "$f" | "${PSQL[@]}" >"$TMP/$nome.out" 2>"$TMP/$nome.err"
  if grep -qE '^(PASS|FAIL|SKIP)\|' "$TMP/$nome.out"; then
    grep -E '^(PASS|FAIL|SKIP)\|' "$TMP/$nome.out" | sed "s/^/$nome|/" >>"$TMP/todas.txt"
  else
    echo "ERRO|$nome|sem resultado (ver erro abaixo)" >&2; head -5 "$TMP/$nome.err" >&2; rc=2
  fi
  # erro de SQL fora dos blocos protegidos invalida o arquivo
  if grep -qE 'ERROR:' "$TMP/$nome.err"; then
    echo "AVISO|$nome|psql reportou ERROR:" >&2; grep -E 'ERROR:' "$TMP/$nome.err" | head -3 >&2
  fi
done

# Saída: arquivo|STATUS|fornecedor|cenário|detalhe
awk -F'|' '{ printf "%-4s %-10s %-34s %s\n", $2, $3, $4, $5 }' "$TMP/todas.txt"
echo "------------------------------------------------------------"
p=$(grep -c '|PASS|' "$TMP/todas.txt"); f=$(grep -c '|FAIL|' "$TMP/todas.txt"); s=$(grep -c '|SKIP|' "$TMP/todas.txt")
echo "PLACAR: PASS=$p FAIL=$f SKIP=$s (total $((p+f+s)))"
[ "$rc" -ne 0 ] && exit "$rc"
[ "$f" -gt 0 ] && exit 1
exit 0
