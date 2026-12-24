# Reconciliação — estado real do banco em 2026-12-14

Medição feita direto no projeto Supabase de produção (`cfmlmcdyjuotqobjapng`) via PostgREST
(`GET /rest/v1/` OpenAPI + `select=*&limit=1` com `Prefer: count=exact`), não pelo snapshot.

## Por que este documento existe

O `docs/auditoria/2026-12-14/itens.*` foi escrito comparando o código com o dump
`supabase/baseline/20261224200000_baseline_schema.sql`. Esse dump é o **snapshot semanal de
2026-12-13 18:40** (`#5378`, run `49152627406`) e ficou **anterior** às aplicações feitas fora do
fluxo do `db-apply-migration.yml`. Conclusões do tipo "o objeto não existe em produção" baseadas
somente nesse dump passaram a ser falsas a partir de 14/12.

## Estado medido (2026-12-14)

- Superfície exposta pelo banco: **642 relations** e **1185 rpcs** no OpenAPI do PostgREST.
- O dump de 13/12 tem 442 tabelas e 217 views; **227 relations hoje vivas não estão nele**.
  A diferença não é só DDL nova: inclui views/materialized views, tabelas `_bkp_*` de backfill e
  `mv_*`, que o dump separa em outras seções.

Objetos que a auditoria declarava ausentes e que **existem**:

| Objeto | Tipo | Estado medido |
|---|---|---|
| `consent_logs` | tabela | existe, **1 linha real**; colunas `id, user_id, kind, version, granted, source, ip, user_agent, created_at, accepted_at` |
| `record_consent` | rpc | exposta |
| `magazine_recipient_links` | tabela | existe, 0 linhas |
| `magazine_recipient_opens` | tabela | existe, 0 linhas |
| `magazine_recipient_open_network` | tabela | existe, 0 linhas |
| `magazine_recipient_link_create` | rpc | exposta |
| `magazine_recipient_link_revoke` | rpc | exposta |
| `magazine_recipient_progress` | rpc | exposta |
| `set_custom_kit_favorite` | rpc | exposta |

Prova independente de data: `#5411` (`04dcc18ecae`, 2026-12-14 09:45) regenerou
`src/integrations/supabase/types.ts` a partir do banco real e é o commit que introduz
`record_consent` e as colunas `granted`/`source`/`ip` no bloco `consent_logs`. Ou seja, em 14/12
09:45 o banco já estava aplicado — antes de qualquer medição por PostgREST.

## Itens da auditoria afetados

- **D-02 (revista digital por link)** — o front nunca esteve morto por falta de DDL: as tabelas e
  RPCs existem. O que faltava era o **recibo**: a versão correta é
  `20261223180000_revista_link_por_cliente.sql`; a `20261223150000_revista_link_por_cliente.sql`
  era duplicata idempotente do mesmo recurso e foi removida (ver PR desta rodada).
- **consent_logs / `record_consent`** — a tabela e a RPC existem, e o formato real bate com
  `20261214120000_create_consent_logs.sql` (`granted`, `source`, `ip`), não com o formato
  `accepted_at`/`ip_address`/`metadata` que a auditoria leu no `types.ts` antigo.

## Consequência para os gates

Os ledgers foram sincronizados (`supabase/MIGRATIONS_SYNC_LOG.md`) e a baseline de soft-delete
passou a reconhecer as duas migrations de `consent_logs`. Nenhuma migration foi reaplicada:
aplicar de novo seria `no-op` (`CREATE TABLE IF NOT EXISTS`) e o ledger já registra a versão.

## Exceções órfãs no catálogo de referências

Duas das 11 exceções restantes escondiam referências a objetos que **existem**:

| Exceção | Arquivo | Situação real |
|---|---|---|
| `create_quote_transactional` (rpc) | `src/pages/kit-builder/useKitBuilderQuote.ts` | existe em produção e já estava em `rpcs` |
| `stock_notes` (relation) | `src/hooks/stock/useStockNotes.ts` | existe em produção e já estava em `relations` |

O gate só consulta a exceção quando `available` é falso (`scripts/check-supabase-reference-catalog.mjs:457-470`), então uma exceção para objeto já catalogado nunca é consumida e não é sinalizada — fica órfã e mascara a evidência de que o objeto existe. As duas foram removidas: `exceptions` 11 → 9.

Consequência de negócio: o orçamento pelo Kit Maker (`quoteService.ts:223`, `create_quote_transactional` /
`create_quote_with_discount_approval_transactional`, ambas medidas como expostas) e as notas de estoque
(`useStockNotes`) **não** estão mortos por falta de DDL.

### Exceções órfãs removidas (6 de 11)

| Exceção | Arquivo | Por que era órfã |
|---|---|---|
| `create_quote_transactional` (rpc) | `src/pages/kit-builder/useKitBuilderQuote.ts` | objeto existe em produção e já estava em `rpcs` |
| `stock_notes` (relation) | `src/hooks/stock/useStockNotes.ts` | objeto existe em produção e já estava em `relations` |
| `fn_ema_pipeline_health` (rpc) | `src/hooks/stock/useEmaPipelineHealth.ts` | o nome não está no arquivo; o hook invoca a edge `ema-pipeline-health`, que chama `fn_rupture_health_check`/`fn_rupture_quick_stats` |
| `simulation_logs` (relation) | `supabase/functions/simulation-orchestrator/index.ts` | o edge não acessa tabela nenhuma; só emite log estruturado |
| `simulation_runs` (relation) | `supabase/functions/simulation-orchestrator/index.ts` | idem |
| `webhook_events` (relation) | `supabase/functions/webhook-inbound/index.ts` | o edge já foi reconciliado para `inbound_webhook_events` (existe no catálogo e em produção) |

O gate passou a **falhar** quando uma exceção não é consumida (`scripts/check-supabase-reference-catalog.mjs`,
campo `orphanExceptions`), porque exceção só é consultada quando o objeto não está no catálogo
(`:457-470`). Antes disso, uma exceção para objeto já catalogado ficava invisível e mascarava a evidência
de que o objeto existe.

### Exceções que continuam legítimas (5)

Objetos medidos como **ausentes** no PostgREST em 2026-12-14 e com referência real no arquivo:

| Exceção | Arquivo | Natureza |
|---|---|---|
| `bitrix_clients`, `bitrix_deals`, `sync_logs` | `supabase/functions/bitrix-sync/index.ts` | persistência Bitrix parcial: `upsert`/`select`/`from` reais, tabela não existe no canônico |
| `xbz_image_import_staging` | `supabase/functions/xbz-image-uploader/index.ts` | edge consulta a staging, tabela ainda não criada em produção |
| `promo_colaboradores_publicos` | `supabase/functions/dp-colaboradores-bridge/index.ts` | RPC do banco do Departamento Pessoal, acessada por client próprio (`dp.rpc`) |
