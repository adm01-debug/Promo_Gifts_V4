#!/usr/bin/env bash
# Suite das regras comerciais do orcamento num PostgreSQL descartavel (sem rede, dados em memoria).
# Roda os arquivos REAIS de migration e rollback. Nunca le DATABASE_URL.
set -euo pipefail
export SKIP_DOCKER_SHIM=1 # precisa de papeis proprios (anon, authenticated), fora do cluster compartilhado do CI
root="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo="$(cd "${root}/../../.." && pwd)"
source "${repo}/scripts/lib/missing-prerequisite.sh"
docker ps &>/dev/null || missing_prerequisite "test-quote-commercial-rules" "docker daemon nao disponivel" 1

name="promo_quote_rules_$$"
migration="${repo}/supabase/migrations/20270103100000_regras_comerciais_do_orcamento.sql"
rollback="${repo}/supabase/rollbacks/20270103100000_rollback.sql"
nova="${repo}/supabase/migrations/20270105140000_orcamento_contato_e_validade.sql"
volta="${repo}/supabase/rollbacks/20270105140000_rollback.sql"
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
# a 20270105140000 exige funcoes de outras mudancas: aqui bastam substitutas
sql -c "create function public.enviar_orcamento_ao_cliente(uuid, text[], text, text, date, boolean)
          returns jsonb language sql as 'select null::jsonb';
        create function public.set_category_external_aliases_updated_at() returns trigger language plpgsql as 'begin return new; end'"
corpo="select md5(prosrc) from pg_proc where oid = 'public.fn_quotes_max_validity()'::regprocedure"
original="$(sql -At -c "${corpo}")"
sql -1 < "${nova}"
sql -1 < "${nova}"   # reaplicavel
sql -1 < "${volta}"
sql -1 < "${volta}"
[[ "$(sql -At -c "${corpo}")" == "${original}" ]] \
  || { echo "desfazer da 20270105140000 nao devolveu o corpo anterior" >&2; exit 1; }
sql -1 < "${nova}"
sql < "${root}/checks.sql" >/dev/null
# com parametro alterado (checks.sql): o desfazer mantem a tabela e os valores
params="select concat_ws('|', default_discount_percent, min_order_value, min_order_mode) from public.quote_commercial_rules"
antes="$(sql -At -c "${params}")"
sql -1 < "${rollback}"
sql -1 < "${rollback}"
[[ "$(sql -At -c "${params}")" == "${antes}" ]] \
  || { echo "rollback perdeu parametro alterado" >&2; exit 1; }
[[ "$(sql -At -c "select not has_column_privilege('authenticated', 'public.quote_commercial_rules', 'min_order_mode', 'update')
  and (select max_discount_percent from public.seller_discount_limits
        where user_id = '00000000-0000-0000-0000-00000000000a') = 0")" == "t" ]] \
  || { echo "rollback incompleto com parametro alterado" >&2; exit 1; }
sql -1 < "${migration}"
[[ "$(sql -At -c "${params}")" == "${antes}" ]] \
  || { echo "reaplicacao perdeu parametro alterado" >&2; exit 1; }
# com os valores iniciais: a tabela sai
sql -c "update public.quote_commercial_rules
  set default_discount_percent = 10, min_order_value = 3500, min_order_mode = 'avisar'"
sql -1 < "${rollback}"
sql -1 < "${rollback}"
[[ "$(sql -At -c "select to_regclass('public.quote_commercial_rules') is null
  and not exists (select 1 from pg_trigger where tgname ~ 'max_validity|min_order|discount_limit_default')
  and (select max_discount_percent from public.seller_discount_limits
        where user_id = '00000000-0000-0000-0000-00000000000a') = 0")" == "t" ]] \
  || { echo "rollback incompleto" >&2; exit 1; }
sql -1 < "${migration}"

# E267: validade editavel, sobre a funcao vigente
validade="${repo}/supabase/migrations/20270106100000_validade_editavel_pelo_coordenador.sql"
desfaz="${repo}/supabase/rollbacks/20270106100000_rollback.sql"
sql -1 < "${nova}"
vigente="$(sql -At -c "${corpo}")"
sql -1 < "${validade}"
sql -1 < "${validade}"   # reaplicavel
sql < "${root}/checks-validade.sql" >/dev/null
sql -1 < "${desfaz}"
sql -1 < "${desfaz}"
[[ "$(sql -At -c "${corpo}")" == "${vigente}" ]] \
  || { echo "desfazer da 20270106100000 nao devolveu o corpo anterior" >&2; exit 1; }
[[ "$(sql -At -c "select validity_days = 7 and not has_column_privilege('authenticated', 'public.quote_commercial_rules', 'validity_days', 'update')
  from public.quote_commercial_rules")" == "t" ]] \
  || { echo "desfazer da 20270106100000 incompleto" >&2; exit 1; }
sql -1 < "${validade}"

echo "quote-commercial-rules: migration, reaplicacao, regras, validade editavel e rollback OK"
