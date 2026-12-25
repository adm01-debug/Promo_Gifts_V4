# Fila de retry de webhook (`webhook_outbox`)

Cobre o P0 #41 ("timeout enfileira para retry"), cuja premissa no repositório era
falsa: `tests/p0/webhooks-resilience.test.ts` tinha um `it.todo` afirmando que
**"não existe retry_queue nem fila no repo"**.

## Estado real (medido em produção, 2026-12-17, só `SELECT`)

Projeto `doufsxqlfjyuvxuezpln`, schema `public`. Sete objetos de webhook existem:

`webhook_outbox`, `webhook_deliveries`, `webhook_delivery_locks`,
`webhook_delivery_metrics`, `webhook_dispatcher_log`, `webhook_request_nonces`,
`inbound_webhook_events`.

A fila é `webhook_outbox`:

| Coluna | Papel |
|---|---|
| `status` | `pending` → `processing` → `sent` / `dead_letter` |
| `attempts` / `max_attempts` | contador e teto de tentativas |
| `next_attempt_at` | quando a linha volta a ser elegível |
| `error_message` / `sent_at` | diagnóstico e confirmação |

`public.fn_process_webhook_outbox_batch(_batch_size int default 50)` é
`SECURITY DEFINER`, lê `WEBHOOK_DISPATCHER_SECRET` do vault, usa
`FOR UPDATE SKIP LOCKED` e, em `EXCEPTION`, reagenda com
`POWER(2, LEAST(attempts+1, 5)) * INTERVAL '1 minute'` e promove a
`dead_letter` quando `attempts+1 >= max_attempts`.

## Como rodar

```bash
npm run test:webhook-outbox:postgres
```

Sobe `postgres:17.6` num contêiner **descartável e rotulado** (`promo.suite=webhook-outbox`),
carrega `fixture.sql` e roda `checks.sql` na **mesma sessão** do `psql`. Nenhuma
credencial de produção é usada — o cluster nasce vazio.

## Cenários

1. As 6 colunas que a regra exige existem.
2. Só o `pending` vencido é elegível; `pending` no futuro não é.
3. `dead_letter` não volta para a fila, mesmo vencido.
4. O backoff `2^n` satura em 32 min: `120,240,480,960,1920,1920,1920` s.
5. `max_attempts` tem default finito (a fila não é infinita).
6. `status` nasce `pending`.

## Evidência

- Cluster descartável: `NOTICE: SUITE webhook_outbox OK: 6 cenarios`.
- Contra produção, em transação `BEGIN … ROLLBACK` (nada persiste):
  `NOTICE: SUITE webhook_outbox OK: 6 cenarios`.
