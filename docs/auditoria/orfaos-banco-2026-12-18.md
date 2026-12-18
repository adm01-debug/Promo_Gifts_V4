# Inventário de órfãos do banco — 2026-12-18

**Medido contra produção (`doufsxqlfjyuvxuezpln`) em 18/12/2026, via MCP `execute_sql` (somente leitura).**
Motivo: regra do dono — *"nenhuma função ou tabela órfã"* — e a exigência de não perder trabalho
parcial de nenhum agente. Este documento é o registro da medição e da decisão. Nada foi apagado.

## Veredito

**Nenhum trabalho de agente foi perdido e nenhuma funcionalidade está faltando.** Todo objeto sem
referência tem (a) uma substituta viva e ligada, (b) finalidade de uso único já executada,
(c) decisão de catalogação anterior registrada no próprio `COMMENT` da tabela, ou (d) consumidor
**fora** deste repositório (site público via `anon`, MCP externo).

Dois achados reais ficaram de fora deste escopo e estão no fim do documento: o histórico de
migrations não é reproduzível em banco novo, e a rotação/revogação manual de chave MCP não deixa
trilha em `admin_audit_log`.

## Como foi medido

Objeto é considerado **sem referência** quando não aparece em nenhum de:

- corpo de função (`pg_proc.prosrc`, schemas `public`, `archive`, `analytics`)
- definição de view/matview (`pg_get_viewdef`)
- expressão de policy (`pg_policy.polqual` / `polwithcheck`)
- comando de cron (`cron.job.command`)
- default de coluna (`pg_attrdef`) e CHECK constraint (`pg_constraint`)
- trigger (`pg_trigger.tgfoid`) e chave estrangeira apontando para a tabela (`pg_constraint`, `contype='f'`)
- **todo o código do repositório**: `src/`, `supabase/functions/`, `api/`, `scripts/`, `e2e/`, `tests/`

`src/integrations/supabase/types.ts` foi contado **à parte**: estar nos tipos gerados não é ser
chamado. Tabelas `_bkp_*` e `*_backup*` foram excluídas por serem cópias intencionais.

## Números

| Classe | Quantidade |
|---|---|
| Tabelas/views/matviews em `public` | 400+ |
| Tabelas sem referência interna no banco (fora backups) | 61 |
| **Tabelas órfãs totais** (banco + código = 0) | **5** |
| Views/matviews sem referência interna no banco | 142 |
| **Views órfãs totais** (banco + código + `types.ts` = 0) | **1** |
| Views só em `types.ts` (tipadas, nunca chamadas) | 88 |
| Funções em `public` | 1550 (1539 nomes distintos) |
| Funções sem referência interna no banco | 621 |
| **Funções órfãs totais** (banco + código + `types.ts` = 0) | **67** |
| Funções só em `types.ts` (tipadas, nunca chamadas) | 293 |

## Tabelas órfãs (5) — todas já decididas

| Tabela | Linhas | Decisão e evidência |
|---|---|---|
| `_qa_pct_results` | 0 | `COMMENT` da tabela: *"LEGADO (catalogado 2026-12-09, mantido, não apagar)"*. Resultados de teste de regressão de percentuais. |
| `mcp_sessions` | 0 | `COMMENT`: *"MANTIDO (catalogado 2026-12-09)"*. Guarda o cookie do portal de fornecedor (chave `somarcas:portal`) para um **MCP externo ao repo** reutilizar. Consumidor fora do repositório — não é órfã. |
| `produtos_categoria_pendencias` | 0 | Alimentada por migration de uso único (pacote F4a, `20261210143000`, no ledger). A passada rodou e não achou produto que exigisse escolha humana. Artefato de auditoria executada, como `secd_execute_revoked`. |
| `secd_execute_revoked` | 0 | `COMMENT`: funções SECURITY DEFINER cujo EXECUTE foi revogado (anexo A, linha 72); o rollback reconcede e apaga as linhas. Artefato operacional intencional. |
| `system_error_logs` | 0 | **Substituída.** Criada por migration do Lovable (`20260527121746`, 27/05) como destino de erro do front. Nunca foi ligada. O destino vivo é `frontend_telemetry`: **29.271 linhas, última escrita 18/12/2026 03:03**, alimentado por `EnhancedErrorBoundary` → `telemetryService.logError` → `supabase.from('frontend_telemetry').insert` (`src/services/telemetryService.ts:121`). |

Também sem referência no front, mas já catalogadas em 09/12 e **mantidas de propósito**:
`notification_preferences` (a UI viva usa `user_notification_preferences`) e `user_favorites`
(o módulo vivo usa `favorite_items`/`favorite_lists`; o próprio `COMMENT` a marca `[FANTASMA]`).

## Views (142 sem referência interna) — só 1 é órfã de verdade

Das 142 views/matviews sem referência interna no banco, o cruzamento com o código deixou **3** sem
nenhuma menção. Duas delas caem por consumidor externo:

| View | Veredito |
|---|---|
| `v_site_price_bands` | **Contrato público ZD09**, não órfã. Tem `GRANT SELECT` para **`anon`**, igual a `v_site_products_public` (essa sim referenciada no código). Criada por `20261212010000_create_site_views_zd09.sql` e **restaurada** por `20261223100000_restaura_v_products_min_price_e_views_site.sql`, cujo cabeçalho diz textualmente que restaura "objetos que o código de produção já consome mas que não existem no banco canônico". Consumidor é o site externo, não este repositório. |
| `v_site_product_techniques` | Idem: `anon` liberado, mesmo par de migrations. O cabeçalho da `20261223100000` documenta inclusive o contrato (`prazo_dias_uteis = 0`, porque `personalization_techniques.estimated_days` nunca foi criada e nenhum código lê a coluna). |
| `v_r1_variantes_sem_codigo` | Órfã. Faz parte do pacote de uso único **R1**, junto com `fn_r1_proximo_numero`, `fn_r1_relatorio_ensaio`, `fn_r1_resolve_family` e `fn_r1_resolve_family_motivo` (todas na lista das 67). Só `authenticated` lê; sem `anon`. |

As outras 88 "só tipadas" são, em peso, **painéis de saúde e auditoria da esteira** (`vw_*_health`,
`vw_*_stats`, `v_*_dashboard`, `vw_*_coverage`) consultados por SQL manual ou por MCP. Mesma
ressalva das funções: `types.ts` é regenerado do banco, então presença ali não prova nem desmente
uso externo.

## Funções órfãs (67) — nenhuma é perda de funcionalidade

Verificação direta contra `pg_trigger`, `cron.job` e corpo de todas as funções: **zero** das 67 é
usada por trigger, cron ou outra função. Classificação:

### a) Versão superada por uma equivalente já ligada e funcionando

A substituta foi confirmada **anexada à mesma tabela**:

| Órfã | Substituta ativa | Trigger da substituta |
|---|---|---|
| `generate_order_number`, `generate_order_number_v3` | `generate_order_number_v5` | `trg_orders_gen_number` em `orders` |
| `ensure_single_primary_image` | `fn_ensure_single_primary_image` | `trg_single_primary_image` em `product_images` |
| `limit_recently_viewed_products` | `limit_recently_viewed_items` | `trigger_limit_recently_viewed` em `recently_viewed_products` |
| `fn_audit_role_changes`, `fn_validate_role_change` | `audit_user_role_changes` | `trg_user_roles_audit` em `user_roles` |
| `update_categories_updated_at` | `set_updated_at` | `set_updated_at_trigger` em `categories` |
| `fill_integration_credential_metadata` | `tg_integration_credentials_derive` | `tg_integration_credentials_derive_biu` |
| `notify_new_order` | `dispatch_quote_webhook_event` | `trg_dispatch_order_webhook_event` em `orders` |
| `update_product_images_timestamp` | `fn_update_timestamp` | `trg_product_images_updated` |
| `update_product_videos_timestamp` | `trg_video_queue_updated_at` | `set_updated_at_product_videos` |

Mesmo padrão para os genéricos de carimbo de data (`tg_set_updated_at`, `trigger_set_updated_at`,
`update_app_settings_timestamp`, `update_notebook_tables_timestamp`,
`update_print_area_images_updated_at`, `update_staging_updated_at`, `fn_silver_set_updated_at`,
`fn_cor_updated_at`): cada tabela correspondente já tem um trigger de `updated_at` ligado a outra
função.

### b) Pacote de uso único já executado (migration no ledger)

`fn_f23_validar_prata`, `fn_f23_validar_prata_lote`, `fn_f24_backfill_ouro_para_prata`,
`fn_f24_desfaz_backfill`, `fn_r1_proximo_numero`, `fn_r1_relatorio_ensaio`, `fn_r1_resolve_family`,
`fn_r1_resolve_family_motivo`, `fn_relock_esteira_rpcs_internas`, `fn_qa_orcamento_regression`,
`fn_parity_standardize_variant`, `fn_kit_material_reconcile`, `fn_apply_kit_print_library`,
`fn_inherit_techniques_from_material`, `fn_auto_classify_packing`, `fn_trigger_auto_sync_dimensions`,
`fn_trigger_variant_price`, `fn_update_product_search_vector`, `fn_hex_to_rgb`,
`fn_cor_generate_slug`, `fn_gate_view_admin`, `fn_admin_list_publication_holds`,
`fn_force_user_logout`, `fn_log_login_attempt`, `fn_log_step_up_event`, `check_auth_config_status`,
`cleanup_old_telemetry`, `move_favorite_to_trash`, `permanent_delete_record`, `restore_record`,
`soft_delete_record`, `set_is_imported_from_origin`, `sync_order_payment_status`,
`trigger_auto_classify_product`, `trigger_gerar_nome_variante`, `trigger_mark_for_processing`,
`mark_for_processing_trigger`, `magic_up_audit_changes`, `update_company_fields`,
`trg_validate_allowed_techniques`, `validate_secret_rotation_action_type`.

### c) Stub sem efeito

`voice_command_audit` — o corpo inteiro é ` BEGIN RETURN NEW; END; ` (24 caracteres). Nada a
terminar: nunca fez nada.

### d) Defesa redundante — **não é buraco de segurança**

`guard_mcp_api_keys_writes`, `audit_mcp_key_insert`, `audit_mcp_key_revoke`, `log_mcp_key_changes`,
`log_mcp_key_revocation`, `audit_mcp_api_keys_changes` não estão ligadas a trigger nenhum em
`mcp_api_keys`. **Escrita direta na tabela já é impossível por dois caminhos independentes:**

1. Policies de negação para `authenticated`: `No direct insert via JWT`, `No direct update via JWT`,
   `No direct delete via JWT`.
2. Ausência de `GRANT`: só `service_role` e `postgres` têm `INSERT`/`UPDATE`/`DELETE`;
   `authenticated` e `anon` não têm nenhum.

A concessão de escopo total continua auditada: `log_full_scope_grant` grava em
`public.step_up_audit_log`. Revogação automática vai para `mcp_key_auto_revocations`
(`trg_auto_revoke_mcp_on_role_loss` em `user_roles`) e violação de acesso para
`mcp_access_violations` (`mcp_audit_violation`).

### e) Validador substituído por CHECK constraint

`validate_ip_access_control` não tem trigger, mas `ip_access_control` tem CHECK constraint e 5
funções vivas operando sobre ela (`check_ip_access`, `block_ip_temp`, `unblock_ip`,
`auto_block_extreme_offenders`, `cleanup_security_logs`). Nenhuma validação ficou faltando.

## As 293 funções "só tipadas"

Existem no banco e em `src/integrations/supabase/types.ts`, mas nenhum código as chama. São, em
peso, RPCs de esteira/ingestão operadas por SQL manual ou por MCP, e versões antigas
(`fn_simular_combo_gravacao_v10`/`v11`/`kit_v1` contra a `v12` viva). **Não entram em nenhuma
proposta de remoção:** `types.ts` é regenerado do banco, então a presença ali não prova nem
desmente uso externo. Reavaliar só depois de regenerar `types.ts` (ver
`docs/agentes/banco-migrations.md`).

## Fora deste escopo, mas confirmados nesta medição

1. **O histórico de migrations não é reproduzível em banco novo.** `public.products.slug` existe em
   produção (a tabela tem 187 colunas) mas **nenhuma migration do repositório cria essa coluna** —
   busca exaustiva em `supabase/migrations/`. `20250103080000_complete_schema.sql` não a inclui e
   `20260522143041_wave_3_1_b_oficial_align_columns.sql` só adiciona `slug` em `organizations`.
   Várias migrations *usam* a coluna (`generate_product_slug`, triggers de SEO) e
   `20260512000000_bootstrap_missing_application_schemas.sql` cria `analytics.mv_product_cards`
   fazendo `SELECT p.slug`. Por isso o check **Supabase Preview** falha em toda PR que toca
   `supabase/migrations/**`, com `ERROR: column p.slug does not exist (SQLSTATE 42703)` no
   statement 73. Não é required check (`.github/required-checks.json` lista só `Gate Final - Deploy
   Ready`, `Analyze (javascript-typescript)` e `Gate E23 - Secret Scan`), então não bloqueia merge.
   Corrigir de verdade exige rebaseline do histórico, que o `AGENTS.md` proíbe contra o banco
   oficial (`migration squash --linked`). **Decisão do dono.**

2. **Rotação e revogação manual de chave MCP não deixam trilha em `admin_audit_log`.**
   `rotate_mcp_key` e `revoke_mcp_full_from_user` não gravam em nenhuma tabela de auditoria
   (verificado no corpo das duas). Concessão (`log_full_scope_grant` → `step_up_audit_log`),
   revogação automática e violação de acesso **são** auditadas. Fechar esse par exigiria trigger
   novo ou `INSERT` nas duas RPCs: é escopo novo, não correção de regressão. **Decisão do dono.**

## O que NÃO foi feito, de propósito

Nada foi apagado. Remoção de função ou tabela é DDL em produção e, pela REGRA #7 do `AGENTS.md`,
só sai por PR com `APROVADO` do dono. Este documento existe para que a decisão seja tomada com a
medição na mão, e para que nenhum agente futuro reabra a mesma investigação do zero.
