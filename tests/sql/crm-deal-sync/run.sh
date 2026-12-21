#!/usr/bin/env bash
# Suite do envio do or?amento ao CRM interno (substituto do Bitrix24) num
# PostgreSQL descart?vel. Nunca usa DATABASE_URL nem credencial de produ??o:
# o cluster nasce vazio. Roda o arquivo REAL de migration (lido do reposit?rio,
# n?o copiado) para que o que ? testado seja o que vai para a produ??o.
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
for _ in $(seq 1 60); do
  if docker exec "${name}" pg_isready -U postgres -d crm_deal_test &>/dev/null; then break; fi
  sleep 1
done
docker exec "${name}" pg_isready -U postgres -d crm_deal_test >/dev/null

{ cat "${root}/fixture.sql"; echo; cat "${migration}"; echo; cat "${root}/checks.sql"; } > /tmp/_crm_deal_suite.sql
docker cp /tmp/_crm_deal_suite.sql "${name}":/tmp/suite.sql >/dev/null
docker exec -e PGPASSWORD="${pw}" "${name}" \
  psql -U postgres -d crm_deal_test -v ON_ERROR_STOP=1 -q -f /tmp/suite.sql

echo "crm-deal-sync: OK"
