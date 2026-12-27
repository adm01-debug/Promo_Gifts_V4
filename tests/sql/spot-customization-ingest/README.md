# SPOT — ingestão do feed `CustomizationTables`

Testa `supabase/migrations/20261213140000_spot_customization_weekly_sync.sql`, que criou o
coletor (que nunca existiu) do feed de **preço de personalização** da SPOT.

## Por que existe

`supplier_customization_raw` estava congelado em **2026-06-23** com 327 linhas: nenhum cron
chamava o feed, embora estoque e auth rodem a cada 30 min. A tela de admin já alertava Bronze
parado há mais de 14 dias — o alerta estava certo, faltava o coletor. Em produção também se
descobriu que `upsert_supplier_customization_raw` nunca gravava `content_hash`, coluna `NOT NULL`
sem default: **toda linha nova estourava 23502**.

## O que a migration entrega

| Objeto | Papel |
| --- | --- |
| `upsert_supplier_customization_raw` | reescrito: persiste `content_hash`; só reabre o item (`pending`) quando o conteúdo muda e limpa `processed_at`/`process_errors` |
| `fn_spot_customization_ingest(payload, batch)` | grava até 299 itens por chamada no grão `TableCodeOption`, isolando erro por linha |
| `fn_spot_customization_sync_tick(force)` | máquina de estados `auth -> fetch -> ingest`, idempotente, cota-aware (2 chamadas/semana) |
| cron `spot-cust-weekly-sync` | domingo 04:00–05:50 UTC, de 10 em 10 min, via `fn_cron_safe_run(311213, ...)` |

## Como rodar

```bash
cd tests/sql/spot-customization-ingest
python3 run-tests.py          # PASS, exit 0
```

Requer Docker. Sem Docker: imprime `missing_prerequisite` e sai 0 em CI, 2 fora dela.
Nenhuma conexão com produção — a fixture emula o schema real (incluindo o `content_hash NOT NULL`)
e stubs de `net`, `cron` e `vault`.

## Cobertura

16 asserções: shape do payload, `table_code` derivado, idempotência, hash persistido,
reabertura só com conteúdo novo, `raw_data` refletindo o preço, os seis passos do tick
(fresco → sem chave → dispara auth → auth pendente → auth erro → dispara fetch → fetch
pendente → ingere).
