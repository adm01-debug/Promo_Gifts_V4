#!/usr/bin/env bash
# Copia os dados de produção, restaura em um Postgres descartável e prova que a cópia presta.
#
# NADA SAI DAQUI: o repositório é público, então a cópia nunca vira artifact, commit ou log.
# Ela vive em uma pasta temporária e é apagada no fim, com sucesso ou erro. As mensagens dos
# programas do Postgres também não vão para o log, porque citam o conteúdo da linha que falhou.
#
# Uso:
#   PGHOST=... PGUSER=... PGPASSWORD=... PGDATABASE=... \
#   DESTINO_URL=postgres://... scripts/db/provar-copia-do-banco.sh
#
# Opcionais: PGPORT, PGSSLMODE, IMAGEM_CLIENTE (precisa ser da mesma versão do servidor, ou
# mais nova: pg_dump 16 recusa servidor 17), ARQUIVO_SCHEMAS.
set -euo pipefail

: "${PGHOST:?}" "${PGUSER:?}" "${PGPASSWORD:?}" "${PGDATABASE:?}" "${DESTINO_URL:?}"
export PGHOST PGUSER PGPASSWORD PGDATABASE DESTINO_URL
export PGPORT="${PGPORT:-5432}" PGSSLMODE="${PGSSLMODE:-require}" PGCONNECT_TIMEOUT=15
IMAGEM="${IMAGEM_CLIENTE:-postgres:17}"
ARQUIVO_SCHEMAS="${ARQUIVO_SCHEMAS:-supabase/baseline/schemas.txt}"

PASTA=$(mktemp -d)
chmod 700 "$PASTA"
trap 'rm -rf "$PASTA"' EXIT

falhar() { echo "::error::$1"; exit 1; }

# Senha só por variável de ambiente, nunca na linha de comando.
cliente() {
  docker run --rm -i --network host --user "$(id -u):$(id -g)" \
    -e PGHOST -e PGPORT -e PGUSER -e PGPASSWORD -e PGDATABASE -e PGSSLMODE -e PGCONNECT_TIMEOUT \
    -e DESTINO_URL -v "$PASTA:/copia" "$IMAGEM" "$@"
}

mapfile -t SCHEMAS < <(grep -vE '^\s*(#|$)' "$ARQUIVO_SCHEMAS")
[ "${#SCHEMAS[@]}" -gt 0 ] || falhar "Nenhum schema em $ARQUIVO_SCHEMAS."
FLAGS=()
for s in "${SCHEMAS[@]}"; do FLAGS+=("--schema=$s"); done
LISTA=$(printf "'%s'," "${SCHEMAS[@]}")
LISTA=${LISTA%,}

echo "1/4 Copiando ${#SCHEMAS[@]} schemas..."
cliente pg_dump --format=custom --compress=6 --no-owner --no-privileges "${FLAGS[@]}" -f /copia/dados.dump \
  2>"$PASTA/erros.txt" || falhar "pg_dump falhou (motivo omitido do log; rode localmente para ver)."
[ -s "$PASTA/dados.dump" ] || falhar "A cópia saiu vazia."

echo "2/4 Contando as linhas que a cópia tem..."
# Lê os blocos COPY sem gravar nem imprimir o conteúdo: só tabela e quantidade.
cliente pg_restore --data-only -f - /copia/dados.dump 2>>"$PASTA/erros.txt" | awk '
  !dentro && /^COPY / { tabela = $2; n = 0; dentro = 1; next }
  dentro && $0 == "\\." { print tabela "\t" n; dentro = 0; next }
  dentro { n++ }
' | sort > "$PASTA/na_copia.tsv"
TABELAS=$(wc -l < "$PASTA/na_copia.tsv")
LINHAS=$(awk -F'\t' '{ t += $2 } END { print t + 0 }' "$PASTA/na_copia.tsv")
[ "$TABELAS" -gt 0 ] || falhar "A cópia não tem nenhuma tabela com dados."

echo "3/4 Restaurando no banco descartável..."
# A cópia por schema não leva as extensões; sem elas, tabela com tipo de extensão não nasce.
cliente psql -X -w -At -v ON_ERROR_STOP=1 -c "
  select format('create schema if not exists %I; create extension if not exists %I with schema %I cascade;',
                n.nspname, e.extname, n.nspname)
  from pg_extension e join pg_namespace n on n.oid = e.extnamespace
  where e.extname <> 'plpgsql'" > "$PASTA/extensoes.sql" 2>>"$PASTA/erros.txt" \
  || falhar "Não deu para ler as extensões do servidor."
cliente sh -c 'exec psql "$DESTINO_URL" -X -w -q -f /copia/extensoes.sql' >/dev/null 2>>"$PASTA/erros.txt" || true
# Só estrutura e dados: chave estrangeira e índice dependem de schemas que não vão na cópia.
cliente sh -c 'pg_restore --no-owner --no-privileges --section=pre-data --section=data -d "$DESTINO_URL" /copia/dados.dump' \
  2>"$PASTA/restauracao.txt" || true
AVISOS=$(grep -c '^pg_restore: from TOC entry' "$PASTA/restauracao.txt" || true)

echo "4/4 Comparando linha a linha a quantidade por tabela..."
awk -F'\t' '{ printf "select %c%s%c || E%c\\t%c || count(*) from %s;\n", 39, $1, 39, 39, 39, $1 }' \
  "$PASTA/na_copia.tsv" > "$PASTA/contar.sql"
# Sem ON_ERROR_STOP: tabela que não restaurou aparece como ausente, e não como erro único.
cliente sh -c 'exec psql "$DESTINO_URL" -X -w -At -f /copia/contar.sql' 2>>"$PASTA/erros.txt" \
  | sort > "$PASTA/restaurado.tsv" || true
DIFERENTES=$(comm -23 "$PASTA/na_copia.tsv" "$PASTA/restaurado.tsv" | cut -f1)

NO_SERVIDOR=$(cliente psql -X -w -At -v ON_ERROR_STOP=1 -c "
  select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where c.relkind = 'r' and n.nspname in ($LISTA)
    and not exists (select 1 from pg_depend d where d.objid = c.oid and d.deptype = 'e')" 2>>"$PASTA/erros.txt") || falhar "Não deu para contar as tabelas do servidor."

echo "Tabelas no servidor: $NO_SERVIDOR | na cópia: $TABELAS | linhas na cópia: $LINHAS | objetos de estrutura que o banco descartável recusou: $AVISOS"
[ "$TABELAS" -ge "$NO_SERVIDOR" ] || falhar "Faltam $((NO_SERVIDOR - TABELAS)) tabela(s) na cópia."
if [ -n "$DIFERENTES" ]; then
  echo "Tabelas que não voltaram iguais:"
  echo "$DIFERENTES" | sed 's/^/  - /'
  falhar "A restauração não bate com a cópia."
fi
echo "::notice::Cópia restaurada e conferida: $TABELAS tabelas, $LINHAS linhas. Nada foi publicado."
