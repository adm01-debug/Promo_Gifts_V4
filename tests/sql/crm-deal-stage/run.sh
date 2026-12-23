#!/usr/bin/env bash
# Suite do ciclo de vida do negocio do CRM interno (etapa manual + status do
# orcamento) num PostgreSQL descartavel. Nunca usa DATABASE_URL nem credencial
# de producao: o cluster nasce vazio. Roda os arquivos REAIS de migration
# (lidos do repositorio, nao copiados) para que o que e testado seja o que vai
# para a producao.
set -euo pipefail
source "$(cd "$(dirname "${BASH_SOURCE[0]}")/../../../scripts" && pwd)/lib/missing-prerequisite.sh"

if ! docker ps &>/dev/null; then
  missing_prerequisite "test-crm-deal-stage" "docker daemon nao disponivel" 1
fi

readonly name="promo_crm_deal_stage_pg17"
readonly image="postgres:17.6"
readonly root="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
readonly repo="$(cd "${root}/../../.." && pwd)"
readonly migration_sync="${repo}/supabase/migrations/20261221120000_crm_deals_quote_sync.sql"
readonly migration_stage="${repo}/supabase/migrations/20261227000000_crm_deal_stage_lifecycle.sql"
readonly rollback="${repo}/supabase/rollbacks/20261227000000_rollback.sql"
readonly pw="crm_deal_stage_test_only"

cleanup() { docker rm -f "${name}" >/dev/null 2>&1 || true; }
trap cleanup EXIT
cleanup

for f in "${migration_sync}" "${migration_stage}" "${rollback}"; do
  if [[ ! -f "${f}" ]]; then
    echo "arquivo ausente: ${f}" >&2
    exit 1
  fi
done

docker create --name "${name}" --label promo.suite=crm-deal-stage \
  -e POSTGRES_PASSWORD="${pw}" -e POSTGRES_DB=crm_deal_stage_test \
  -v "${root}:/suite:ro" "${image}" >/dev/null

docker start "${name}" >/dev/null
ready=0
for _ in $(seq 1 90); do
  if docker exec -e PGPASSWORD="${pw}" "${name}" \
       psql -U postgres -d crm_deal_stage_test -Atc 'select 1' &>/dev/null; then
    ready=1
    break
  fi
  sleep 1
done
if [[ "${ready}" != "1" ]]; then
  echo "postgres descartavel nao subiu em 90s" >&2
  exit 1
fi

{ cat "${root}/fixture.sql"; echo; cat "${migration_sync}"; echo; cat "${migration_stage}"; echo; cat "${root}/checks.sql"; } > /tmp/_crm_deal_stage_suite.sql
docker cp /tmp/_crm_deal_stage_suite.sql "${name}":/tmp/suite.sql >/dev/null
docker exec -e PGPASSWORD="${pw}" "${name}" \
  psql -U postgres -d crm_deal_stage_test -v ON_ERROR_STOP=1 -q -f /tmp/suite.sql

echo "14. rollback desfaz a migration sem erro"
docker cp "${rollback}" "${name}":/tmp/rollback.sql >/dev/null
docker exec -e PGPASSWORD="${pw}" "${name}" \
  psql -U postgres -d crm_deal_stage_test -v ON_ERROR_STOP=1 -q -f /tmp/rollback.sql
rolled=$(docker exec -e PGPASSWORD="${pw}" "${name}" \
  psql -U postgres -d crm_deal_stage_test -Atc \
  "SELECT (to_regprocedure('public.fn_update_crm_deal_stage(uuid,text)') IS NULL)
      AND NOT EXISTS (SELECT 1 FROM information_schema.columns
                       WHERE table_name = 'crm_deals' AND column_name = 'stage_source')
      AND (to_regprocedure('public.fn_sync_quote_to_crm(uuid,text)') IS NOT NULL)")
if [[ "${rolled}" != "t" ]]; then
  echo "rollback incompleto: ${rolled}" >&2
  exit 1
fi

echo "crm-deal-stage: OK"