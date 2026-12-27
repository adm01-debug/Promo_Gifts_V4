# Runbook — Alerta do monitor de wraparound

Projeto: `doufsxqlfjyuvxuezpln`. O cron `wraparound-toast-sequence-monitor` (06:00 UTC) grava em
`ops.wraparound_monitor_log`; o workflow `wraparound-monitor-report` abre issue `db-warning` ou `db-critical`.
Limites em `scripts/wraparound-monitor-check.mjs` (`THRESHOLDS`).

## Diagnóstico (somente leitura)

```sql
SELECT * FROM ops.wraparound_monitor_log
WHERE captured_at > now() - interval '2 days' ORDER BY captured_at DESC, metric;
```

## Resposta por métrica

| Métrica (aviso / crítico)                            | Causa usual                                         | O que fazer                                                                                                  |
| ---------------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `xid_age`, `mxid_age` (1 bi / 1,5 bi)                | transação longa, slot parado ou autovacuum atrasado | achar `xact_start` antigo em `pg_stat_activity`; `VACUUM (FREEZE)` nas tabelas com maior `age(relfrozenxid)` |
| `sequence_pct_used` (50% / 80%)                      | coluna `int`/`smallint` chegando ao teto            | migration para `bigint`                                                                                      |
| `replication_slot_retained_bytes` (1 GiB / 5 GiB)    | slot sem consumidor segurando WAL                   | conferir `active` em `pg_replication_slots`; remover slot só com o dono                                      |
| `toast_pct_of_heap` (200% e 50 MiB / 500% e 200 MiB) | inchaço de colunas grandes                          | `VACUUM (ANALYZE)`; `VACUUM FULL` trava a tabela e precisa de janela combinada                               |

Tudo que escreve no banco segue a REGRA #8 (autorização do dono; DDL só por migration).
