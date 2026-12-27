# Lints de segurança e performance

Verificações objetivas feitas no catálogo. Um agente deve ler isto antes de propor mudanças em RLS, functions ou índices.

| severidade | código | objeto | detalhe |
|---|---|---|---|
| ALTA | view_security_definer | public.categories_tree_visual | View em public sem security_invoker: executa como owner e ignora RLS das tabelas base. |
| ALTA | view_security_definer | public.evento_fila_motivos | View em public sem security_invoker: executa como owner e ignora RLS das tabelas base. |
| ALTA | view_security_definer | public.evento_fila_saude | View em public sem security_invoker: executa como owner e ignora RLS das tabelas base. |
| ALTA | view_security_definer | public.evento_rota_entrada | View em public sem security_invoker: executa como owner e ignora RLS das tabelas base. |
| ALTA | view_security_definer | public.evento_rota_saude | View em public sem security_invoker: executa como owner e ignora RLS das tabelas base. |
| ALTA | view_security_definer | public.mv_product_cards | View em public sem security_invoker: executa como owner e ignora RLS das tabelas base. |
| ALTA | view_security_definer | public.mv_product_compositions | View em public sem security_invoker: executa como owner e ignora RLS das tabelas base. |
| ALTA | view_security_definer | public.mv_product_intelligence | View em public sem security_invoker: executa como owner e ignora RLS das tabelas base. |
| ALTA | view_security_definer | public.mv_stock_velocity | View em public sem security_invoker: executa como owner e ignora RLS das tabelas base. |
| ALTA | view_security_definer | public.v_compras_catalogo | View em public sem security_invoker: executa como owner e ignora RLS das tabelas base. |
| ALTA | view_security_definer | public.v_compras_precos_faixa | View em public sem security_invoker: executa como owner e ignora RLS das tabelas base. |
| ALTA | view_security_definer | public.v_compras_precos_variante | View em public sem security_invoker: executa como owner e ignora RLS das tabelas base. |
| ALTA | view_security_definer | public.v_integration_credentials_metadata | View em public sem security_invoker: executa como owner e ignora RLS das tabelas base. |
| ALTA | view_security_definer | public.v_kit_component_media_public | View em public sem security_invoker: executa como owner e ignora RLS das tabelas base. |
| ALTA | view_security_definer | public.v_product_compositions_public | View em public sem security_invoker: executa como owner e ignora RLS das tabelas base. |
| ALTA | view_security_definer | public.v_products_min_price | View em public sem security_invoker: executa como owner e ignora RLS das tabelas base. |
| ALTA | view_security_definer | public.v_products_public | View em public sem security_invoker: executa como owner e ignora RLS das tabelas base. |
| ALTA | view_security_definer | public.v_site_product_techniques | View em public sem security_invoker: executa como owner e ignora RLS das tabelas base. |
| ALTA | view_security_definer | public.v_suppliers_public | View em public sem security_invoker: executa como owner e ignora RLS das tabelas base. |
| ALTA | view_security_definer | public.v_system_health_dashboard | View em public sem security_invoker: executa como owner e ignora RLS das tabelas base. |
| ALTA | view_security_definer | public.v_tabela_preco_gravacao_oficial_public | View em public sem security_invoker: executa como owner e ignora RLS das tabelas base. |
| ALTA | view_security_definer | public.v_variant_sale_prices_public | View em public sem security_invoker: executa como owner e ignora RLS das tabelas base. |
| ALTA | view_security_definer | public.vw_ai_enrichment_status | View em public sem security_invoker: executa como owner e ignora RLS das tabelas base. |
| ALTA | view_security_definer | public.vw_chaves_sem_dono | View em public sem security_invoker: executa como owner e ignora RLS das tabelas base. |
| ALTA | view_security_definer | public.vw_products_min_quantity | View em public sem security_invoker: executa como owner e ignora RLS das tabelas base. |
| ALTA | view_security_definer | public.vw_rupture_confidence_audit | View em public sem security_invoker: executa como owner e ignora RLS das tabelas base. |
| ALTA | view_security_definer | public.vw_rupture_gap_purchase | View em public sem security_invoker: executa como owner e ignora RLS das tabelas base. |
| ALTA | view_security_definer | public.vw_rupture_live_divergence | View em public sem security_invoker: executa como owner e ignora RLS das tabelas base. |
| ALTA | view_security_definer | public.vw_system_health_quick | View em public sem security_invoker: executa como owner e ignora RLS das tabelas base. |
| ALTA | view_security_definer | public.vw_variant_sale_prices | View em public sem security_invoker: executa como owner e ignora RLS das tabelas base. |
| MÉDIA | no_primary_key | public._bkp_asia_pp_20261208 | Sem chave primária: Realtime/replicação e updates por linha ficam frágeis. |
| MÉDIA | no_primary_key | public._bkp_categoria_20261205 | Sem chave primária: Realtime/replicação e updates por linha ficam frágeis. |
| MÉDIA | no_primary_key | public._bkp_categoria_20261206 | Sem chave primária: Realtime/replicação e updates por linha ficam frágeis. |
| MÉDIA | no_primary_key | public._bkp_categoria_20261208 | Sem chave primária: Realtime/replicação e updates por linha ficam frágeis. |
| MÉDIA | no_primary_key | public._bkp_depara_somarcas_20261208 | Sem chave primária: Realtime/replicação e updates por linha ficam frágeis. |
| MÉDIA | no_primary_key | public._bkp_depara_spot_subtipo_20261208 | Sem chave primária: Realtime/replicação e updates por linha ficam frágeis. |
| MÉDIA | no_primary_key | public._bkp_depara_xbz_asia_spot_20261208 | Sem chave primária: Realtime/replicação e updates por linha ficam frágeis. |
| MÉDIA | no_primary_key | public._bkp_desativacao_sem_pessoa_20261209 | Sem chave primária: Realtime/replicação e updates por linha ficam frágeis. |
| MÉDIA | no_primary_key | public._bkp_f4a_pad_cat_20261209190000 | Sem chave primária: Realtime/replicação e updates por linha ficam frágeis. |
| MÉDIA | no_primary_key | public._bkp_f4a_pca_20261209190000 | Sem chave primária: Realtime/replicação e updates por linha ficam frágeis. |
| MÉDIA | no_primary_key | public._bkp_f4a_products_cat_20261209190000 | Sem chave primária: Realtime/replicação e updates por linha ficam frágeis. |
| MÉDIA | no_primary_key | public._bkp_f4b_pad_tec_20261209200000 | Sem chave primária: Realtime/replicação e updates por linha ficam frágeis. |
| MÉDIA | no_primary_key | public._bkp_f4b_svm_20261209200000 | Sem chave primária: Realtime/replicação e updates por linha ficam frágeis. |
| MÉDIA | no_primary_key | public._bkp_gravacao_squeeze_20261206 | Sem chave primária: Realtime/replicação e updates por linha ficam frágeis. |
| MÉDIA | no_primary_key | public._bkp_kit_material_20261205 | Sem chave primária: Realtime/replicação e updates por linha ficam frágeis. |
| MÉDIA | no_primary_key | public._bkp_kit_material_20261205b | Sem chave primária: Realtime/replicação e updates por linha ficam frágeis. |
| MÉDIA | no_primary_key | public._bkp_kit_print_areas_20261206 | Sem chave primária: Realtime/replicação e updates por linha ficam frágeis. |
| MÉDIA | no_primary_key | public._bkp_material_auto2802_20261206 | Sem chave primária: Realtime/replicação e updates por linha ficam frágeis. |
| MÉDIA | no_primary_key | public._bkp_material_boro_20261206 | Sem chave primária: Realtime/replicação e updates por linha ficam frágeis. |
| MÉDIA | no_primary_key | public._bkp_material_incertos_20261206 | Sem chave primária: Realtime/replicação e updates por linha ficam frágeis. |
| MÉDIA | no_primary_key | public._bkp_products_padronizacao_id_20261221 | Sem chave primária: Realtime/replicação e updates por linha ficam frágeis. |
| MÉDIA | no_primary_key | public._bkp_pvp_vss_20261213 | Sem chave primária: Realtime/replicação e updates por linha ficam frágeis. |
| MÉDIA | no_primary_key | public._bkp_sublimacao_20261206 | Sem chave primária: Realtime/replicação e updates por linha ficam frágeis. |
| MÉDIA | no_primary_key | public.acesso_usuario | Sem chave primária: Realtime/replicação e updates por linha ficam frágeis. |
| MÉDIA | rls_no_policies | public._bkp_f24_backfill_prata_20261211 | RLS ligado sem policies: inacessível via API (só service_role). |
| MÉDIA | rls_no_policies | public._bkp_products_padronizacao_id_20261221 | RLS ligado sem policies: inacessível via API (só service_role). |
| MÉDIA | rls_no_policies | public._bkp_profiles_org_20261206 | RLS ligado sem policies: inacessível via API (só service_role). |
| MÉDIA | rls_no_policies | public.esteira_rpcs_protegidas | RLS ligado sem policies: inacessível via API (só service_role). |
| MÉDIA | rls_no_policies | public.secd_execute_revoked | RLS ligado sem policies: inacessível via API (só service_role). |
| MÉDIA | rls_no_policies | public.view_gate_backup | RLS ligado sem policies: inacessível via API (só service_role). |
| BAIXA | extension_in_public | pg_repack | Extensão instalada no schema public (recomendado: schema extensions). |
| BAIXA | extension_in_public | pgstattuple | Extensão instalada no schema public (recomendado: schema extensions). |
| BAIXA | fk_without_index | public.ai_workflow_runs.ai_workflow_runs_triggered_by_fkey | FK sem índice nas colunas ['triggered_by']: joins e DELETE/UPDATE na tabela pai ficam lentos. |
| BAIXA | fk_without_index | public.ai_workflows.ai_workflows_created_by_fkey | FK sem índice nas colunas ['created_by']: joins e DELETE/UPDATE na tabela pai ficam lentos. |
| BAIXA | fk_without_index | public.ai_workflows.ai_workflows_updated_by_fkey | FK sem índice nas colunas ['updated_by']: joins e DELETE/UPDATE na tabela pai ficam lentos. |
| BAIXA | fk_without_index | public.ci_vitality_alerts.ci_vitality_alerts_snapshot_id_fkey | FK sem índice nas colunas ['snapshot_id']: joins e DELETE/UPDATE na tabela pai ficam lentos. |
| BAIXA | fk_without_index | public.kit_component_print_library.kit_component_print_library_tabela_preco_id_fkey | FK sem índice nas colunas ['tabela_preco_id']: joins e DELETE/UPDATE na tabela pai ficam lentos. |
| BAIXA | fk_without_index | public.product_code_aliases.product_code_aliases_supplier_id_fkey | FK sem índice nas colunas ['supplier_id']: joins e DELETE/UPDATE na tabela pai ficam lentos. |
| BAIXA | fk_without_index | public.product_families.product_families_material_group_id_fkey | FK sem índice nas colunas ['material_group_id']: joins e DELETE/UPDATE na tabela pai ficam lentos. |
| BAIXA | fk_without_index | public.product_family_rules.product_family_rules_material_group_id_fkey | FK sem índice nas colunas ['material_group_id']: joins e DELETE/UPDATE na tabela pai ficam lentos. |
| BAIXA | fk_without_index | public.product_variants.product_variants_promo_code_livro_fkey | FK sem índice nas colunas ['id', 'promo_code']: joins e DELETE/UPDATE na tabela pai ficam lentos. |
| BAIXA | fk_without_index | public.products.products_promo_code_livro_fkey | FK sem índice nas colunas ['id', 'promo_code']: joins e DELETE/UPDATE na tabela pai ficam lentos. |
| BAIXA | fk_without_index | public.produtos_categoria_pendencias.produtos_categoria_pendencias_categoria_atual_id_fkey | FK sem índice nas colunas ['categoria_atual_id']: joins e DELETE/UPDATE na tabela pai ficam lentos. |
| BAIXA | fk_without_index | public.produtos_categoria_pendencias.produtos_categoria_pendencias_categoria_sugerida_id_fkey | FK sem índice nas colunas ['categoria_sugerida_id']: joins e DELETE/UPDATE na tabela pai ficam lentos. |
| BAIXA | fk_without_index | public.produtos_padronizacao.produtos_padronizacao_categoria_id_fkey | FK sem índice nas colunas ['categoria_id']: joins e DELETE/UPDATE na tabela pai ficam lentos. |
| BAIXA | fk_without_index | public.produtos_padronizacao.produtos_padronizacao_tecnica_codigo_fkey | FK sem índice nas colunas ['tecnica_codigo']: joins e DELETE/UPDATE na tabela pai ficam lentos. |
| BAIXA | fk_without_index | public.step_up_tokens.step_up_tokens_challenge_id_fkey | FK sem índice nas colunas ['challenge_id']: joins e DELETE/UPDATE na tabela pai ficam lentos. |
| BAIXA | fk_without_index | public.stock_daily_summary.stock_daily_summary_variant_id_fkey | FK sem índice nas colunas ['variant_id']: joins e DELETE/UPDATE na tabela pai ficam lentos. |
| BAIXA | fk_without_index | public.stock_snapshots.stock_snapshots_supplier_branch_id_fkey | FK sem índice nas colunas ['supplier_branch_id']: joins e DELETE/UPDATE na tabela pai ficam lentos. |
| BAIXA | policy_auth_fn_not_wrapped | public._bkp_asia_pp_20261208.Default system policy | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public._bkp_categoria_20261205.Default system policy | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public._bkp_categoria_20261206.Default system policy | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public._bkp_categoria_20261208.Default system policy | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public._bkp_depara_somarcas_20261208.Default system policy | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public._bkp_depara_spot_subtipo_20261208.Default system policy | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public._bkp_depara_xbz_asia_spot_20261208.Default system policy | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public._bkp_desativacao_sem_pessoa_20261209.Default system policy | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public._bkp_f4a_pad_cat_20261209190000.Default system policy | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public._bkp_f4a_pca_20261209190000.Default system policy | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public._bkp_f4a_pca_criadas_20261209190000.Default system policy | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public._bkp_f4a_products_cat_20261209190000.Default system policy | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public._bkp_f4b_pad_tec_20261209200000.Default system policy | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public._bkp_f4b_pm_criadas_20261209200000.Default system policy | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public._bkp_f4b_prod_mat_20261209200000.Default system policy | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public._bkp_f4b_svm_20261209200000.Default system policy | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public._bkp_f4b_svm_mudancas_20261209200000.Default system policy | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public._bkp_gravacao_squeeze_20261206.Default system policy | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public._bkp_kit_material_20261205.Default system policy | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public._bkp_kit_material_20261205b.Default system policy | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public._bkp_kit_print_areas_20261206.Default system policy | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public._bkp_locked_fields_20261209.Default system policy | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public._bkp_material_auto2802_20261206.Default system policy | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public._bkp_material_boro_20261206.Default system policy | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public._bkp_material_incertos_20261206.Default system policy | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public._bkp_products_padronizacao_id_20261209150000.Default system policy | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public._bkp_sublimacao_20261206.Default system policy | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.acesso_usuario.acesso_usuario_atualizar_proprio | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.acesso_usuario.acesso_usuario_ler_proprio | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.acesso_usuario.acesso_usuario_ler_time | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.admin_audit_log.Admins can view audit logs | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.admin_audit_log.admin_audit_log_insert_admin_v5 | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.admin_audit_log.admin_audit_log_insert_self | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.admin_audit_log.admin_audit_log_insert_v3 | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.admin_audit_log.admin_audit_log_read_admin_v5 | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.admin_audit_log.admin_audit_log_read_v3 | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.admin_audit_log.admin_audit_log_select_self | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.ai_usage_logs.Service role can insert AI usage logs | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.app_vitals.Admins can view app vitals | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.bot_detection_log.Service role can insert bot log | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.connection_test_history.Service role inserts connection_test_history | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.crm_seller_identity_links.Default system policy | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.frontend_telemetry.Admins can read telemetry | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.generated_mockups.generated_mockups_coordinator read | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.login_attempts.Service role can insert login attempts | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.magic_up_brand_kits.brand_kits_coordinator read | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.magic_up_campaigns.campaigns_coordinator read | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.magic_up_generations.generations_coordinator read | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.magic_up_reactions.reactions_coordinator read | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.mfa_exemptions.mfa_exemptions_select_admin | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.mfa_exemptions.mfa_exemptions_select_self | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.ownership_audit_reports.Admins/Devs can select audit reports | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.password_reset_requests.Users can only see their own requests | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.product_publication_holds.product_publication_holds_admin_read | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.public_token_failures.Service role inserts token failures | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.system_error_logs.Users can insert their own error logs | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.system_error_logs.Users can view their own error logs | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.system_settings.Admins can update settings | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.user_notification_preferences.Users can manage their own notification preferences | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.user_preferences.Users can manage their own preferences | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.user_roles.user_roles_delete_admin_v2 | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.user_roles.user_roles_insert_admin_v2 | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.user_roles.user_roles_self_read | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.user_roles.user_roles_self_read_v4 | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.user_roles.user_roles_update_admin_v2 | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.webhook_delivery_metrics.Admins can view webhook metrics | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.workspace_notifications.Users can delete own notifications | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.workspace_notifications.Users can insert notifications for themselves | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.workspace_notifications.Users can read own notifications | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.workspace_notifications.Users can update own notifications | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| INFO | realtime_replica_identity | public.custom_kits | Publicada no Realtime sem REPLICA IDENTITY FULL: eventos de UPDATE/DELETE não trazem `old` completo. |
| INFO | realtime_replica_identity | public.kit_comments | Publicada no Realtime sem REPLICA IDENTITY FULL: eventos de UPDATE/DELETE não trazem `old` completo. |
| INFO | realtime_replica_identity | public.product_views | Publicada no Realtime sem REPLICA IDENTITY FULL: eventos de UPDATE/DELETE não trazem `old` completo. |
| INFO | realtime_replica_identity | public.search_analytics | Publicada no Realtime sem REPLICA IDENTITY FULL: eventos de UPDATE/DELETE não trazem `old` completo. |
| INFO | realtime_replica_identity | public.user_notification_preferences | Publicada no Realtime sem REPLICA IDENTITY FULL: eventos de UPDATE/DELETE não trazem `old` completo. |
| INFO | rpc_anon_executable | public.check_login_rate_limit(_email text, _ip text) | SECURITY DEFINER chamável via RPC por anon (sem login): roda com privilégios do owner. Confirme que é intencional (Supabase dá EXECUTE a anon por padrão; revogue se não for API pública). |
| INFO | rpc_anon_executable | public.fn_super_filtro(p_search_term text, p_category_slug text, p_category_id uuid, p_brands text[], p_only_in_stock boolean, p_min_price numeric, p_max_price numeric, p_target_audiences text[], p_is_kit boolean, p_is_textil boolean, p_is_thermal boolean, p_has_gift_box boolean, p_material_groups text[], p_technique_groups text[], p_color_groups text[], p_date_slugs text[], p_endomarketing boolean, p_limit integer, p_offset integer, p_sort text) | SECURITY DEFINER chamável via RPC por anon (sem login): roda com privilégios do owner. Confirme que é intencional (Supabase dá EXECUTE a anon por padrão; revogue se não for API pública). |
| INFO | rpc_anon_executable | public.fn_super_filtro_facets(p_search_term text, p_category_slug text, p_category_id uuid, p_brands text[], p_only_in_stock boolean, p_min_price numeric, p_max_price numeric, p_target_audiences text[], p_is_kit boolean, p_is_textil boolean, p_is_thermal boolean, p_has_gift_box boolean, p_material_groups text[], p_technique_groups text[], p_color_groups text[], p_date_slugs text[], p_endomarketing boolean) | SECURITY DEFINER chamável via RPC por anon (sem login): roda com privilégios do owner. Confirme que é intencional (Supabase dá EXECUTE a anon por padrão; revogue se não for API pública). |
| INFO | rpc_anon_executable | public.fn_super_filtro_price_range(p_brands text[], p_category_slug text, p_target_audiences text[], p_is_textil boolean, p_is_thermal boolean, p_only_in_stock boolean) | SECURITY DEFINER chamável via RPC por anon (sem login): roda com privilégios do owner. Confirme que é intencional (Supabase dá EXECUTE a anon por padrão; revogue se não for API pública). |
| INFO | rpc_anon_executable | public.get_colecao_publica(p_token text) | SECURITY DEFINER chamável via RPC por anon (sem login): roda com privilégios do owner. Confirme que é intencional (Supabase dá EXECUTE a anon por padrão; revogue se não for API pública). |
| INFO | rpc_anon_executable | public.get_quote_public_by_token(_token text) | SECURITY DEFINER chamável via RPC por anon (sem login): roda com privilégios do owner. Confirme que é intencional (Supabase dá EXECUTE a anon por padrão; revogue se não for API pública). |
| INFO | rpc_anon_executable | public.get_quote_public_portal(_token text) | SECURITY DEFINER chamável via RPC por anon (sem login): roda com privilégios do owner. Confirme que é intencional (Supabase dá EXECUTE a anon por padrão; revogue se não for API pública). |
| INFO | rpc_anon_executable | public.get_sitemap_public(p_limit integer, p_offset integer) | SECURITY DEFINER chamável via RPC por anon (sem login): roda com privilégios do owner. Confirme que é intencional (Supabase dá EXECUTE a anon por padrão; revogue se não for API pública). |
| INFO | rpc_anon_executable | public.magazine_recipient_open(p_code text, p_slug text, p_device_fp text, p_ip text, p_user_agent text, p_device_type text, p_browser text, p_os text, p_city text, p_region text, p_country text, p_referer_host text) | SECURITY DEFINER chamável via RPC por anon (sem login): roda com privilégios do owner. Confirme que é intencional (Supabase dá EXECUTE a anon por padrão; revogue se não for API pública). |
| INFO | rpc_anon_executable | public.magazine_recipient_progress(p_code text, p_open_id uuid, p_page_index integer) | SECURITY DEFINER chamável via RPC por anon (sem login): roda com privilégios do owner. Confirme que é intencional (Supabase dá EXECUTE a anon por padrão; revogue se não for API pública). |
| INFO | rpc_anon_executable | public.mark_quote_token_viewed(_token text) | SECURITY DEFINER chamável via RPC por anon (sem login): roda com privilégios do owner. Confirme que é intencional (Supabase dá EXECUTE a anon por padrão; revogue se não for API pública). |
| INFO | rpc_anon_executable | public.mark_quote_viewed(_token text) | SECURITY DEFINER chamável via RPC por anon (sem login): roda com privilégios do owner. Confirme que é intencional (Supabase dá EXECUTE a anon por padrão; revogue se não for API pública). |
| INFO | rpc_anon_executable | public.request_password_reset(p_email text) | SECURITY DEFINER chamável via RPC por anon (sem login): roda com privilégios do owner. Confirme que é intencional (Supabase dá EXECUTE a anon por padrão; revogue se não for API pública). |
| INFO | rpc_anon_executable | public.sign_quote_public(_token text, _signer_name text, _signer_document text, _signature_hash text, _user_agent text) | SECURITY DEFINER chamável via RPC por anon (sem login): roda com privilégios do owner. Confirme que é intencional (Supabase dá EXECUTE a anon por padrão; revogue se não for API pública). |
