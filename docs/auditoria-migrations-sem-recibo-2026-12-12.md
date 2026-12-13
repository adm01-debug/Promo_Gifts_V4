# Auditoria: migrations da `main` sem recibo no log e fora do ledger — 2026-12-12

Gerado nesta sessão. **Não é ordem de serviço**: é o levantamento do que ainda precisa de decisão.

## Como foi medido

1. Os 3.353 arquivos de `supabase/migrations/` em `origin/main`.
2. Menos os que aparecem no ledger de produção `supabase/baseline/20261210160000_ledger_versions.json` (3.136 versões aplicadas).
3. Menos os que têm recibo em `supabase/MIGRATIONS_SYNC_LOG.md` (por nome de arquivo ou por versão).
4. Sobraram **74**. Três já receberam recibo nesta mesma PR, com prova no dump: `20261206080000` (buckets `avatars`/`mockup-assets` públicos), `20261207160000` (alçada de desconto só no React) e `20261212010000` (views do site ZD-09).
5. As **71** restantes estão abaixo, cruzadas com o dump de produção `supabase/baseline/20261210160000_baseline_schema.sql` (gerado 2026-12-10T21:20:28Z).

## Limites desta medição (ler antes de agir)

- O dump **traz** `CREATE INDEX` (729), `CREATE POLICY` (1.039), funções, views e tabelas. **Não traz `CREATE TRIGGER`** (0 ocorrências), então nenhuma conclusão aqui usa nome de trigger.
- **Objeto ausente no dump NÃO prova que a migration nunca rodou.** A maioria dos arquivos de maio e junho de 2026 cria policies de RLS que migrations posteriores renomearam (sufixos `_v2`, `_v4`) ou substituíram. Policy antiga ausente hoje é compatível tanto com "nunca aplicada" quanto com "aplicada e depois trocada".
- Decidir cada caso exige ler `supabase_migrations.schema_migrations` **por nome**, não por versão, no banco de produção. O MCP do Supabase recusa `execute_sql` e `list_migrations` nesta sessão (`MCP error -32600: You do not have permission`), por isso o status abaixo para em "precisa de decisão".
- Nomes de policy com espaço (`CREATE POLICY "Users can ..."`) aparecem truncados na primeira palavra (`Users`, `Admins`, `Service`). É ruído de extração, não objeto real.

## Resumo

| Status | Arquivos | Leitura |
|---|---|---|
| EM PRODUÇÃO | 7 | Todos os objetos existem no dump. O trabalho **está** em produção, aplicado por outra versão ou por migration posterior. Nada perdido; falta só o recibo. |
| PARCIAL | 11 | Parte dos objetos existe, parte não. Provável aplicação parcial ou substituição posterior. |
| OBJETOS AUSENTES | 41 | Nenhum objeto no dump. Candidatas a "nunca aplicada", **mas** ver o segundo limite acima: a maioria é iteração de policy de maio/junho. |
| NÃO VERIFICÁVEL NO DUMP | 12 | Só DML, `GRANT`/`REVOKE`, `cron`, `ALTER`, `COMMENT` ou `storage.buckets`. Um dump de esquema não decide. |

**Nenhum dos 71 pode ser declarado trabalho perdido com o que há hoje**, e nenhum pode ser declarado obsoleto. 7 estão provadamente em produção.

## Tabela por arquivo

| Arquivo | Status | Objetos ausentes no dump | Objetos presentes |
|---|---|---|---|
| `20260604000006_notification_queue_dispatch_state.sql` | EM PRODUÇÃO | — | `idx_workspace_notifications_undispatched`, `process_notifications_queue` |
| `20260604000008_notification_queue_lease.sql` | EM PRODUÇÃO | — | `process_notifications_queue`, `confirm_notifications_dispatched` |
| `20260604000009_webhook_delivery_claim.sql` | EM PRODUÇÃO | — | `webhook_delivery_locks`, `idx_webhook_delivery_locks_claimed_at`, `claim_webhook_delivery`, `release_webhook_delivery_lock` |
| `20260916210000_backfill_catalog_stats_price_range_top_colors_materials_20260916155725.sql` | EM PRODUÇÃO | — | `zapp_catalog_stats` |
| `20260917080000_e35_fix_reposicao_backfill_perf.sql` | EM PRODUÇÃO | — | `fn_aggregate_stock_daily` |
| `20260920120000_fix_handle_new_user_missing_profiles_user_id.sql` | EM PRODUÇÃO | — | `handle_new_user` |
| `20261108030100_ft079_view_products_min_quantity.sql` | EM PRODUÇÃO | — | `vw_products_min_quantity` |
| `20260525200106_corrections_token_revocation_index.sql` | PARCIAL | `idx_token_revocations_token` | `idx_token_revocations_expires` |
| `20260526120000_fix_schema_divergences_4_tables.sql` | PARCIAL | `idx_integration_creds_provider`, `idx_integration_creds_secret_name`, `idx_color_variations_active_group`, `idx_color_variations_color_group` | `idx_token_revocations_jti`, `idx_token_revocations_expires`, `idx_token_revocations_user_id` |
| `20260526220004_fix_004_current_org_id_forgeable.sql` | PARCIAL | `color_groups_insert_own_org`, `color_groups_update_own_org`, `color_groups_delete_own_org`, `color_nuances_own_org`, `color_variations_own_org` … | `material_groups_select_own_org` |
| `20260529164602_d3a5916b-dbbd-4061-ac81-0fae3d436db7.sql` | PARCIAL | `Public`, `Authenticated`, `Admins` | `system_kill_switches`, `fn_should_apply_kill_switch`, `update_updated_at_column` |
| `20260531110300_create_user_ip_allowlist_table.sql` | PARCIAL | `Admins`, `Users`, `idx_user_ip_allowlist_user_id`, `idx_user_ip_allowlist_ip` | `user_ip_allowlist` |
| `20260601152818_92f1b6c8-885c-48aa-a3c7-3e696a0530f5.sql` | PARCIAL | `Users`, `idx_workspace_notifications_search` | `user_notification_preferences`, `idx_workspace_notifications_category` |
| `20260602040000_fix_product_triggers_cascade_guard.sql` | PARCIAL | `process_spot_products` | `fn_is_bulk_import_mode` |
| `20260604000003_add_compound_indexes_performance.sql` | PARCIAL | `idx_products_active_category`, `idx_products_active_supplier`, `idx_products_active_price`, `idx_products_active_created_desc`, `idx_products_not_deleted_active` … | `idx_stock_snapshots_variant_supplier`, `idx_order_items_order_id` |
| `20260610181110_54298897-c111-42b7-97c6-15e992e56c4b.sql` | PARCIAL | `idx_profiles_user_id`, `check_auth_config_status` | `idx_user_roles_user_id` |
| `20260613180000_reconcile_ai_enrichment_queue_drift.sql` | PARCIAL | `idx_ai_queue_pending`, `idx_ai_queue_product_id`, `authenticated_read_own_org_queue` | `ai_enrichment_queue`, `idx_ai_queue_status`, `vw_ai_enrichment_status` |
| `20260621150000_security_perf_fixes.sql` | PARCIAL | `idx_mockup_gen_jobs_product_id`, `idx_mockup_gen_jobs_technique_id`, `idx_markup_cfg_created_by`, `idx_markup_cfg_organization_id`, `idx_markup_cfg_product_id` … | `idx_quotes_assigned_to`, `idx_quotes_parent_quote_id`, `idx_kit_comments_kit_id`, `idx_kit_comments_parent_id`, `idx_b2b_collections_created_by` … |
| `20260526133316_d73e8e4c-a15c-494a-96e7-2b4463de5660.sql` | OBJETOS AUSENTES | `user_roles_self_read`, `user_roles_supervisor_read`, `order_items_select_v2`, `order_items_manage_v2`, `admin_audit_log_scoped_read` | — |
| `20260526134911_d7e74dc0-6154-4b53-811e-0431959d53e1.sql` | OBJETOS AUSENTES | `user_roles_org_admin_manage`, `user_roles_supervisor_read_v2`, `order_items_select_v3`, `order_items_insert_v3`, `order_items_update_v3` … | — |
| `20260526135538_98821269-251f-4798-9ca0-a05da7100e29.sql` | OBJETOS AUSENTES | `admin_audit_log_select_self`, `order_items_select_v4`, `order_items_insert_v4`, `order_items_update_v4`, `order_items_delete_v4` … | — |
| `20260526140224_4c26238d-957e-4392-84e1-832efa52375e.sql` | OBJETOS AUSENTES | `user_roles_self_read_v4`, `user_roles_supervisor_read_v4`, `user_roles_admin_manage_v4`, `order_items_select_v6`, `order_items_insert_v6` … | — |
| `20260526140530_b83514b8-227e-4db7-9a57-3cd289aaf58a.sql` | OBJETOS AUSENTES | `admin_audit_log_read_admin_v4`, `admin_audit_log_insert_admin_v4` | — |
| `20260526140856_740ac9ec-3238-4350-90d5-a1967cd027b4.sql` | OBJETOS AUSENTES | `user_roles_select_v2`, `user_roles_insert_admin_v2`, `user_roles_update_admin_v2`, `user_roles_delete_admin_v2`, `order_items_select_v7` … | — |
| `20260527121746_4e6187e6-a340-4b6a-8caa-71fd82f4044c.sql` | OBJETOS AUSENTES | `system_error_logs`, `Users`, `idx_system_error_logs_user_id`, `idx_system_error_logs_function_name`, `idx_system_error_logs_created_at` | — |
| `20260527143139_482b086d-660c-4025-91c5-619a87933d31.sql` | OBJETOS AUSENTES | `auto_assign_user_to_promo_brindes` | — |
| `20260527193640_e19dbe0d-694e-495e-a071-412c76e1e295.sql` | OBJETOS AUSENTES | `Admins` | — |
| `20260527193804_47a1cec9-2c6a-4a6b-9e66-1dab63e4f2f0.sql` | OBJETOS AUSENTES | `Default` | — |
| `20260527193835_c9cce192-7e99-4b28-9c5f-b2d1c6ab7836.sql` | OBJETOS AUSENTES | `Service`, `Authenticated`, `System` | — |
| `20260527195603_34cb71b1-85c2-4778-bb08-7f834ce57eef.sql` | OBJETOS AUSENTES | `Users`, `Sellers`, `Everyone`, `Admins` | — |
| `20260529192405_cf6a5a40-e160-40f1-b1de-06bd46f11999.sql` | OBJETOS AUSENTES | `Anyone`, `Users`, `Admins` | — |
| `20260531130000_rest_native_read_rls_kit_tags.sql` | OBJETOS AUSENTES | `kit_component_media_select_public`, `kit_component_print_areas_select_public`, `product_tags_select_public`, `tags_select_public` | — |
| `20260531140000_rest_native_read_rls_stock_similar.sql` | OBJETOS AUSENTES | `stock_daily_summary_select_public`, `mv_stock_velocity_select_public`, `product_relationships_select_public`, `product_group_members_select_public` | — |
| `20260531211237_c37151f5-00cf-4054-8afc-4fd1d1e6ca4c.sql` | OBJETOS AUSENTES | `Authenticated` | — |
| `20260601161255_2d6b33ef-fb12-473e-bc9e-60281da0526d.sql` | OBJETOS AUSENTES | `Users` | — |
| `20260602130000_fix_ai_description_queue_rls_policy.sql` | OBJETOS AUSENTES | `ai_queue_read_own_or_admin`, `ai_queue_insert_own`, `ai_queue_update_admin_only`, `ai_queue_delete_admin_only` | — |
| `20260604000001_fix_security_definer_search_path.sql` | OBJETOS AUSENTES | `soft_delete_record`, `restore_record`, `permanent_delete_record` | — |
| `20260604000002_webhook_idempotency.sql` | OBJETOS AUSENTES | `idx_webhook_deliveries_idempotency`, `check_webhook_dedup`, `idx_webhook_deliveries_replay_of` | — |
| `20260604000005_admin_rls_kit_write_policies.sql` | OBJETOS AUSENTES | `kcpa_admin_delete`, `kcm_admin_insert`, `kcm_admin_update`, `kcm_admin_delete` | — |
| `20260610120100_silver_depara_02_helper_sm_hex.sql` | OBJETOS AUSENTES | `fn_sm_hex_from_similares` | — |
| `20260610120500_silver_depara_06_parity_check.sql` | OBJETOS AUSENTES | `fn_parity_standardize_variant` | — |
| `20260611165827_80349d44-21b7-4867-9b98-4af61abab2bd.sql` | OBJETOS AUSENTES | `handle_password_reset_request` | — |
| `20260612113723_2e0aa953-c30f-4659-85f5-7c484bac804a.sql` | OBJETOS AUSENTES | `Authenticated`, `Users` | — |
| `20260619000003_add_keyset_pagination_indexes.sql` | OBJETOS AUSENTES | `idx_products_keyset_active`, `idx_product_variants_keyset_active`, `idx_variant_supplier_sources_keyset_active` | — |
| `20260619151002_f20a3c8a-0f5e-4693-9869-5e80440f56b2.sql` | OBJETOS AUSENTES | `Service` | — |
| `20260619153422_773d4538-2a35-47d5-b5a1-49067d2898b6.sql` | OBJETOS AUSENTES | `Public`, `Service` | — |
| `20260619160500_062cd222-4cdd-4fe5-a2f4-2a24d0bdc023.sql` | OBJETOS AUSENTES | `prr_insert_validated`, `ft_insert_validated` | — |
| `20260619200000_add_keyset_pagination_indexes.sql` | OBJETOS AUSENTES | `idx_products_keyset_active`, `idx_product_variants_keyset_active`, `idx_variant_supplier_sources_keyset_active` | — |
| `20260620110923_security_advisors_remediation_rls_initplan.sql` | OBJETOS AUSENTES | `category_ancestors_public_read` | — |
| `20260620150000_faxina_tier1_archive_orphan_tables.sql` | OBJETOS AUSENTES | `_cleanup_manifest` | — |
| `20260620200002_fix_super_filtro_pcd_index.sql` | OBJETOS AUSENTES | `idx_pcd_product_id_active` | — |
| `20260620200003_fix_super_filtro_variant_color_index.sql` | OBJETOS AUSENTES | `idx_variants_color_id_active` | — |
| `20260621000000_fix_favorite_position_race.sql` | OBJETOS AUSENTES | `fn_favorite_items_assign_position` | — |
| `20260621212000_fn_qa_orcamento_regression.sql` | OBJETOS AUSENTES | `fn_qa_orcamento_regression` | — |
| `20260706222627_edd1be33-0a88-43d8-acad-16805773d48f.sql` | OBJETOS AUSENTES | `request_rate_limits_identifier_endpoint_key` | — |
| `20260707113531_205c38da-b21e-455b-bf0a-fe762e894e57.sql` | OBJETOS AUSENTES | `fn_check_dead_letters` | — |
| `20260708123339_2b83e1a9-4b54-473f-bbc0-1e6b0170bf0c.sql` | OBJETOS AUSENTES | `Owners`, `Public` | — |
| `20260710203410_a9a3ddf5-a44e-4b3c-baa4-356225bfbe85.sql` | OBJETOS AUSENTES | `enforce_seller_cart_ready_requires_items` | — |
| `20260715164347_b0eabb91-413b-40e9-83c6-9c1c5cce2ded.sql` | OBJETOS AUSENTES | `Users`, `Owner` | — |
| `20260529141006_febe8752-03ab-4749-be30-40f709fe93fa.sql` | NÃO VERIFICÁVEL NO DUMP | — | — |
| `20260616172002_product_images_cf_reconciliation_cron.sql` | NÃO VERIFICÁVEL NO DUMP | — | — |
| `20260618000000_cart_items_quantity_positive_check.sql` | NÃO VERIFICÁVEL NO DUMP | — | — |
| `20260624102939_0c9b9295-f36f-435e-83bb-7580204b0321.sql` | NÃO VERIFICÁVEL NO DUMP | — | — |
| `20260707102816_326aa855-c8c5-4697-970a-9288e6f4d360.sql` | NÃO VERIFICÁVEL NO DUMP | — | — |
| `20260707112607_0d3fb272-970c-4199-8138-837da900bc2a.sql` | NÃO VERIFICÁVEL NO DUMP | — | — |
| `20260917060000_e18_revoke_authenticated_mcp_kv_get.sql` | NÃO VERIFICÁVEL NO DUMP | — | — |
| `20260917070000_e38_unschedule_dead_cron_jobs.sql` | NÃO VERIFICÁVEL NO DUMP | — | — |
| `20260917090000_e47_fix_schema_drift_cron_split.sql` | NÃO VERIFICÁVEL NO DUMP | — | — |
| `20260917100000_e37_split_genuine_multistatement_cron.sql` | NÃO VERIFICÁVEL NO DUMP | — | — |
| `20260917110000_e45_fix_products_comment.sql` | NÃO VERIFICÁVEL NO DUMP | — | — |
| `20261208190000_mockup_assets_bucket_privado.sql` | NÃO VERIFICÁVEL NO DUMP | — | — |

## O que falta para fechar

1. Leitura em produção de `supabase_migrations.schema_migrations` por **nome** de migration, para separar "nunca aplicada" de "aplicada com outra versão".
2. Para as que ficarem como nunca aplicadas: decidir uma a uma entre aplicar e marcar obsoleta. Algumas são destrutivas — `20260620150000_faxina_tier1_archive_orphan_tables` arquiva tabelas — e não devem ser aplicadas às cegas seis meses depois.
3. Só então escrever o recibo de cada uma no `MIGRATIONS_SYNC_LOG.md`. Escrever "pendente — aplicar" sem o passo 1 mandaria o `db-apply-migration.yml` rodar DDL já aplicada: medido em `20261108030100_ft079_view_products_min_quantity`, que não tem recibo nem está no ledger, mas cuja view `vw_products_min_quantity` existe no dump.
