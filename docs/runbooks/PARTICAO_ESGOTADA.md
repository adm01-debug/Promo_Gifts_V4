# Runbook — Partição esgotada

Projeto: `doufsxqlfjyuvxuezpln`. Tabelas particionadas por mês e quem cria as partições:

| Tabela                          | Cron                                                 | Função                                     |
| ------------------------------- | ---------------------------------------------------- | ------------------------------------------ |
| `supplier_products_raw_history` | `supplier-history-partition-maintenance` (04:00 UTC) | `fn_ensure_history_partitions(3)`          |
| `magazine_public_view_events`   | `magazine-partition-maintenance` (04:00 UTC)         | `magazine_ensure_view_event_partitions(3)` |

As duas têm partição `DEFAULT`: a gravação não para, mas a linha cai no lugar errado.

## Sintomas

O cron `supplier-history-default-partition-alert` (04:15 UTC) falha com `ALERTA E25`.

## Diagnóstico (somente leitura)

```sql
SELECT inhrelid::regclass FROM pg_inherits
WHERE inhparent = 'public.supplier_products_raw_history'::regclass ORDER BY 1;

SELECT count(*) FROM public.supplier_products_raw_history_default;

SELECT j.jobname, r.status, r.return_message, r.start_time
FROM cron.job_run_details r JOIN cron.job j USING (jobid)
WHERE j.jobname LIKE '%partition%' ORDER BY r.start_time DESC LIMIT 10;
```

## Contenção

1. `DEFAULT` vazia e partição faltando: corrigir o cron (`CRON_TRAVADO.md`) e rodar a função da tabela acima.
2. `DEFAULT` com linhas: criar a partição do mesmo intervalo falha. Escrever migration que destaca a `DEFAULT`,
   cria a partição do mês, move as linhas e reanexa. Aplicar por `db-apply-migration.yml`.
3. Nunca apagar linhas da `DEFAULT` para calar o alerta.
