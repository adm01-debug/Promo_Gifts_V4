#!/usr/bin/env bash
# Suite do envio do orcamento ao cliente num PostgreSQL descartavel (sem rede, dados em memoria).
# Roda os arquivos REAIS de migration e rollback. Nunca le DATABASE_URL.
set -euo pipefail
export SKIP_DOCKER_SHIM=1 # precisa de papeis proprios (anon, authenticated), fora do cluster compartilhado do CI
root="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo="$(cd "${root}/../../.." && pwd)"
source "${repo}/scripts/lib/missing-prerequisite.sh"
docker ps &>/dev/null || missing_prerequisite "test-quote-send-client" "docker daemon nao disponivel" 1

name="promo_quote_send_$$"
migration="${repo}/supabase/migrations/20270103110000_envio_orcamento_com_cadencia.sql"
rollback="${repo}/supabase/rollbacks/20270103110000_rollback.sql"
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
sql < "${repo}/supabase/migrations/20270101000000_promo_eventos.sql"
sql -1 < "${repo}/supabase/migrations/20270101000400_quote_client_sends.sql"
# em producao os destinos ja existem (desligados)
sql -c "insert into public.evento_destinos (nome, url, tipos, segredo_env, ativo)
        values ('champions', 'https://exemplo.invalid/', '{orcamento.enviado}', 'PROMO_EVENTOS_HMAC_CHAMPIONS', false) on conflict (nome) do nothing"
sql -1 < "${migration}"
sql -1 < "${migration}"   # reaplicavel
sql < "${root}/checks.sql" >/dev/null
sql -1 < "${rollback}"
sql -1 < "${rollback}"
[[ "$(sql -At -c "select to_regproc('public.enviar_orcamento_ao_cliente') is null
  and (select count(*) from public.quote_client_sends where cadencia_id = 'cad-1') = 2")" == "t" ]] \
  || { echo "rollback incompleto ou apagou envio" >&2; exit 1; }
sql -1 < "${migration}"
echo "quote-send-client: migration, reaplicacao, regras e rollback OK"
