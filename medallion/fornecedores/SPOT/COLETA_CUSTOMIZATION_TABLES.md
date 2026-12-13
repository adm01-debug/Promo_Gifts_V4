# Coleta do feed `CustomizationTables` (preço de personalização)

Implementada em `supabase/migrations/20261213140000_spot_customization_weekly_sync.sql`.

## Situação antes

| Item | Estado |
| --- | --- |
| `supplier_customization_raw` | 327 linhas, última escrita em 2026-06-23 |
| cron de customização | não existia |
| `upsert_supplier_customization_raw` | nunca gravava `content_hash` (coluna `NOT NULL` sem default) → 23502 em linha nova |
| monitor na UI | `useSpotCustomizationStatus` já alertava Bronze parado > 14 dias |

## Fluxo

```
cron 'spot-cust-weekly-sync' (*/10 4-5 * * 0) -> fn_cron_safe_run(311213)
  -> fn_spot_customization_sync_tick()
       1. Bronze fresco (< 6 dias) e nada pendente -> no-op (não gasta cota)
       2. sem auth válido (< 2h) -> net.http_get /AuthenticateClient  [log phase cust_auth]
       3. auth ok -> net.http_get /customizationtables?lang=PT         [log phase cust_fetch]
       4. resposta do fetch -> fn_spot_customization_ingest()           [status ok + import_result]
```

Cota do fornecedor: 22 chamadas/dia. Este fluxo usa **2 por semana**.

## Contrato da API (verificado ao vivo em 2026-12-13)

- `GET /api/v1SSL/AuthenticateClient?accessKey=<SPOT_ACCESS_KEY>` → `{"Token":"..."}`
- `GET /api/v1SSL/customizationtables?token=<token>&lang=PT` → `{"CustomizationTables":[...]}` com 299 itens
- Chaves usadas: `TableCodeOption` (grão), `TableCode`/`TableFullcode`, `CustomizationTypeName`,
  `MinQt1..15`, `Price1..15`, `MaxColors`, `MaxStitches`, `TableMaxAreaCM`.

## Operação

- Forçar uma coleta fora da janela: `SELECT public.fn_spot_customization_sync_tick(true);`
- Ver o histórico: `SELECT * FROM public.spot_stock_collect_log WHERE phase LIKE 'cust_%' ORDER BY id DESC;`
- Alertas de admin continuam em `fn_admin_spot_customization_status`.
