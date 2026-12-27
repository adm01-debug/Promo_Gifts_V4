# sql-legacy — SQL histórico não-migration

Arquivos aqui são SQL histórico que **não segue** o padrão de versão
`YYYYMMDDHHMMSS_nome.sql` exigido pelo Supabase CLI e pelo replay do baseline.

Estes arquivos foram movidos de `supabase/migrations/` em E057 (2026-10-18)
para que `supabase/migrations/` contenha **somente** o que o
`supabase migration list` enxerga.

## Situação de cada arquivo

Cada arquivo neste diretório pode ser:
1. **já-aplicado-sem-ledger** → abrir migration espelho com versão canônica + `migration repair --status applied` (via workflow E15)
2. **nunca-aplicado e ainda necessário** → adicionar à fila do E15 com versão canônica
3. **obsoleto** → permanece aqui com comentário `-- OBSOLETO:` no início

## Situação por arquivo (catálogo do banco, 27/12/2026)

Conferência automática: cada objeto que o arquivo cria ou apaga foi procurado no catálogo. "Efeito presente" não
prova que foi este arquivo que aplicou, nem que o corpo é o mesmo; "parcial" e "ausente" não dizem se o objeto
foi removido depois de propósito. Não aplicar nenhum sem reanalisar.

| Arquivo | Situação |
|---|---|
| `001_notification_system.sql` | parcial: 1/12 objetos conferem |
| `002_notification_preferences.sql` | parcial: 1/4 objetos conferem |
| `003_notification_templates.sql` | parcial: 1/4 objetos conferem |
| `004_notification_functions.sql` | efeito presente (5/5 objetos) |
| `005_push_subscriptions.sql` | efeito ausente (0/4 objetos) |
| `20250103_placeholder.sql` | não verificável pelo catálogo (só leitura) |
| `20260515120000_fix_audit_ownership_orphans_uuid_only.sql` | efeito presente (1/1 objetos) |
| `20260602_001_add_fk_indexes_critical.sql` | parcial: 41/56 objetos conferem |
| `20260602_002_fix_cron_jobs_never_ran.sql` | não verificável pelo catálogo (cron, só leitura) |
| `20260602_003_log_retention_policy.sql` | efeito presente (1/1 objetos) |
| `20260602_004_remove_unused_indexes_safe.sql` | parcial: 4/8 objetos conferem |
| `20260615_001_drop_ai_provider_quotas_zombie.sql` | efeito presente (1/1 objetos) |
| `20260615_002_fix_ai_quota_and_cache_bugs.sql` | parcial: 2/4 objetos conferem |
| `20260615_fix_asia_product_names_cleanup.sql` | não verificável pelo catálogo (só leitura) |
| `20260621_fix_console_bugs_404_403.sql` | efeito presente (1/1 objetos) |
| `20260621_fix_create_rpc_get_favorite_list_counts.sql` | efeito presente (1/1 objetos) |
| `20260621_fix_create_rpc_get_promo_sales_90d_by_product.sql` | efeito presente (1/1 objetos) |
| `20260621_fix_product_variants_add_next_entry_alias_columns.sql` | efeito presente (3/3 objetos) |
| `20260621_fix_rls_coverage_missing_tables.sql` | parcial: 2/5 objetos conferem |
| `20260622_ai_usage_logs_hardening_observability.sql` | parcial: 5/7 objetos conferem |
| `20260622_categories_active_generated_compat.sql` | efeito presente (1/1 objetos) |
| `20260622_color_swatches.sql` | não verificável pelo catálogo (sem DDL reconhecível) |
| `20260622_drop_categories_active_legacy.sql` | efeito ausente (0/1 objetos) |
| `20260622_fix_categories_active_column_alias.sql` | efeito presente (1/1 objetos) |
| `20260622_fix_fn_system_health_summary_security_invoker.sql` | efeito presente (1/1 objetos) |
| `20260622_get_favorite_list_counts_user_id_overload.sql` | efeito presente (1/1 objetos) |
| `20260622_icon_semantic_improvements.sql` | não verificável pelo catálogo (dados) |
| `20260622_restore_get_favorite_list_counts_noarg.sql` | efeito presente (1/1 objetos) |
| `2026062311292414001_add_full_path_readable_propagation_triggers.sql` | efeito presente (5/5 objetos) |
| `20260623_fix_generated_always_columns_batch.sql` | parcial: 11/12 objetos conferem |
| `20260623_fix_search_analytics_add_seller_id.sql` | efeito presente (3/3 objetos) |
| `20260623_fix_search_analytics_seller_id_not_generated.sql` | efeito presente (5/5 objetos) |
| `20260712_fix_rls_policies_critical.sql` | parcial: 1/9 objetos conferem |
| `20260712_legacy_initial.sql` | não verificável pelo catálogo (sem DDL reconhecível) |
| `20260712_performance_indexes.sql` | efeito presente (2/2 objetos) |
| `20260713_001_secdef_revoke_webhook_locks.sql` | não verificável pelo catálogo (GRANT/REVOKE) |
| `20260714_fix_rename_unique_cart_item_variant_constraint.sql` | efeito presente (1/1 objetos) |
| `bronze_stalled_cleanup_20260623.sql` | não verificável pelo catálogo (só leitura) |
| `create_process_notifications_queue_rpcs_20260623.sql` | efeito presente (2/2 objetos) |
| `cron_p0_disable_webhook_outbox_missing_secret_20260623.sql` | não verificável pelo catálogo (cron, só leitura) |
| `fix_rls_head_requests.sql` | não verificável pelo catálogo (sem DDL reconhecível) |
| `fn_system_health_summary_bughsc1_check2_20260623.sql` | não verificável pelo catálogo (só leitura) |
| `gravacao_fix1_dtf_tiers_7_20260623.sql` | não verificável pelo catálogo (dados) |
| `gravacao_fix3_personalization_technique_mappings_20260623.sql` | parcial: 4/5 objetos conferem |
| `gravacao_fix4_drop_dead_calculate_personalization_price_20260623.sql` | efeito presente (1/1 objetos) |
| `gravacao_fix5_reactivate_hot_stamping_20260623.sql` | não verificável pelo catálogo (dados) |
| `gravacao_fix6_health_check_p2_warning_20260623.sql` | efeito presente (1/1 objetos) |
| `indexes_3_missing_fk_indexes_20260623.sql` | efeito ausente (0/2 objetos) |
| `products_1_sku_promo_backfill_and_autosync_trigger_20260623.sql` | efeito presente (2/2 objetos) |
| `products_2c_quality_dashboard_fix2_20260623.sql` | não verificável pelo catálogo (sem DDL reconhecível) |
| `products_3_new_check_constraints_20260623.sql` | não verificável pelo catálogo (constraint, alter) |
| `products_5_ai_coverage_view_20260623.sql` | efeito presente (1/1 objetos) |
| `products_5_comments_high_null_cols_20260623.sql` | não verificável pelo catálogo (comentário) |
| `products_8_ai_columns_and_table_comment_20260623.sql` | não verificável pelo catálogo (comentário) |
| `products_cleanup_7_hard_delete_xbz_manual_v2_20260623.sql` | não verificável pelo catálogo (dados) |
| `products_comments_core_batch1_20260623.sql` | não verificável pelo catálogo (comentário) |
| `products_dimensions_5_drop_jsonb_column_20260623.sql` | efeito presente (1/1 objetos) |
| `products_dimensions_b1_backfill_scalars_from_jsonb_20260623.sql` | não verificável pelo catálogo (dados, comentário, só leitura) |
| `products_dimensions_d1_add_dimension_source_column_20260623.sql` | efeito presente (2/2 objetos) |
| `products_flag_morta_a1_hardening_check_constants_20260623.sql` | não verificável pelo catálogo (comentário, constraint, alter) |
| `products_indexes_8_drop_dead_indexes_20260623.sql` | parcial: 11/12 objetos conferem |
| `products_ncm_6_fix_format_and_comment_20260623.sql` | não verificável pelo catálogo (dados, comentário, só leitura) |
| `products_quality_10_sku_promo_constraint_20260623.sql` | não verificável pelo catálogo (comentário, constraint, alter) |
| `products_quality_9_is_deleted_hardening_20260623.sql` | efeito presente (1/1 objetos) |
| `v_system_alerts_bugalert1_cron_threshold_20260623.sql` | não verificável pelo catálogo (só leitura) |
| `v_system_alerts_bugalert2_ai_worker_detection_20260623.sql` | não verificável pelo catálogo (só leitura) |
| `v_system_alerts_cron_threshold_fix_20260623.sql` | efeito presente (1/1 objetos) |
| `verify_rls_policies.sql` | não verificável pelo catálogo (só leitura) |
| `vpp_4c_expose_ipi_ncm_bitrix_20260623.sql` | não verificável pelo catálogo (sem DDL reconhecível) |
| `vss_2_comment_zero_fill_columns_v2_20260623.sql` | não verificável pelo catálogo (comentário) |

## Regras

- **Não aplicar** estes arquivos diretamente em produção via MCP ou CLI
- **Não mover de volta** para `supabase/migrations/` sem renomear com versão canônica
- **Não usar** como migration no workflow `db-apply-migration.yml`

## Referência

PLANO_MELHORIAS_CORRECOES_200_ETAPAS_2026-10-18.md § E057

## Reentrada indevida via #3361 (corrigido em 2026-11-11)

A PR #3361 (registro de 611 arquivos não rastreados) recolocou em `supabase/migrations/`
cópias idênticas de `001`–`005` (removidas de lá; o original continua aqui) e trouxe dois
arquivos fora do contrato de nomes, agora guardados aqui sem alteração de conteúdo:

- `20250103_placeholder.sql` — placeholder `SELECT 1` (versão curta, fora do padrão de 14 dígitos).
- `20260515120000_fix_audit_ownership_orphans_uuid_only.sql` — colide com a versão
  `20260515120000_t40_fix_error_advisor_violations.sql`, que é a canônica.
