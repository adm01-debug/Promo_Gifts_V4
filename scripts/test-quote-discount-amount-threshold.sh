#!/usr/bin/env bash
# L95: prova a alcada de desconto por valor aplicando a migration real num Postgres descartavel.
set -euo pipefail

source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/lib/missing-prerequisite.sh"
if ! docker ps &>/dev/null; then
  missing_prerequisite "test-quote-discount-amount-threshold" "docker daemon não disponível" 1
fi

readonly container_name="promo_discount_amount_threshold_pg17"
readonly image="postgres:17.6"

cleanup() { docker rm -f "${container_name}" >/dev/null 2>&1 || true; }
trap cleanup EXIT
cleanup

docker run -d --name "${container_name}" \
  -e POSTGRES_PASSWORD=discount_threshold_test_only \
  -e POSTGRES_DB=discount_threshold_test \
  -v "$(pwd):/workspace:ro" "${image}" >/dev/null

database_ready=false
for _attempt in $(seq 1 60); do
  if docker exec "${container_name}" psql -U postgres -d discount_threshold_test \
    -Atq -c 'SELECT 1' 2>/dev/null | grep -qx '1'; then
    database_ready=true
    break
  fi
  sleep 1
done

if [[ "${database_ready}" != "true" ]]; then
  echo "PostgreSQL target database did not become queryable within 60 seconds" >&2
  docker logs "${container_name}" >&2 || true
  exit 1
fi

docker exec "${container_name}" psql -v ON_ERROR_STOP=1 \
  -U postgres -d discount_threshold_test \
  -f /workspace/tests/sql/quote_discount_amount_threshold_test.sql
