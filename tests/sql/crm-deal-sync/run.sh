#!/usr/bin/env bash
# Suite do envio do orcamento ao CRM interno (substituto do Bitrix24) num
# PostgreSQL descartavel. Nunca usa DATABASE_URL nem credencial de producao:
# o cluster nasce vazio. Roda o arquivo REAL de migration (lido do repositorio,
# nao copiado) para que o que e testado seja o que vai para a producao.
set -euo pipefail
source "$(cd "$(dirname "${BASH_SOURCE[0]}")/../../../scripts" && pwd)/lib/missing-prerequisite.sh"

if ! docker ps &>/dev/null; then
  missing_prerequisite "test-crm-deal-sync" "docker daemon nao disponivel" 1
fi

readonly name="promo_crm_deal_sync_pg17"
readonly image="postgres:17.6"
readonly root="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
readonly repo="$(cd "${root}/../../.." && pwd)"
readonly migration="${repo}/supabase/migrations/20261221120000_crm_deals_quote_sync.sql"
readonly pw="crm_deal_test_only"

cleanup() { docker rm -f "${name}" >/dev/null 2>&1 || true; }
trap cleanup EXIT
cleanup

if [[ ! -f "${migration}" ]]; then
  echo "migration ausente: ${migration}" >&2
  exit 1
fi

docker create --name "${name}" --label promo.suite=crm-deal-sync \
  -e POSTGRES_PASSWORD="${pw}" -e POSTGRES_DB=crm_deal_test \
  -v "${root}:/suite:ro" "${image}" >/dev/null

docker start "${name}" >/dev/null
ready=0
for _ in $(seq 1 90); do
  if docker exec -e PGPASSWORD="${pw}" "${name}" \
       psql -U postgres -d crm_deal_test -Atc 'select 1' &>/dev/null; then
    ready=1
    break
  fi
  sleep 1
done
if [[ "${ready}" != "1" ]]; then
  echo "postgres descartavel nao subiu em 90s" >&2
  exit 1
fi

{ cat "${root}/fixture.sql"; echo; cat "${migration}"; echo; cat "${root}/checks.sql"; } > /tmp/_crm_deal_suite.sql
docker cp /tmp/_crm_deal_suite.sql "${name}":/tmp/suite.sql >/dev/null
docker exec -e PGPASSWORD="${pw}" "${name}" \
  psql -U postgres -d crm_deal_test -v ON_ERROR_STOP=1 -q -f /tmp/suite.sql

echo "crm-deal-sync: OK"