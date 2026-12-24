# Crons Inativos — Log de Decisão

> Auditado em 2026-10-27 · 7 jobs com `active = false`  
> Cada item requer decisão do PO: **reativar** ou **documentar como legado desativado**

---

## 1. `dispatcher-log-sync` — `*/2 * * * *`

**Comando:** `SELECT * FROM public.fn_sync_dispatcher_log_from_net();`  
**Risco de ficar inativo:** Médio — dispatcher logs não sincronizados acumulam em `net._http_response`. Pode dificultar diagnóstico de falhas HTTP de crons.  
**Decisão recomendada:** Reativar se `fn_sync_dispatcher_log_from_net` ainda existe e é usada para diagnóstico.

---

## 2. `generate-blurhashes` — a cada 2 minutos

**Comando:** Chama `/functions/v1/generate-blurhashes` com `GENERATE_BLURHASHES_CRON_SECRET`  
**Risco de ficar inativo:** Baixo a médio — novas imagens ficam sem blurhash (placeholder azul no carregamento).  
**Risco de reativar:** **ALTO** — schedule a cada 2 minutos adicionaria 30 execuções/hora sobre os 135 jobs ativos, agravando o problema de burst `job startup timeout`.  
**Decisão recomendada:** Manter inativo até o problema de burst ser resolvido. Avaliar mudar para schedule `*/10` antes de reativar.

---

## 3. `monitor-connections` — a cada minuto

**Comando:** `SELECT public.fn_capture_connection_snapshot();`  
**Risco de ficar inativo:** Baixo — sem snapshots de conexão, histórico de saúde das conexões não é gravado.  
**Risco de reativar:** Médio — 60 execuções/hora contribuem para o problema de burst.  
**Decisão recomendada:** Manter inativo. Snapshots são para diagnóstico histórico, não para funcionamento.

---

## 4. `pipeline-classify-categories` — a cada 10 minutos

**Comando:** `fn_pipeline_classify_pending_products(50)` — classifica produtos pendentes  
**Risco de ficar inativo:** **Alto** se há produtos novos entrando sem classificação de categoria. Produtos sem categoria não aparecem em filtros.  
**Decisão recomendada:** Verificar `SELECT count(*) FROM products WHERE category_id IS NULL` antes de decidir. Se > 0, reativar urgente.

---

## 5. `process-webhook-outbox` — a cada minuto

**Comando:** `fn_process_webhook_outbox_batch(10)` — processa fila de saída de webhooks  
**Risco de ficar inativo:** **Crítico** se webhooks são usados para integração com Bitrix24, N8N ou externos. Webhooks acumulam na outbox sem ser enviados.  
**Decisão recomendada:** Verificar `SELECT count(*) FROM public.webhook_outbox WHERE sent_at IS NULL` (ou tabela equivalente). Se > 0, reativar urgente.

---

## 6. `refresh-analytics-mv-product-intelligence` — a cada 6 horas

**Comando:** `REFRESH MATERIALIZED VIEW CONCURRENTLY analytics.mv_product_intelligence`  
**Risco de ficar inativo:** Baixo — dados de analytics ficam defasados em >6h. Não afeta operação.  
**Decisão recomendada:** Reativar quando conveniente. Não é urgente.

---

## 7. `refresh-analytics-mv-stock-velocity` — a cada 8 horas

**Comando:** `fn_cron_safe_run(147)` + `REFRESH MATERIALIZED VIEW CONCURRENTLY analytics.mv_stock_velocity`  
**Risco de ficar inativo:** Baixo — dados de velocidade de estoque ficam defasados. Não afeta operação.  
**Decisão recomendada:** Reativar quando conveniente. Não é urgente.

---

## Resumo por prioridade

| Prioridade | Job | Ação |
|---|---|---|
| ✅ Sem impacto atual | `process-webhook-outbox` | 0 pendentes na outbox (verificado 2026-10-27) |
| ✅ Sem impacto atual | `pipeline-classify-categories` | 0 produtos sem categoria (verificado 2026-10-27) |
| ✅ Migration criada | `generate-blurhashes` | Migration `20261027180000` — reativa com `*/10` após burst fix `20261027140000` |
| 🟡 Reativar se diagnóstico for necessário | `dispatcher-log-sync` | Avaliar uso real |
| 🟢 Manter inativo | `monitor-connections` | Só para histórico |
| 🟢 Reativar quando conveniente | `refresh-analytics-mv-product-intelligence` | Não urgente |
| 🟢 Reativar quando conveniente | `refresh-analytics-mv-stock-velocity` | Não urgente |

---

## 8. `xbz-image-uploader` — `3,13,23,33,43,53 * * * *` (ativo mas silenciosamente quebrado)

**Comando:** Chama `/functions/v1/xbz-image-uploader` com `XBZ_IMAGE_UPLOADER_CRON_SECRET`  
**Problema:** `XBZ_IMAGE_UPLOADER_CRON_SECRET` não está no allowlist de `get_edge_function_secret` → EXCEPTION a cada execução. `fn_cron_safe_run` captura silenciosamente → cron mostra `succeeded` mas função nunca é chamada. A edge function também não existe no repo nem entre as 109 funções deployadas.  
**Migration criada:** `20261027220000_deactivate_xbz_image_uploader_cron.sql` — desativa o cron  
**Para reativar:** criar função, adicionar secret ao vault e ao allowlist, deployar.

### 8.1. Atualização 2026-12-14 — stub removido do repo

O stub `supabase/functions/xbz-image-uploader/index.ts` (criado em 2026-12-05) foi **removido do repositório**. Motivos, todos verificados:

| Evidência | Resultado |
|---|---|
| Corpo do arquivo | Só cabeçalho e `TODO: implementar a lógica de upload`; a resposta era `{ processed: 0, message: 'not_implemented' }` |
| Tabela consultada | `xbz_image_import_staging` — **não existe** em produção (`GET /rest/v1/xbz_image_import_staging` → `HTTP 404`) |
| Deploy real | Instância deployada devolve `HTTP 401 service_misconfigured` (o secret `XBZ_IMAGE_UPLOADER_CRON_SECRET` nunca existiu), logo nunca processou uma imagem |
| Chamador | Nenhum. O job `xbz-image-uploader` nao existe em `cron.job`: ausente nos 3 snapshots de producao de 2026-12-05/08/10 e substituido pela familia `xbz-image-cycle` (ver abaixo) |
| Referências no código | Nenhuma (`config.toml`, `src/`, `scripts/` não citam a função) |

A esteira real de imagens XBZ é 100% no banco, sem edge function: `fn_xbz_run_image_cycle` (harvest + recover_stale + dispatch) → `fn_xbz_dispatch_image_batch` chama via `pg_net` o worker `cloudflare-deploy-mcp.adm01.workers.dev` (tool `cf_images_upload_url`) → `fn_xbz_harvest_image_batch` grava `cloudflare_image_id`, `cloudflare_url` e `status='uploaded'` em `xbz_gallery_staging` (18.594 linhas `uploaded` em produção, 3 `error` por origem 404). Recriar a função só faz sentido se essa esteira for movida para fora do banco.

O ciclo acima **esta agendado**: migration `20261209100000_imagens_fila_quarentena_cron_xbz_alerta.sql:318-324` agenda `xbz-image-cycle` (`*/15 1-8 * * *`) chamando `fn_xbz_run_image_cycle(50, 0)` via `fn_cron_safe_run(78, ...)`, e o baseline de producao mais recente (`supabase/baseline/20261224200000_cron_jobs.json`) o lista com `active=true`. Logo a remocao do stub nao deixa nenhuma esteira orfa.
