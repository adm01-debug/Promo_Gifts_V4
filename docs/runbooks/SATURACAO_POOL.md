# Runbook — Saturação de conexões (pool do Postgres)

Projeto: `doufsxqlfjyuvxuezpln`. Contexto de quem usa conexão: `docs/DB_CONNECTION_POOL.md`.

## Sintomas

- Erros `too many connections` / `remaining connection slots are reserved` nos logs.
- Edge functions com 500/504 e catálogo lento ao mesmo tempo.
- Aviso em 70% de `max_connections`; crítico em 85% (90 no plano de 27/12/2026, 3 reservadas).

## Diagnóstico (somente leitura)

```sql
SELECT current_setting('max_connections') AS maximo, count(*) AS em_uso,
       count(*) FILTER (WHERE state = 'active') AS ativas,
       count(*) FILTER (WHERE state = 'idle in transaction') AS presas_em_transacao
FROM pg_stat_activity;

SELECT usename, application_name, state, count(*), max(now() - state_change) AS ha_quanto_tempo
FROM pg_stat_activity
GROUP BY 1, 2, 3 ORDER BY 4 DESC LIMIT 20;

SELECT pid, usename, now() - xact_start AS duracao, wait_event_type, left(query, 120) AS consulta
FROM pg_stat_activity
WHERE xact_start IS NOT NULL ORDER BY xact_start LIMIT 10;
```

## Contenção (escrita: exige autorização do dono)

1. Encerrar só o que está preso em transação há mais de 5 minutos:
   `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE state = 'idle in transaction' AND now() - state_change > interval '5 minutes';`
2. Se um job do `pg_cron` for a origem, seguir `CRON_TRAVADO.md`.
3. Se uma integração estiver em laço, desligar pelo kill switch (`system_kill_switches`) ou seguir `LOOP_ERRO_TRIGGER.md`.

## Depois

Corrigir a origem (cliente sem singleton, consulta lenta). Trocar de plano é custo: decide o dono.
