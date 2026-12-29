# Runbook — Drift de schema (banco diferente do repositório)

Projeto: `doufsxqlfjyuvxuezpln`. Política: `docs/db/POLITICA_DDL.md`.

## Quem detecta

- Workflow `db-schema-drift-check` (diário, 09:29 UTC) e o gate de drift do `deploy-gates.yml`.
- Cron `schema-drift-check` no banco (4x ao dia), que grava em `public.schema_signature_drift_log`.

## Diagnóstico (somente leitura)

1. Ler o diff no log do job que falhou: ele mostra o DDL que falta no repositório.
2. Comparar versões: `SELECT version, name FROM supabase_migrations.schema_migrations ORDER BY version DESC LIMIT 30;`
3. Procurar PR aberta que já traga a migration, antes de escrever outra.

## Correção

| Caso                                      | O que fazer                                                                                    |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Objeto existe no banco e é desejado       | migration idempotente que o reproduz, mesma PR, `db-apply-migration.yml` em modo `repair-only` |
| Objeto não deveria existir                | migration compensatória (com o dono, se apagar dado)                                           |
| Migration no repositório e fora do ledger | aplicar pelo `db-apply-migration.yml` (`apply`)                                                |

Nunca: empurrar o schema pelo CLI (REGRA #8), `migration repair --status reverted` em lote, ajuste pelo painel.
