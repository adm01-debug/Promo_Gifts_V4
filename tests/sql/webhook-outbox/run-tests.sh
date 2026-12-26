#!/usr/bin/env bash
# Suite da fila de retry de webhook (P0 #41) num PostgreSQL descartavel.
# Nunca usa DATABASE_URL nem credencial de producao: o cluster nasce vazio.
set -euo pipefail
source "$(cd "$(dirname "${BASH_SOURCE[0]}")/../../../scripts" && pwd)/lib/missing-prerequisite.sh"

if ! docker ps &>/dev/null; then
  missing_prerequisite "test-webhook-outbox" "docker daemon nao disponivel" 1
fi

readonly name="promo_webhook_outbox_pg17"
readonly image="postgres:17.6"
readonly root="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
readonly pw="webhook_outbox_test_only"

cleanup() { docker rm -f "${name}" >/dev/null 2>&1 || true; }
trap cleanup EXIT
cleanup

# Sobe com as duas etapas de psql montadas em arquivo. O entrypoint oficial
# sobe um servidor temporario (socket, sem TCP) e depois o definitivo; por
# isso o teste roda como um segundo cluster descartavel sobre o mesmo volume.
docker create --name "${name}" --label promo.suite=webhook-outbox \
  -e POSTGRES_PASSWORD="${pw}" -e POSTGRES_DB=outbox_test \
  -v "${root}:/suite:ro" "${image}" >/dev/null

# 1) inicializa o data dir (o entrypoint sobe, cria o banco e derruba)
# GUARD: pg_isready responde no servidor TEMPORARIO do initdb, que e derrubado
# logo depois. Espera o marcador de conclusao e uma query real, senao o psql
# seguinte pega "database system is shutting down".
docker start "${name}" >/dev/null
ready=0
for _ in $(seq 1 120); do
  if docker logs "${name}" 2>&1 | grep -q 'PostgreSQL init process complete; ready for start up.'; then
    if [ "$(docker exec "${name}" psql -X -q -A -t -U postgres -d outbox_test -c 'SELECT 1' 2>/dev/null)" = "1" ]; then
      ready=1; break
    fi
  fi
  sleep 0.5
done
if [ "$ready" != "1" ]; then echo "PostgreSQL descartavel nao inicializou em 60s" >&2; exit 1; fi

# 2) carrega a fixture (espelho minimo do schema real) e roda as checagens
# Um unico psql: fixture e checagens na MESMA sessao (a temp table do
# relatorio existe so na sessao que a criou).
{ cat "${root}/fixture.sql"; echo; cat "${root}/checks.sql"; } > /tmp/_outbox_suite.sql
docker cp /tmp/_outbox_suite.sql "${name}":/tmp/suite.sql >/dev/null
docker exec -e PGPASSWORD="${pw}" "${name}" \
  psql -U postgres -d outbox_test -v ON_ERROR_STOP=1 -q -f /tmp/suite.sql

echo "webhook-outbox: OK"
