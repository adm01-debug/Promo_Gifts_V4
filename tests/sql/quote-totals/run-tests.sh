#!/usr/bin/env bash
# Suite das total do orcamento linha a linha num PostgreSQL descartavel (sem rede, dados em memoria).
# Roda os arquivos REAIS de migration e rollback. Nunca le DATABASE_URL.
set -euo pipefail
export SKIP_DOCKER_SHIM=1 # precisa de papeis proprios (anon, authenticated), fora do cluster compartilhado do CI
root="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo="$(cd "${root}/../../.." && pwd)"
source "${repo}/scripts/lib/missing-prerequisite.sh"
docker ps &>/dev/null || missing_prerequisite "test-quote-totals" "docker daemon nao disponivel" 1

name="promo_quote_totals_$$"
migration="${repo}/supabase/migrations/20270103130000_total_do_orcamento_linha_a_linha.sql"
rollback="${repo}/supabase/rollbacks/20270103130000_rollback.sql"
cleanup() { docker rm -f -v "${name}" >/dev/null 2>&1 || true; }
trap cleanup EXIT
docker run -d --name "${name}" --network none --tmpfs /var/lib/postgresql/data \
  -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17 >/dev/null
for _ in $(seq 1 60); do
  docker exec "${name}" psql -h 127.0.0.1 -U postgres -Atc 'select 1' &>/dev/null && break
  sleep 1
done
sql() { docker exec -i "${name}" psql -h 127.0.0.1 -U postgres -v ON_ERROR_STOP=1 -q "$@"; }

sql < "${root}/fixture.sql"
sql -1 < "${migration}"
sql -1 < "${migration}"   # reaplicavel
sql -1 -v casos="$(cat "${repo}/tests/fixtures/quote-totals-parity.json")" < "${root}/checks.sql" >/dev/null
sql -1 < "${rollback}"
sql -1 < "${rollback}"
[[ "$(sql -At -c "select to_regprocedure('public.fn_quote_somar_itens(uuid,numeric)') is null and not exists (select 1 from pg_trigger where tgname = 'trg_quotes_recalc_from_header')")" == "t" ]] \
  || { echo "rollback incompleto" >&2; exit 1; }
sql -1 < "${migration}"
echo "quote-totals: migration, reaplicacao, paridade com a tela e rollback OK"
