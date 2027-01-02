# CHANGELOG do snapshot Supabase

Diff semântico gerado a cada coleta em que algo mudou.

## 2027-01-02 18:19 UTC

- **functions** alterado (2): `public.fn_get_customization_price(p_area_id uuid, p_quantidade integer, p_num_cores integer, p_largura_cm numeric, p_altura_cm numeric, p_num_pontos integer)`, `public.is_supervisor_or_above(_user_id uuid)`

## 2027-01-02 15:15 UTC

- **grants** alterado (1): `public.quotes:authenticated`
- **migrations** adicionado (1): `20270106120000_orcamento_cancela_sem_apagar`

## 2027-01-02 11:17 UTC

- **colunas** adicionado (9): `archive.foto_area_nome_antigo_20261221.canonical_image_id`, `archive.foto_area_nome_antigo_20261221.content_hash`, `archive.foto_area_nome_antigo_20261221.file_size_bytes`, `archive.foto_area_nome_antigo_20261221.guardado_em`, `archive.foto_area_nome_antigo_20261221.height_px`, `archive.foto_area_nome_antigo_20261221.id`, `archive.foto_area_nome_antigo_20261221.is_shared`, `archive.foto_area_nome_antigo_20261221.width_px`, `public.quote_commercial_rules.validity_days`
- **colunas** alterado (2): `public.product_variants.next_date_1`, `public.product_variants.next_quantity_1`
- **constraints** adicionado (1): `public.quote_commercial_rules.quote_commercial_rules_validity_days_check`
- **functions** adicionado (1): `public.fn_variant_stock_consult(p_variant_ids uuid[])`
- **functions** alterado (5): `public.fn_asia_stock_fast_sync(p_skus jsonb)`, `public.fn_quotes_max_validity()`, `public.has_role(_user_id uuid, _role app_role)`, `public.is_coord_or_above(_user_id uuid)`, `public.record_platform_failure(p_operation text, p_table text, p_rpc_name text, p_duration_ms integer, p_error_message text, p_is_503 boolean, p_is_cold_start boolean, p_retry_count integer)`
- **migrations** adicionado (8): `20261226110000_foto_de_area_spot_nome_antigo_500`, `20261227180000_rotinas_que_falham_em_silencio_itens_vivos`, `20261229120000_align_product_variants_colunas_de_reposicao_replay`, `20270102130000_estoque_asia_prata_vinculo_por_variante`, `20270102160000_record_platform_failure_sem_returning`, `20270103120000_mfa_pendencias_legivel_pela_tela`, `20270106100000_validade_editavel_pelo_coordenador`, `20270106110000_estoque_sob_consulta_por_variante`
- **policies (RLS)** alterado (1): `public.quote_commercial_rules.quote_commercial_rules_update`
- **tabelas** adicionado (1): `archive.foto_area_nome_antigo_20261221`
- **views** alterado (1): `public.v_mfa_pendencias`

## 2027-01-02 04:19 UTC

- **functions** adicionado (1): `public.fn_quote_desconto_da_linha(_bruto numeric, _pct numeric, _valor numeric)`
- **functions** alterado (3): `public.fn_quote_items_calc_subtotal()`, `public.fn_quote_recalcular_totais(_quote_id uuid)`, `public.fn_quote_somar_itens(_quote_id uuid, _acrescimo numeric)`
- **migrations** adicionado (1): `20270105150000_desconto_do_item_no_total`
- **triggers** alterado (1): `public.quote_items.trg_quote_items_calc_subtotal`

## 2027-01-02 03:19 UTC

- **functions** alterado (5): `public.enviar_orcamento_ao_cliente(p_quote_id uuid, p_canais text[], p_cadencia_id text, p_cadencia_nome text, p_validade date, p_simular boolean)`, `public.fn_quote_items_calc_subtotal()`, `public.fn_quote_somar_itens(_quote_id uuid, _acrescimo numeric)`, `public.fn_quotes_max_validity()`, `public.registrar_envio_orcamento(p_quote_id uuid, p_canal text)`
- **migrations** adicionado (2): `20270104090000_envio_sem_contato_fica_visivel`, `20270105140000_orcamento_contato_e_validade`
- **views** alterado (2): `public.evento_fila_motivos`, `public.evento_fila_saude`

## 2027-01-02 02:21 UTC

- **colunas** adicionado (18): `public.category_external_aliases.category_id`, `public.category_external_aliases.created_at`, `public.category_external_aliases.deleted_at`, `public.category_external_aliases.external_key`, `public.category_external_aliases.id`, `public.category_external_aliases.source`, `public.category_external_aliases.updated_at`, `public.quote_client_sends.cadencia_id`, `public.quote_client_sends.cadencia_nome`, `public.quote_commercial_rules.default_discount_percent`, `public.quote_commercial_rules.id`, `public.quote_commercial_rules.min_order_mode`, `public.quote_commercial_rules.min_order_value`, `public.quote_commercial_rules.singleton`, `public.quote_commercial_rules.updated_at`, `public.quote_commercial_rules.updated_by`, `public.quotes.line_discount_amount`, `public.seller_discount_limits.uses_default`
- **colunas** alterado (1): `public.seller_discount_limits.approval_required_above`
- **constraints** adicionado (15): `public.category_external_aliases.category_external_aliases_category_id_fkey`, `public.category_external_aliases.category_external_aliases_pkey`, `public.category_external_aliases.category_external_aliases_unique`, `public.quote_commercial_rules.quote_commercial_rules_default_discount_percent_check`, `public.quote_commercial_rules.quote_commercial_rules_min_order_mode_check`, `public.quote_commercial_rules.quote_commercial_rules_min_order_value_check`, `public.quote_commercial_rules.quote_commercial_rules_pkey`, `public.quote_commercial_rules.quote_commercial_rules_singleton_check`, `public.quote_commercial_rules.quote_commercial_rules_singleton_key`, `public.quote_commercial_rules.quote_commercial_rules_updated_by_fkey`, `public.quote_item_personalizations.trg_quotes_recalc_no_fim`, `public.quote_items.trg_quotes_recalc_no_fim`, `public.quotes.trg_quotes_min_order_insert`, `public.quotes.trg_quotes_min_order_update`, `public.quotes.trg_quotes_recalc_from_header`
- **functions** adicionado (15): `public.acesso_meu_time_id()`, `public.enviar_orcamento_ao_cliente(p_quote_id uuid, p_canais text[], p_cadencia_id text, p_cadencia_nome text, p_validade date, p_simular boolean)`, `public.fn_propagate_default_discount()`, `public.fn_quote_commercial_rules_stamp()`, `public.fn_quote_recalcular_se_fechou(_quote_id uuid)`, `public.fn_quote_recalcular_totais(_quote_id uuid)`, `public.fn_quote_somar_itens(_quote_id uuid, _acrescimo numeric)`, `public.fn_quotes_max_validity()`, `public.fn_quotes_min_order()`, `public.fn_quotes_recalc_from_header()`, `public.fn_quotes_recalc_no_fim()`, `public.fn_seller_discount_limit_default()`, `public.pode_ler_arquivo_de_personalizacao(p_caminho text)`, `public.quote_margin_alert(p_quote_id uuid)`, `public.set_category_external_aliases_updated_at()`
- **functions** alterado (11): `public.eventos_publicar(p_tipo text, p_origem text, p_dados jsonb, p_ids jsonb, p_chave_unica text, p_versao integer)`, `public.fn_audit_row_change()`, `public.fn_ensure_seller_discount_limit()`, `public.fn_qip_propagate_to_quote_items()`, `public.fn_quotes_calc_real_values()`, `public.fn_quotes_recalc_subtotal_from_items()`, `public.has_role(_user_id uuid, _role app_role)`, `public.is_coord_or_above(_user_id uuid)`, `public.is_kit_viewer(_kit_id uuid, _user_id uuid)`, `public.is_supervisor_or_above(_user_id uuid)`, `public.user_is_org_member(org_id uuid)`
- **grants** adicionado (5): `public.category_external_aliases:anon`, `public.category_external_aliases:authenticated`, `public.category_external_aliases:service_role`, `public.quote_commercial_rules:authenticated`, `public.quote_commercial_rules:service_role`
- **indexes** adicionado (5): `public.category_external_aliases_category_id_idx`, `public.category_external_aliases_pkey`, `public.category_external_aliases_unique`, `public.quote_commercial_rules_pkey`, `public.quote_commercial_rules_singleton_key`
- **lints** adicionado (2): `fk_without_index:public.quote_commercial_rules.quote_commercial_rules_updated_by_fkey`, `policy_auth_fn_not_wrapped:public.admin_audit_log.Devs can read audit logs`
- **lints** removido (3): `policy_auth_fn_not_wrapped:public.acesso_usuario.acesso_usuario_ler_time`, `policy_auth_fn_not_wrapped:public.admin_audit_log.admin_audit_log_read_v3`, `policy_auth_fn_not_wrapped:public.admin_audit_log.admin_audit_log_select_self`
- **migrations** adicionado (7): `20270103100000_regras_comerciais_do_orcamento`, `20270103110000_envio_orcamento_com_cadencia`, `20270103121000_category_external_aliases`, `20270103130000_total_do_orcamento_linha_a_linha`, `20270103202000_acesso_usuario_leitura_do_time`, `20270103204000_auditoria_permissao_uma_vez_por_consulta`, `20270103205800_leitura_de_arquivos_de_personalizacao`
- **policies (RLS)** adicionado (6): `public.category_external_aliases.category_external_aliases_admin_write`, `public.category_external_aliases.category_external_aliases_select_authenticated`, `public.category_external_aliases.category_external_aliases_write_service`, `public.quote_commercial_rules.quote_commercial_rules_select`, `public.quote_commercial_rules.quote_commercial_rules_update`, `storage.objects.personalization_images_owner_insert`
- **policies (RLS)** removido (4): `storage.objects.Acesso de inserção para usuários autenticados em personaliza`, `storage.objects.Acesso de leitura para usuários autenticados em personalizatio`, `storage.objects.Authenticated users can upload personalization images`, `storage.objects.Authenticated users can view personalization images`
- **policies (RLS)** alterado (8): `public.acesso_usuario.acesso_usuario_ler_time`, `public.admin_audit_log.Admins can view audit logs`, `public.admin_audit_log.Devs can read audit logs`, `public.admin_audit_log.admin_audit_log_read_admin_v5`, `public.admin_audit_log.admin_audit_log_read_scoped`, `public.admin_audit_log.admin_audit_log_read_v3`, `public.admin_audit_log.admin_audit_log_select_self`, `storage.objects.personalization_images_owner_select`
- **tabelas** adicionado (2): `public.category_external_aliases`, `public.quote_commercial_rules`
- **triggers** adicionado (12): `public.category_external_aliases.category_external_aliases_set_updated_at`, `public.quote_commercial_rules.trg_audit_quote_commercial_rules`, `public.quote_commercial_rules.trg_propagate_default_discount`, `public.quote_commercial_rules.trg_quote_commercial_rules_stamp`, `public.quote_item_personalizations.trg_quotes_recalc_no_fim`, `public.quote_items.trg_quotes_recalc_no_fim`, `public.quotes.trg_quotes_max_validity`, `public.quotes.trg_quotes_min_order_insert`, `public.quotes.trg_quotes_min_order_update`, `public.quotes.trg_quotes_recalc_from_header`, `public.quotes.trg_quotes_recalc_real_values`, `public.seller_discount_limits.trg_seller_discount_limit_default`
- **triggers** alterado (1): `public.quotes.trg_quotes_calc_real_values`

## 2027-01-01 12:22 UTC

- **functions** alterado (1): `public.fn_quotes_calc_real_values()`

## 2027-01-01 04:19 UTC

- **colunas** adicionado (9): `public.magazine_public_view_events_2027_04.id`, `public.magazine_public_view_events_2027_04.ip_hash`, `public.magazine_public_view_events_2027_04.magazine_id`, `public.magazine_public_view_events_2027_04.page_index`, `public.magazine_public_view_events_2027_04.referer_host`, `public.magazine_public_view_events_2027_04.session_id`, `public.magazine_public_view_events_2027_04.token_hash`, `public.magazine_public_view_events_2027_04.user_agent_hash`, `public.magazine_public_view_events_2027_04.viewed_at`
- **constraints** adicionado (2): `public.magazine_public_view_events_2027_04.magazine_public_view_events_2027_04_pkey`, `public.magazine_public_view_events_2027_04.magazine_public_view_events_magazine_id_fkey`
- **grants** adicionado (1): `public.magazine_public_view_events_2027_04:service_role`
- **indexes** adicionado (3): `public.magazine_public_view_events_2027_04_magazine_id_idx`, `public.magazine_public_view_events_2027_04_pkey`, `public.magazine_public_view_events_2027_04_token_hash_viewed_at_idx`
- **policies (RLS)** adicionado (2): `public.magazine_public_view_events_2027_04.view_events_read`, `public.magazine_public_view_events_2027_04.view_events_service_all`
- **tabelas** adicionado (1): `public.magazine_public_view_events_2027_04`

## 2027-01-01 02:22 UTC

- **functions** alterado (1): `public.is_supervisor_or_above(_user_id uuid)`
- **migrations** adicionado (1): `20270104152000_prata_leitura_so_supervisor`
- **policies (RLS)** alterado (2): `public.produtos_padronizacao.pad_authenticated_read`, `public.produtos_padronizacao_variantes.pad_var_authenticated_read`

## 2026-12-31 17:30 UTC

- **functions** alterado (1): `public.fn_custos_visiveis()`
- **migrations** adicionado (1): `20270103140000_fn_custos_visiveis_fecha_para_logado`

## 2026-12-31 14:38 UTC

- **migrations** adicionado (1): `20270102120100_views_que_so_existiam_no_banco`

## 2026-12-31 13:30 UTC

- **functions** adicionado (2): `public.fn_custos_visiveis()`, `public.fn_gravar_custo_importado(p_itens jsonb)`
- **functions** alterado (2): `public.generate_product_jsonld(p_product_id uuid, p_base_url text)`, `public.is_supervisor_or_above(_user_id uuid)`
- **grants** alterado (1): `public.products:authenticated`
- **migrations** adicionado (1): `20270102120000_fecha_custo_products`
- **policies (RLS)** alterado (2): `public.produtos_padronizacao.pad_authenticated_read`, `public.produtos_padronizacao_variantes.pad_var_authenticated_read`
- **views** alterado (13): `public.v_compras_catalogo`, `public.v_db_health_audit`, `public.v_products_complete`, `public.v_products_kit_builder`, `public.vw_packagings_catalog`, `public.vw_product_all_packaging_options`, `public.vw_product_notebook_complete`, `public.vw_product_novelties_active`, `public.vw_products_commercial_packing`, `public.vw_products_packaging_info`, `public.vw_somarcas_materials`, `public.vw_spot_price_alerts`, `public.vw_xbz_produtos_sem_imagem`

## 2026-12-31 11:23 UTC

- **functions** alterado (7): `public.can_view_audit_logs(_user_id uuid)`, `public.has_role(_user_id uuid, _role app_role)`, `public.is_admin_strict(_user_id uuid)`, `public.is_dev(_user_id uuid)`, `public.is_kit_viewer(_kit_id uuid, _user_id uuid)`, `public.is_supervisor_or_above(_user_id uuid)`, `public.user_is_org_member(org_id uuid)`
- **grants** alterado (1): `public.suppliers:authenticated`
- **migrations** adicionado (1): `20270102150000_suppliers_leitura_por_coluna`

## 2026-12-31 08:22 UTC

- **functions** alterado (1): `public.is_supervisor_or_above(_user_id uuid)`

## 2026-12-31 03:20 UTC

- **functions** alterado (3): `public.magazine_recipient_link_create(p_magazine_id uuid, p_crm_company_id text, p_company_name text, p_crm_contact_id text, p_contact_name text, p_contact_phone text, p_contact_email text)`, `public.magazine_recipient_link_revoke(p_link_id uuid)`, `public.magazine_recipient_progress(p_code text, p_open_id uuid, p_page_index integer)`

## 2026-12-30 22:38 UTC

- **functions** alterado (4): `public.eventos_publicar(p_tipo text, p_origem text, p_dados jsonb, p_ids jsonb, p_chave_unica text, p_versao integer)`, `public.is_coord_or_above(_user_id uuid)`, `public.registrar_envio_orcamento(p_quote_id uuid, p_canal text)`, `public.user_is_org_member(org_id uuid)`

## 2026-12-30 20:17 UTC

- **functions** alterado (21): `public.create_quote_approval_link(_quote_id uuid, _client_name text, _client_email text, _validity_days integer)`, `public.fn_verify_anon_catalog_grants()`, `public.get_colecao_publica(p_token text)`, `public.get_product_variants_with_prices(p_product_id uuid, p_quantity integer)`, `public.get_quote_approval_summary(_token text)`, `public.get_quote_public_by_token(_token text)`, `public.get_quote_public_portal(_token text)`, `public.get_quote_token_by_value(_token text)`, `public.get_quote_token_public(_token text)`, `public.is_supervisor_or_above(_user_id uuid)`, `public.magazine_recipient_link_create(p_magazine_id uuid, p_crm_company_id text, p_company_name text, p_crm_contact_id text, p_contact_name text, p_contact_phone text, p_contact_email text)`, `public.magazine_recipient_link_revoke(p_link_id uuid)`, `public.magazine_recipient_open(p_code text, p_slug text, p_device_fp text, p_ip text, p_user_agent text, p_device_type text, p_browser text, p_os text, p_city text, p_region text, p_country text, p_referer_host text)`, `public.magazine_recipient_progress(p_code text, p_open_id uuid, p_page_index integer)`, `public.mark_quote_approval_viewed(_token text)`, `public.mark_quote_token_viewed(_token text)`, `public.mark_quote_viewed(_token text)`, `public.sign_quote_public(_token text, _signer_name text, _signer_document text, _signature_hash text, _user_agent text)`, `public.sign_quote_response(_token text, _response text, _response_notes text, _signer_name text, _signer_document text, _signature_hash text)`, `public.submit_quote_response(_token text, _response text, _response_notes text)`, `public.trg_fn_update_preferred_on_stock_change()`
- **grants** removido (7): `public.product_novelties:anon`, `public.product_variants:anon`, `public.v_compras_catalogo:anon`, `public.v_compras_precos_faixa:anon`, `public.vw_somarcas_materials:authenticated`, `public.vw_spot_price_alerts:authenticated`, `public.vw_xbz_produtos_sem_imagem:authenticated`
- **grants** alterado (4): `public.kit_share_tokens:authenticated`, `public.kit_share_tokens:service_role`, `public.quote_approval_tokens:authenticated`, `public.quote_approval_tokens:service_role`
- **lints** removido (8): `rpc_anon_executable:public.get_colecao_publica(p_token text)`, `rpc_anon_executable:public.get_quote_public_by_token(_token text)`, `rpc_anon_executable:public.get_quote_public_portal(_token text)`, `rpc_anon_executable:public.magazine_recipient_open(p_code text, p_slug text, p_device_fp text, p_ip text, p_user_agent text, p_device_type text, p_browser text, p_os text, p_city text, p_region text, p_country text, p_referer_host text)`, `rpc_anon_executable:public.magazine_recipient_progress(p_code text, p_open_id uuid, p_page_index integer)`, `rpc_anon_executable:public.mark_quote_token_viewed(_token text)`, `rpc_anon_executable:public.mark_quote_viewed(_token text)`, `rpc_anon_executable:public.sign_quote_public(_token text, _signer_name text, _signer_document text, _signature_hash text, _user_agent text)`
- **migrations** adicionado (1): `20270102151000_sem_link_publico_e_leitura_do_catalogo`
- **policies (RLS)** removido (4): `public.collection_products.anon_read_public_collection_products`, `public.collections.collections_anon_shared_view`, `public.favorite_items.fi_anon_via_shared_list`, `public.favorite_lists.fl_anon_select_via_token`
- **policies (RLS)** alterado (5): `public.collection_items.collection_items_select`, `public.collection_products.collection_products_select`, `public.produtos_padronizacao.pad_authenticated_read`, `public.produtos_padronizacao_variantes.pad_var_authenticated_read`, `public.user_comparisons.users_select_own_comparisons`
- **tabelas** alterado (2): `public.kit_share_tokens`, `public.quote_approval_tokens`

## 2026-12-29 20:18 UTC

- **functions** alterado (6): `public.create_quote_approval_link(_quote_id uuid, _client_name text, _client_email text, _validity_days integer)`, `public.fn_lockdown_esteira_rpcs_internas()`, `public.get_quote_public_portal(_token text)`, `public.mark_quote_token_viewed(_token text)`, `public.sign_quote_response(_token text, _response text, _response_notes text, _signer_name text, _signer_document text, _signature_hash text)`, `public.submit_quote_response(_token text, _response text, _response_notes text)`

## 2026-12-29 10:19 UTC

- **functions** alterado (97): `public.calculate_seo_score(p_product_id uuid)`, `public.check_edge_rate_limit(p_key text, p_window_ms integer, p_max_requests integer)`, `public.check_mcp_abuse_threshold(_user_id uuid, _ip text)`, `public.classify_xbz_category(p_product_name text)`, `public.classify_xbz_category(p_raw_data jsonb)`, `public.cleanup_expired_step_up_tokens()`, `public.cleanup_old_login_attempts()`, `public.cleanup_old_logs(p_days_to_keep integer)`, `public.cleanup_old_notifications()`, `public.cleanup_orphan_step_up_artifacts()`, `public.cleanup_webhook_logs()`, `public.confirm_notifications_dispatched(p_ids uuid[])`, `public.detect_geo_violations(_days integer)`, `public.e2e_cleanup_check_rate_limit(p_key text, p_max integer, p_window_seconds integer)`, `public.eventos_publicar(p_tipo text, p_origem text, p_dados jsonb, p_ids jsonb, p_chave_unica text, p_versao integer)`, `public.fn_ai_quota_summary()`, `public.fn_alert_dispatcher_failures()`, `public.fn_alert_products_without_images()`, `public.fn_alert_supplier_settings_incomplete()`, `public.fn_apply_auto_tag_rules(p_product_id uuid)`, `public.fn_asia_find_not_found(p_skus jsonb)`, `public.fn_asia_legacy_run_cycle(p_limit integer)`, `public.fn_asia_monitor_variants()`, `public.fn_asia_run_image_cycle(p_limit integer, p_wait_seconds integer)`, `public.fn_assert_public_contract()`, `public.fn_backfill_all_product_tags(p_limit integer, p_only_empty boolean, p_after_id uuid)`, `public.fn_backfill_asia_properties()`, `public.fn_bulk_update_image_dimensions(p_updates jsonb)`, `public.fn_category_print_template_category(p_category_id uuid)`, `public.fn_category_template_for_product(p_product_id uuid, p_model_category uuid)`, `public.fn_check_rowtype_staleness()`, `public.fn_color_link_all_suppliers(p_dry_run boolean)`, `public.fn_compute_and_record_drift(p_lovable_signatures jsonb)`, `public.fn_detect_recurring_errors_last_hour(_min_occurrences integer)`, `public.fn_enrich_properties_batch(p_supplier_code text, p_batch_size integer, p_force boolean)`, `public.fn_extract_notebook_feature_codes(p_tags jsonb, p_description text, p_name text)`, `public.fn_get_asia_product_dims_for_kit(p_kit_product_id uuid)`, `public.fn_get_image_upload_queue(p_supplier text, p_limit integer)`, `public.fn_get_product_ai_context(p_product_id uuid)`, `public.fn_get_spot_feb2026_ids(p_offset integer, p_limit integer)` … (+57)
- **migrations** adicionado (1): `20270102145100_rotinas_internas_segunda_leva`

## 2026-12-29 04:29 UTC

- **functions** alterado (1): `public.record_public_token_failure(_resource_type text, _resource_id text, _attempted_token text, _ip text, _ua text, _reason text)`

## 2026-12-29 01:27 UTC

- **functions** alterado (209): `public.assert_quote_discount_integrity(_quote_id uuid)`, `public.auto_revoke_orphan_full_keys(_source text)`, `public.calculate_seo_score(p_product_id uuid)`, `public.check_auth_config_status()`, `public.check_edge_rate_limit(p_key text, p_window_ms integer, p_max_requests integer)`, `public.check_mcp_abuse_threshold(_user_id uuid, _ip text)`, `public.check_webhook_dedup(p_webhook_id uuid, p_payload_hash text, p_dedup_window_seconds integer)`, `public.classify_xbz_category(p_product_name text)`, `public.classify_xbz_category(p_raw_data jsonb)`, `public.clean_old_rate_limits()`, `public.cleanup_discount_test_data()`, `public.cleanup_expired_novelties()`, `public.cleanup_expired_step_up_tokens()`, `public.cleanup_old_login_attempts()`, `public.cleanup_old_logs(p_days_to_keep integer)`, `public.cleanup_old_notifications()`, `public.cleanup_orphan_step_up_artifacts()`, `public.cleanup_webhook_logs()`, `public.confirm_notifications_dispatched(p_ids uuid[])`, `public.detect_geo_violations(_days integer)`, `public.e2e_cleanup_check_rate_limit(p_key text, p_max integer, p_window_seconds integer)`, `public.eventos_publicar(p_tipo text, p_origem text, p_dados jsonb, p_ids jsonb, p_chave_unica text, p_versao integer)`, `public.fn_ai_quota_summary()`, `public.fn_alert_dispatcher_failures()`, `public.fn_alert_products_without_images()`, `public.fn_alert_supplier_settings_incomplete()`, `public.fn_analyze_dictionaries()`, `public.fn_anon_access_audit()`, `public.fn_apply_auto_tag_rules(p_product_id uuid)`, `public.fn_apply_print_profiles(p_limit integer, p_dry_run boolean)`, `public.fn_asia_complete_image_upload(p_queue_id uuid, p_cf_image_id text, p_cf_filename text, p_cf_url_cdn text, p_cf_width integer, p_cf_height integer)`, `public.fn_asia_complete_image_upload_batch(p_uploads jsonb)`, `public.fn_asia_find_not_found(p_skus jsonb)`, `public.fn_asia_fix_multi_main_images()`, `public.fn_asia_harvest_queue_batch()`, `public.fn_asia_legacy_run_cycle(p_limit integer)`, `public.fn_asia_link_video(p_queue_id uuid, p_youtube_id text, p_cf_stream_uid text, p_url_hls text, p_url_thumbnail text, p_url_embed text, p_duration_seconds integer)`, `public.fn_asia_monitor_variants()`, `public.fn_asia_run_image_cycle(p_limit integer, p_wait_seconds integer)`, `public.fn_asia_site_promote_to_gold(p_limit integer, p_only_new boolean)` … (+169)
- **grants** alterado (1): `public.integration_credentials:authenticated`
- **migrations** adicionado (1): `20270102145000_rotinas_internas_so_no_servidor`

## 2026-12-27 22:34 UTC

- **functions** alterado (24): `public.convert_quote_to_order(p_quote_id uuid, p_seller_id uuid, p_organization_id uuid)`, `public.create_quote_approval_link(_quote_id uuid, _client_name text, _client_email text, _validity_days integer)`, `public.current_aal()`, `public.eventos_publicar(p_tipo text, p_origem text, p_dados jsonb, p_ids jsonb, p_chave_unica text, p_versao integer)`, `public.eventos_republicar_sem_destino(p_tipo text, p_limite integer)`, `public.eventos_reservar_lote(p_limite integer)`, `public.fn_apply_crm_callback(p_quote_id uuid, p_event_type text, p_occurred_at timestamp with time zone, p_approved_by text, p_rejection_reason text, p_order_id uuid, p_order_number text)`, `public.fn_check_dead_letters(_window_hours integer)`, `public.get_edge_function_secret(_name text)`, `public.get_quote_public_by_token(_token text)`, `public.get_quote_public_portal(_token text)`, `public.get_sitemap_public(p_limit integer, p_offset integer)`, `public.has_role(_user_id uuid, _role app_role)`, `public.is_coord_or_above(_user_id uuid)`, `public.is_supervisor_or_above(_user_id uuid)`, `public.mark_quote_token_viewed(_token text)`, `public.mark_quote_viewed(_token text)`, `public.process_notifications_queue(p_limit integer)`, `public.registrar_envio_orcamento(p_quote_id uuid, p_canal text)`, `public.require_mfa_for_role()`, `public.sign_quote_public(_token text, _signer_name text, _signer_document text, _signature_hash text, _user_agent text)`, `public.sign_quote_response(_token text, _response text, _response_notes text, _signer_name text, _signer_document text, _signature_hash text)`, `public.submit_quote_response(_token text, _response text, _response_notes text)`, `public.user_is_org_member(org_id uuid)`

## 2026-12-27 14:50 UTC

- **functions** alterado (1): `public.fn_spot_stock_collect_harvest()`

## 2026-12-27 06:23 UTC

- **functions** adicionado (2): `public.fn_fontes_custo_produto(p_product_id uuid)`, `public.get_colecao_publica(p_token text)`
- **functions** alterado (6): `public.fn_calculate_sale_price(p_product_id uuid, p_quantity integer, p_price_list_id uuid)`, `public.fn_trigger_supplier_source_price()`, `public.get_abc_curve(p_metric character varying, p_limit integer)`, `public.get_trending_products(p_limit integer, p_days integer, p_category_slug character varying)`, `public.is_admin_or_above(_user_id uuid)`, `public.is_supervisor_or_above(_user_id uuid)`
- **grants** removido (1): `public.vw_variant_sale_prices:authenticated`
- **grants** alterado (1): `public.variant_supplier_sources:authenticated`
- **lints** adicionado (2): `rpc_anon_executable:public.get_colecao_publica(p_token text)`, `view_security_definer:public.vw_variant_sale_prices`
- **migrations** adicionado (2): `20270102100000_colecao_publica_por_token`, `20270102110000_fecha_custo_variant_supplier_sources`
- **views** alterado (1): `public.vw_variant_sale_prices`

## 2026-12-27 00:28 UTC

- **colunas** adicionado (1): `public.crm_deals.quote_deleted_at`
- **colunas** alterado (2): `public.crm_deals.quote_id`, `public.crm_deals.source`
- **constraints** adicionado (1): `public.crm_deals.crm_deals_quote_ou_manual_ck`
- **constraints** removido (1): `public.crm_deals.crm_deals_quote_id_key`
- **constraints** alterado (1): `public.crm_deals.crm_deals_quote_id_fkey`
- **functions** adicionado (3): `public.fn_create_crm_deal(p_title text, p_client_id uuid, p_client_name text, p_client_company text, p_client_email text, p_client_phone text, p_amount numeric, p_stage text, p_seller_id uuid, p_organization_id uuid)`, `public.fn_crm_deal_preserva_orcamento_removido()`, `public.is_crm_stage(p_stage text)`
- **functions** alterado (39): `public.can_view_all_sales()`, `public.convert_quote_to_order(p_quote_id uuid, p_seller_id uuid, p_organization_id uuid)`, `public.create_quote_approval_link(_quote_id uuid, _client_name text, _client_email text, _validity_days integer)`, `public.cron_invoke_edge(p_url_secret_name text, p_body jsonb, p_timeout_ms integer)`, `public.current_aal()`, `public.eventos_publicar(p_tipo text, p_origem text, p_dados jsonb, p_ids jsonb, p_chave_unica text, p_versao integer)`, `public.fn_apply_crm_callback(p_quote_id uuid, p_event_type text, p_occurred_at timestamp with time zone, p_approved_by text, p_rejection_reason text, p_order_id uuid, p_order_number text)`, `public.fn_asia_ingest_all_pages(p_por_pagina integer)`, `public.fn_asia_stock_fast_sync(p_skus jsonb)`, `public.fn_audit_row_change()`, `public.fn_bronze_mark_absent(p_supplier_code text, p_run_id uuid)`, `public.fn_cf_collect_sm_legacy_dispatch(p_start_page integer, p_end_page integer)`, `public.fn_check_dead_letters(_window_hours integer)`, `public.fn_get_asia_api_key()`, `public.fn_get_asia_secret_key()`, `public.fn_get_cf_account_id()`, `public.fn_get_cf_api_token()`, `public.fn_get_cf_credentials()`, `public.fn_get_sm_session_cookie()`, `public.fn_get_spot_access_key()`, `public.fn_spot_stock_collect_harvest()`, `public.fn_sync_quote_to_crm(p_quote_id uuid, p_pdf_url text)`, `public.fn_xbz_site_enqueue(p_limit integer, p_stale_days integer, p_api_key text)`, `public.get_edge_function_secret(_name text)`, `public.get_quote_public_by_token(_token text)`, `public.get_quote_public_portal(_token text)`, `public.get_sitemap_public(p_limit integer, p_offset integer)`, `public.has_role(_user_id uuid, _role app_role)`, `public.is_admin_or_above(_user_id uuid)`, `public.is_coord_or_above(_user_id uuid)`, `public.is_supervisor_or_above(_user_id uuid)`, `public.mark_quote_token_viewed(_token text)`, `public.mark_quote_viewed(_token text)`, `public.process_notifications_queue(p_limit integer)`, `public.registrar_envio_orcamento(p_quote_id uuid, p_canal text)`, `public.require_mfa_for_role()`, `public.sign_quote_public(_token text, _signer_name text, _signer_document text, _signature_hash text, _user_agent text)`, `public.sign_quote_response(_token text, _response text, _response_notes text, _signer_name text, _signer_document text, _signature_hash text)`, `public.user_is_org_member(org_id uuid)`
- **indexes** adicionado (1): `public.crm_deals_quote_id_unique`
- **indexes** removido (1): `public.crm_deals_quote_id_key`
- **migrations** adicionado (1): `20261227161000_crm_deals_negocio_sem_orcamento`
- **tabelas** alterado (1): `public.crm_deals`
- **triggers** adicionado (1): `public.crm_deals.trg_crm_deal_preserva_orcamento`

## 2026-12-26 22:52 UTC

- **cron jobs** alterado (10): `332:cleanup-webhook-logs-daily`, `437:app_vitals_purge_weekly`, `547:cleanup-notifications`, `551:cleanup-skipped-backfill-items`, `557:dispatcher-log-cleanup`, `564:kill_switch_hits_purge_weekly`, `571:magazine-cleanup-nightly`, `580:pipeline-run-log-purge-weekly`, `617:frontend-telemetry-retention`, `766:ci-vitality-retention`
- **functions** alterado (25): `public.cleanup_old_logs(p_days_to_keep integer)`, `public.cleanup_security_logs()`, `public.cron_invoke_edge(p_url_secret_name text, p_body jsonb, p_timeout_ms integer)`, `public.eventos_publicar(p_tipo text, p_origem text, p_dados jsonb, p_ids jsonb, p_chave_unica text, p_versao integer)`, `public.eventos_republicar_sem_destino(p_tipo text, p_limite integer)`, `public.eventos_reservar_lote(p_limite integer)`, `public.fn_asia_ingest_all_pages(p_por_pagina integer)`, `public.fn_bronze_mark_absent(p_supplier_code text, p_run_id uuid)`, `public.fn_cf_collect_sm_legacy_dispatch(p_start_page integer, p_end_page integer)`, `public.fn_get_asia_api_key()`, `public.fn_get_asia_secret_key()`, `public.fn_get_cf_account_id()`, `public.fn_get_cf_api_token()`, `public.fn_get_cf_credentials()`, `public.fn_get_sm_session_cookie()`, `public.fn_get_spot_access_key()`, `public.fn_run_pipeline_health_check()`, `public.fn_xbz_site_enqueue(p_limit integer, p_stale_days integer, p_api_key text)`, `public.get_edge_function_secret(_name text)`, `public.is_admin_or_above(_user_id uuid)`, `public.is_coord_or_above(_user_id uuid)`, `public.is_supervisor_or_above(_user_id uuid)`, `public.purge_expired_security_data()`, `public.registrar_envio_orcamento(p_quote_id uuid, p_canal text)`, `public.user_is_org_member(org_id uuid)`
- **grants** alterado (2): `public.stock_daily_summary:authenticated`, `public.stock_snapshots:authenticated`
- **migrations** adicionado (2): `20261227230000_pausa_rotinas_de_expurgo`, `20270102140000_fecha_rpc_de_segredo_e_custo_no_estoque`

## 2026-12-26 10:16 UTC

- **migrations** alterado (1): `20261225160000_rotinas_que_falham_em_silencio`

## 2026-12-26 04:57 UTC

- **colunas** adicionado (384): `public.acesso_auditoria.acao`, `public.acesso_auditoria.antes`, `public.acesso_auditoria.ator_user_id`, `public.acesso_auditoria.colaborador_id`, `public.acesso_auditoria.criado_em`, `public.acesso_auditoria.depois`, `public.acesso_auditoria.entidade`, `public.acesso_auditoria.entidade_id`, `public.acesso_auditoria.id`, `public.acesso_auditoria.origem`, `public.acesso_auditoria.tenant_id`, `public.acesso_delegacao.criado_em`, `public.acesso_delegacao.de_colaborador`, `public.acesso_delegacao.fim`, `public.acesso_delegacao.id`, `public.acesso_delegacao.inicio`, `public.acesso_delegacao.papeis`, `public.acesso_delegacao.para_colaborador`, `public.acesso_delegacao.revogada_em`, `public.acesso_papeis.ativo`, `public.acesso_papeis.atualizado_em`, `public.acesso_papeis.colaborador_id`, `public.acesso_papeis.desde`, `public.acesso_papeis.id`, `public.acesso_papeis.origem_evento_id`, `public.acesso_papeis.papel`, `public.acesso_papeis.sistema`, `public.acesso_papeis.valido_ate`, `public.acesso_usuario.ativo`, `public.acesso_usuario.atualizado_em`, `public.acesso_usuario.auth_user_id`, `public.acesso_usuario.cargo_id`, `public.acesso_usuario.chefe_id`, `public.acesso_usuario.colaborador_id`, `public.acesso_usuario.departamento_id`, `public.acesso_usuario.dp_atualizado_em`, `public.acesso_usuario.dp_colaborador_id`, `public.acesso_usuario.email`, `public.acesso_usuario.situacao`, `public.acesso_usuario.time_id` … (+344)
- **colunas** removido (9): `archive.notification_templates.body_template`, `archive.notification_templates.code`, `archive.notification_templates.created_at`, `archive.notification_templates.id`, `archive.notification_templates.is_active`, `archive.notification_templates.name`, `archive.notification_templates.subject`, `archive.notification_templates.updated_at`, `archive.notification_templates.variables`
- **colunas** alterado (4): `public.products.slug`, `public.v_site_price_bands.a_partir_de_100`, `public.v_site_price_bands.a_partir_de_300`, `public.v_site_price_bands.a_partir_de_500`
- **constraints** adicionado (132): `public.acesso_auditoria.acesso_auditoria_pkey`, `public.acesso_delegacao.acesso_delegacao_check`, `public.acesso_delegacao.acesso_delegacao_check1`, `public.acesso_delegacao.acesso_delegacao_pkey`, `public.acesso_papeis.acesso_papeis_colaborador_id_sistema_papel_key`, `public.acesso_papeis.acesso_papeis_pkey`, `public.acesso_usuario.acesso_usuario_auth_user_id_key`, `public.acesso_usuario.acesso_usuario_chefe_fk`, `public.acesso_usuario.acesso_usuario_colaborador_id_key`, `public.acesso_usuario.acesso_usuario_dp_colaborador_id_key`, `public.acesso_usuario.acesso_usuario_user_id_key`, `public.chave_mestra_alvo.chave_mestra_alvo_entidade_fkey`, `public.chave_mestra_alvo.chave_mestra_alvo_pkey`, `public.chave_mestra_alvo.chave_mestra_alvo_tabela_qualificada`, `public.chave_mestra_registro.chave_mestra_registro_pkey`, `public.contratos_produzidos.contratos_produzidos_pkey`, `public.contratos_produzidos.contratos_produzidos_tipo_check`, `public.contratos_produzidos.contratos_produzidos_versao_check`, `public.evento_destinos.evento_destinos_max_tentativas_check`, `public.evento_destinos.evento_destinos_nome_chave_check`, `public.evento_destinos.evento_destinos_pkey`, `public.evento_destinos.evento_destinos_segredo_env_check`, `public.evento_destinos.evento_destinos_url_check`, `public.evento_inbox.evento_inbox_pkey`, `public.evento_inbox_erros.evento_inbox_erros_evento_id_fkey`, `public.evento_inbox_erros.evento_inbox_erros_pkey`, `public.evento_publicacao_falha.evento_publicacao_falha_pkey`, `public.mfa_exemptions.mfa_exemptions_pkey`, `public.mfa_exemptions.mfa_exemptions_user_id_fkey`, `public.notification_templates.notification_templates_code_key`, `public.notification_templates.notification_templates_pkey`, `public.outbox.outbox_dados_check`, `public.outbox.outbox_ids_check`, `public.outbox.outbox_pkey`, `public.outbox.outbox_tipo_check`, `public.outbox_entregas.outbox_entregas_destino_fkey`, `public.outbox_entregas.outbox_entregas_evento_id_fkey`, `public.outbox_entregas.outbox_entregas_pkey`, `public.outbox_entregas.outbox_entregas_status_check`, `public.quote_client_sends.quote_client_sends_canal_check` … (+92)
- **constraints** removido (2): `archive.notification_templates.notification_templates_code_key`, `archive.notification_templates.notification_templates_pkey`
- **cron jobs** adicionado (3): `784:promo-tarefas-varrer-atrasos`, `785:promo-tarefas-robos`, `786:promo-eventos-despachante`
- **functions** adicionado (97): `public.acesso_auditar(p_entidade text, p_entidade_id text, p_acao text, p_colaborador_id uuid, p_antes jsonb, p_depois jsonb, p_origem text, p_tenant_id uuid)`, `public.acesso_chefe_id(p_time_id text)`, `public.acesso_meu_colaborador_id()`, `public.acesso_meus_papeis(p_sistema text)`, `public.acesso_minha_conta_id()`, `public.acesso_pode(p_entidade text, p_acao text, p_alvo uuid, p_time text, p_sistema text, p_escopo text)`, `public.acesso_tem_papel(p_papel text, p_sistema text)`, `public.chaves_mestras_aplicar()`, `public.chaves_sem_dono()`, `public.current_aal()`, `public.evento_inbox_ao_receber()`, `public.evento_inbox_processar(p_evento_id uuid, p_processar text)`, `public.eventos_cron_valido(p_token text)`, `public.eventos_destino_ativar(p_nome text, p_ativo boolean)`, `public.eventos_destino_salvar(p_nome text, p_url text, p_tipos text[], p_segredo_env text, p_ativo boolean, p_max_tentativas integer)`, `public.eventos_finalizar(p_evento_id uuid, p_destino text, p_ok boolean, p_erro text)`, `public.eventos_publicar(p_tipo text, p_origem text, p_dados jsonb, p_ids jsonb, p_chave_unica text, p_versao integer)`, `public.eventos_receber(p_evento_id uuid, p_tipo text, p_origem text, p_ocorrido_em timestamp with time zone, p_ids jsonb, p_dados jsonb, p_processar text)`, `public.eventos_reenfileirar(p_evento_id uuid, p_destino text)`, `public.eventos_reenviar_janela(p_destino text, p_de timestamp with time zone, p_ate timestamp with time zone)`, `public.eventos_reprocessar_entrada(p_evento_id uuid)`, `public.eventos_republicar_sem_destino(p_tipo text, p_limite integer)`, `public.eventos_reservar_lote(p_limite integer)`, `public.eventos_rota_testar(p_origem text, p_destino text)`, `public.eventos_segredo_destino(p_nome text)`, `public.promo_tarefas_agenda_saude()`, `public.registrar_envio_orcamento(p_quote_id uuid, p_canal text)`, `public.require_mfa_for_role()`, `public.tarefas_abrir_papel_vago(p_papel text, p_escopo text, p_sistema_papel text, p_sistema text, p_time_id text, p_evento_id uuid)`, `public.tarefas_ajustar_para_janela(p_instante timestamp with time zone, p_feriados date[], p_abre time without time zone, p_fecha time without time zone, p_fuso text)`, `public.tarefas_andar_dias_uteis(p_dia date, p_n integer, p_sentido integer, p_feriados date[])`, `public.tarefas_antes_de_gravar()`, `public.tarefas_api_atualizar(p_tarefa_id uuid, p_versao bigint, p_patch jsonb, p_autor_id uuid)`, `public.tarefas_api_listar(p_responsavel_id uuid, p_desde_seq bigint)`, `public.tarefas_aplicar_acesso(p_tipo text, p_evento_id uuid, p_dados jsonb)`, `public.tarefas_aplicar_carteira(p_evento_id uuid, p_dados jsonb)`, `public.tarefas_aplicar_colaborador(p_tipo text, p_dados jsonb)`, `public.tarefas_avaliar_condicao(p_condicao jsonb, p_dados jsonb)`, `public.tarefas_avaliar_folha(c jsonb, p_dados jsonb)`, `public.tarefas_condicao_data(p_valor jsonb)` … (+57)
- **functions** alterado (28): `public.audit_mcp_api_keys_changes()`, `public.audit_mcp_key_insert()`, `public.cleanup_old_logs(p_days_to_keep integer)`, `public.cleanup_security_logs()`, `public.fn_apply_crm_callback(p_quote_id uuid, p_event_type text, p_occurred_at timestamp with time zone, p_approved_by text, p_rejection_reason text, p_order_id uuid, p_order_number text)`, `public.fn_check_dead_letters(_window_hours integer)`, `public.fn_product_market_intelligence(p_product_id uuid, p_days integer)`, `public.fn_run_pipeline_health_check()`, `public.fn_spot_stock_collect_harvest()`, `public.generate_order_number_v5()`, `public.get_edge_function_secret(_name text)`, `public.get_edge_functions_base_url()`, `public.get_quote_public_by_token(_token text)`, `public.get_quote_public_portal(_token text)`, `public.get_sitemap_public(p_limit integer, p_offset integer)`, `public.has_role(_user_id uuid, _role app_role)`, `public.is_coord_or_above(_user_id uuid)`, `public.is_supervisor_or_above(_user_id uuid)`, `public.log_mcp_key_changes()`, `public.mark_quote_token_viewed(_token text)`, `public.mark_quote_viewed(_token text)`, `public.notify_new_order()`, `public.process_notifications_queue(p_limit integer)`, `public.purge_expired_security_data()`, `public.set_updated_at()`, `public.sign_quote_public(_token text, _signer_name text, _signer_document text, _signature_hash text, _user_agent text)`, `public.trg_update_is_thermal()`, `public.user_is_org_member(org_id uuid)`
- **grants** adicionado (68): `public.acesso_auditoria:service_role`, `public.acesso_delegacao:authenticated`, `public.acesso_delegacao:service_role`, `public.acesso_papeis:authenticated`, `public.acesso_papeis:service_role`, `public.acesso_usuario:authenticated`, `public.acesso_usuario:service_role`, `public.chave_mestra_alvo:service_role`, `public.chave_mestra_registro:service_role`, `public.contratos_produzidos:service_role`, `public.evento_destinos:service_role`, `public.evento_fila_motivos:service_role`, `public.evento_fila_saude:service_role`, `public.evento_inbox:service_role`, `public.evento_inbox_erros:service_role`, `public.evento_publicacao_falha:service_role`, `public.evento_rota_entrada:service_role`, `public.evento_rota_saude:service_role`, `public.mfa_exemptions:anon`, `public.mfa_exemptions:authenticated`, `public.mfa_exemptions:service_role`, `public.notification_templates:authenticated`, `public.notification_templates:service_role`, `public.outbox:service_role`, `public.outbox_entregas:service_role`, `public.quote_client_sends:authenticated`, `public.quote_client_sends:service_role`, `public.regras_tarefa:authenticated`, `public.regras_tarefa:service_role`, `public.tarefa_anexos:authenticated`, `public.tarefa_anexos:service_role`, `public.tarefa_carteira:service_role`, `public.tarefa_checklist:authenticated`, `public.tarefa_checklist:service_role`, `public.tarefa_colunas:authenticated`, `public.tarefa_colunas:service_role`, `public.tarefa_comentarios:authenticated`, `public.tarefa_comentarios:service_role`, `public.tarefa_config:authenticated`, `public.tarefa_config:service_role` … (+28)
- **grants** removido (7): `archive.notification_templates:authenticated`, `archive.notification_templates:service_role`, `public._bkp_products_padronizacao_id_20261221:anon`, `public._bkp_products_padronizacao_id_20261221:authenticated`, `public._bkp_profiles_org_20261206:anon`, `public._bkp_profiles_org_20261206:authenticated`, `public.v_system_health_dashboard:authenticated`
- **grants** alterado (3): `public.stock_daily_summary:authenticated`, `public.stock_snapshots:authenticated`, `public.suppliers:authenticated`
- **indexes** adicionado (103): `public.acesso_auditoria_colaborador_idx`, `public.acesso_auditoria_entidade_idx`, `public.acesso_auditoria_pkey`, `public.acesso_delegacao_para_idx`, `public.acesso_delegacao_pkey`, `public.acesso_papeis_colaborador_id_sistema_papel_key`, `public.acesso_papeis_colaborador_idx`, `public.acesso_papeis_papel_idx`, `public.acesso_papeis_pkey`, `public.acesso_usuario_auth_user_id_key`, `public.acesso_usuario_auth_user_id_uidx`, `public.acesso_usuario_chefe_idx`, `public.acesso_usuario_colaborador_id_key`, `public.acesso_usuario_colaborador_uidx`, `public.acesso_usuario_conta_uidx`, `public.acesso_usuario_dp_colaborador_id_key`, `public.acesso_usuario_dp_idx`, `public.acesso_usuario_dp_uidx`, `public.acesso_usuario_time_idx`, `public.acesso_usuario_user_id_key`, `public.acesso_usuario_user_id_uidx`, `public.chave_mestra_alvo_entidade_idx`, `public.chave_mestra_alvo_pkey`, `public.chave_mestra_registro_pkey`, `public.contratos_produzidos_pkey`, `public.evento_destinos_pkey`, `public.evento_inbox_erros_abertos_idx`, `public.evento_inbox_erros_pkey`, `public.evento_inbox_pkey`, `public.evento_inbox_tipo_idx`, `public.evento_publicacao_falha_aberta_idx`, `public.evento_publicacao_falha_pkey`, `public.evento_publicacao_falha_vez_idx`, `public.mfa_exemptions_pkey`, `public.notification_templates_code_key`, `public.notification_templates_pkey`, `public.outbox_entregas_destino_idx`, `public.outbox_entregas_evento_idx`, `public.outbox_entregas_pkey`, `public.outbox_entregas_vez_idx` … (+63)
- **indexes** removido (2): `archive.notification_templates_code_key`, `archive.notification_templates_pkey`
- **lints** adicionado (19): `no_primary_key:public.acesso_usuario`, `policy_auth_fn_not_wrapped:public.acesso_usuario.acesso_usuario_atualizar_proprio`, `policy_auth_fn_not_wrapped:public.acesso_usuario.acesso_usuario_ler_proprio`, `policy_auth_fn_not_wrapped:public.acesso_usuario.acesso_usuario_ler_time`, `policy_auth_fn_not_wrapped:public.mfa_exemptions.mfa_exemptions_select_admin`, `policy_auth_fn_not_wrapped:public.mfa_exemptions.mfa_exemptions_select_self`, `rls_no_policies:public._bkp_products_padronizacao_id_20261221`, `rls_no_policies:public._bkp_profiles_org_20261206`, `rpc_anon_executable:public.get_quote_public_by_token(_token text)`, `rpc_anon_executable:public.get_quote_public_portal(_token text)`, `rpc_anon_executable:public.get_sitemap_public(p_limit integer, p_offset integer)`, `rpc_anon_executable:public.mark_quote_token_viewed(_token text)`, `rpc_anon_executable:public.mark_quote_viewed(_token text)`, `rpc_anon_executable:public.sign_quote_public(_token text, _signer_name text, _signer_document text, _signature_hash text, _user_agent text)`, `view_security_definer:public.evento_fila_motivos`, `view_security_definer:public.evento_fila_saude`, `view_security_definer:public.evento_rota_entrada`, `view_security_definer:public.evento_rota_saude`, `view_security_definer:public.vw_chaves_sem_dono`
- **lints** removido (19): `policy_auth_fn_not_wrapped:public.admin_audit_log.admin_audit_log_read_scoped`, `policy_auth_fn_not_wrapped:public.ai_workflows.ai_workflows_insert_admin`, `policy_auth_fn_not_wrapped:public.consent_logs.consent_logs_select_own`, `policy_auth_fn_not_wrapped:public.crm_callback_events.Sellers podem ver callbacks dos seus proprios orcamentos`, `policy_auth_fn_not_wrapped:public.order_items.order_items_delete_v7`, `policy_auth_fn_not_wrapped:public.order_items.order_items_insert_v7`, `policy_auth_fn_not_wrapped:public.order_items.order_items_select_v7`, `policy_auth_fn_not_wrapped:public.order_items.order_items_update_v7`, `policy_auth_fn_not_wrapped:public.quote_history.Sellers can view history of their quotes`, `policy_auth_fn_not_wrapped:public.user_favorites.users_create_own_favorites`, `policy_auth_fn_not_wrapped:public.user_ip_allowlist.Admins manage user IP allowlist`, `policy_auth_fn_not_wrapped:public.user_ip_allowlist.Users can read own IP allowlist`, `policy_auth_fn_not_wrapped:public.user_roles.user_roles_admin_manage_v4`, `policy_auth_fn_not_wrapped:public.user_roles.user_roles_org_admin_manage_v2`, `policy_auth_fn_not_wrapped:public.user_roles.user_roles_supervisor_read_v2`, `policy_auth_fn_not_wrapped:public.user_roles.user_roles_supervisor_read_v4`, `rls_disabled:public._bkp_products_padronizacao_id_20261221`, `rls_disabled:public._bkp_profiles_org_20261206`, `view_security_definer:public.v_site_price_bands`
- **migrations** adicionado (26): `20260510190000_align_products_columns_replay`, `20261221140000_personalization_images_leitura_por_dono`, `20261224150000_corrige_v_site_price_bands_preco_do_brinde`, `20261225100000_spot_harvest_janela_de_leitura_90min`, `20261225110000_password_reset_requests_consolida_policy_insert`, `20261225160000_rotinas_que_falham_em_silencio`, `20261226103000_mfa_aal2_supervisor_policies`, `20261227110000_numero_de_pedido_nao_repete`, `20261227120000_catalogo_funcoes_de_gatilho_orfas`, `20261227144000_password_reset_requests_consolida_policy_insert`, `20261227145000_modelos_de_notificacao_voltam_de_archive`, `20261227150000_rpc_publica_volta_a_responder_sem_login`, `20261227152000_spot_harvest_janela_de_leitura_90min`, `20261227154000_fecha_backups_e_view_do_aviso_supabase`, `20261227155000_bitrix_tabelas_congeladas`, `20261227160000_align_products_columns_replay`, `20261227170000_linter_views_e_backups`, `20261227190000_grant_select_estoque_e_fornecedores`, `20261231100000_promo_acessos`, `20270101000000_promo_eventos`, `20270101000100_promo_tarefas`, `20270101000200_promo_chaves_mestras`, `20270101000300_evento_destino_zapp`, `20270101000400_quote_client_sends`, `20270101000500_eventos_despachante_agendado`, `20270102090000_perf_rls_auth_uid_16_policies_vivas`
- **policies (RLS)** adicionado (74): `public.acesso_auditoria.acesso_auditoria_sem_app`, `public.acesso_auditoria.acesso_auditoria_service_role`, `public.acesso_delegacao.acesso_delegacao_ler_minhas`, `public.acesso_delegacao.acesso_delegacao_service_role`, `public.acesso_papeis.acesso_papeis_ler_proprio`, `public.acesso_papeis.acesso_papeis_service_role`, `public.acesso_usuario.acesso_usuario_atualizar_proprio`, `public.acesso_usuario.acesso_usuario_ler_proprio`, `public.acesso_usuario.acesso_usuario_ler_time`, `public.acesso_usuario.acesso_usuario_service_role`, `public.chave_mestra_alvo.chave_mestra_alvo_service_role`, `public.chave_mestra_registro.chave_mestra_registro_service_role`, `public.contratos_produzidos.contratos_produzidos_service_role`, `public.evento_destinos.evento_destinos_service_role`, `public.evento_inbox.evento_inbox_service_role`, `public.evento_inbox_erros.evento_inbox_erros_service_role`, `public.evento_publicacao_falha.evento_publicacao_falha_service_role`, `public.mfa_exemptions.mfa_exemptions_select_admin`, `public.mfa_exemptions.mfa_exemptions_select_self`, `public.notification_templates.notification_templates_delete`, `public.notification_templates.notification_templates_insert`, `public.notification_templates.notification_templates_select`, `public.notification_templates.notification_templates_update`, `public.outbox.outbox_service_role`, `public.outbox_entregas.outbox_entregas_service_role`, `public.quote_client_sends.quote_client_sends_select_scope`, `public.regras_tarefa.regras_tarefa_ler`, `public.regras_tarefa.regras_tarefa_service_role`, `public.tarefa_anexos.tarefa_anexos_criar`, `public.tarefa_anexos.tarefa_anexos_ler`, `public.tarefa_anexos.tarefa_anexos_service_role`, `public.tarefa_carteira.tarefa_carteira_service_role`, `public.tarefa_checklist.tarefa_checklist_criar`, `public.tarefa_checklist.tarefa_checklist_editar`, `public.tarefa_checklist.tarefa_checklist_ler`, `public.tarefa_checklist.tarefa_checklist_service_role`, `public.tarefa_colunas.tarefa_colunas_ler`, `public.tarefa_colunas.tarefa_colunas_service_role`, `public.tarefa_comentarios.tarefa_comentarios_criar`, `public.tarefa_comentarios.tarefa_comentarios_ler` … (+34)
- **policies (RLS)** removido (6): `archive.notification_templates.notification_templates_delete`, `archive.notification_templates.notification_templates_insert`, `archive.notification_templates.notification_templates_select`, `archive.notification_templates.notification_templates_update`, `public.password_reset_requests.Anyone can request a password reset`, `storage.objects.Authenticated direct read personalization-images`
- **policies (RLS)** alterado (16): `public.admin_audit_log.admin_audit_log_read_scoped`, `public.ai_workflows.ai_workflows_insert_admin`, `public.consent_logs.consent_logs_select_own`, `public.crm_callback_events.Sellers podem ver callbacks dos seus proprios orcamentos`, `public.order_items.order_items_delete_v7`, `public.order_items.order_items_insert_v7`, `public.order_items.order_items_select_v7`, `public.order_items.order_items_update_v7`, `public.quote_history.Sellers can view history of their quotes`, `public.user_favorites.users_create_own_favorites`, `public.user_ip_allowlist.Admins manage user IP allowlist`, `public.user_ip_allowlist.Users can read own IP allowlist`, `public.user_roles.user_roles_admin_manage_v4`, `public.user_roles.user_roles_org_admin_manage_v2`, `public.user_roles.user_roles_supervisor_read_v2`, `public.user_roles.user_roles_supervisor_read_v4`
- **storage buckets** adicionado (1): `tarefas-anexos`
- **tabelas** adicionado (37): `public.acesso_auditoria`, `public.acesso_delegacao`, `public.acesso_papeis`, `public.acesso_usuario`, `public.chave_mestra_alvo`, `public.chave_mestra_registro`, `public.contratos_produzidos`, `public.evento_destinos`, `public.evento_inbox`, `public.evento_inbox_erros`, `public.evento_publicacao_falha`, `public.mfa_exemptions`, `public.notification_templates`, `public.outbox`, `public.outbox_entregas`, `public.quote_client_sends`, `public.regras_tarefa`, `public.tarefa_anexos`, `public.tarefa_carteira`, `public.tarefa_checklist`, `public.tarefa_colunas`, `public.tarefa_comentarios`, `public.tarefa_config`, `public.tarefa_eventos`, `public.tarefa_feriados`, `public.tarefa_inbox`, `public.tarefa_modelos_aviso`, `public.tarefa_motivos_cancelamento`, `public.tarefa_papeis_vagos`, `public.tarefa_quadros`, `public.tarefa_robo_execucoes`, `public.tarefa_robo_passos`, `public.tarefa_robo_versoes`, `public.tarefa_robos`, `public.tarefa_rodizio_posicao`, `public.tarefa_times_dp`, `public.tarefas`
- **tabelas** removido (1): `archive.notification_templates`
- **tabelas** alterado (3): `public._bkp_products_padronizacao_id_20261221`, `public._bkp_profiles_org_20261206`, `public.system_error_logs`
- **triggers** adicionado (11): `public.evento_inbox.trg_evento_inbox_processar`, `public.notification_templates.set_updated_at_trigger`, `public.tarefa_comentarios.tarefas_robos_disparar_comentario`, `public.tarefa_robos.tarefas_robo_antes_de_gravar`, `public.tarefa_robos.tarefas_robo_guardar_versao`, `public.tarefas.tarefas_antes_de_gravar`, `public.tarefas.tarefas_conferir_checklist`, `public.tarefas.tarefas_conferir_coluna`, `public.tarefas.tarefas_conferir_fechamento`, `public.tarefas.tarefas_registrar_evento`, `public.tarefas.tarefas_robos_disparar`
- **triggers** removido (1): `archive.notification_templates.set_updated_at_trigger`
- **vault secrets (nomes)** adicionado (1): `promo_eventos_cron_secret`
- **views** adicionado (6): `public.evento_fila_motivos`, `public.evento_fila_saude`, `public.evento_rota_entrada`, `public.evento_rota_saude`, `public.v_mfa_pendencias`, `public.vw_chaves_sem_dono`
- **views** alterado (2): `public.v_site_price_bands`, `public.vw_products_min_quantity`

## 2026-12-24 23:41 UTC

- **migrations** alterado (1): `20261223110000_art_files_leitura_por_dono`

## 2026-12-23 02:21 UTC

- **functions** alterado (3): `public.fn_promote_variants_of_parent(p_supplier_id uuid, p_parent_reference text)`, `public.fn_safe_int(p text)`, `public.fn_standardize_variant(p_raw_id uuid)`
- **migrations** adicionado (1): `20261227130000_xbz_segunda_e_terceira_chegada`

## 2026-12-22 21:15 UTC

- **functions** alterado (3): `public.is_admin_or_above(_user_id uuid)`, `public.is_coord_or_above(_user_id uuid)`, `public.is_supervisor_or_above(_user_id uuid)`

## 2026-12-22 17:27 UTC

- **migrations** adicionado (2): `20261221120000_crm_deals_quote_sync`, `20261227000000_crm_deal_stage_lifecycle`

## 2026-12-22 13:16 UTC

- **colunas** adicionado (39): `public.crm_deal_items.color_name`, `public.crm_deal_items.created_at`, `public.crm_deal_items.deal_id`, `public.crm_deal_items.id`, `public.crm_deal_items.product_id`, `public.crm_deal_items.product_name`, `public.crm_deal_items.product_sku`, `public.crm_deal_items.quantity`, `public.crm_deal_items.quote_item_id`, `public.crm_deal_items.subtotal`, `public.crm_deal_items.unit_price`, `public.crm_deals.amount`, `public.crm_deals.client_company`, `public.crm_deals.client_email`, `public.crm_deals.client_id`, `public.crm_deals.client_name`, `public.crm_deals.client_phone`, `public.crm_deals.closed_at`, `public.crm_deals.contact_id`, `public.crm_deals.created_at`, `public.crm_deals.created_by`, `public.crm_deals.currency`, `public.crm_deals.deal_number`, `public.crm_deals.deleted_at`, `public.crm_deals.id`, `public.crm_deals.last_synced_at`, `public.crm_deals.organization_id`, `public.crm_deals.pdf_url`, `public.crm_deals.quote_id`, `public.crm_deals.quote_number`, `public.crm_deals.seller_id`, `public.crm_deals.source`, `public.crm_deals.stage`, `public.crm_deals.stage_source`, `public.crm_deals.status`, `public.crm_deals.title`, `public.crm_deals.updated_at`, `public.quotes.crm_deal_id`, `public.quotes.crm_synced_at`
- **constraints** adicionado (11): `public.crm_deal_items.crm_deal_items_deal_id_fkey`, `public.crm_deal_items.crm_deal_items_pkey`, `public.crm_deal_items.crm_deal_items_quantity_check`, `public.crm_deals.crm_deals_amount_check`, `public.crm_deals.crm_deals_pkey`, `public.crm_deals.crm_deals_quote_id_fkey`, `public.crm_deals.crm_deals_quote_id_key`, `public.crm_deals.crm_deals_stage_check`, `public.crm_deals.crm_deals_stage_source_check`, `public.crm_deals.crm_deals_status_check`, `public.quotes.quotes_crm_deal_id_fkey`
- **functions** adicionado (2): `public.fn_sync_quote_to_crm(p_quote_id uuid, p_pdf_url text)`, `public.fn_update_crm_deal_stage(p_deal_id uuid, p_stage text)`
- **functions** alterado (4): `public.fn_get_product_packaging_summary(p_product_id uuid)`, `public.is_admin_or_above(_user_id uuid)`, `public.is_coord_or_above(_user_id uuid)`, `public.is_supervisor_or_above(_user_id uuid)`
- **grants** adicionado (4): `public.crm_deal_items:authenticated`, `public.crm_deal_items:service_role`, `public.crm_deals:authenticated`, `public.crm_deals:service_role`
- **indexes** adicionado (12): `public.crm_deal_items_deal_id_idx`, `public.crm_deal_items_deal_quote_item_key`, `public.crm_deal_items_pkey`, `public.crm_deals_ativos_idx`, `public.crm_deals_client_idx`, `public.crm_deals_created_at_idx`, `public.crm_deals_deal_number_key`, `public.crm_deals_pkey`, `public.crm_deals_quote_id_key`, `public.crm_deals_seller_idx`, `public.crm_deals_stage_idx`, `public.quotes_crm_deal_id_idx`
- **policies (RLS)** adicionado (2): `public.crm_deal_items.crm_deal_items_select_from_deal`, `public.crm_deals.crm_deals_select_linked`
- **tabelas** adicionado (2): `public.crm_deal_items`, `public.crm_deals`

## 2026-12-21 13:46 UTC

- **functions** alterado (4): `public.fn_apply_print_profiles(p_limit integer, p_dry_run boolean)`, `public.fn_category_print_template_category(p_category_id uuid)`, `public.fn_category_template_for_product(p_product_id uuid, p_model_category uuid)`, `public.is_admin_or_above(_user_id uuid)`
- **migrations** adicionado (1): `20261226100000_inferencia_de_local_so_aprende_de_manual`

## 2026-12-21 12:33 UTC

- **colunas** adicionado (8): `archive.foto_area_tamanho_20261216.canonical_image_id`, `archive.foto_area_tamanho_20261216.content_hash`, `archive.foto_area_tamanho_20261216.file_size_bytes`, `archive.foto_area_tamanho_20261216.guardado_em`, `archive.foto_area_tamanho_20261216.height_px`, `archive.foto_area_tamanho_20261216.id`, `archive.foto_area_tamanho_20261216.is_shared`, `archive.foto_area_tamanho_20261216.width_px`
- **migrations** adicionado (1): `20261226080000_foto_de_area_spot_tamanho_500_e_faltantes`
- **tabelas** adicionado (1): `archive.foto_area_tamanho_20261216`

## 2026-12-21 11:26 UTC

- **indexes** adicionado (1): `public.idx_pi_content_hash`
- **migrations** adicionado (1): `20261226090000_indice_hash_das_fotos_volta`

## 2026-12-17 05:02 UTC

- **colunas** adicionado (6): `archive.foto_area_cor_20261216.cor_antes`, `archive.foto_area_cor_20261216.cor_depois`, `archive.foto_area_cor_20261216.guardado_em`, `archive.foto_area_cor_20261216.id`, `archive.foto_area_cor_20261216.var_antes`, `archive.foto_area_cor_20261216.var_depois`
- **migrations** adicionado (1): `20261226070000_foto_de_area_spot_na_cor_certa`
- **tabelas** adicionado (1): `archive.foto_area_cor_20261216`

## 2026-12-16 18:19 UTC

- **colunas** adicionado (8): `archive.cores_regra_20261216.ativo_antes`, `archive.cores_regra_20261216.color_id_antes`, `archive.cores_regra_20261216.color_id_depois`, `archive.cores_regra_20261216.confianca_antes`, `archive.cores_regra_20261216.guardado_em`, `archive.cores_regra_20261216.id`, `archive.cores_regra_20261216.principal_antes`, `archive.cores_regra_20261216.tabela`
- **functions** alterado (3): `public.fn_match_canonical_color(p_name text, p_hex text)`, `public.fn_rebuild_color_swatches(p_product_id uuid)`, `public.fn_slugify(p_text text)`
- **migrations** adicionado (1): `20261226060000_cores_regra_e_variacoes_restantes`
- **tabelas** adicionado (1): `archive.cores_regra_20261216`

## 2026-12-16 17:15 UTC

- **colunas** adicionado (6): `archive.sm_site_402_20261216.guardado_em`, `archive.sm_site_402_20261216.id`, `archive.sm_site_402_20261216.site_attempts`, `archive.sm_site_402_20261216.site_enqueued_at`, `archive.sm_site_402_20261216.site_last_error`, `archive.sm_site_402_20261216.site_status`
- **cron jobs** adicionado (1): `783:preco-conferido-api`
- **functions** adicionado (1): `public.fn_confirmar_preco_pela_api(p_limite integer)`
- **functions** alterado (1): `public.fn_cron_safe_run(p_key bigint, p_sql text, p_timeout_ms integer, p_job_label text)`
- **migrations** adicionado (2): `20261226040000_preco_conferido_pela_api`, `20261226050000_so_marcas_site_402_volta_para_fila`
- **tabelas** adicionado (1): `archive.sm_site_402_20261216`

## 2026-12-16 16:17 UTC

- **colunas** adicionado (15): `archive.cores_unificadas_20261216.color_id_antes`, `archive.cores_unificadas_20261216.color_id_depois`, `archive.cores_unificadas_20261216.guardado_em`, `archive.cores_unificadas_20261216.id`, `archive.cores_unificadas_20261216.tabela`, `archive.pesos_medidas_20261216.camada`, `archive.pesos_medidas_20261216.guardado_em`, `archive.pesos_medidas_20261216.height_cm`, `archive.pesos_medidas_20261216.id`, `archive.pesos_medidas_20261216.length_cm`, `archive.pesos_medidas_20261216.locked_fields`, `archive.pesos_medidas_20261216.supplier_id`, `archive.pesos_medidas_20261216.supplier_reference`, `archive.pesos_medidas_20261216.weight_g`, `archive.pesos_medidas_20261216.width_cm`
- **functions** adicionado (1): `public.fn_parse_peso_g(p_texto text)`
- **functions** alterado (3): `public.fn_apply_transform(p_value text, p_transform_type character varying, p_transform_config jsonb, p_source_unit character varying, p_target_unit character varying, p_supplier_id uuid)`, `public.fn_rebuild_color_swatches(p_product_id uuid)`, `public.fn_slugify(p_text text)`
- **migrations** adicionado (2): `20261226020100_pesos_e_medidas_corrigidos`, `20261226030000_cores_mesmo_nome_mesmo_tom`
- **tabelas** adicionado (2): `archive.cores_unificadas_20261216`, `archive.pesos_medidas_20261216`

## 2026-12-16 15:16 UTC

- **functions** adicionado (1): `public.fn_xbz_ingest_ficha_api(p_itens jsonb)`
- **functions** alterado (8): `public.fn_apply_transform(p_value text, p_transform_type character varying, p_transform_config jsonb, p_source_unit character varying, p_target_unit character varying, p_supplier_id uuid)`, `public.fn_apply_transform(p_value text, p_transform_type text, p_transform_config jsonb, p_supplier_id uuid)`, `public.fn_enfileirar_fotos_da_api(p_limit integer)`, `public.fn_site_promote_to_gold(p_supplier uuid, p_limit integer, p_only_new boolean)`, `public.fn_xbz_harvest_image_batch()`, `public.fn_xbz_site_collect(p_max integer)`, `public.fn_xbz_site_enqueue(p_limit integer, p_stale_days integer, p_api_key text)`, `public.fn_xbz_site_tick(p_enqueue integer, p_collect integer, p_stale_days integer, p_api_key text)`
- **migrations** adicionado (2): `20261226000100_xbz_ficha_pela_segunda_api`, `20261226010000_fotos_por_cor_da_xbz`

## 2026-12-16 14:18 UTC

- **functions** adicionado (1): `public.fn_parse_sm_site_html(p_html text, p_source_url text)`
- **functions** alterado (10): `public.fn_ingest_asia_hg_batch(p_produtos jsonb)`, `public.fn_parse_sm_site_markdown(p_md text, p_source_url text)`, `public.fn_site_promote_to_gold(p_supplier uuid, p_limit integer, p_only_new boolean)`, `public.fn_sm_category_enqueue(p_limit integer, p_jina_key text)`, `public.fn_sm_site_collect(p_max integer)`, `public.fn_sm_site_enqueue(p_limit integer, p_stale_days integer, p_jina_key text, p_with_auth boolean)`, `public.fn_sm_url_map_from_site_urls(p_urls jsonb)`, `public.fn_xbz_site_collect(p_max integer)`, `public.fn_xbz_site_enqueue(p_limit integer, p_stale_days integer, p_api_key text)`, `public.fn_xbz_site_tick(p_enqueue integer, p_collect integer, p_stale_days integer, p_api_key text)`
- **migrations** adicionado (2): `20261225220000_asia_site_referencia_exata`, `20261225230000_so_marcas_site_leitura_direta`

## 2026-12-16 13:21 UTC

- **colunas** adicionado (1): `public.produtos_padronizacao_variantes.supplier_ipi_rate`
- **functions** alterado (3): `public.fn_promote_variants_of_parent(p_supplier_id uuid, p_parent_reference text)`, `public.fn_safe_num(p text)`, `public.fn_standardize_variant(p_raw_id uuid)`
- **migrations** adicionado (1): `20261225200000_ipi_por_variacao_pela_prata`

## 2026-12-16 12:21 UTC

- **functions** alterado (3): `public.fn_asia_stock_fast_sync(p_skus jsonb)`, `public.fn_safe_int(p text)`, `public.fn_standardize_variant(p_raw_id uuid)`
- **migrations** adicionado (2): `20261225170000_estoque_asia_update_com_where`, `20261225190000_xbz_caixa_master_e_quantidade_da_proxima_chegada`

## 2026-12-16 11:21 UTC

- **functions** alterado (3): `public.fn_is_bulk_import_mode()`, `public.fn_promote_padronizacao(p_id uuid)`, `public.fn_sync_dimensions_display()`
- **migrations** adicionado (2): `20261225180000_modo_lote_vazio_nao_derruba_gravacao`, `20261225210000_medidas_longas_nao_travam_o_kit`
- **triggers** alterado (5): `public.products.trg_auto_classify_product`, `public.products.trg_extract_materials_from_name`, `public.products.trg_product_automation`, `public.products.trg_products_auto_materials`, `public.products.trg_products_seo_autofill`

## 2026-12-16 10:18 UTC

- **functions** alterado (2): `public.fn_promote_padronizacao(p_id uuid)`, `public.fn_sync_dimensions_display()`

## 2026-12-16 07:20 UTC

- **cron jobs** adicionado (1): `782:fotos-api-enfileirar`
- **functions** adicionado (1): `public.fn_enfileirar_fotos_da_api(p_limit integer)`
- **functions** alterado (3): `public.fn_cron_safe_run(p_key bigint, p_sql text, p_timeout_ms integer, p_job_label text)`, `public.fn_xbz_dispatch_image_batch(p_limit integer)`, `public.fn_xbz_harvest_image_batch()`
- **migrations** adicionado (1): `20261225140000_fotos_pela_api_do_fornecedor`

## 2026-12-16 05:20 UTC

- **functions** alterado (1): `public.fn_xbz_stock_fast_sync_v3(p_supplier_id uuid)`
- **migrations** adicionado (1): `20261225150000_estoque_xbz_volta_a_ler_o_catalogo`

## 2026-12-16 04:30 UTC

- **cron jobs** removido (3): `546:cleanup-expired-favorites-trash`, `583:purge_crm_callback_events_daily`, `619:cleanup-expired-collections-trash`
- **functions** alterado (6): `public.cleanup_expired_collection_trash()`, `public.cleanup_security_logs()`, `public.fn_auto_revoke_secdef_public_execute()`, `public.fn_cron_safe_run(p_key bigint, p_sql text, p_timeout_ms integer, p_job_label text)`, `public.purge_old_crm_callback_events()`, `public.request_password_reset(p_email text)`
- **lints** adicionado (1): `rpc_anon_executable:public.request_password_reset(p_email text)`
- **migrations** adicionado (2): `20261224232000_auditoria_guardada_para_sempre`, `20261225120000_pedido_nova_senha_volta_para_deslogado`

## 2026-12-14 21:48 UTC

- **functions** alterado (52): `public.can_manage_connections(_user_id uuid)`, `public.check_rate_limit(_identifier text, _endpoint text, _max_requests integer, _window_seconds integer, _block_duration_seconds integer)`, `public.create_quote_approval_link(_quote_id uuid, _client_name text, _client_email text, _validity_days integer)`, `public.dispatch_quote_webhook_event()`, `public.fn_asia_enrich_parent(p_supplier_id uuid, p_parent_reference text)`, `public.fn_asia_wp_to_canonical(p_wp jsonb)`, `public.fn_cron_safe_run(p_key bigint, p_sql text, p_timeout_ms integer, p_job_label text)`, `public.fn_enrich_packaging_post_promote(p_supplier_id uuid, p_max_discover integer)`, `public.fn_expire_discount_approval_requests(p_pending_ttl interval, p_limite integer)`, `public.fn_expire_overdue_quotes()`, `public.fn_gate_view_admin(_views text[])`, `public.fn_import_product_properties(p_product_id uuid, p_raw_properties text, p_source text, p_supplier_code text)`, `public.fn_import_spot_image(p_filename text, p_cloudflare_id text, p_url_original text, p_width integer, p_height integer, p_file_size integer)`, `public.fn_import_stock_from_spot(p_stocks jsonb)`, `public.fn_import_stock_xbz(p_parent_reference text)`, `public.fn_import_xbz_image(p_product_id uuid, p_cloudflare_id text, p_url_original text, p_filename text, p_width integer, p_height integer, p_file_size integer)`, `public.fn_ingest_asia_page(p_produtos jsonb)`, `public.fn_ingest_asia_product(p_prod jsonb)`, `public.fn_lockdown_esteira_rpcs_internas()`, `public.fn_normalize_silver_all()`, `public.fn_process_staged_product(p_staging_id uuid)`, `public.fn_promote_category_fallback(p_name text)`, `public.fn_promote_packaging_to_gold(p_supplier_id uuid, p_batch_size integer)`, `public.fn_promote_supplier(p_supplier_id uuid, p_limit integer)`, `public.fn_promote_variants_of_parent(p_supplier_id uuid, p_parent_reference text)`, `public.fn_relock_esteira_rpcs_internas()`, `public.fn_spot_batch_to_silver(p_batch_size integer)`, `public.fn_spot_image_list(p_csv text, p_base text)`, `public.fn_spot_split_list(p text)`, `public.fn_spot_to_silver(p_bronze_id uuid)`, `public.fn_standardize_parent(p_supplier_id uuid, p_parent_reference text)`, `public.fn_standardize_raw(p_raw_id uuid, p_override_reference text)`, `public.fn_standardize_variant(p_raw_id uuid)`, `public.fn_xbz_batch_to_silver(p_batch_size integer)`, `public.fn_xbz_derive_materials(p_name text, p_subtype text)`, `public.fn_xbz_enrich_gold_extractors(p_supplier uuid, p_limit integer)`, `public.fn_xbz_enrich_gold_extractors(p_supplier uuid, p_limit integer, p_only_missing boolean)`, `public.fn_xbz_enrich_stock(p_supplier_id uuid, p_reference text, p_qty numeric, p_multiplos numeric, p_disponivel boolean, p_venda_minima numeric)`, `public.fn_xbz_extract_min_quantity(p_raw_data jsonb)`, `public.fn_xbz_parse_price(p_preco_venda text, p_preco_formatado text)` … (+12)
- **migrations** adicionado (8): `20261211013000_medallion_4_2b_revoga_anon_giro_estoque`, `20261211014000_medallion_4_2c_security_barrier_views_publicas`, `20261214100000_cron_expira_discount_approval_requests`, `20261214130000_gate_views_custo_e_saude`, `20261214140000_relock_esteira_rpcs_internas`, `20261215220000_seed_personalizacao_vision360_grupos_locais`, `20261224230000_is_admin_sem_supervisor`, `20261224231000_`
- **triggers** adicionado (2): `public.discount_approval_requests.trg_dispatch_discount_webhook_event`, `public.orders.trg_dispatch_order_webhook_event`

## 2026-12-14 14:04 UTC

- **colunas** adicionado (6): `public.esteira_rpcs_protegidas.assinatura`, `public.esteira_rpcs_protegidas.criado_em`, `public.esteira_rpcs_protegidas.motivo`, `public.view_gate_backup.def_original`, `public.view_gate_backup.gate_applied_at`, `public.view_gate_backup.view_name`
- **constraints** adicionado (2): `public.esteira_rpcs_protegidas.esteira_rpcs_protegidas_pkey`, `public.view_gate_backup.view_gate_backup_pkey`
- **cron jobs** adicionado (2): `780:daily-expire-quotes`, `781:expire-discount-approval-requests`
- **cron jobs** removido (1): `555:daily-expire-quotes`
- **functions** adicionado (4): `public.fn_expire_discount_approval_requests(p_pending_ttl interval, p_limite integer)`, `public.fn_gate_view_admin(_views text[])`, `public.fn_lockdown_esteira_rpcs_internas()`, `public.fn_relock_esteira_rpcs_internas()`
- **functions** alterado (38): `public.fn_asia_enrich_parent(p_supplier_id uuid, p_parent_reference text)`, `public.fn_asia_wp_to_canonical(p_wp jsonb)`, `public.fn_cron_safe_run(p_key bigint, p_sql text, p_timeout_ms integer, p_job_label text)`, `public.fn_enrich_packaging_post_promote(p_supplier_id uuid, p_max_discover integer)`, `public.fn_expire_overdue_quotes()`, `public.fn_import_product_properties(p_product_id uuid, p_raw_properties text, p_source text, p_supplier_code text)`, `public.fn_import_spot_image(p_filename text, p_cloudflare_id text, p_url_original text, p_width integer, p_height integer, p_file_size integer)`, `public.fn_import_stock_xbz(p_parent_reference text)`, `public.fn_import_xbz_image(p_product_id uuid, p_cloudflare_id text, p_url_original text, p_filename text, p_width integer, p_height integer, p_file_size integer)`, `public.fn_ingest_asia_page(p_produtos jsonb)`, `public.fn_normalize_silver_all()`, `public.fn_process_staged_product(p_staging_id uuid)`, `public.fn_promote_category_fallback(p_name text)`, `public.fn_promote_packaging_to_gold(p_supplier_id uuid, p_batch_size integer)`, `public.fn_promote_supplier(p_supplier_id uuid, p_limit integer)`, `public.fn_promote_variants_of_parent(p_supplier_id uuid, p_parent_reference text)`, `public.fn_spot_batch_to_silver(p_batch_size integer)`, `public.fn_spot_image_list(p_csv text, p_base text)`, `public.fn_spot_split_list(p text)`, `public.fn_spot_to_silver(p_bronze_id uuid)`, `public.fn_standardize_parent(p_supplier_id uuid, p_parent_reference text)`, `public.fn_standardize_raw(p_raw_id uuid, p_override_reference text)`, `public.fn_standardize_variant(p_raw_id uuid)`, `public.fn_xbz_batch_to_silver(p_batch_size integer)`, `public.fn_xbz_derive_materials(p_name text, p_subtype text)`, `public.fn_xbz_enrich_gold_extractors(p_supplier uuid, p_limit integer)`, `public.fn_xbz_enrich_gold_extractors(p_supplier uuid, p_limit integer, p_only_missing boolean)`, `public.fn_xbz_enrich_stock(p_supplier_id uuid, p_reference text, p_qty numeric, p_multiplos numeric, p_disponivel boolean, p_venda_minima numeric)`, `public.fn_xbz_extract_min_quantity(p_raw_data jsonb)`, `public.fn_xbz_parse_price(p_preco_venda text, p_preco_formatado text)`, `public.fn_xbz_site_collect(p_max integer)`, `public.fn_xbz_site_tick(p_enqueue integer, p_collect integer, p_stale_days integer, p_api_key text)`, `public.fn_xbz_to_silver(p_bronze_id uuid)`, `public.is_admin()`, `public.is_admin(_user_id uuid)`, `public.is_admin_or_above(_user_id uuid)`, `public.is_supervisor_or_above(_user_id uuid)`, `public.notify_discount_approval_request()`
- **grants** adicionado (2): `public.esteira_rpcs_protegidas:service_role`, `public.view_gate_backup:service_role`
- **grants** removido (1): `public.mv_stock_velocity:anon`
- **indexes** adicionado (2): `public.esteira_rpcs_protegidas_pkey`, `public.view_gate_backup_pkey`
- **lints** adicionado (2): `rls_no_policies:public.esteira_rpcs_protegidas`, `rls_no_policies:public.view_gate_backup`
- **policies (RLS)** alterado (3): `public.user_roles.user_roles_delete_guarded`, `public.user_roles.user_roles_insert_guarded`, `public.user_roles.user_roles_update_guarded`
- **tabelas** adicionado (2): `public.esteira_rpcs_protegidas`, `public.view_gate_backup`
- **views** alterado (5): `public.v_compras_precos_variante`, `public.v_products_public`, `public.v_suppliers_public`, `public.v_system_health_dashboard`, `public.vw_system_health_quick`

## 2026-12-14 01:53 UTC

- **colunas** adicionado (605): `archive._cleanup_manifest.evidence`, `archive._cleanup_manifest.from_schema`, `archive._cleanup_manifest.id`, `archive._cleanup_manifest.moved_at`, `archive._cleanup_manifest.object_name`, `archive._cleanup_manifest.object_type`, `archive._cleanup_manifest.reason`, `archive._cleanup_manifest.rows_at_move`, `archive._cleanup_manifest.session`, `archive._cleanup_manifest.to_schema`, `archive.attribute_equivalences.confidence`, `archive.attribute_equivalences.created_at`, `archive.attribute_equivalences.id`, `archive.attribute_equivalences.is_active`, `archive.attribute_equivalences.match_quality`, `archive.attribute_equivalences.notes`, `archive.attribute_equivalences.organization_id`, `archive.attribute_equivalences.promo_attr_key`, `archive.attribute_equivalences.promo_attr_type`, `archive.attribute_equivalences.promo_attr_unit`, `archive.attribute_equivalences.promo_attr_value`, `archive.attribute_equivalences.source`, `archive.attribute_equivalences.supplier_attr_key`, `archive.attribute_equivalences.supplier_attr_value`, `archive.attribute_equivalences.supplier_id`, `archive.attribute_equivalences.updated_at`, `archive.attribute_equivalences.verified`, `archive.attribute_equivalences.verified_at`, `archive.attribute_equivalences.verified_by`, `archive.category_relationships.child_bitrix_id`, `archive.category_relationships.child_id`, `archive.category_relationships.child_name`, `archive.category_relationships.created_at`, `archive.category_relationships.depth`, `archive.category_relationships.id`, `archive.category_relationships.organization_id`, `archive.category_relationships.parent_bitrix_id`, `archive.category_relationships.parent_id`, `archive.category_relationships.parent_name`, `archive.collection_item_reactions.anon_id` … (+565)
- **colunas** removido (173): `public.attribute_equivalences.confidence`, `public.attribute_equivalences.created_at`, `public.attribute_equivalences.id`, `public.attribute_equivalences.is_active`, `public.attribute_equivalences.match_quality`, `public.attribute_equivalences.notes`, `public.attribute_equivalences.organization_id`, `public.attribute_equivalences.promo_attr_key`, `public.attribute_equivalences.promo_attr_type`, `public.attribute_equivalences.promo_attr_unit`, `public.attribute_equivalences.promo_attr_value`, `public.attribute_equivalences.source`, `public.attribute_equivalences.supplier_attr_key`, `public.attribute_equivalences.supplier_attr_value`, `public.attribute_equivalences.supplier_id`, `public.attribute_equivalences.updated_at`, `public.attribute_equivalences.verified`, `public.attribute_equivalences.verified_at`, `public.attribute_equivalences.verified_by`, `public.category_relationships.child_bitrix_id`, `public.category_relationships.child_id`, `public.category_relationships.child_name`, `public.category_relationships.created_at`, `public.category_relationships.depth`, `public.category_relationships.id`, `public.category_relationships.organization_id`, `public.category_relationships.parent_bitrix_id`, `public.category_relationships.parent_id`, `public.category_relationships.parent_name`, `public.collection_item_reactions.anon_id`, `public.collection_item_reactions.collection_id`, `public.collection_item_reactions.created_at`, `public.collection_item_reactions.emoji`, `public.collection_item_reactions.id`, `public.collection_item_reactions.ip_hash`, `public.collection_item_reactions.item_id`, `public.collection_item_reactions.user_agent`, `public.comparison_reactions.anon_id`, `public.comparison_reactions.comparison_id`, `public.comparison_reactions.created_at` … (+133)
- **colunas** alterado (5): `public.admin_audit_log.user_id`, `public.supplier_replenishment_events.arrival_snapshot_id`, `public.supplier_replenishment_events.delay_days`, `public.supplier_replenishment_events.fulfillment_ratio`, `public.workspace_notifications.is_read`
- **constraints** adicionado (149): `archive._cleanup_manifest._cleanup_manifest_pkey`, `archive.attribute_equivalences.attribute_equivalences_confidence_check`, `archive.attribute_equivalences.attribute_equivalences_match_quality_check`, `archive.attribute_equivalences.attribute_equivalences_pkey`, `archive.attribute_equivalences.attribute_equivalences_supplier_id_fkey`, `archive.attribute_equivalences.attribute_equivalences_supplier_id_supplier_attr_key_suppli_key`, `archive.attribute_equivalences.attribute_equivalences_verified_by_fkey`, `archive.category_relationships.category_relationships_depth_check`, `archive.category_relationships.category_relationships_parent_id_child_id_depth_key`, `archive.category_relationships.category_relationships_pkey`, `archive.collection_item_reactions.collection_item_reactions_pkey`, `archive.comparison_reactions.comparison_reactions_pkey`, `archive.conversation_delivery_status.conversation_delivery_status_pkey`, `archive.favorite_item_reactions.favorite_item_reactions_emoji_check`, `archive.favorite_item_reactions.favorite_item_reactions_item_id_anon_id_emoji_key`, `archive.favorite_item_reactions.favorite_item_reactions_item_id_fkey`, `archive.favorite_item_reactions.favorite_item_reactions_list_id_fkey`, `archive.favorite_item_reactions.favorite_item_reactions_pkey`, `archive.magic_up_comments.magic_up_comments_pkey`, `archive.magic_up_public_shares.magic_up_public_shares_pkey`, `archive.magic_up_public_shares.magic_up_public_shares_target_check`, `archive.notification_templates.notification_templates_code_key`, `archive.notification_templates.notification_templates_pkey`, `archive.order_item_personalizations.order_item_personalizations_pkey`, `archive.product_search_logs.product_search_logs_pkey`, `archive.push_subscriptions.push_subscriptions_pkey`, `archive.search_queries.search_queries_clicked_product_id_fkey`, `archive.search_queries.search_queries_pkey`, `archive.seo_audit_log.seo_audit_log_audit_trigger_check`, `archive.seo_audit_log.seo_audit_log_entity_type_check`, `archive.seo_audit_log.seo_audit_log_pkey`, `archive.sm_worker_partitions.sm_worker_partitions_pkey`, `archive.sm_worker_partitions.sm_worker_partitions_worker_id_key`, `archive.supplier_field_priority.supplier_field_priority_pkey`, `archive.supplier_field_priority.supplier_field_priority_supplier_id_fkey`, `archive.supplier_field_priority.uq_field_priority`, `archive.system_changelog.system_changelog_pkey`, `archive.user_allowed_ips.user_allowed_ips_created_by_fkey`, `archive.user_allowed_ips.user_allowed_ips_pkey`, `archive.user_allowed_ips.user_allowed_ips_user_id_fkey` … (+109)
- **constraints** removido (41): `public.attribute_equivalences.attribute_equivalences_confidence_check`, `public.attribute_equivalences.attribute_equivalences_match_quality_check`, `public.attribute_equivalences.attribute_equivalences_pkey`, `public.attribute_equivalences.attribute_equivalences_supplier_id_fkey`, `public.attribute_equivalences.attribute_equivalences_supplier_id_supplier_attr_key_suppli_key`, `public.attribute_equivalences.attribute_equivalences_verified_by_fkey`, `public.category_relationships.category_relationships_depth_check`, `public.category_relationships.category_relationships_parent_id_child_id_depth_key`, `public.category_relationships.category_relationships_pkey`, `public.collection_item_reactions.collection_item_reactions_pkey`, `public.comparison_reactions.comparison_reactions_pkey`, `public.conversation_delivery_status.conversation_delivery_status_pkey`, `public.favorite_item_reactions.favorite_item_reactions_emoji_check`, `public.favorite_item_reactions.favorite_item_reactions_item_id_anon_id_emoji_key`, `public.favorite_item_reactions.favorite_item_reactions_item_id_fkey`, `public.favorite_item_reactions.favorite_item_reactions_list_id_fkey`, `public.favorite_item_reactions.favorite_item_reactions_pkey`, `public.magic_up_comments.magic_up_comments_pkey`, `public.magic_up_public_shares.magic_up_public_shares_pkey`, `public.magic_up_public_shares.magic_up_public_shares_target_check`, `public.notification_templates.notification_templates_code_key`, `public.notification_templates.notification_templates_pkey`, `public.order_item_personalizations.order_item_personalizations_pkey`, `public.product_search_logs.product_search_logs_pkey`, `public.push_subscriptions.push_subscriptions_pkey`, `public.search_queries.search_queries_clicked_product_id_fkey`, `public.search_queries.search_queries_pkey`, `public.seo_audit_log.seo_audit_log_audit_trigger_check`, `public.seo_audit_log.seo_audit_log_entity_type_check`, `public.seo_audit_log.seo_audit_log_pkey`, `public.sm_worker_partitions.sm_worker_partitions_pkey`, `public.sm_worker_partitions.sm_worker_partitions_worker_id_key`, `public.supplier_field_priority.supplier_field_priority_pkey`, `public.supplier_field_priority.supplier_field_priority_supplier_id_fkey`, `public.supplier_field_priority.uq_field_priority`, `public.system_changelog.system_changelog_pkey`, `public.user_allowed_ips.user_allowed_ips_created_by_fkey`, `public.user_allowed_ips.user_allowed_ips_pkey`, `public.user_allowed_ips.user_allowed_ips_user_id_fkey`, `public.user_allowed_ips.user_allowed_ips_user_ip_unique` … (+1)
- **constraints** alterado (2): `public.supplier_branches.supplier_branches_cnpj_digits_only_chk`, `public.suppliers.suppliers_cnpj_digits_only_chk`
- **cron jobs** adicionado (107): `331:asia-import-youtube-videos`, `332:cleanup-webhook-logs-daily`, `333:retry-failed-webhook-deliveries-10min`, `334:xbz-estoque-parado-alerta`, `335:somarcas-estoque-parado-alerta`, `434:tags-auto-incremental`, `435:mockup-credits-reset-diario`, `437:app_vitals_purge_weekly`, `530:cleanup-expired-token-revocations`, `531:cf-recon-dispatch`, `532:cf-recon-collect`, `533:check-dead-letters-daily`, `536:alert-products-without-images`, `537:alert-supplier-settings-incomplete`, `538:analyze-dictionaries-daily`, `539:analyze-weekly-supplement`, `540:anon-insert-rate-purge`, `541:asia-stock-sync`, `542:auto-block-offenders`, `543:backfill-queue-reap-stuck`, `544:category-resync-weekly`, `545:cleanup-expired-auth-sessions`, `546:cleanup-expired-favorites-trash`, `547:cleanup-notifications`, `548:cleanup-novelties`, `549:cleanup-product-webhook-nonces-hourly`, `550:cleanup-security-logs`, `551:cleanup-skipped-backfill-items`, `552:cleanup-webhook-delivery-locks-hourly`, `553:comparison-price-watcher`, `554:cron_job_run_details_purge_weekly`, `555:daily-expire-quotes`, `557:dispatcher-log-cleanup`, `558:dispatcher-log-sync`, `559:fantasmas-deactivate-guard`, `560:favorites-watcher`, `561:fix_price_verified_drift_daily`, `562:generate-blurhashes`, `564:kill_switch_hits_purge_weekly`, `565:kit-component-variant-skus-refresh` … (+67)
- **cron jobs** removido (85): `100:novelties-safeguard-hourly`, `104:kit-enrich-daily`, `105:kit-material-propagate`, `107:category-resync-weekly`, `10:cleanup-novelties`, `111:sync-is-new-expires-at`, `113:revoke-truncate-daily`, `114:sync-supplier-timestamps-hourly`, `116:stock-daily-backfill-today`, `117:reposicao-backfill-hourly`, `12:favorites-watcher`, `13:comparison-price-watcher`, `141:cleanup-skipped-backfill-items`, `146:cleanup-expired-favorites-trash`, `15:process-scheduled-reports`, `16:send-scheduled-reports`, `17:send-digest`, `187:vacuum-request-rate-limits`, `195:analyze-weekly-supplement`, `198:daily-expire-quotes`, `202:process-webhook-outbox`, `204:sync-is-stockout-universal`, `205:auto-block-offenders`, `206:sm-variant-coherence-guard`, `207:sm-stock-guard`, `208:fantasmas-deactivate-guard`, `21:cleanup-security-logs`, `229:cleanup-expired-token-revocations`, `242:generate-blurhashes`, `243:hash-product-images`, `262:monitor-connections`, `267:reconcile-category-products-count`, `269:xbz-site-scrape`, `26:cleanup-product-webhook-nonces-hourly`, `271:cleanup-log-tables-weekly`, `274:pipeline-classify-categories`, `279:vacuum-products-weekly`, `27:cron_job_run_details_purge_weekly`, `280:vacuum-product-variants-weekly`, `282:kit-component-variant-skus-refresh` … (+45)
- **cron jobs** alterado (5): `224:asia-enqueue-new-products`, `234:refresh-all-materialized-views`, `245:schema-drift-check`, `253:purge-expired-restock-dates`, `276:sm-site-scrape`
- **functions** adicionado (130): `public.admin_health_check_gravacao()`, `public.admin_recurring_errors_last_hour(_min_occurrences integer)`, `public.auto_assign_user_to_promo_brindes()`, `public.check_auth_config_status()`, `public.check_webhook_dedup(p_webhook_id uuid, p_payload_hash text, p_dedup_window_seconds integer)`, `public.claim_webhook_delivery(p_webhook_id uuid, p_payload_hash text, p_dedup_window_seconds integer)`, `public.create_quote_approval_link(_quote_id uuid, _client_name text, _client_email text, _validity_days integer)`, `public.enforce_seller_cart_ready_requires_items()`, `public.fn_admin_discover_packagings(p_min_fit_rating text, p_config_type text, p_only_missing boolean)`, `public.fn_admin_mockup_credits_ajustar(p_user_id uuid, p_delta numeric, p_motivo text)`, `public.fn_admin_mockup_credits_definir_limites(p_user_id uuid, p_daily_limit numeric, p_monthly_limit numeric)`, `public.fn_admin_mockup_credits_painel(_limit integer)`, `public.fn_admin_mockup_credits_resetar()`, `public.fn_admin_reapply_product_tags(p_limit integer, p_after_id uuid, p_only_empty boolean)`, `public.fn_admin_spot_customization_status()`, `public.fn_admin_spot_removed_list(p_limit integer)`, `public.fn_admin_spot_removed_revert(p_source_ids uuid[])`, `public.fn_admin_spot_removed_sweep(p_dry_run boolean, p_window_hours integer)`, `public.fn_admin_webhook_outbox_overview(_status text, _limit integer)`, `public.fn_admin_webhook_outbox_requeue(_id uuid)`, `public.fn_alerta_estoque_fornecedor_parado(p_fornecedor text, p_horas numeric)`, `public.fn_asia_image_queue_overview()`, `public.fn_asia_image_queue_requeue(p_queue_id uuid)`, `public.fn_backfill_product_attributes_safe(p_batch_size integer, p_dry_run boolean, p_after_id uuid)`, `public.fn_backfill_supplier_external_id()`, `public.fn_block_promo_code_change()`, `public.fn_check_dead_letters(_window_hours integer)`, `public.fn_consent_logs_append_only()`, `public.fn_correct_promo_code(p_product_id uuid, p_new_family text, p_reason text)`, `public.fn_custom_kits_assert_price_sum()`, `public.fn_custom_kits_guard_owner()`, `public.fn_dev_ci_vitality(p_limit integer)`, `public.fn_dev_funil_produtos()`, `public.fn_dev_index_usage_report(_top integer, _only_review boolean)`, `public.fn_dev_ingestion_health()`, `public.fn_dev_ops_connection_health(_minutes integer)`, `public.fn_dev_pipeline_health_history(p_limit integer)`, `public.fn_dev_pipeline_known_issues(p_status text)`, `public.fn_dev_public_contract()`, `public.fn_dev_supplier_pipeline_health()` … (+90)
- **functions** removido (6): `public.claim_webhook_delivery(p_webhook_id uuid, p_payload_hash text)`, `public.fn_backfill_product_attributes_safe(p_batch_size integer, p_dry_run boolean)`, `public.fn_mark_removed_from_spot(p_current_skus text[])`, `public.reprocess_all_automations(p_batch_size integer, p_supplier_id uuid)`, `public.reprocess_all_products(p_batch_size integer, p_supplier_id uuid, p_force_reclassify boolean)`, `public.reprocess_product_materials(p_batch_size integer, p_supplier_id uuid)`
- **functions** alterado (965): `public._can_act_on_behalf_of_others()`, `public._get_user_primary_role(_user_id uuid)`, `public.admin_revoke_user_sessions(_user_id uuid)`, `public.assert_quote_discount_integrity(_quote_id uuid)`, `public.assign_cart_item_sort_order()`, `public.audit_mcp_api_keys_changes()`, `public.audit_mcp_key_insert()`, `public.audit_mcp_key_revoke()`, `public.audit_ownership_orphans(_triggered_by text)`, `public.audit_rls_matrix()`, `public.audit_security_definer_acl()`, `public.audit_user_role_changes()`, `public.auto_block_extreme_offenders()`, `public.auto_increment_display_order()`, `public.auto_revoke_orphan_full_keys(_source text)`, `public.block_ip_temp(_ip text, _reason text, _duration_minutes integer)`, `public.build_full_scope_grants_v()`, `public.calculate_category_hierarchy()`, `public.calculate_mockup_job_estimated_cost()`, `public.calculate_quote_item_pricing(p_variant_id uuid, p_quantity integer, p_organization_id uuid)`, `public.calculate_seo_score(p_product_id uuid)`, `public.can_approve_discount(_user_id uuid)`, `public.can_grant_mcp_full(_user_id uuid)`, `public.can_view_all_sales()`, `public.can_view_audit_logs(_user_id uuid)`, `public.charge_mockup_credits_for_job()`, `public.check_auth_throttling(_email text, _ip text)`, `public.check_edge_rate_limit(p_key text, p_window_ms integer, p_max_requests integer)`, `public.check_geo_country_allowed(_country_code text)`, `public.check_image_quality_report()`, `public.check_ip_access(_ip text)`, `public.check_mcp_abuse_threshold(_user_id uuid, _ip text)`, `public.check_owner_email(_user_id uuid)`, `public.check_rate_limit(_identifier text, _endpoint text, _max_requests integer, _window_seconds integer, _block_duration_seconds integer)`, `public.check_video_health()`, `public.classify_bowl(product_name text)`, `public.classify_camiseta(product_name text)`, `public.classify_caneca(product_name text)`, `public.classify_product_origin(p_update_records boolean, p_product_id uuid)`, `public.classify_product_universal(product_name text)` … (+925)
- **grants** adicionado (287): `archive.attribute_equivalences:authenticated`, `archive.attribute_equivalences:service_role`, `archive.category_relationships:authenticated`, `archive.category_relationships:service_role`, `archive.collection_item_reactions:authenticated`, `archive.collection_item_reactions:service_role`, `archive.comparison_reactions:authenticated`, `archive.comparison_reactions:service_role`, `archive.conversation_delivery_status:authenticated`, `archive.conversation_delivery_status:service_role`, `archive.favorite_item_reactions:anon`, `archive.favorite_item_reactions:authenticated`, `archive.favorite_item_reactions:service_role`, `archive.magic_up_comments:authenticated`, `archive.magic_up_comments:service_role`, `archive.magic_up_public_shares:authenticated`, `archive.magic_up_public_shares:service_role`, `archive.notification_templates:authenticated`, `archive.notification_templates:service_role`, `archive.order_item_personalizations:authenticated`, `archive.order_item_personalizations:service_role`, `archive.product_search_logs:authenticated`, `archive.product_search_logs:service_role`, `archive.push_subscriptions:authenticated`, `archive.push_subscriptions:service_role`, `archive.search_queries:authenticated`, `archive.search_queries:service_role`, `archive.seo_audit_log:authenticated`, `archive.seo_audit_log:service_role`, `archive.sm_worker_partitions:authenticated`, `archive.sm_worker_partitions:service_role`, `archive.supplier_field_priority:authenticated`, `archive.supplier_field_priority:service_role`, `archive.system_changelog:authenticated`, `archive.system_changelog:service_role`, `archive.user_allowed_ips:authenticated`, `archive.user_allowed_ips:service_role`, `archive.user_filter_presets:authenticated`, `archive.user_filter_presets:service_role`, `public._bkp_asia_pp_20261208:authenticated` … (+247)
- **grants** removido (41): `public.attribute_equivalences:authenticated`, `public.attribute_equivalences:service_role`, `public.category_relationships:authenticated`, `public.category_relationships:service_role`, `public.collection_item_reactions:authenticated`, `public.collection_item_reactions:service_role`, `public.comparison_reactions:authenticated`, `public.comparison_reactions:service_role`, `public.conversation_delivery_status:authenticated`, `public.conversation_delivery_status:service_role`, `public.favorite_item_reactions:anon`, `public.favorite_item_reactions:authenticated`, `public.favorite_item_reactions:service_role`, `public.magic_up_comments:authenticated`, `public.magic_up_comments:service_role`, `public.magic_up_public_shares:authenticated`, `public.magic_up_public_shares:service_role`, `public.mv_product_compositions:anon`, `public.notification_templates:authenticated`, `public.notification_templates:service_role`, `public.order_item_personalizations:authenticated`, `public.order_item_personalizations:service_role`, `public.product_search_logs:authenticated`, `public.product_search_logs:service_role`, `public.push_subscriptions:authenticated`, `public.push_subscriptions:service_role`, `public.search_queries:authenticated`, `public.search_queries:service_role`, `public.seo_audit_log:authenticated`, `public.seo_audit_log:service_role`, `public.sm_worker_partitions:authenticated`, `public.sm_worker_partitions:service_role`, `public.supplier_field_priority:authenticated`, `public.supplier_field_priority:service_role`, `public.system_changelog:authenticated`, `public.system_changelog:service_role`, `public.user_allowed_ips:authenticated`, `public.user_allowed_ips:service_role`, `public.user_filter_presets:authenticated`, `public.user_filter_presets:service_role` … (+1)
- **grants** alterado (18): `public.admin_audit_log:authenticated`, `public.category_ancestors:authenticated`, `public.cron_job_timeout_map:authenticated`, `public.cron_watchdog_log:authenticated`, `public.integration_credentials:authenticated`, `public.magazine_items:service_role`, `public.magazines:service_role`, `public.password_reset_requests:anon`, `public.product_category_assignments_arquivo:service_role`, `public.product_data_archive:service_role`, `public.product_edit_audit:service_role`, `public.produtos_categoria_pendencias:service_role`, `public.step_up_audit_log:authenticated`, `public.step_up_challenges:authenticated`, `public.step_up_tokens:authenticated`, `public.stock_daily_summary:authenticated`, `public.stock_snapshots:authenticated`, `public.supplier_products_raw_history_archive:service_role`
- **indexes** adicionado (156): `archive._cleanup_manifest_pkey`, `archive.attribute_equivalences_pkey`, `archive.attribute_equivalences_supplier_id_supplier_attr_key_suppli_key`, `archive.category_relationships_parent_id_child_id_depth_key`, `archive.category_relationships_pkey`, `archive.collection_item_reactions_pkey`, `archive.comparison_reactions_pkey`, `archive.conversation_delivery_status_pkey`, `archive.favorite_item_reactions_item_id_anon_id_emoji_key`, `archive.favorite_item_reactions_pkey`, `archive.idx_attribute_equivalences_verified_by`, `archive.idx_favorite_item_reactions_list_id`, `archive.idx_search_queries_clicked_product_id`, `archive.idx_supplier_field_priority_supplier_id`, `archive.idx_user_allowed_ips_created_by`, `archive.magic_up_comments_pkey`, `archive.magic_up_public_shares_pkey`, `archive.notification_templates_code_key`, `archive.notification_templates_pkey`, `archive.order_item_personalizations_pkey`, `archive.product_search_logs_pkey`, `archive.push_subscriptions_pkey`, `archive.search_queries_pkey`, `archive.seo_audit_log_pkey`, `archive.sm_worker_partitions_pkey`, `archive.sm_worker_partitions_worker_id_key`, `archive.supplier_field_priority_pkey`, `archive.system_changelog_pkey`, `archive.uq_collection_reactions_anon`, `archive.uq_comparison_reactions_anon`, `archive.uq_field_priority`, `archive.user_allowed_ips_pkey`, `archive.user_allowed_ips_user_ip_unique`, `archive.user_filter_presets_pkey`, `public._bkp_f24_backfill_prata_20261211_pkey`, `public._bkp_f3c_locked_fields_pkey`, `public._bkp_ppv_cor_requeue_20261220_pkey`, `public._bkp_profiles_org_20261206_pkey`, `public._bkp_pvp_products_20261213_pkey`, `public._bkp_pvp_pv_20261213_pkey` … (+116)
- **indexes** removido (39): `public.attribute_equivalences_pkey`, `public.attribute_equivalences_supplier_id_supplier_attr_key_suppli_key`, `public.category_relationships_parent_id_child_id_depth_key`, `public.category_relationships_pkey`, `public.collection_item_reactions_pkey`, `public.comparison_reactions_pkey`, `public.conversation_delivery_status_pkey`, `public.favorite_item_reactions_item_id_anon_id_emoji_key`, `public.favorite_item_reactions_pkey`, `public.idx_attribute_equivalences_verified_by`, `public.idx_favorite_item_reactions_list_id`, `public.idx_pi_content_hash`, `public.idx_product_images_product_type_active`, `public.idx_product_relationships_canonical_pair`, `public.idx_sds_variant_id`, `public.idx_search_queries_clicked_product_id`, `public.idx_snapshots_captured_at`, `public.idx_stock_snapshots_supplier_branch_id`, `public.idx_supplier_field_priority_supplier_id`, `public.idx_user_allowed_ips_created_by`, `public.magic_up_comments_pkey`, `public.magic_up_public_shares_pkey`, `public.notification_templates_code_key`, `public.notification_templates_pkey`, `public.order_item_personalizations_pkey`, `public.product_search_logs_pkey`, `public.push_subscriptions_pkey`, `public.search_queries_pkey`, `public.seo_audit_log_pkey`, `public.sm_worker_partitions_pkey`, `public.sm_worker_partitions_worker_id_key`, `public.supplier_field_priority_pkey`, `public.system_changelog_pkey`, `public.uq_collection_reactions_anon`, `public.uq_comparison_reactions_anon`, `public.uq_field_priority`, `public.user_allowed_ips_pkey`, `public.user_allowed_ips_user_ip_unique`, `public.user_filter_presets_pkey`
- **lints** adicionado (109): `fk_without_index:public.ai_workflow_runs.ai_workflow_runs_triggered_by_fkey`, `fk_without_index:public.ai_workflows.ai_workflows_created_by_fkey`, `fk_without_index:public.ai_workflows.ai_workflows_updated_by_fkey`, `fk_without_index:public.ci_vitality_alerts.ci_vitality_alerts_snapshot_id_fkey`, `fk_without_index:public.product_code_aliases.product_code_aliases_supplier_id_fkey`, `fk_without_index:public.product_families.product_families_material_group_id_fkey`, `fk_without_index:public.product_family_rules.product_family_rules_material_group_id_fkey`, `fk_without_index:public.product_variants.product_variants_promo_code_livro_fkey`, `fk_without_index:public.products.products_promo_code_livro_fkey`, `fk_without_index:public.step_up_tokens.step_up_tokens_challenge_id_fkey`, `fk_without_index:public.stock_daily_summary.stock_daily_summary_variant_id_fkey`, `fk_without_index:public.stock_snapshots.stock_snapshots_supplier_branch_id_fkey`, `no_primary_key:public._bkp_products_padronizacao_id_20261221`, `no_primary_key:public._bkp_pvp_vss_20261213`, `policy_auth_fn_not_wrapped:public._bkp_asia_pp_20261208.Default system policy`, `policy_auth_fn_not_wrapped:public._bkp_categoria_20261205.Default system policy`, `policy_auth_fn_not_wrapped:public._bkp_categoria_20261206.Default system policy`, `policy_auth_fn_not_wrapped:public._bkp_categoria_20261208.Default system policy`, `policy_auth_fn_not_wrapped:public._bkp_depara_somarcas_20261208.Default system policy`, `policy_auth_fn_not_wrapped:public._bkp_depara_spot_subtipo_20261208.Default system policy`, `policy_auth_fn_not_wrapped:public._bkp_depara_xbz_asia_spot_20261208.Default system policy`, `policy_auth_fn_not_wrapped:public._bkp_desativacao_sem_pessoa_20261209.Default system policy`, `policy_auth_fn_not_wrapped:public._bkp_f4a_pad_cat_20261209190000.Default system policy`, `policy_auth_fn_not_wrapped:public._bkp_f4a_pca_20261209190000.Default system policy`, `policy_auth_fn_not_wrapped:public._bkp_f4a_pca_criadas_20261209190000.Default system policy`, `policy_auth_fn_not_wrapped:public._bkp_f4a_products_cat_20261209190000.Default system policy`, `policy_auth_fn_not_wrapped:public._bkp_f4b_pad_tec_20261209200000.Default system policy`, `policy_auth_fn_not_wrapped:public._bkp_f4b_pm_criadas_20261209200000.Default system policy`, `policy_auth_fn_not_wrapped:public._bkp_f4b_prod_mat_20261209200000.Default system policy`, `policy_auth_fn_not_wrapped:public._bkp_f4b_svm_20261209200000.Default system policy`, `policy_auth_fn_not_wrapped:public._bkp_f4b_svm_mudancas_20261209200000.Default system policy`, `policy_auth_fn_not_wrapped:public._bkp_gravacao_squeeze_20261206.Default system policy`, `policy_auth_fn_not_wrapped:public._bkp_kit_material_20261205.Default system policy`, `policy_auth_fn_not_wrapped:public._bkp_kit_material_20261205b.Default system policy`, `policy_auth_fn_not_wrapped:public._bkp_kit_print_areas_20261206.Default system policy`, `policy_auth_fn_not_wrapped:public._bkp_locked_fields_20261209.Default system policy`, `policy_auth_fn_not_wrapped:public._bkp_material_auto2802_20261206.Default system policy`, `policy_auth_fn_not_wrapped:public._bkp_material_boro_20261206.Default system policy`, `policy_auth_fn_not_wrapped:public._bkp_material_incertos_20261206.Default system policy`, `policy_auth_fn_not_wrapped:public._bkp_products_padronizacao_id_20261209150000.Default system policy` … (+69)
- **lints** removido (32): `rls_no_policies:public._bkp_asia_pp_20261208`, `rls_no_policies:public._bkp_categoria_20261205`, `rls_no_policies:public._bkp_categoria_20261206`, `rls_no_policies:public._bkp_categoria_20261208`, `rls_no_policies:public._bkp_depara_somarcas_20261208`, `rls_no_policies:public._bkp_depara_spot_subtipo_20261208`, `rls_no_policies:public._bkp_depara_xbz_asia_spot_20261208`, `rls_no_policies:public._bkp_desativacao_sem_pessoa_20261209`, `rls_no_policies:public._bkp_f4a_pad_cat_20261209190000`, `rls_no_policies:public._bkp_f4a_pca_20261209190000`, `rls_no_policies:public._bkp_f4a_pca_criadas_20261209190000`, `rls_no_policies:public._bkp_f4a_products_cat_20261209190000`, `rls_no_policies:public._bkp_f4b_pad_tec_20261209200000`, `rls_no_policies:public._bkp_f4b_pm_criadas_20261209200000`, `rls_no_policies:public._bkp_f4b_prod_mat_20261209200000`, `rls_no_policies:public._bkp_f4b_svm_20261209200000`, `rls_no_policies:public._bkp_f4b_svm_mudancas_20261209200000`, `rls_no_policies:public._bkp_gravacao_squeeze_20261206`, `rls_no_policies:public._bkp_kit_material_20261205`, `rls_no_policies:public._bkp_kit_material_20261205b`, `rls_no_policies:public._bkp_kit_print_areas_20261206`, `rls_no_policies:public._bkp_locked_fields_20261209`, `rls_no_policies:public._bkp_material_auto2802_20261206`, `rls_no_policies:public._bkp_material_boro_20261206`, `rls_no_policies:public._bkp_material_incertos_20261206`, `rls_no_policies:public._bkp_products_padronizacao_id_20261209150000`, `rls_no_policies:public._bkp_sublimacao_20261206`, `rls_no_policies:public.crm_seller_identity_links`, `rpc_anon_executable:public.fn_product_active_for_rls(p_id uuid)`, `rpc_anon_executable:public.get_catalog_bestseller_page(p_sort text, p_limit integer, p_offset integer)`, `rpc_anon_executable:public.get_sitemap_public(p_limit integer, p_offset integer)`, `rpc_anon_executable:public.request_password_reset(p_email text)`
- **migrations** adicionado (272): `20260511235959_add_categories_full_path_readable_drift.sql`, `20260511235960_add_categories_full_path_readable_drift.sql`, `20260525200106_corrections_token_revocation_index.sql`, `20260526120000_fix_schema_divergences_4_tables.sql`, `20260526133316_d73e8e4c-a15c-494a-96e7-2b4463de5660.sql`, `20260526134911_d7e74dc0-6154-4b53-811e-0431959d53e1.sql`, `20260526135538_98821269-251f-4798-9ca0-a05da7100e29.sql`, `20260526140224_4c26238d-957e-4392-84e1-832efa52375e.sql`, `20260526140530_b83514b8-227e-4db7-9a57-3cd289aaf58a.sql`, `20260526140856_740ac9ec-3238-4350-90d5-a1967cd027b4.sql`, `20260526220004_fix_004_current_org_id_forgeable.sql`, `20260527121746_4e6187e6-a340-4b6a-8caa-71fd82f4044c.sql`, `20260527143139_482b086d-660c-4025-91c5-619a87933d31.sql`, `20260527193640_e19dbe0d-694e-495e-a071-412c76e1e295.sql`, `20260527193804_47a1cec9-2c6a-4a6b-9e66-1dab63e4f2f0.sql`, `20260527193835_c9cce192-7e99-4b28-9c5f-b2d1c6ab7836.sql`, `20260527195603_34cb71b1-85c2-4778-bb08-7f834ce57eef.sql`, `20260529141006_febe8752-03ab-4749-be30-40f709fe93fa.sql`, `20260529164602_d3a5916b-dbbd-4061-ac81-0fae3d436db7.sql`, `20260529192405_cf6a5a40-e160-40f1-b1de-06bd46f11999.sql`, `20260531110300_create_user_ip_allowlist_table.sql`, `20260531130000_rest_native_read_rls_kit_tags.sql`, `20260531140000_rest_native_read_rls_stock_similar.sql`, `20260531211237_c37151f5-00cf-4054-8afc-4fd1d1e6ca4c.sql`, `20260601152818_92f1b6c8-885c-48aa-a3c7-3e696a0530f5.sql`, `20260601161255_2d6b33ef-fb12-473e-bc9e-60281da0526d.sql`, `20260602040000_fix_product_triggers_cascade_guard.sql`, `20260602130000_fix_ai_description_queue_rls_policy.sql`, `20260604000001_fix_security_definer_search_path.sql`, `20260604000002_webhook_idempotency.sql`, `20260604000003_add_compound_indexes_performance.sql`, `20260604000005_admin_rls_kit_write_policies.sql`, `20260604000006_notification_queue_dispatch_state.sql`, `20260604000008_notification_queue_lease.sql`, `20260604000009_webhook_delivery_claim.sql`, `20260610120100_silver_depara_02_helper_sm_hex.sql`, `20260610120500_silver_depara_06_parity_check.sql`, `20260610181110_54298897-c111-42b7-97c6-15e992e56c4b.sql`, `20260611124000_fn_dryrun_standardize_supplier_real_rollback`, `20260611165827_80349d44-21b7-4867-9b98-4af61abab2bd.sql` … (+232)
- **policies (RLS)** adicionado (220): `archive.attribute_equivalences.aeq_select_authenticated`, `archive.attribute_equivalences.aeq_write_service_role`, `archive.category_relationships.category_relationships_oa_del`, `archive.category_relationships.category_relationships_oa_ins`, `archive.category_relationships.category_relationships_oa_upd`, `archive.category_relationships.category_relationships_select_org`, `archive.collection_item_reactions.Public can view reactions for public collections`, `archive.collection_item_reactions.Service role inserts reactions`, `archive.comparison_reactions.anyone_read_comparison_reactions`, `archive.comparison_reactions.no_direct_insert_reactions`, `archive.conversation_delivery_status.Service role manages delivery status`, `archive.conversation_delivery_status.Users read own delivery status`, `archive.favorite_item_reactions.Owners delete own list reactions`, `archive.favorite_item_reactions.Public can insert reactions on shared lists`, `archive.favorite_item_reactions.Read reactions: admin, owner or shared list`, `archive.magic_up_comments.Users can create comments on own Magic Up generations`, `archive.magic_up_comments.Users can delete comments on own Magic Up generations`, `archive.magic_up_comments.Users can update comments on own Magic Up generations`, `archive.magic_up_comments.Users can view comments on own Magic Up generations`, `archive.magic_up_public_shares.Users can create own Magic Up public shares`, `archive.magic_up_public_shares.Users can delete own Magic Up public shares`, `archive.magic_up_public_shares.Users can update own Magic Up public shares`, `archive.magic_up_public_shares.Users can view own Magic Up public shares`, `archive.notification_templates.notification_templates_delete`, `archive.notification_templates.notification_templates_insert`, `archive.notification_templates.notification_templates_select`, `archive.notification_templates.notification_templates_update`, `archive.order_item_personalizations.order_item_p_select_scope`, `archive.product_search_logs.search_logs_read`, `archive.product_search_logs.search_logs_write`, `archive.push_subscriptions.push_subscriptions_delete`, `archive.push_subscriptions.push_subscriptions_insert`, `archive.push_subscriptions.push_subscriptions_select`, `archive.push_subscriptions.push_subscriptions_update`, `archive.search_queries.search_queries_insert_self`, `archive.search_queries.search_queries_self_or_coord`, `archive.seo_audit_log.seo_audit_log_select_supervisor_or_above`, `archive.sm_worker_partitions.smwp_all_service`, `archive.supplier_field_priority.auth_read_supplier_field_priority`, `archive.system_changelog.changelog_read_all_authenticated` … (+180)
- **policies (RLS)** removido (66): `public.attribute_equivalences.aeq_select_authenticated`, `public.attribute_equivalences.aeq_write_service_role`, `public.category_relationships.category_relationships_oa_del`, `public.category_relationships.category_relationships_oa_ins`, `public.category_relationships.category_relationships_oa_upd`, `public.category_relationships.category_relationships_select_org`, `public.collection_item_reactions.Public can view reactions for public collections`, `public.collection_item_reactions.Service role inserts reactions`, `public.comparison_reactions.anyone_read_comparison_reactions`, `public.comparison_reactions.no_direct_insert_reactions`, `public.conversation_delivery_status.Service role manages delivery status`, `public.conversation_delivery_status.Users read own delivery status`, `public.custom_kits.ck_select_own_or_coord`, `public.custom_kits.ck_update_own_or_coord`, `public.favorite_item_reactions.Owners delete own list reactions`, `public.favorite_item_reactions.Public can insert reactions on shared lists`, `public.favorite_item_reactions.Read reactions: admin, owner or shared list`, `public.frontend_telemetry.frontend_telemetry_insert_anon`, `public.frontend_telemetry.frontend_telemetry_insert_authenticated`, `public.kit_variants.Owner can insert variants`, `public.kit_variants.Owner can update variants`, `public.kit_variants.Owner can view variants`, `public.magic_up_comments.Users can create comments on own Magic Up generations`, `public.magic_up_comments.Users can delete comments on own Magic Up generations`, `public.magic_up_comments.Users can update comments on own Magic Up generations`, `public.magic_up_comments.Users can view comments on own Magic Up generations`, `public.magic_up_public_shares.Users can create own Magic Up public shares`, `public.magic_up_public_shares.Users can delete own Magic Up public shares`, `public.magic_up_public_shares.Users can update own Magic Up public shares`, `public.magic_up_public_shares.Users can view own Magic Up public shares`, `public.notification_templates.notification_templates_delete`, `public.notification_templates.notification_templates_insert`, `public.notification_templates.notification_templates_select`, `public.notification_templates.notification_templates_update`, `public.order_item_personalizations.order_item_p_select_scope`, `public.ownership_audit_reports.ownership_audit_reports_admin_select`, `public.password_reset_requests.Anyone can request a password reset (validated)`, `public.product_search_logs.search_logs_read`, `public.product_search_logs.search_logs_write`, `public.push_subscriptions.push_subscriptions_delete` … (+26)
- **policies (RLS)** alterado (47): `public._qa_pct_results.admin_only`, `public.access_blocked_log.access_blocked_log_admin_insert`, `public.access_blocked_log.access_blocked_log_admin_read`, `public.access_security_settings.Admins e Devs podem atualizar configurações de segurança`, `public.access_security_settings.Admins e Devs podem visualizar configurações de segurança`, `public.admin_audit_log.Admins or above can insert audit entries`, `public.admin_audit_log.Devs can read audit logs`, `public.admin_settings.Admins can insert admin_settings`, `public.admin_settings.Admins can update admin_settings`, `public.admin_settings.Admins can view admin_settings`, `public.ai_enrichment_queue.ai_queue_select_dynamic`, `public.ai_routing_decisions.ai_routing_decisions_dev_read`, `public.ai_usage_events.Users can insert their own usage events`, `public.ai_usage_events.Users can view their own usage events`, `public.ai_usage_logs.ai_usage_logs_user_own`, `public.analytics_events.ae_delete_dev`, `public.analytics_events.ae_insert_self_or_anon`, `public.analytics_events.ae_select_own_or_coord`, `public.attribute_definitions.attribute_definitions_delete_policy`, `public.attribute_definitions.attribute_definitions_insert_policy`, `public.attribute_definitions.attribute_definitions_select_policy`, `public.attribute_definitions.attribute_definitions_update_policy`, `public.attribute_groups.attribute_groups_delete_policy`, `public.attribute_groups.attribute_groups_insert_policy`, `public.attribute_groups.attribute_groups_select_policy`, `public.attribute_groups.attribute_groups_update_policy`, `public.audit_log.audit_log_insert_self`, `public.audit_log.audit_log_select_dev`, `public.audit_log_gravacao.audit_log_gravacao_select_supervisor_or_above`, `public.auto_tag_rules.atr_admin_insert`, `public.auto_tag_rules.atr_admin_update`, `public.auto_tag_rules.atr_dev_delete`, `public.bot_detection_log.Admins can read bot log`, `public.connection_test_history.Service role inserts connection_test_history`, `public.db_connection_snapshots.dcs_select_authenticated`, `public.login_attempts.Devs can view login attempts`, `public.material_variations.mv_select`, `public.public_token_failures.Service role inserts token failures`, `public.quote_history.Sellers and coord create quote_history`, `public.quote_history.Sellers and coord view quote_history` … (+7)
- **realtime** adicionado (1): `supabase_realtime:public.kit_comments`
- **storage buckets** alterado (2): `avatars`, `mockup-assets`
- **tabelas** adicionado (52): `archive._cleanup_manifest`, `archive.attribute_equivalences`, `archive.category_relationships`, `archive.collection_item_reactions`, `archive.comparison_reactions`, `archive.conversation_delivery_status`, `archive.favorite_item_reactions`, `archive.magic_up_comments`, `archive.magic_up_public_shares`, `archive.notification_templates`, `archive.order_item_personalizations`, `archive.product_search_logs`, `archive.push_subscriptions`, `archive.search_queries`, `archive.seo_audit_log`, `archive.sm_worker_partitions`, `archive.supplier_field_priority`, `archive.system_changelog`, `archive.user_allowed_ips`, `archive.user_filter_presets`, `public._bkp_f24_backfill_prata_20261211`, `public._bkp_f3c_locked_fields`, `public._bkp_ppv_cor_requeue_20261220`, `public._bkp_products_padronizacao_id_20261221`, `public._bkp_profiles_org_20261206`, `public._bkp_pvp_products_20261213`, `public._bkp_pvp_pv_20261213`, `public._bkp_pvp_vss_20261213`, `public._bkp_spr_cor_requeue_20261220`, `public._bkp_supplier_colors_cor_20261220`, `public._bkp_vss_stock_synced_at_20261213`, `public.ai_workflow_runs`, `public.ai_workflows`, `public.app_vitals`, `public.ci_vitality_alerts`, `public.ci_vitality_snapshots`, `public.consent_logs`, `public.issuer_companies`, `public.magazine_recipient_links`, `public.magazine_recipient_open_network` … (+12)
- **tabelas** removido (19): `public.attribute_equivalences`, `public.category_relationships`, `public.collection_item_reactions`, `public.comparison_reactions`, `public.conversation_delivery_status`, `public.favorite_item_reactions`, `public.magic_up_comments`, `public.magic_up_public_shares`, `public.notification_templates`, `public.order_item_personalizations`, `public.product_search_logs`, `public.push_subscriptions`, `public.search_queries`, `public.seo_audit_log`, `public.sm_worker_partitions`, `public.supplier_field_priority`, `public.system_changelog`, `public.user_allowed_ips`, `public.user_filter_presets`
- **tabelas** alterado (113): `public._qa_pct_results`, `public.analytics_events`, `public.anon_insert_rate`, `public.asia_image_import_queue`, `public.asia_upload_mapping`, `public.binding_colors`, `public.binding_types`, `public.category_ancestors`, `public.cf_recon_inflight`, `public.classify_functions_registry`, `public.color_equivalences`, `public.color_synonym_map`, `public.company_email_patterns`, `public.conversation_audit_logs`, `public.conversation_event_history`, `public.cover_finishes`, `public.cover_materials`, `public.cover_types`, `public.dashboard_insights_cache`, `public.e2e_cleanup_rate_limit`, `public.edge_rate_limits`, `public.enriched_contacts`, `public.enrichment_log`, `public.feminine_color_config`, `public.image_backfill_queue`, `public.image_types`, `public.import_pipeline_steps`, `public.ingestion_run_log`, `public.kit_component_enrichment_raw`, `public.kit_component_ficha_staging`, `public.kit_component_padronizacao`, `public.kit_component_variant_skus`, `public.kit_ficha_session_log`, `public.kit_save_requests`, `public.kit_share_tokens`, `public.kit_typical_dims`, `public.magazine_duplicate_requests`, `public.magazine_templates_catalog`, `public.magazine_view_rollup_watermark`, `public.material_equivalences` … (+73)
- **triggers** adicionado (50): `archive.attribute_equivalences.trg_aeq_updated_at`, `archive.conversation_delivery_status.update_delivery_status_updated_at`, `archive.magic_up_public_shares.set_magic_up_public_shares_updated_at`, `archive.notification_templates.set_updated_at_trigger`, `archive.push_subscriptions.set_updated_at_trigger`, `archive.user_filter_presets.set_updated_at_trigger`, `public._bkp_f3c_locked_fields.trg_bkp_f3c_sem_truncate`, `public._bkp_f3c_locked_fields.trg_bkp_f3c_so_insercao`, `public.ai_workflows.set_ai_workflows_updated_at`, `public.connection_test_history.trg_trim_connection_test_history`, `public.consent_logs.trg_consent_logs_append_only`, `public.custom_kits.trg_custom_kits_guard_owner`, `public.custom_kits.trg_custom_kits_price_sum`, `public.external_connections.trg_owner__external_connections__created_by`, `public.favorite_items.trg_fi_assign_position`, `public.favorite_items.trg_fi_no_archived_list`, `public.favorite_lists.trg_fl_assign_position`, `public.generated_mockups.trg_gm_ensure_job`, `public.inbound_webhook_endpoints.trg_owner__inbound_webhook_endpoints__created_by`, `public.integration_credentials.sync_external_connections_on_credential_change`, `public.issuer_companies.trg_issuer_companies_updated_at`, `public.mcp_api_keys.trg_owner__mcp_api_keys__created_by`, `public.optimization_queue.trg_optimization_queue_updated_at`, `public.outbound_webhooks.trg_owner__outbound_webhooks__created_by`, `public.password_reset_requests.tr_handle_password_reset_request`, `public.product_code_aliases.trg_product_code_aliases_sem_truncate`, `public.product_code_aliases.trg_product_code_aliases_so_inclusao`, `public.product_code_correction_log.trg_product_code_correction_log_sem_truncate`, `public.product_code_correction_log.trg_product_code_correction_log_so_inclusao`, `public.product_code_counters.trg_product_code_counters_antes`, `public.product_code_counters.trg_product_code_counters_depois`, `public.product_code_counters.trg_product_code_counters_sem_truncate`, `public.product_code_registry.trg_product_code_registry_guard`, `public.product_code_registry.trg_product_code_registry_sem_truncate`, `public.product_families.trg_product_families_guard`, `public.product_families.trg_product_families_sem_truncate`, `public.product_variants.trg_product_variants_promo_code_imutavel`, `public.products.trg_products_promo_code_imutavel`, `public.produtos_padronizacao.trg_zz_pad_f23_valida_e_reabre`, `public.profiles.trg_auto_assign_promo_brindes` … (+10)
- **triggers** removido (6): `public.attribute_equivalences.trg_aeq_updated_at`, `public.conversation_delivery_status.update_delivery_status_updated_at`, `public.magic_up_public_shares.set_magic_up_public_shares_updated_at`, `public.notification_templates.set_updated_at_trigger`, `public.push_subscriptions.set_updated_at_trigger`, `public.user_filter_presets.set_updated_at_trigger`
- **triggers** alterado (8): `public.crm_callback_events.trg_crm_callback_events_updated_at`, `public.products.trg_auto_classify_product`, `public.products.trg_extract_materials_from_name`, `public.products.trg_product_automation`, `public.products.trg_products_auto_materials`, `public.products.trg_products_seo_autofill`, `public.products.trg_sync_product_physical`, `public.variant_supplier_sources.trg_csp_update`
- **vault secrets (nomes)** adicionado (4): `CI_VITALITY_SECRET`, `supplier_credentials_asia_import_d2734e23`, `supplier_credentials_s_marcas_841cd690`, `supplier_credentials_xbz_brindes_d6718a29`
- **views** adicionado (7): `public.v_products_min_price`, `public.v_r1_produto_familia`, `public.v_r1_produtos_sem_codigo`, `public.v_r1_variante_sufixo`, `public.v_r1_variantes_sem_codigo`, `public.v_site_price_bands`, `public.v_site_product_techniques`
- **views** alterado (17): `public.mv_product_compositions`, `public.mv_supplier_reliability`, `public.v_commemorative_dates_calendar`, `public.v_compras_catalogo`, `public.v_compras_precos_faixa`, `public.v_product_active_badge`, `public.v_products_public`, `public.v_supplier_freshness`, `public.vw_ai_enrichment_status`, `public.vw_packaging_health`, `public.vw_product_notebook_complete`, `public.vw_products_commercial_packing`, `public.vw_products_min_quantity`, `public.vw_rupture_confidence_audit`, `public.vw_rupture_gap_purchase`, `public.vw_rupture_live_divergence`, `public.vw_system_health_quick`

## 2026-12-11 13:09 UTC

- **colunas** adicionado (11): `public.v_integration_credentials_metadata.created_at`, `public.v_integration_credentials_metadata.credential_type`, `public.v_integration_credentials_metadata.description`, `public.v_integration_credentials_metadata.expires_at`, `public.v_integration_credentials_metadata.id`, `public.v_integration_credentials_metadata.is_active`, `public.v_integration_credentials_metadata.length`, `public.v_integration_credentials_metadata.masked_suffix`, `public.v_integration_credentials_metadata.provider`, `public.v_integration_credentials_metadata.secret_name`, `public.v_integration_credentials_metadata.updated_at`
- **functions** alterado (31): `public.classify_xbz_category(p_product_name text)`, `public.classify_xbz_category(p_raw_data jsonb)`, `public.extract_capacity_ml(p_name text)`, `public.fn_apply_transform(p_value text, p_transform_type character varying, p_transform_config jsonb, p_source_unit character varying, p_target_unit character varying, p_supplier_id uuid)`, `public.fn_apply_transform(p_value text, p_transform_type text, p_transform_config jsonb, p_supplier_id uuid)`, `public.fn_classify_category_residual(p_name text)`, `public.fn_derive_parent_ref(p_supplier_id uuid, p_variant_ref text, p_raw jsonb)`, `public.fn_extract_color_from_title(p_titulo text)`, `public.fn_get_conversion_funnel(p_user_id uuid, p_days integer)`, `public.fn_get_navigation_patterns(p_user_id uuid, p_days integer)`, `public.fn_get_ncm_description(p_ncm_code text)`, `public.fn_get_product_accessories(p_product_id uuid)`, `public.fn_match_canonical_color(p_name text, p_hex text)`, `public.fn_match_supplier_color(p_supplier_id uuid, p_code text, p_api_id text, p_name text, p_hex text)`, `public.fn_normalize_product_name(p_nome text)`, `public.fn_padronizacao_decidir_categoria(p_id uuid)`, `public.fn_parse_capacity_ml(p_capacity text)`, `public.fn_promote_category_fallback(p_name text)`, `public.fn_purge_spr_history(p_keep_days integer)`, `public.fn_rebuild_color_swatches(p_product_id uuid)`, `public.fn_remove_orphan_color_links(p_product_id uuid, p_old_color_id uuid)`, `public.fn_safe_int(p text)`, `public.fn_safe_num(p text)`, `public.fn_spr_history_purge(p_keep_months integer)`, `public.fn_standardize_variant(p_raw_id uuid)`, `public.fn_xbz_stock_fast_sync_v3(p_supplier_id uuid)`, `public.get_category_colors(p_category_slug text)`, `public.get_product_composition(p_product_id uuid)`, `public.get_step_up_audit(_user_id uuid, _limit integer)`, `public.get_voice_command_stats(_user_id uuid, _days integer)`, `public.is_admin_or_above(_user_id uuid)`
- **grants** adicionado (5): `public.v_audit_cobertura_tecnicas:authenticated`, `public.v_audit_paradoxos_gravacao:authenticated`, `public.v_gravacao_cobertura:authenticated`, `public.v_integration_credentials_metadata:authenticated`, `public.v_integration_credentials_metadata:service_role`
- **lints** adicionado (1): `view_security_definer:public.v_integration_credentials_metadata`
- **migrations** adicionado (2): `20261207092500_view_metadado_credenciais_integracao`, `20261207172000_grant_select_views_auditoria_gravacao`
- **views** adicionado (1): `public.v_integration_credentials_metadata`

## 2026-12-10 23:59 UTC

- **colunas** adicionado (282): `public._bkp_asia_pp_20261208.description`, `public._bkp_asia_pp_20261208.description_packaging_info`, `public._bkp_asia_pp_20261208.is_active`, `public._bkp_asia_pp_20261208.locked_fields`, `public._bkp_asia_pp_20261208.product_id`, `public._bkp_asia_pp_20261208.saved_at`, `public._bkp_categoria_20261206.category_id`, `public._bkp_categoria_20261206.category_name`, `public._bkp_categoria_20261206.locked_fields`, `public._bkp_categoria_20261206.main_category_id`, `public._bkp_categoria_20261206.pca`, `public._bkp_categoria_20261206.product_id`, `public._bkp_categoria_20261206.saved_at`, `public._bkp_categoria_20261208.category_id`, `public._bkp_categoria_20261208.category_name`, `public._bkp_categoria_20261208.locked_fields`, `public._bkp_categoria_20261208.main_category_id`, `public._bkp_categoria_20261208.pca`, `public._bkp_categoria_20261208.product_id`, `public._bkp_categoria_20261208.saved_at`, `public._bkp_depara_somarcas_20261208.category_id`, `public._bkp_depara_somarcas_20261208.mapping_id`, `public._bkp_depara_somarcas_20261208.supplier_category_id`, `public._bkp_depara_somarcas_20261208.supplier_code`, `public._bkp_depara_spot_subtipo_20261208.category_id`, `public._bkp_depara_spot_subtipo_20261208.ignorar_na_categorizacao`, `public._bkp_depara_spot_subtipo_20261208.mapping_id`, `public._bkp_depara_spot_subtipo_20261208.supplier_category_id`, `public._bkp_depara_spot_subtipo_20261208.supplier_code`, `public._bkp_depara_spot_subtipo_20261208.supplier_id`, `public._bkp_depara_xbz_asia_spot_20261208.category_id`, `public._bkp_depara_xbz_asia_spot_20261208.ignorar_na_categorizacao`, `public._bkp_depara_xbz_asia_spot_20261208.mapping_id`, `public._bkp_depara_xbz_asia_spot_20261208.supplier_category_id`, `public._bkp_depara_xbz_asia_spot_20261208.supplier_code`, `public._bkp_depara_xbz_asia_spot_20261208.supplier_id`, `public._bkp_desativacao_sem_pessoa_20261209.alertas_qa_criados`, `public._bkp_desativacao_sem_pessoa_20261209.fornecedor_vende`, `public._bkp_desativacao_sem_pessoa_20261209.notes_antes`, `public._bkp_desativacao_sem_pessoa_20261209.pedido_updated_at_antes` … (+242)
- **constraints** adicionado (44): `public._bkp_f4a_pca_criadas_20261209190000._bkp_f4a_pca_criadas_20261209190000_pkey`, `public._bkp_f4b_pm_criadas_20261209200000._bkp_f4b_pm_criadas_20261209200000_pkey`, `public._bkp_f4b_prod_mat_20261209200000._bkp_f4b_prod_mat_20261209200000_pkey`, `public._bkp_f4b_svm_mudancas_20261209200000._bkp_f4b_svm_mudancas_20261209200000_acao_check`, `public._bkp_f4b_svm_mudancas_20261209200000._bkp_f4b_svm_mudancas_20261209200000_pkey`, `public._bkp_locked_fields_20261209._bkp_locked_fields_20261209_pkey`, `public._bkp_products_padronizacao_id_20261209150000._bkp_products_padronizacao_id_20261209150000_pkey`, `public.category_area_techniques.category_area_techniques_min_quantidade_check`, `public.category_area_techniques.category_area_techniques_requisito_check`, `public.kit_component_print_library.kit_component_print_library_forma_check`, `public.kit_component_print_library.kit_component_print_library_pkey`, `public.kit_component_print_library.kit_component_print_library_tabela_preco_id_fkey`, `public.kit_component_print_library.uq_kit_print_library`, `public.product_category_assignments_arquivo.product_category_assignments_arquivo_pkey`, `public.product_data_archive.product_data_archive_pkey`, `public.product_edit_audit.product_edit_audit_classe_check`, `public.product_edit_audit.product_edit_audit_pkey`, `public.product_print_attributes.product_print_attributes_parede_check`, `public.product_print_attributes.product_print_attributes_pkey`, `public.product_print_attributes.product_print_attributes_product_id_fkey`, `public.product_publication_holds.product_publication_holds_pkey`, `public.produtos_categoria_pendencias.produtos_categoria_pendencias_categoria_atual_id_fkey`, `public.produtos_categoria_pendencias.produtos_categoria_pendencias_categoria_sugerida_id_fkey`, `public.produtos_categoria_pendencias.produtos_categoria_pendencias_motivo_check`, `public.produtos_categoria_pendencias.produtos_categoria_pendencias_pkey`, `public.produtos_categoria_pendencias.produtos_categoria_pendencias_product_id_fkey`, `public.produtos_padronizacao.chk_pad_categoria_com_origem`, `public.produtos_padronizacao.chk_pad_categoria_origem`, `public.produtos_padronizacao.chk_pad_material_com_origem`, `public.produtos_padronizacao.chk_pad_material_origem`, `public.produtos_padronizacao.chk_pad_tecnica_com_origem`, `public.produtos_padronizacao.chk_pad_tecnica_origem`, `public.produtos_padronizacao.produtos_padronizacao_categoria_id_fkey`, `public.produtos_padronizacao.produtos_padronizacao_tecnica_codigo_fkey`, `public.produtos_padronizacao_variantes.chk_padvar_color_origem`, `public.supplier_freshness_alert_log.supplier_freshness_alert_log_pkey`, `public.supplier_freshness_alert_log.supplier_freshness_alert_log_supplier_id_fkey`, `public.supplier_freshness_config.supplier_freshness_config_canal_check`, `public.supplier_freshness_config.supplier_freshness_config_check`, `public.supplier_freshness_config.supplier_freshness_config_limite_atrasado_horas_check` … (+4)
- **constraints** removido (1): `public.category_area_techniques.uq_category_area_techniques`
- **constraints** alterado (2): `public.asia_image_import_queue.asia_image_import_queue_status_check`, `public.xbz_gallery_staging.chk_status`
- **cron jobs** adicionado (4): `327:xbz-image-cycle`, `328:image-freshness-watchdog`, `329:supplier-freshness-alert-daily`, `330:spot-estoque-parado-alerta`
- **cron jobs** alterado (1): `208:fantasmas-deactivate-guard`
- **functions** adicionado (35): `public.fn_admin_list_publication_holds(p_only_open boolean, p_limit integer)`, `public.fn_alerta_estoque_spot_parado(p_horas numeric)`, `public.fn_apply_kit_print_library(p_kit_component_id uuid)`, `public.fn_archive_deleted_product_row()`, `public.fn_block_products_delete()`, `public.fn_category_template_for_product(p_product_id uuid, p_model_category uuid)`, `public.fn_definir_categoria_produto(p_product_id uuid, p_category_id uuid)`, `public.fn_depara_categoria(p_supplier_id uuid, p_raw jsonb, p_pad jsonb)`, `public.fn_depara_cobertura(p_dias integer)`, `public.fn_depara_codigos(p_supplier_id uuid, p_raw jsonb, p_pad jsonb)`, `public.fn_depara_codigos_sem_mapeamento(p_dias integer, p_fornecedor uuid)`, `public.fn_image_freshness_watchdog(p_days integer)`, `public.fn_image_pipeline_freshness(p_days integer)`, `public.fn_kit_component_library_techniques(p_kit_component_id uuid)`, `public.fn_pad_categoria_escolha_humana()`, `public.fn_pad_material_escolha_humana()`, `public.fn_pad_tecnica_escolha_humana()`, `public.fn_padronizacao_decidir_categoria(p_id uuid)`, `public.fn_padronizacao_decidir_material(p_id uuid)`, `public.fn_padronizacao_decidir_tecnica(p_id uuid)`, `public.fn_pdr_exige_aprovador_humano()`, `public.fn_product_body_material(p_product_id uuid)`, `public.fn_product_data_archive_imutavel()`, `public.fn_product_edit_audit_somente_insercao()`, `public.fn_product_print_attributes_sync(p_product_id uuid)`, `public.fn_product_publication_hold_on_insert()`, `public.fn_product_publication_missing(p_product_id uuid, p_primary_image_url text, p_images jsonb, p_sale_price numeric, p_cost_price numeric)`, `public.fn_product_publication_release()`, `public.fn_products_vincular_padronizacao()`, `public.fn_produtos_categoria_a_revisar(p_fornecedor uuid, p_busca text, p_limite integer, p_offset integer)`, `public.fn_standardize_asia_variacoes(p_raw_id uuid)`, `public.fn_supplier_freshness_check()`, `public.fn_vss_last_synced_at_honesto()`, `public.fn_write_source_efetiva()`, `public.trg_product_print_attributes_sync()`
- **functions** alterado (212): `public.classify_xbz_category(p_product_name text)`, `public.classify_xbz_category(p_raw_data jsonb)`, `public.confirm_notifications_dispatched(p_ids uuid[])`, `public.deactivate_products(ids uuid[])`, `public.extract_capacity_ml(p_name text)`, `public.extract_xbz_material_primary(p_nome text, p_descricao text)`, `public.extract_youtube_id(p_url text)`, `public.fn_aggregate_stock_daily(p_date date)`, `public.fn_apply_auto_tag_rules(p_product_id uuid)`, `public.fn_apply_print_profiles(p_limit integer, p_dry_run boolean)`, `public.fn_apply_supplier_flag_tags(p_product_id uuid)`, `public.fn_apply_transform(p_value text, p_transform_type character varying, p_transform_config jsonb, p_source_unit character varying, p_target_unit character varying, p_supplier_id uuid)`, `public.fn_apply_transform(p_value text, p_transform_type text, p_transform_config jsonb, p_supplier_id uuid)`, `public.fn_approve_product_deactivation(p_request_id uuid, p_notes text)`, `public.fn_asia_complete_image_upload(p_queue_id uuid, p_cf_image_id text, p_cf_filename text, p_cf_url_cdn text, p_cf_width integer, p_cf_height integer)`, `public.fn_asia_complete_image_upload_batch(p_uploads jsonb)`, `public.fn_asia_dispatch_queue_batch(p_limit integer)`, `public.fn_asia_enqueue_primary_url_images()`, `public.fn_asia_enqueue_videos()`, `public.fn_asia_enrich_parent(p_supplier_id uuid, p_parent_reference text)`, `public.fn_asia_find_not_found(p_skus jsonb)`, `public.fn_asia_fix_multi_main_images()`, `public.fn_asia_harvest_queue_batch()`, `public.fn_asia_import_youtube_videos()`, `public.fn_asia_link_video(p_queue_id uuid, p_youtube_id text, p_cf_stream_uid text, p_url_hls text, p_url_thumbnail text, p_url_embed text, p_duration_seconds integer)`, `public.fn_asia_monitor_variants()`, `public.fn_asia_populate_image_queue()`, `public.fn_asia_recover_stale_queue()`, `public.fn_asia_run_image_cycle(p_limit integer, p_wait_seconds integer)`, `public.fn_asia_site_promote_to_gold(p_limit integer, p_only_new boolean)`, `public.fn_audit_category_health()`, `public.fn_auto_discover_compatible_packagings(p_product_id uuid, p_min_fit_rating character varying)`, `public.fn_auto_link_commemorative_dates(p_product_id uuid)`, `public.fn_auto_similarity_groups_v2()`, `public.fn_auto_similarity_groups_v3()`, `public.fn_backfill_all_product_tags(p_limit integer, p_only_empty boolean, p_after_id uuid)`, `public.fn_backfill_asia_properties()`, `public.fn_block_unauthorized_product_deactivation()`, `public.fn_brand_from_supplier(p_supplier_id uuid)`, `public.fn_bulk_request_deactivation(p_product_ids uuid[], p_reason text, p_reason_code text, p_notes text)` … (+172)
- **grants** adicionado (45): `public._bkp_asia_pp_20261208:service_role`, `public._bkp_categoria_20261206:service_role`, `public._bkp_categoria_20261208:service_role`, `public._bkp_depara_somarcas_20261208:service_role`, `public._bkp_depara_spot_subtipo_20261208:service_role`, `public._bkp_depara_xbz_asia_spot_20261208:service_role`, `public._bkp_desativacao_sem_pessoa_20261209:service_role`, `public._bkp_f4a_pad_cat_20261209190000:service_role`, `public._bkp_f4a_pca_20261209190000:service_role`, `public._bkp_f4a_pca_criadas_20261209190000:service_role`, `public._bkp_f4a_products_cat_20261209190000:service_role`, `public._bkp_f4b_pad_tec_20261209200000:service_role`, `public._bkp_f4b_pm_criadas_20261209200000:service_role`, `public._bkp_f4b_prod_mat_20261209200000:service_role`, `public._bkp_f4b_svm_20261209200000:service_role`, `public._bkp_f4b_svm_mudancas_20261209200000:service_role`, `public._bkp_gravacao_squeeze_20261206:service_role`, `public._bkp_kit_print_areas_20261206:service_role`, `public._bkp_locked_fields_20261209:service_role`, `public._bkp_material_auto2802_20261206:service_role`, `public._bkp_material_boro_20261206:service_role`, `public._bkp_material_incertos_20261206:service_role`, `public._bkp_products_padronizacao_id_20261209150000:service_role`, `public._bkp_sublimacao_20261206:service_role`, `public.kit_component_print_library:authenticated`, `public.kit_component_print_library:service_role`, `public.product_category_assignments_arquivo:authenticated`, `public.product_category_assignments_arquivo:service_role`, `public.product_data_archive:authenticated`, `public.product_data_archive:service_role`, `public.product_edit_audit:authenticated`, `public.product_edit_audit:service_role`, `public.product_print_attributes:authenticated`, `public.product_print_attributes:service_role`, `public.product_publication_holds:authenticated`, `public.product_publication_holds:service_role`, `public.produtos_categoria_pendencias:authenticated`, `public.produtos_categoria_pendencias:service_role`, `public.supplier_freshness_alert_log:authenticated`, `public.supplier_freshness_alert_log:service_role` … (+5)
- **grants** alterado (1): `public.products:authenticated`
- **indexes** adicionado (26): `public._bkp_f4a_pca_criadas_20261209190000_pkey`, `public._bkp_f4b_pm_criadas_20261209200000_pkey`, `public._bkp_f4b_prod_mat_20261209200000_pkey`, `public._bkp_f4b_svm_mudancas_20261209200000_pkey`, `public._bkp_locked_fields_20261209_pkey`, `public._bkp_products_padronizacao_id_20261209150000_pkey`, `public.idx_pcp_motivo`, `public.idx_product_edit_audit_created_at`, `public.idx_product_edit_audit_prod_campo`, `public.idx_supplier_freshness_alert_aberto`, `public.kit_component_print_library_pkey`, `public.product_category_assignments_arquivo_pkey`, `public.product_data_archive_pkey`, `public.product_data_archive_product_idx`, `public.product_data_archive_tabela_idx`, `public.product_edit_audit_pkey`, `public.product_print_attributes_pkey`, `public.product_publication_holds_open_idx`, `public.product_publication_holds_pkey`, `public.produtos_categoria_pendencias_pkey`, `public.supplier_freshness_alert_log_pkey`, `public.supplier_freshness_config_pkey`, `public.supplier_products_raw_history_archive_pkey`, `public.uq_kit_print_library`, `public.uq_pcp_produto_motivo_aberta`, `public.uq_supplier_freshness_alert_open`
- **indexes** alterado (1): `public.uq_category_area_techniques`
- **lints** adicionado (48): `fk_without_index:public.kit_component_print_library.kit_component_print_library_tabela_preco_id_fkey`, `fk_without_index:public.produtos_categoria_pendencias.produtos_categoria_pendencias_categoria_atual_id_fkey`, `fk_without_index:public.produtos_categoria_pendencias.produtos_categoria_pendencias_categoria_sugerida_id_fkey`, `fk_without_index:public.produtos_padronizacao.produtos_padronizacao_categoria_id_fkey`, `fk_without_index:public.produtos_padronizacao.produtos_padronizacao_tecnica_codigo_fkey`, `no_primary_key:public._bkp_asia_pp_20261208`, `no_primary_key:public._bkp_categoria_20261206`, `no_primary_key:public._bkp_categoria_20261208`, `no_primary_key:public._bkp_depara_somarcas_20261208`, `no_primary_key:public._bkp_depara_spot_subtipo_20261208`, `no_primary_key:public._bkp_depara_xbz_asia_spot_20261208`, `no_primary_key:public._bkp_desativacao_sem_pessoa_20261209`, `no_primary_key:public._bkp_f4a_pad_cat_20261209190000`, `no_primary_key:public._bkp_f4a_pca_20261209190000`, `no_primary_key:public._bkp_f4a_products_cat_20261209190000`, `no_primary_key:public._bkp_f4b_pad_tec_20261209200000`, `no_primary_key:public._bkp_f4b_svm_20261209200000`, `no_primary_key:public._bkp_gravacao_squeeze_20261206`, `no_primary_key:public._bkp_kit_print_areas_20261206`, `no_primary_key:public._bkp_material_auto2802_20261206`, `no_primary_key:public._bkp_material_boro_20261206`, `no_primary_key:public._bkp_material_incertos_20261206`, `no_primary_key:public._bkp_sublimacao_20261206`, `policy_auth_fn_not_wrapped:public.product_publication_holds.product_publication_holds_admin_read`, `rls_no_policies:public._bkp_asia_pp_20261208`, `rls_no_policies:public._bkp_categoria_20261206`, `rls_no_policies:public._bkp_categoria_20261208`, `rls_no_policies:public._bkp_depara_somarcas_20261208`, `rls_no_policies:public._bkp_depara_spot_subtipo_20261208`, `rls_no_policies:public._bkp_depara_xbz_asia_spot_20261208`, `rls_no_policies:public._bkp_desativacao_sem_pessoa_20261209`, `rls_no_policies:public._bkp_f4a_pad_cat_20261209190000`, `rls_no_policies:public._bkp_f4a_pca_20261209190000`, `rls_no_policies:public._bkp_f4a_pca_criadas_20261209190000`, `rls_no_policies:public._bkp_f4a_products_cat_20261209190000`, `rls_no_policies:public._bkp_f4b_pad_tec_20261209200000`, `rls_no_policies:public._bkp_f4b_pm_criadas_20261209200000`, `rls_no_policies:public._bkp_f4b_prod_mat_20261209200000`, `rls_no_policies:public._bkp_f4b_svm_20261209200000`, `rls_no_policies:public._bkp_f4b_svm_mudancas_20261209200000` … (+8)
- **migrations** adicionado (41): `20261206170000_tabelas_a_confirmar_squeeze`, `20261206175000_material_borossilicato_pelo_texto`, `20261206175900_material_desfaz_auto_2802_contradiz_nome`, `20261206175950_material_auto_2802_incertos_pesquisados`, `20261206185000_biblioteca_pecas_kit`, `20261206210000_sublimacao_so_branco_com_texto_fornecedor`, `20261206220000_abridores_para_subcategoria`, `20261206233000_modelo_squeeze_garrafas`, `20261206233500_marcas_gravacao_reaplica_tecnicas`, `20261207190000_valida_preco_personalizacao_transacional`, `20261207200000_notification_queue_lease_state`, `20261208160000_categorias_etapa4_aplicar`, `20261208170000_policies_select_catalogo_por_organizacao`, `20261208180000_asia_pede_desativacao_copias_pp`, `20261208210000_depara_categoria_mais_especifica`, `20261208220000_fn_produtos_categoria_a_revisar`, `20261208230000_depara_xbz_asia_spot`, `20261208233000_depara_cobertura`, `20261208235000_spot_subtipo_no_depara`, `20261209010000_historico_bronze_arquiva_em_vez_de_apagar`, `20261209020000_products_bloqueia_delete`, `20261209030000_desativacao_so_com_aprovacao_humana`, `20261209040000_fix_spr_before_write_visto_e_campos_fora_do_hash`, `20261209050000_promocao_respeita_pca_curada`, `20261209070000_portao_publicacao_produto_novo`, `20261209080000_fix_bronze_cache_excluidos_rollback_e_visto_ingest`, `20261209090000_frescor_fornecedor_dado_novo_vs_rotina`, `20261209100000_imagens_fila_quarentena_cron_xbz_alerta`, `20261209110000_captura_funcoes_esteira_do_banco`, `20261209120000_arquivo_dados_produto`, `20261209130000_f2x_asia_promote_desativacao_so_pedido_ingest_sem_anon`, `20261209140000_silver_guarda_categoria_decidida`, `20261209150000_esteira_vinculo_prata_e_variacoes_asia`, `20261209160000_write_source_travas_e_pendencia_estoque`, `20261209170000_product_edit_audit_trilha_de_edicao_humana`, `20261209180000_silver_guarda_tecnica_cor_material`, `20261209190000_f4a_categoria_dados_pendencias_e_funcoes_que_apagavam`, `20261209200000_f4b_traducao_tecnica_por_fornecedor_e_material_depara_no_ouro`, `20261209230300_f4c_pedidos_desativacao_fantasmas_refp_asia`, `20261210150000_spot_harvest_retorno_import_em_jsonb` … (+1)
- **policies (RLS)** adicionado (18): `public.kit_component_print_library.kcpl_admin_insert`, `public.kit_component_print_library.kcpl_admin_update`, `public.kit_component_print_library.kcpl_all_service`, `public.kit_component_print_library.kcpl_select_auth`, `public.product_category_assignments_arquivo.pca_arquivo_select_admin`, `public.product_data_archive.product_data_archive_select_admin`, `public.product_edit_audit.product_edit_audit_select_admin`, `public.product_print_attributes.ppa_admin_insert`, `public.product_print_attributes.ppa_admin_update`, `public.product_print_attributes.ppa_all_service`, `public.product_print_attributes.ppa_select_auth`, `public.product_publication_holds.product_publication_holds_admin_read`, `public.produtos_categoria_pendencias.pcp_select_admin`, `public.supplier_freshness_alert_log.supplier_freshness_alert_admin_read`, `public.supplier_freshness_alert_log.supplier_freshness_alert_service`, `public.supplier_freshness_config.supplier_freshness_config_admin_read`, `public.supplier_freshness_config.supplier_freshness_config_service`, `public.supplier_products_raw_history_archive.hist_archive_select_admin`
- **policies (RLS)** removido (1): `public.products.products_delete`
- **roles** adicionado (1): `cli_login_supabase_read_only_user`
- **tabelas** adicionado (34): `public._bkp_asia_pp_20261208`, `public._bkp_categoria_20261206`, `public._bkp_categoria_20261208`, `public._bkp_depara_somarcas_20261208`, `public._bkp_depara_spot_subtipo_20261208`, `public._bkp_depara_xbz_asia_spot_20261208`, `public._bkp_desativacao_sem_pessoa_20261209`, `public._bkp_f4a_pad_cat_20261209190000`, `public._bkp_f4a_pca_20261209190000`, `public._bkp_f4a_pca_criadas_20261209190000`, `public._bkp_f4a_products_cat_20261209190000`, `public._bkp_f4b_pad_tec_20261209200000`, `public._bkp_f4b_pm_criadas_20261209200000`, `public._bkp_f4b_prod_mat_20261209200000`, `public._bkp_f4b_svm_20261209200000`, `public._bkp_f4b_svm_mudancas_20261209200000`, `public._bkp_gravacao_squeeze_20261206`, `public._bkp_kit_print_areas_20261206`, `public._bkp_locked_fields_20261209`, `public._bkp_material_auto2802_20261206`, `public._bkp_material_boro_20261206`, `public._bkp_material_incertos_20261206`, `public._bkp_products_padronizacao_id_20261209150000`, `public._bkp_sublimacao_20261206`, `public.kit_component_print_library`, `public.product_category_assignments_arquivo`, `public.product_data_archive`, `public.product_edit_audit`, `public.product_print_attributes`, `public.product_publication_holds`, `public.produtos_categoria_pendencias`, `public.supplier_freshness_alert_log`, `public.supplier_freshness_config`, `public.supplier_products_raw_history_archive`
- **tabelas** alterado (1): `public.supplier_subtype_category_map`
- **triggers** adicionado (40): `public.component_media.trg_arquivo_component_media`, `public.kit_component_print_areas.trg_arquivo_kit_component_print_areas`, `public.kit_component_print_library.trg_kit_print_library_updated_at`, `public.print_area_techniques.trg_arquivo_print_area_techniques`, `public.product_ai_history.trg_arquivo_product_ai_history`, `public.product_category_assignments.trg_arquivo_product_category_assignments`, `public.product_commemorative_dates.trg_arquivo_product_commemorative_dates`, `public.product_customization_prices.trg_arquivo_product_customization_prices`, `public.product_data_archive.trg_product_data_archive_imutavel`, `public.product_data_archive.trg_product_data_archive_imutavel_truncate`, `public.product_deactivation_requests.trg_pdr_exige_aprovador_humano`, `public.product_edit_audit.trg_pea_sem_truncate`, `public.product_edit_audit.trg_pea_so_insercao`, `public.product_endomarketing.trg_arquivo_product_endomarketing`, `public.product_kit_components.trg_arquivo_product_kit_components`, `public.product_materials.trg_arquivo_product_materials`, `public.product_notebook_features.trg_arquivo_product_notebook_features`, `public.product_novelties.trg_arquivo_product_novelties`, `public.product_print_attributes.trg_ppa_sync_tecnicas`, `public.product_print_attributes.trg_product_print_attributes_updated_at`, `public.product_print_positions.trg_arquivo_product_print_positions`, `public.product_properties.trg_arquivo_product_properties`, `public.product_relationships.trg_arquivo_product_relationships`, `public.product_similarity_group_members.trg_arquivo_product_similarity_group_members`, `public.product_tags.trg_arquivo_product_tags`, `public.product_target_audiences.trg_arquivo_product_target_audiences`, `public.product_variants.trg_arquivo_product_variants`, `public.products.trg_a0_product_publication_hold`, `public.products.trg_products_block_delete`, `public.products.trg_products_block_truncate`, `public.products.trg_zz_product_publication_release`, `public.produtos_padronizacao.trg_pad_categoria_escolha_humana`, `public.produtos_padronizacao.trg_pad_material_escolha_humana`, `public.produtos_padronizacao.trg_pad_tecnica_escolha_humana`, `public.produtos_padronizacao.trg_pad_vincula_produto`, `public.stock_daily_summary.trg_arquivo_stock_daily_summary`, `public.stock_snapshots.trg_arquivo_stock_snapshots`, `public.variant_supplier_sources.trg_a_vss_last_synced_at_honesto`, `public.variant_supplier_sources.trg_arquivo_variant_supplier_sources`, `public.video_variant_links.trg_arquivo_video_variant_links`
- **views** adicionado (1): `public.v_supplier_freshness`
- **views** alterado (1): `public.v_system_alerts`

## 2026-12-10 06:12 UTC

- **colunas** adicionado (6): `public._bkp_kit_material_20261205b.camada`, `public._bkp_kit_material_20261205b.kit_component_id`, `public._bkp_kit_material_20261205b.material_type_id`, `public._bkp_kit_material_20261205b.row_id`, `public._bkp_kit_material_20261205b.saved_at`, `public._bkp_kit_material_20261205b.secondary_material_type_id`
- **grants** adicionado (1): `public._bkp_kit_material_20261205b:service_role`
- **lints** adicionado (2): `no_primary_key:public._bkp_kit_material_20261205b`, `rls_no_policies:public._bkp_kit_material_20261205b`
- **migrations** adicionado (1): `20261205140100_kit_material_reconcile_dicionario_novo`
- **tabelas** adicionado (1): `public._bkp_kit_material_20261205b`

## 2026-12-09 15:55 UTC

- **colunas** adicionado (25): `public.category_area_techniques.ativo`, `public.category_area_techniques.category_print_area_id`, `public.category_area_techniques.created_at`, `public.category_area_techniques.deleted_at`, `public.category_area_techniques.id`, `public.category_area_techniques.max_height`, `public.category_area_techniques.max_width`, `public.category_area_techniques.notes`, `public.category_area_techniques.tabela_preco_id`, `public.category_area_techniques.technique_order`, `public.category_area_techniques.updated_at`, `public.category_print_areas.ativo`, `public.category_print_areas.category_id`, `public.category_print_areas.created_at`, `public.category_print_areas.deleted_at`, `public.category_print_areas.id`, `public.category_print_areas.is_curved`, `public.category_print_areas.location_code`, `public.category_print_areas.location_name`, `public.category_print_areas.location_order`, `public.category_print_areas.max_height`, `public.category_print_areas.max_width`, `public.category_print_areas.notes`, `public.category_print_areas.shape`, `public.category_print_areas.updated_at`
- **constraints** adicionado (11): `public.category_area_techniques.category_area_techniques_category_print_area_id_fkey`, `public.category_area_techniques.category_area_techniques_max_height_check`, `public.category_area_techniques.category_area_techniques_max_width_check`, `public.category_area_techniques.category_area_techniques_pkey`, `public.category_area_techniques.category_area_techniques_tabela_preco_id_fkey`, `public.category_area_techniques.uq_category_area_techniques`, `public.category_print_areas.category_print_areas_category_id_fkey`, `public.category_print_areas.category_print_areas_max_height_check`, `public.category_print_areas.category_print_areas_max_width_check`, `public.category_print_areas.category_print_areas_pkey`, `public.category_print_areas.uq_category_print_areas`
- **functions** adicionado (1): `public.fn_category_print_template_category(p_category_id uuid)`
- **functions** alterado (6): `public.fn_apply_print_profiles(p_limit integer, p_dry_run boolean)`, `public.fn_get_customization_price(p_area_id uuid, p_quantidade integer, p_num_cores integer, p_largura_cm numeric, p_altura_cm numeric, p_num_pontos integer)`, `public.fn_get_product_customization_options(p_product_id uuid)`, `public.fn_kit_material_reconcile(p_apply boolean, p_excluir_textos text[])`, `public.is_admin_or_above(_user_id uuid)`, `public.update_updated_at_column()`
- **grants** adicionado (4): `public.category_area_techniques:authenticated`, `public.category_area_techniques:service_role`, `public.category_print_areas:authenticated`, `public.category_print_areas:service_role`
- **indexes** adicionado (5): `public.category_area_techniques_pkey`, `public.category_print_areas_pkey`, `public.idx_fk_category_area_techniques_tabela_preco_id`, `public.uq_category_area_techniques`, `public.uq_category_print_areas`
- **migrations** adicionado (3): `20261205140000_dicionario_material_pecas_kit`, `20261205180000_tecnica_a_confirmar_producao`, `20261205190000_modelo_gravacao_por_categoria_canetas_metal`
- **policies (RLS)** adicionado (8): `public.category_area_techniques.cat_admin_insert`, `public.category_area_techniques.cat_admin_update`, `public.category_area_techniques.cat_all_service`, `public.category_area_techniques.cat_select_auth`, `public.category_print_areas.cpa_admin_insert`, `public.category_print_areas.cpa_admin_update`, `public.category_print_areas.cpa_all_service`, `public.category_print_areas.cpa_select_auth`
- **tabelas** adicionado (2): `public.category_area_techniques`, `public.category_print_areas`
- **triggers** adicionado (2): `public.category_area_techniques.trg_category_area_techniques_updated_at`, `public.category_print_areas.trg_category_print_areas_updated_at`

## 2026-12-09 01:58 UTC

- **functions** adicionado (1): `public.fn_products_by_technique(p_tecnicas text[])`
- **migrations** adicionado (1): `20261208120000_fn_products_by_technique`

## 2026-12-07 19:11 UTC

- **colunas** adicionado (2): `public.workspace_notifications.dispatch_claim_expires_at`, `public.workspace_notifications.dispatched_at`
- **functions** adicionado (1): `public.fn_quote_assert_personalization_price(_items jsonb)`
- **functions** alterado (5): `public.confirm_notifications_dispatched(p_ids uuid[])`, `public.create_quote_transactional(_quote jsonb, _items jsonb)`, `public.fn_get_customization_price(p_area_id uuid, p_quantidade integer, p_num_cores integer, p_largura_cm numeric, p_altura_cm numeric, p_num_pontos integer)`, `public.process_notifications_queue(p_limit integer)`, `public.update_quote_transactional(_quote_id uuid, _quote_patch jsonb, _items jsonb, _expected_version integer)`
- **indexes** adicionado (2): `public.idx_workspace_notifications_undispatched`, `public.idx_workspace_notifications_unread`
- **migrations** adicionado (1): `20261130011644_fix_select_self_reference_catalog_policies`
- **policies (RLS)** alterado (5): `public.attribute_definitions.attribute_definitions_select_policy`, `public.attribute_groups.attribute_groups_select_policy`, `public.material_variations.mv_select`, `public.supplier_attribute_definitions.supplier_attribute_definitions_select_policy`, `public.supplier_materials.sm_select`

## 2026-12-06 21:46 UTC

- **migrations** adicionado (1): `20261205160000_tecnica_jato_areia_e_uvdig_papel`

## 2026-12-06 11:46 UTC

- **colunas** adicionado (25): `public._bkp_categoria_20261205.category_id`, `public._bkp_categoria_20261205.category_name`, `public._bkp_categoria_20261205.locked_fields`, `public._bkp_categoria_20261205.lote`, `public._bkp_categoria_20261205.main_category_id`, `public._bkp_categoria_20261205.pca`, `public._bkp_categoria_20261205.product_id`, `public._bkp_categoria_20261205.saved_at`, `public._bkp_kit_material_20261205.camada`, `public._bkp_kit_material_20261205.kit_component_id`, `public._bkp_kit_material_20261205.material_type_id`, `public._bkp_kit_material_20261205.row_id`, `public._bkp_kit_material_20261205.saved_at`, `public._bkp_kit_material_20261205.secondary_material_type_id`, `public.spot_stock_collect_log.bytes_received`, `public.spot_stock_collect_log.error_message`, `public.spot_stock_collect_log.finished_at`, `public.spot_stock_collect_log.http_status`, `public.spot_stock_collect_log.id`, `public.spot_stock_collect_log.import_result`, `public.spot_stock_collect_log.items_count`, `public.spot_stock_collect_log.net_request_id`, `public.spot_stock_collect_log.phase`, `public.spot_stock_collect_log.started_at`, `public.spot_stock_collect_log.status`
- **constraints** adicionado (1): `public.spot_stock_collect_log.spot_stock_collect_log_pkey`
- **cron jobs** adicionado (2): `323:spot-stock-collect-dispatch`, `324:spot-stock-collect-harvest`
- **functions** adicionado (4): `public.fn_kit_material_reconcile(p_apply boolean, p_excluir_textos text[])`, `public.fn_kit_material_resolve(p_text text, p_supplier_id uuid)`, `public.fn_spot_stock_collect_dispatch()`, `public.fn_spot_stock_collect_harvest()`
- **functions** alterado (16): `public.fn_approve_product_deactivation(p_request_id uuid, p_notes text)`, `public.fn_cron_safe_run(p_key bigint, p_sql text, p_timeout_ms integer, p_job_label text)`, `public.fn_find_material_type_id(material_name text)`, `public.fn_get_discontinued_products(p_supplier_code text, p_search text, p_status text, p_limit integer, p_offset integer)`, `public.fn_get_discontinued_stats()`, `public.fn_get_repressed_demand(p_user_id uuid, p_days integer, p_limit integer)`, `public.fn_get_spot_access_key()`, `public.fn_import_stock_from_spot(p_stocks jsonb)`, `public.fn_list_deactivation_requests(p_status text, p_limit integer)`, `public.fn_pkc_auto_inherit_material()`, `public.fn_products_quality_dashboard()`, `public.fn_reject_product_deactivation(p_request_id uuid, p_rejection_reason text)`, `public.fn_request_product_deactivation(p_product_id uuid, p_reason text, p_reason_code text, p_notes text)`, `public.fn_split_materials(p_materials_string text)`, `public.fn_spot_stock_fast_sync()`, `public.get_inventory_health()`
- **grants** adicionado (4): `public._bkp_categoria_20261205:service_role`, `public._bkp_kit_material_20261205:service_role`, `public.spot_stock_collect_log:authenticated`, `public.spot_stock_collect_log:service_role`
- **indexes** adicionado (2): `public.idx_spot_stock_collect_log_started`, `public.spot_stock_collect_log_pkey`
- **lints** adicionado (4): `no_primary_key:public._bkp_categoria_20261205`, `no_primary_key:public._bkp_kit_material_20261205`, `rls_no_policies:public._bkp_categoria_20261205`, `rls_no_policies:public._bkp_kit_material_20261205`
- **migrations** adicionado (4): `20261205103000_kit_material_pelo_dicionario`, `20261205103100_kit_material_reconcile_aplicar`, `20261205130000_spot_stock_auto_collect_pg_net`, `20261205151500_categoria_squeeze_canetas_metal`
- **policies (RLS)** adicionado (1): `public.spot_stock_collect_log.spot_stock_collect_log_auth_read`
- **tabelas** adicionado (3): `public._bkp_categoria_20261205`, `public._bkp_kit_material_20261205`, `public.spot_stock_collect_log`
- **triggers** alterado (1): `public.product_kit_components.trg_pkc_auto_inherit_material`

## 2026-12-05 20:32 UTC

- **functions** alterado (5): `public.fn_cron_safe_run(p_key bigint, p_sql text, p_timeout_ms integer, p_job_label text)`, `public.fn_get_spot_access_key()`, `public.fn_import_stock_from_spot(p_stocks jsonb)`, `public.fn_spot_stock_fast_sync()`, `public.touch_seller_cart_on_item_change()`
- **migrations** adicionado (1): `20261111222500_fix_touch_seller_cart_secdef`

## 2026-12-05 11:55 UTC

- **colunas** removido (136): `public._archive_product_ai_20260626.ai_description`, `public._archive_product_ai_20260626.ai_generated_at`, `public._archive_product_ai_20260626.ai_model`, `public._archive_product_ai_20260626.ai_summary`, `public._archive_product_ai_20260626.ai_title`, `public._archive_product_ai_20260626.ai_version`, `public._archive_product_ai_20260626.key_benefits`, `public._archive_product_ai_20260626.product_id`, `public._archive_product_ai_20260626.target_audience`, `public._archive_product_ai_20260626.use_cases`, `public._archive_product_seo_20260626.canonical_url`, `public._archive_product_seo_20260626.meta_description`, `public._archive_product_seo_20260626.meta_keywords`, `public._archive_product_seo_20260626.meta_title`, `public._archive_product_seo_20260626.og_description`, `public._archive_product_seo_20260626.og_image_url`, `public._archive_product_seo_20260626.og_title`, `public._archive_product_seo_20260626.product_id`, `public._archive_product_seo_20260626.robots_meta`, `public._archive_product_seo_20260626.schema_json`, `public._archive_product_seo_20260626.seo_issues`, `public._archive_product_seo_20260626.seo_last_audit_at`, `public._archive_product_seo_20260626.seo_score`, `public._archive_supplier_price_tiers_20260626.cost_price`, `public._archive_supplier_price_tiers_20260626.created_at`, `public._archive_supplier_price_tiers_20260626.id`, `public._archive_supplier_price_tiers_20260626.min_qty`, `public._archive_supplier_price_tiers_20260626.tier_order`, `public._archive_supplier_price_tiers_20260626.updated_at`, `public._archive_supplier_price_tiers_20260626.valid_from`, `public._archive_supplier_price_tiers_20260626.valid_to`, `public._archive_supplier_price_tiers_20260626.variant_supplier_id`, `public._bkp_kcvs_pre_normalize_20260624.component_id`, `public._bkp_kcvs_pre_normalize_20260624.component_name`, `public._bkp_kcvs_pre_normalize_20260624.component_sku`, `public._bkp_kcvs_pre_normalize_20260624.created_at`, `public._bkp_kcvs_pre_normalize_20260624.id`, `public._bkp_kcvs_pre_normalize_20260624.image_source`, `public._bkp_kcvs_pre_normalize_20260624.is_packaging`, `public._bkp_kcvs_pre_normalize_20260624.is_standalone_sellable` … (+96)
- **constraints** removido (14): `public._archive_product_ai_20260626.archive_product_ai_pkey`, `public._archive_product_seo_20260626.archive_product_seo_pkey`, `public._archive_supplier_price_tiers_20260626.archive_supplier_price_tiers_pkey`, `public._bkp_kcvs_pre_normalize_20260624.bkp_kcvs_pre_normalize_pkey`, `public._bkp_kit_color_from_name_20260624.bkp_kit_color_from_name_pkey`, `public._bkp_kit_dims_20260619.bkp_kit_dims_pkey`, `public._bkp_kit_packing_type_20260624.bkp_kit_packing_type_pkey`, `public._bkp_kit_pkg_material_20260624.bkp_kit_pkg_material_pkey`, `public._bkp_orphan_active_variants_20260619.bkp_orphan_active_variants_pkey`, `public.backup_produto_ramo_atividade_20260625.backup_produto_ramo_atividade_pkey`, `public.cnpj_backfill_audit.cnpj_backfill_audit_pkey`, `public.eco_backfill_log_20260625.eco_backfill_log_20260625_pkey`, `public.eco_date_reconcile_log_20260626.eco_date_reconcile_log_20260626_pkey`, `public.material_reconcile_log_20260626.material_reconcile_log_20260626_pkey`
- **grants** removido (22): `public._archive_product_ai_20260626:service_role`, `public._archive_product_seo_20260626:service_role`, `public._archive_supplier_price_tiers_20260626:service_role`, `public._bkp_kcvs_pre_normalize_20260624:service_role`, `public._bkp_kit_color_from_name_20260624:service_role`, `public._bkp_kit_dims_20260619:anon`, `public._bkp_kit_dims_20260619:authenticated`, `public._bkp_kit_dims_20260619:service_role`, `public._bkp_kit_packing_type_20260624:service_role`, `public._bkp_kit_pkg_material_20260624:service_role`, `public._bkp_orphan_active_variants_20260619:anon`, `public._bkp_orphan_active_variants_20260619:authenticated`, `public._bkp_orphan_active_variants_20260619:service_role`, `public.backup_produto_ramo_atividade_20260625:service_role`, `public.cnpj_backfill_audit:authenticated`, `public.cnpj_backfill_audit:service_role`, `public.eco_backfill_log_20260625:authenticated`, `public.eco_backfill_log_20260625:service_role`, `public.eco_date_reconcile_log_20260626:authenticated`, `public.eco_date_reconcile_log_20260626:service_role`, `public.material_reconcile_log_20260626:authenticated`, `public.material_reconcile_log_20260626:service_role`
- **indexes** removido (14): `public.archive_product_ai_pkey`, `public.archive_product_seo_pkey`, `public.archive_supplier_price_tiers_pkey`, `public.backup_produto_ramo_atividade_pkey`, `public.bkp_kcvs_pre_normalize_pkey`, `public.bkp_kit_color_from_name_pkey`, `public.bkp_kit_dims_pkey`, `public.bkp_kit_packing_type_pkey`, `public.bkp_kit_pkg_material_pkey`, `public.bkp_orphan_active_variants_pkey`, `public.cnpj_backfill_audit_pkey`, `public.eco_backfill_log_20260625_pkey`, `public.eco_date_reconcile_log_20260626_pkey`, `public.material_reconcile_log_20260626_pkey`
- **migrations** adicionado (2): `20261013180500_incidente_2026_10_13_drop_tabelas_backup_vencidas`, `20261205023000_anon_write_grants_telemetria_allowlist`
- **policies (RLS)** removido (14): `public._archive_product_ai_20260626.admin_only`, `public._archive_product_seo_20260626.admin_only`, `public._archive_supplier_price_tiers_20260626.admin_only`, `public._bkp_kcvs_pre_normalize_20260624.admin_only`, `public._bkp_kit_color_from_name_20260624.admin_only`, `public._bkp_kit_dims_20260619.bkp_kit_dims_service_only`, `public._bkp_kit_packing_type_20260624.admin_only`, `public._bkp_kit_pkg_material_20260624.admin_only`, `public._bkp_orphan_active_variants_20260619.bkp_orphan_variants_service_only`, `public.backup_produto_ramo_atividade_20260625.admin_only`, `public.cnpj_backfill_audit.audit_internal_only`, `public.eco_backfill_log_20260625.admin_only`, `public.eco_date_reconcile_log_20260626.admin_only`, `public.material_reconcile_log_20260626.admin_only`
- **tabelas** removido (14): `public._archive_product_ai_20260626`, `public._archive_product_seo_20260626`, `public._archive_supplier_price_tiers_20260626`, `public._bkp_kcvs_pre_normalize_20260624`, `public._bkp_kit_color_from_name_20260624`, `public._bkp_kit_dims_20260619`, `public._bkp_kit_packing_type_20260624`, `public._bkp_kit_pkg_material_20260624`, `public._bkp_orphan_active_variants_20260619`, `public.backup_produto_ramo_atividade_20260625`, `public.cnpj_backfill_audit`, `public.eco_backfill_log_20260625`, `public.eco_date_reconcile_log_20260626`, `public.material_reconcile_log_20260626`

## 2026-12-05 02:27 UTC

- **functions** adicionado (1): `public.fn_variant_stock_freshness(p_variant_ids uuid[])`
- **grants** removido (49): `public.ai_function_routing:anon`, `public.ai_models:anon`, `public.ai_providers:anon`, `public.asia_image_import_queue:anon`, `public.asia_upload_mapping:anon`, `public.attribute_definitions:anon`, `public.attribute_groups:anon`, `public.cnpj_backfill_audit:anon`, `public.collection_item_reactions:anon`, `public.collection_items_trash:anon`, `public.commemorative_date_colors:anon`, `public.commemorative_date_exclusions:anon`, `public.commemorative_dates:anon`, `public.company_email_patterns:anon`, `public.comparison_reactions:anon`, `public.edge_rate_limits:anon`, `public.enriched_contacts:anon`, `public.enrichment_log:anon`, `public.ingestion_run_log:anon`, `public.mockup_credits:anon`, `public.mockup_prompt_configs:anon`, `public.mockup_prompt_history:anon`, `public.mockup_templates:anon`, `public.notification_templates:anon`, `public.notifications:anon`, `public.ops_grant_audit:anon`, `public.order_items:anon`, `public.orders:anon`, `public.organization_members:anon`, `public.ownership_audit_reports:anon`, `public.permissions:anon`, `public.pipeline_control:anon`, `public.pipeline_health_log:anon`, `public.pipeline_known_issues:anon`, `public.pipeline_run_log:anon`, `public.saved_filters:anon`, `public.supplier_customization_options_raw:anon`, `public.user_comparisons:anon`, `public.user_favorites:anon`, `public.user_filter_presets:anon` … (+9)
- **grants** alterado (6): `public.analytics_events:anon`, `public.catalog_analytics:anon`, `public.favorite_item_reactions:anon`, `public.kill_switch_hits:anon`, `public.product_views:anon`, `public.search_analytics:anon`
- **indexes** adicionado (1): `public.idx_spr_variant_stock_synced`
- **migrations** adicionado (3): `20261204150000_fn_variant_stock_freshness`, `20261204233000_revoke_anon_write_grants_public`, `20261205013000_revoke_anon_exec_fn_variant_stock_freshness`

## 2026-12-04 19:49 UTC

- **constraints** alterado (18): `public.ai_function_routing.ai_function_routing_updated_by_fkey`, `public.ai_providers.ai_providers_created_by_fkey`, `public.ai_providers.ai_providers_updated_by_fkey`, `public.ai_routing_decisions.ai_routing_decisions_user_id_fkey`, `public.ai_usage_logs.ai_usage_logs_user_id_fkey`, `public.attribute_equivalences.attribute_equivalences_verified_by_fkey`, `public.categories.categories_created_by_fkey`, `public.categories.categories_updated_by_fkey`, `public.geo_allowed_countries.geo_allowed_countries_created_by_fkey`, `public.kit_component_enrichment_raw.kit_component_enrichment_raw_imported_by_fkey`, `public.kit_component_padronizacao.kit_component_padronizacao_reviewed_by_fkey`, `public.orders.orders_created_by_fkey`, `public.password_reset_requests.password_reset_requests_reviewed_by_fkey`, `public.password_reset_requests.password_reset_requests_user_id_fkey`, `public.product_deactivation_requests.product_deactivation_requests_approved_by_fkey`, `public.product_deactivation_requests.product_deactivation_requests_rejected_by_fkey`, `public.product_deactivation_requests.product_deactivation_requests_requested_by_fkey`, `public.user_ip_allowlist.user_ip_allowlist_created_by_fkey`
- **functions** adicionado (2): `public.fn_quote_assert_server_price(_items jsonb)`, `public.fn_revoke_sessions_on_deactivate(_user_id uuid)`
- **functions** alterado (11): `public.create_quote_transactional(_quote jsonb, _items jsonb)`, `public.fn_audit_row_change()`, `public.fn_calculate_kit_dimensions(p_kit_id uuid)`, `public.fn_check_item_fits(p_packaging_id uuid, p_product_id uuid, p_current_used_liters numeric)`, `public.fn_kit_quote_assert_server_price(_quote jsonb, _items jsonb)`, `public.fn_super_filtro(p_search_term text, p_category_slug text, p_category_id uuid, p_brands text[], p_only_in_stock boolean, p_min_price numeric, p_max_price numeric, p_target_audiences text[], p_is_kit boolean, p_is_textil boolean, p_is_thermal boolean, p_has_gift_box boolean, p_material_groups text[], p_technique_groups text[], p_color_groups text[], p_date_slugs text[], p_endomarketing boolean, p_limit integer, p_offset integer, p_sort text)`, `public.is_supervisor_or_above(_user_id uuid)`, `public.revoke_all_user_tokens(_user_id uuid)`, `public.submit_quote_response(_token text, _response text, _response_notes text)`, `public.trg_auto_revoke_mcp_on_role_loss()`, `public.update_quote_transactional(_quote_id uuid, _quote_patch jsonb, _items jsonb, _expected_version integer)`
- **lints** adicionado (4): `realtime_replica_identity:public.custom_kits`, `realtime_replica_identity:public.product_views`, `realtime_replica_identity:public.search_analytics`, `realtime_replica_identity:public.user_notification_preferences`
- **lints** removido (1): `rpc_anon_executable:public.submit_quote_response(_token text, _response text, _response_notes text)`
- **migrations** adicionado (14): `20260916200000_e17_revoke_public_fn_super_filtro`, `20261130013904_fn_quote_assert_server_price`, `20261202033000_fix_kit_quote_assert_server_price_discount_sign`, `20261202040000_drop_mal_public_select_active`, `20261202134500_fn_quote_assert_server_price_on_update`, `20261202143000_fix_recibos_entrega_storage_policies`, `20261202144500_fn_revoke_sessions_on_deactivate`, `20261202154500_fk_auth_users_on_delete`, `20261202160200_revoke_anon_execute_submit_quote_response`, `20261202160300_revoke_anon_execute_kit_maker_fns`, `20261202160500_mcp_key_auto_revoke_trigger_user_roles`, `20261202160600_add_realtime_publication_kits_prefs_analytics`, `20261202160700_audit_trigger_quote_items`, `20261202161500_seed_security_settings_geo_blocking`
- **policies (RLS)** adicionado (1): `storage.objects.recibos_authenticated_read`
- **policies (RLS)** removido (1): `public.mockup_approval_links.mal_public_select_active`
- **policies (RLS)** alterado (2): `storage.objects.recibos_authenticated_update`, `storage.objects.recibos_authenticated_write`
- **realtime** adicionado (4): `supabase_realtime:public.custom_kits`, `supabase_realtime:public.product_views`, `supabase_realtime:public.search_analytics`, `supabase_realtime:public.user_notification_preferences`
- **triggers** adicionado (2): `public.quote_items.trg_audit_quote_items`, `public.user_roles.trg_user_roles_auto_revoke_mcp`

## 2026-12-04 11:15 UTC

- **functions** alterado (21): `public.admin_revoke_user_sessions(_user_id uuid)`, `public.can_view_audit_logs(_user_id uuid)`, `public.check_hardening_status()`, `public.create_quote_transactional(_quote jsonb, _items jsonb)`, `public.fn_audit_row_change()`, `public.fn_calculate_kit_dimensions(p_kit_id uuid)`, `public.fn_check_item_fits(p_packaging_id uuid, p_product_id uuid, p_current_used_liters numeric)`, `public.fn_kit_quote_assert_server_price(_quote jsonb, _items jsonb)`, `public.fn_quotes_recalc_subtotal_from_items()`, `public.get_quote_token_by_value(_token text)`, `public.get_quote_token_public(_token text)`, `public.has_role(_user_id uuid, _role app_role)`, `public.is_org_owner_or_admin(org_id uuid)`, `public.is_supervisor_or_above(_user_id uuid)`, `public.notify_hardening_regression()`, `public.revoke_all_user_tokens(_user_id uuid)`, `public.snapshot_hardening_status()`, `public.submit_quote_response(_token text, _response text, _response_notes text)`, `public.trg_auto_revoke_mcp_on_role_loss()`, `public.user_belongs_to_org(org_id uuid)`, `public.user_is_org_member(org_id uuid)`

## 2026-12-03 22:07 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages`
- **realtime** removido (7): `supabase_realtime_messages_publication:realtime.messages_2026_11_29`, `supabase_realtime_messages_publication:realtime.messages_2026_11_30`, `supabase_realtime_messages_publication:realtime.messages_2026_12_01`, `supabase_realtime_messages_publication:realtime.messages_2026_12_02`, `supabase_realtime_messages_publication:realtime.messages_2026_12_03`, `supabase_realtime_messages_publication:realtime.messages_2026_12_04`, `supabase_realtime_messages_publication:realtime.messages_2026_12_05`

## 2026-12-02 03:43 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_12_05`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_28`

## 2026-12-01 12:33 UTC

- **functions** alterado (1): `public.fn_log_price_change()`
- **migrations** adicionado (1): `20261201105600_revoke_authenticated_execute_fn_log_price_change`

## 2026-12-01 10:24 UTC

- **functions** alterado (4): `public.fn_sm_site_collect(p_max integer)`, `public.fn_sm_site_enqueue(p_limit integer, p_stale_days integer, p_jina_key text, p_with_auth boolean)`, `public.fn_spr_before_write()`, `public.upsert_supplier_stock_raw(p_supplier_id uuid, p_supplier_reference text, p_stock_data jsonb, p_import_batch_id uuid)`
- **migrations** adicionado (1): `20261201090001_fix_spr_before_write_stock_site_changes`

## 2026-12-01 07:30 UTC

- **colunas** adicionado (1): `public.generated_mockups.deleted_at`
- **functions** adicionado (1): `public.fn_generated_mockups_guard_approval()`
- **functions** alterado (28): `public.create_kit_quote_transactional(_request_id uuid, _quote jsonb, _items jsonb)`, `public.create_quote_transactional(_quote jsonb, _items jsonb)`, `public.fn_check_item_fits(p_packaging_id uuid, p_product_id uuid, p_current_used_liters numeric)`, `public.fn_cron_safe_run(p_key bigint, p_sql text, p_timeout_ms integer, p_job_label text)`, `public.fn_kit_quote_assert_server_price(_quote jsonb, _items jsonb)`, `public.fn_spot_stock_fast_sync()`, `public.has_role(_user_id uuid, _role app_role)`, `public.is_supervisor_or_above(_user_id uuid)`, `public.magazine_add_items_atomic(p_magazine_id uuid, p_expected_updated_at timestamp with time zone, p_items jsonb)`, `public.magazine_add_items_v2(p_magazine_id uuid, p_expected_edit_version bigint, p_items jsonb)`, `public.magazine_archive_v2(p_magazine_id uuid, p_expected_edit_version bigint)`, `public.magazine_create_v2(p_organization_id uuid, p_title text, p_template_id text)`, `public.magazine_duplicate_atomic(p_source_magazine_id uuid, p_title text)`, `public.magazine_duplicate_v2(p_source_magazine_id uuid, p_expected_edit_version bigint, p_idempotency_key text, p_title text)`, `public.magazine_import_local_v2(p_idempotency_key text, p_payload jsonb)`, `public.magazine_publish_atomic(p_magazine_id uuid)`, `public.magazine_publish_v2(p_magazine_id uuid, p_expected_edit_version bigint)`, `public.magazine_reactivate_v2(p_magazine_id uuid, p_expected_edit_version bigint)`, `public.magazine_remove_items_atomic(p_magazine_id uuid, p_expected_updated_at timestamp with time zone, p_item_ids uuid[])`, `public.magazine_remove_items_v2(p_magazine_id uuid, p_expected_edit_version bigint, p_item_ids uuid[])`, `public.magazine_reorder_items_atomic(p_magazine_id uuid, p_expected_updated_at timestamp with time zone, p_ordered_item_ids uuid[])`, `public.magazine_reorder_items_v2(p_magazine_id uuid, p_expected_edit_version bigint, p_ordered_item_ids uuid[])`, `public.magazine_restore_v2(p_magazine_id uuid, p_expected_edit_version bigint)`, `public.magazine_soft_delete_v2(p_magazine_id uuid, p_expected_edit_version bigint)`, `public.magazine_unpublish_v2(p_magazine_id uuid, p_expected_edit_version bigint)`, `public.magazine_update_item_v2(p_magazine_id uuid, p_expected_edit_version bigint, p_item_id uuid, p_patch jsonb)`, `public.magazine_update_metadata_atomic(p_magazine_id uuid, p_expected_updated_at timestamp with time zone, p_patch jsonb)`, `public.magazine_update_metadata_v2(p_magazine_id uuid, p_expected_edit_version bigint, p_patch jsonb)`
- **grants** alterado (4): `public.magazine_items:authenticated`, `public.magazine_items:service_role`, `public.magazines:authenticated`, `public.magazines:service_role`
- **indexes** adicionado (1): `public.idx_generated_mockups_client_created`
- **migrations** adicionado (4): `20261201060001_fix_spot_stock_fast_sync_stale_guard`, `20261201060002_kit_quote_server_fit_weight_min_qty`, `20261201060003_magazine_rpc_only_contract`, `20261201060004_generated_mockups_approval_guard`
- **policies (RLS)** adicionado (1): `public.magazine_items.magazine_items_select_owner_or_org`
- **policies (RLS)** removido (4): `public.magazine_items.magazine_items_via_owner_or_org`, `public.magazines.magazines_delete`, `public.magazines.magazines_insert`, `public.magazines.magazines_update`
- **triggers** adicionado (1): `public.generated_mockups.trg_gm_guard_approval`

## 2026-12-01 06:38 UTC

- **functions** adicionado (1): `public.fn_quotes_block_delete_protected()`
- **functions** alterado (5): `public.audit_user_role_changes()`, `public.cleanup_discount_test_data()`, `public.is_admin_or_above(_user_id uuid)`, `public.tg_integration_credentials_derive()`, `public.zapp_catalog_stats()`
- **grants** alterado (1): `public.integration_credentials:authenticated`
- **migrations** adicionado (5): `20261201050001_integration_credentials_hide_secret_value`, `20261201050002_drop_art_files_quotes_public_read`, `20261201050003_restore_user_roles_audit_trigger`, `20261201050004_revoke_zapp_catalog_stats_authenticated`, `20261201050005_quotes_block_delete_approved_converted`
- **policies (RLS)** removido (1): `storage.objects.art_files_quotes_public_read`
- **triggers** adicionado (2): `public.quotes.trg_quotes_block_delete_protected`, `public.user_roles.trg_user_roles_audit`

## 2026-12-01 05:25 UTC

- **functions** alterado (2): `public.fn_order_items_calc_subtotal()`, `public.recalc_order_total()`
- **migrations** adicionado (1): `20261201043221_fix_recalc_order_total_line_subtotal`

## 2026-12-01 04:26 UTC

- **colunas** adicionado (9): `public.magazine_public_view_events_2027_03.id`, `public.magazine_public_view_events_2027_03.ip_hash`, `public.magazine_public_view_events_2027_03.magazine_id`, `public.magazine_public_view_events_2027_03.page_index`, `public.magazine_public_view_events_2027_03.referer_host`, `public.magazine_public_view_events_2027_03.session_id`, `public.magazine_public_view_events_2027_03.token_hash`, `public.magazine_public_view_events_2027_03.user_agent_hash`, `public.magazine_public_view_events_2027_03.viewed_at`
- **constraints** adicionado (2): `public.magazine_public_view_events_2027_03.magazine_public_view_events_2027_03_pkey`, `public.magazine_public_view_events_2027_03.magazine_public_view_events_magazine_id_fkey`
- **grants** adicionado (1): `public.magazine_public_view_events_2027_03:service_role`
- **indexes** adicionado (3): `public.magazine_public_view_events_2027_03_magazine_id_idx`, `public.magazine_public_view_events_2027_03_pkey`, `public.magazine_public_view_events_2027_03_token_hash_viewed_at_idx`
- **policies (RLS)** adicionado (2): `public.magazine_public_view_events_2027_03.view_events_read`, `public.magazine_public_view_events_2027_03.view_events_service_all`
- **tabelas** adicionado (1): `public.magazine_public_view_events_2027_03`

## 2026-12-01 02:36 UTC

- **constraints** alterado (1): `public.order_items.order_items_subtotal_match`
- **functions** alterado (12): `public.convert_quote_to_order(p_quote_id uuid, p_seller_id uuid, p_organization_id uuid)`, `public.fn_cron_safe_run(p_key bigint, p_sql text, p_timeout_ms integer, p_job_label text)`, `public.fn_ema_coverage_stats()`, `public.fn_ema_kpi_by_level(p_preferred_only boolean)`, `public.fn_quotes_enforce_immutability()`, `public.fn_ruptura_forecast_7_15_30()`, `public.fn_supplier_risk_breakdown(p_preferred_only boolean)`, `public.fn_variant_sparkline(p_variant_id uuid, p_days integer)`, `public.fn_whatif_scenario(p_delta_units_per_sku numeric, p_nivel_filter text, p_supplier_id uuid)`, `public.has_role(_user_id uuid, _role app_role)`, `public.is_admin()`, `public.is_admin(_user_id uuid)`
- **grants** removido (2): `public.price_history:anon`, `public.v_price_history_safe:anon`
- **migrations** adicionado (5): `20261129040000_guarda_admin_rpc_analytics`, `20261130015015_fn_cron_safe_run_surface_failures`, `20261130015420_fn_quotes_enforce_transition_matrix`, `20261130020002_fix_order_items_subtotal_check`, `20261201010041_price_history_anon_column_grant`
- **policies (RLS)** alterado (1): `public.price_history.admin_read_price_history`

## 2026-12-01 00:53 UTC

- **functions** alterado (1): `public.fn_log_price_change()`
- **grants** adicionado (2): `public.price_history:anon`, `public.v_price_history_safe:anon`
- **migrations** adicionado (1): `20261201000849_price_history_trigger_and_read_access`
- **policies (RLS)** adicionado (1): `public.price_history.catalog_read_price_history`
- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_12_04`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_27`
- **triggers** adicionado (1): `public.products.trg_log_price_change_products`
- **triggers** alterado (1): `public.product_variants.trg_log_price_change`

## 2026-11-30 10:19 UTC

- **migrations** alterado (1): `20261128120000_drop_public_read_component_media`

## 2026-11-30 04:23 UTC

- **colunas** removido (7): `public.supplier_products_raw_history_p2026_08.captured_at`, `public.supplier_products_raw_history_p2026_08.content_hash`, `public.supplier_products_raw_history_p2026_08.id`, `public.supplier_products_raw_history_p2026_08.raw_data`, `public.supplier_products_raw_history_p2026_08.raw_id`, `public.supplier_products_raw_history_p2026_08.supplier_id`, `public.supplier_products_raw_history_p2026_08.supplier_reference`
- **constraints** removido (1): `public.supplier_products_raw_history_p2026_08.supplier_products_raw_history_p2026_08_pkey`
- **grants** removido (2): `public.supplier_products_raw_history_p2026_08:authenticated`, `public.supplier_products_raw_history_p2026_08:service_role`
- **indexes** removido (1): `public.supplier_products_raw_history_p2026_08_pkey`
- **policies (RLS)** removido (2): `public.supplier_products_raw_history_p2026_08.hist_all_service`, `public.supplier_products_raw_history_p2026_08.hist_select_admin`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_26`
- **tabelas** removido (1): `public.supplier_products_raw_history_p2026_08`

## 2026-11-30 02:25 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_12_03`

## 2026-11-29 11:16 UTC

- **functions** alterado (8): `public.fn_ema_coverage_stats()`, `public.fn_ema_kpi_by_level(p_preferred_only boolean)`, `public.fn_ruptura_forecast_7_15_30()`, `public.fn_supplier_risk_breakdown(p_preferred_only boolean)`, `public.fn_variant_sparkline(p_variant_id uuid, p_days integer)`, `public.fn_whatif_scenario(p_delta_units_per_sku numeric, p_nivel_filter text, p_supplier_id uuid)`, `public.is_admin()`, `public.is_admin(_user_id uuid)`

## 2026-11-29 07:18 UTC

- **functions** alterado (4): `public.mcp_kv_check_secret(p_secret text)`, `public.mcp_kv_get(p_secret text, p_key text)`, `public.mcp_kv_set(p_secret text, p_key text, p_value jsonb)`, `public.mcp_kv_try_lock(p_secret text, p_key text, p_ttl_seconds integer)`

## 2026-11-29 06:26 UTC

- **functions** adicionado (1): `public.fn_kit_quote_assert_server_price(_quote jsonb, _items jsonb)`
- **functions** alterado (6): `public.create_kit_quote_transactional(_request_id uuid, _quote jsonb, _items jsonb)`, `public.fn_check_item_fits(p_packaging_id uuid, p_product_id uuid, p_current_used_liters numeric)`, `public.mcp_kv_check_secret(p_secret text)`, `public.mcp_kv_get(p_secret text, p_key text)`, `public.mcp_kv_set(p_secret text, p_key text, p_value jsonb)`, `public.mcp_kv_try_lock(p_secret text, p_key text, p_ttl_seconds integer)`
- **migrations** adicionado (2): `20261128220000_kit_quote_server_authoritative_price`, `20261129030000_remove_pg_temp_mcp_kv`

## 2026-11-29 04:20 UTC

- **functions** alterado (1): `public.is_supervisor_or_above(_user_id uuid)`

## 2026-11-29 03:20 UTC

- **lints** removido (5): `policy_auth_fn_not_wrapped:public.saved_stock_views.saved_stock_views_delete_own`, `policy_auth_fn_not_wrapped:public.saved_stock_views.saved_stock_views_insert_own`, `policy_auth_fn_not_wrapped:public.saved_stock_views.saved_stock_views_select_own`, `policy_auth_fn_not_wrapped:public.saved_stock_views.saved_stock_views_update_own`, `policy_auth_fn_not_wrapped:storage.objects.Users can upload their own mockup assets`
- **migrations** adicionado (2): `20261129010000_mockup_assets_leitura_por_dono`, `20261129020000_saved_stock_views_role_authenticated`
- **policies (RLS)** alterado (6): `public.saved_stock_views.saved_stock_views_delete_own`, `public.saved_stock_views.saved_stock_views_insert_own`, `public.saved_stock_views.saved_stock_views_select_own`, `public.saved_stock_views.saved_stock_views_update_own`, `storage.objects.Authenticated users can view mockup assets`, `storage.objects.Users can upload their own mockup assets`

## 2026-11-29 02:23 UTC

- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_25`

## 2026-11-29 01:47 UTC

- **functions** adicionado (1): `public.fn_profiles_guard_privileged_columns()`
- **functions** alterado (7): `public.can_view_all_sales()`, `public.get_user_org_ids(_user_id uuid)`, `public.handle_new_user()`, `public.is_admin_or_above(_user_id uuid)`, `public.is_manager_or_admin()`, `public.is_org_owner_or_admin(org_id uuid)`, `public.user_is_org_member(org_id uuid)`
- **migrations** adicionado (3): `20261128120000_drop_public_read_component_media`, `20261128130000_rls_initplan_policies_restantes`, `20261129000600_rls_paridade_viva_e_trava_catalogo_profiles`
- **policies (RLS)** removido (1): `storage.objects.Anyone can read component media`
- **policies (RLS)** alterado (27): `public.attribute_definitions.attribute_definitions_delete_policy`, `public.attribute_definitions.attribute_definitions_insert_policy`, `public.attribute_definitions.attribute_definitions_update_policy`, `public.attribute_groups.attribute_groups_delete_policy`, `public.attribute_groups.attribute_groups_insert_policy`, `public.attribute_groups.attribute_groups_update_policy`, `public.material_types.mt_delete`, `public.material_types.mt_insert`, `public.material_types.mt_update`, `public.material_variations.mv_delete`, `public.material_variations.mv_insert`, `public.material_variations.mv_update`, `public.orders.orders_delete`, `public.orders.orders_select`, `public.orders.orders_update`, `public.profiles.profiles_insert`, `public.profiles.profiles_update`, `public.quotes.org_members_create_quotes`, `public.quotes.quotes_select_scope`, `public.quotes.quotes_update_scope`, `public.supplier_attribute_definitions.supplier_attribute_definitions_delete_policy`, `public.supplier_attribute_definitions.supplier_attribute_definitions_insert_policy`, `public.supplier_attribute_definitions.supplier_attribute_definitions_update_policy`, `public.supplier_materials.sm_delete`, `public.supplier_materials.sm_insert`, `public.supplier_materials.sm_update`, `public.webhook_dispatcher_log.Admins podem ler dispatcher_log`
- **triggers** adicionado (1): `public.profiles.trg_profiles_guard_privileged_columns`

## 2026-11-29 00:42 UTC

- **functions** alterado (1): `public.fn_log_price_change()`
- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_12_02`

## 2026-11-28 23:31 UTC

- **functions** alterado (2): `public.create_kit_quote_transactional(_request_id uuid, _quote jsonb, _items jsonb)`, `public.create_quote_transactional(_quote jsonb, _items jsonb)`

## 2026-11-28 22:20 UTC

- **functions** alterado (7): `public.can_view_all_sales()`, `public.get_user_org_ids(_user_id uuid)`, `public.has_role(_user_id uuid, _role app_role)`, `public.is_admin_or_above(_user_id uuid)`, `public.is_coord_or_above(_user_id uuid)`, `public.is_manager_or_admin()`, `public.user_is_org_member(org_id uuid)`

## 2026-11-28 21:18 UTC

- **functions** alterado (4): `public.mcp_kv_check_secret(p_secret text)`, `public.mcp_kv_get(p_secret text, p_key text)`, `public.mcp_kv_set(p_secret text, p_key text, p_value jsonb)`, `public.mcp_kv_try_lock(p_secret text, p_key text, p_ttl_seconds integer)`
- **migrations** adicionado (1): `20261128211500_mirror_mcp_kv_vault_search_path`

## 2026-11-28 18:50 UTC

- **functions** adicionado (1): `public.mcp_kv_check_secret(p_secret text)`
- **functions** alterado (3): `public.mcp_kv_get(p_secret text, p_key text)`, `public.mcp_kv_set(p_secret text, p_key text, p_value jsonb)`, `public.mcp_kv_try_lock(p_secret text, p_key text, p_ttl_seconds integer)`
- **vault secrets (nomes)** adicionado (1): `mcp_kv_shared_secret_v2`

## 2026-11-28 02:22 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_12_01`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_24`

## 2026-11-27 21:19 UTC

- **migrations** adicionado (1): `20261127170000_security_definer_remove_pg_temp`
- **roles** removido (1): `backup_tmp_20261127`
- **roles** alterado (1): `postgres`

## 2026-11-27 20:18 UTC

- **functions** alterado (44): `public.admin_execute_role_migration_batch(_label text, _reason text, _items jsonb, _dry_run boolean)`, `public.check_login_rate_limit(_email text, _ip text)`, `public.claim_next_optimization()`, `public.complete_optimization(_id uuid, _status text, _notes text, _guardrail_status text, _result jsonb, _error text)`, `public.enqueue_optimization(_title text, _description text, _category text, _priority integer)`, `public.fn_admin_ai_quota_summary(_search text, _limit integer)`, `public.fn_admin_anon_access_audit()`, `public.fn_admin_classification_apply(_dry_run boolean, _min_matches integer)`, `public.fn_admin_classification_suggestions(_search text, _somente_gaps boolean, _min_matches integer, _limit integer)`, `public.fn_admin_classification_summary()`, `public.fn_admin_link_crm_seller(_crm_seller_id bigint, _auth_user_id uuid, _email text)`, `public.fn_admin_list_crm_seller_links(_search text, _limit integer)`, `public.fn_admin_run_smoke_tests()`, `public.fn_admin_smoke_tests_dashboard()`, `public.fn_admin_sync_external_connections()`, `public.fn_admin_unlink_crm_seller(_auth_user_id uuid)`, `public.fn_anon_catalog_grant_audit_run()`, `public.fn_auto_assign_org_on_profile()`, `public.fn_dev_medallion_health()`, `public.fn_dev_ops_infra_telemetry(_days integer, _top integer)`, `public.fn_ema_coverage_stats()`, `public.fn_ensure_history_partitions(p_months_ahead integer)`, `public.fn_get_rupture_alerts()`, `public.fn_get_supplier_reliability()`, `public.fn_global_search(p_term text, p_limit integer, p_types text[])`, `public.fn_insights_cache_count(p_function_name text, p_since timestamp with time zone)`, `public.fn_product_active_for_rls(p_id uuid)`, `public.fn_qa_check_image_coverage()`, `public.fn_qa_scan_imageless_products()`, `public.fn_ruptura_forecast_7_15_30()`, `public.fn_super_filtro(p_search_term text, p_category_slug text, p_category_id uuid, p_brands text[], p_only_in_stock boolean, p_min_price numeric, p_max_price numeric, p_target_audiences text[], p_is_kit boolean, p_is_textil boolean, p_is_thermal boolean, p_has_gift_box boolean, p_material_groups text[], p_technique_groups text[], p_color_groups text[], p_date_slugs text[], p_endomarketing boolean, p_limit integer, p_offset integer, p_sort text)`, `public.fn_super_filtro_facets(p_search_term text, p_category_slug text, p_category_id uuid, p_brands text[], p_only_in_stock boolean, p_min_price numeric, p_max_price numeric, p_target_audiences text[], p_is_kit boolean, p_is_textil boolean, p_is_thermal boolean, p_has_gift_box boolean, p_material_groups text[], p_technique_groups text[], p_color_groups text[], p_date_slugs text[], p_endomarketing boolean)`, `public.fn_super_filtro_price_range(p_brands text[], p_category_slug text, p_target_audiences text[], p_is_textil boolean, p_is_thermal boolean, p_only_in_stock boolean)`, `public.fn_supplier_risk_breakdown(p_preferred_only boolean)`, `public.fn_variant_sparkline(p_variant_id uuid, p_days integer)`, `public.fn_verify_anon_catalog_grants()`, `public.fn_whatif_scenario(p_delta_units_per_sku numeric, p_nivel_filter text, p_supplier_id uuid)`, `public.get_catalog_bestseller_page(p_sort text, p_limit integer, p_offset integer)`, `public.get_edge_function_secret(_name text)`, `public.get_quote_token_public(_token text)` … (+4)
- **indexes** adicionado (51): `public.idx_fk_asia_image_import_queue_variant_id`, `public.idx_fk_categories_parent_id`, `public.idx_fk_frontend_telemetry_user_id`, `public.idx_fk_inbound_webhook_events_endpoint_id`, `public.idx_fk_kit_component_enrichment_raw_kit_component_id`, `public.idx_fk_kit_component_enrichment_raw_kit_product_id`, `public.idx_fk_kit_component_enrichment_raw_promoted_component_id`, `public.idx_fk_kit_component_enrichment_raw_promoted_padronizacao_id`, `public.idx_fk_kit_component_padronizacao_kit_product_id`, `public.idx_fk_kit_component_padronizacao_raw_id`, `public.idx_fk_magazine_public_reactions_item_id`, `public.idx_fk_magazines_owner_id`, `public.idx_fk_markup_configurations_category_id`, `public.idx_fk_markup_configurations_variant_id`, `public.idx_fk_price_history_variant_id`, `public.idx_fk_print_area_techniques_tabela_preco_id`, `public.idx_fk_product_commemorative_dates_category_id`, `public.idx_fk_product_fiscal_ncm_id`, `public.idx_fk_product_images_canonical_image_id`, `public.idx_fk_product_images_color_id`, `public.idx_fk_product_images_variant_id`, `public.idx_fk_product_kit_components_color_id`, `public.idx_fk_product_kit_components_component_product_id`, `public.idx_fk_product_kit_components_padronizacao_id`, `public.idx_fk_product_kit_components_secondary_material_type_id`, `public.idx_fk_product_novelties_product_id`, `public.idx_fk_product_novelties_supplier_id`, `public.idx_fk_product_properties_property_definition_id`, `public.idx_fk_products_ncm_id`, `public.idx_fk_products_padronizacao_id`, `public.idx_fk_products_sub_brand_id`, `public.idx_fk_produto_ramo_atividade_ramo_atividade_filho_id`, `public.idx_fk_produtos_padronizacao_product_id`, `public.idx_fk_produtos_padronizacao_sub_brand_id`, `public.idx_fk_produtos_padronizacao_variantes_color_id_2`, `public.idx_fk_produtos_padronizacao_variantes_pad_id`, `public.idx_fk_produtos_padronizacao_variantes_raw_id`, `public.idx_fk_produtos_site_padronizacao_raw_id`, `public.idx_fk_quote_comments_parent_id_quote_id`, `public.idx_fk_quote_history_quote_id` … (+11)
- **lints** removido (28): `fk_without_index:public.frontend_telemetry.frontend_telemetry_user_id_fkey`, `fk_without_index:public.kit_component_enrichment_raw.kit_component_enrichment_raw_kit_component_id_fkey`, `fk_without_index:public.kit_component_enrichment_raw.kit_component_enrichment_raw_kit_product_id_fkey`, `fk_without_index:public.kit_component_enrichment_raw.kit_component_enrichment_raw_promoted_component_id_fkey`, `fk_without_index:public.kit_component_enrichment_raw.kit_component_enrichment_raw_promoted_padronizacao_id_fkey`, `fk_without_index:public.kit_component_padronizacao.fk_kcpad_raw_id`, `fk_without_index:public.kit_component_padronizacao.kit_component_padronizacao_kit_product_id_fkey`, `fk_without_index:public.print_area_techniques.print_area_techniques_tabela_preco_id_fkey`, `fk_without_index:public.product_commemorative_dates.product_commemorative_dates_category_id_fkey`, `fk_without_index:public.product_fiscal.product_fiscal_ncm_id_fkey`, `fk_without_index:public.product_kit_components.product_kit_components_color_id_fkey`, `fk_without_index:public.product_kit_components.product_kit_components_component_product_id_fkey`, `fk_without_index:public.product_kit_components.product_kit_components_padronizacao_id_fkey`, `fk_without_index:public.product_kit_components.product_kit_components_secondary_material_type_id_fkey`, `fk_without_index:public.product_properties.product_properties_property_definition_id_fkey`, `fk_without_index:public.products.products_ncm_id_fkey`, `fk_without_index:public.products.products_padronizacao_id_fkey`, `fk_without_index:public.products.products_sub_brand_id_fkey`, `fk_without_index:public.produto_ramo_atividade.produto_ramo_atividade_ramo_atividade_filho_id_fkey`, `fk_without_index:public.produtos_padronizacao.produtos_padronizacao_sub_brand_id_fkey`, `fk_without_index:public.produtos_padronizacao_variantes.produtos_padronizacao_variantes_pad_id_fkey`, `fk_without_index:public.produtos_site_padronizacao.produtos_site_padronizacao_raw_id_fkey`, `fk_without_index:public.stock_daily_summary.stock_daily_summary_supplier_branch_id_fkey`, `fk_without_index:public.stock_daily_summary.stock_daily_summary_supplier_id_fkey`, `fk_without_index:public.supplier_import_batches.supplier_import_batches_supplier_id_fkey`, `fk_without_index:public.supplier_products_raw.supplier_products_raw_import_batch_id_fkey`, `fk_without_index:public.supplier_products_raw.supplier_products_raw_variant_id_fkey`, `fk_without_index:public.variant_supplier_sources.variant_supplier_sources_supplier_branch_id_fkey`
- **migrations** adicionado (1): `20261127010000_perf_fk_indexes_51`
- **roles** adicionado (1): `backup_tmp_20261127`
- **roles** alterado (1): `postgres`

## 2026-11-27 02:24 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_30`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_23`

## 2026-11-27 00:42 UTC

- **migrations** adicionado (1): `20261126230000_doc_mv_product_compositions_refresh_concurrently`
- **views** alterado (1): `public.mv_product_compositions`

## 2026-11-26 23:38 UTC

- **functions** adicionado (3): `public.fn_admin_classification_apply(_dry_run boolean, _min_matches integer)`, `public.fn_admin_classification_suggestions(_search text, _somente_gaps boolean, _min_matches integer, _limit integer)`, `public.fn_admin_classification_summary()`
- **functions** alterado (3): `classification_audit.apply_high_confidence_suggestions(p_dry_run boolean, p_min_matches integer)`, `public.is_admin_or_above(_user_id uuid)`, `public.log_audit(_action text, _resource_type text, _resource_id text, _details jsonb)`
- **migrations** adicionado (1): `20261126211200_admin_classification_audit_rpc`

## 2026-11-26 22:26 UTC

- **functions** adicionado (2): `public.fn_admin_ai_quota_summary(_search text, _limit integer)`, `public.fn_admin_anon_access_audit()`
- **functions** alterado (2): `public.fn_anon_access_audit()`, `public.is_admin_or_above(_user_id uuid)`
- **migrations** adicionado (2): `20261126191200_admin_ai_quota_summary_rpc`, `20261126192900_admin_anon_access_audit_rpc`

## 2026-11-26 21:21 UTC

- **functions** alterado (2): `public.fn_ai_quota_summary()`, `public.is_admin_or_above(_user_id uuid)`

## 2026-11-26 19:18 UTC

- **functions** alterado (2): `public.fn_anon_catalog_grant_audit_run()`, `public.fn_verify_anon_catalog_grants()`

## 2026-11-26 16:21 UTC

- **functions** adicionado (3): `public.fn_admin_link_crm_seller(_crm_seller_id bigint, _auth_user_id uuid, _email text)`, `public.fn_admin_list_crm_seller_links(_search text, _limit integer)`, `public.fn_admin_unlink_crm_seller(_auth_user_id uuid)`
- **functions** alterado (2): `public.is_admin_or_above(_user_id uuid)`, `public.log_audit(_action text, _resource_type text, _resource_id text, _details jsonb)`
- **migrations** adicionado (1): `20261126060000_crm_seller_identity_admin_rpc`

## 2026-11-26 15:25 UTC

- **colunas** adicionado (9): `public.saved_stock_views.created_at`, `public.saved_stock_views.description`, `public.saved_stock_views.filters`, `public.saved_stock_views.id`, `public.saved_stock_views.is_pinned`, `public.saved_stock_views.name`, `public.saved_stock_views.updated_at`, `public.saved_stock_views.use_count`, `public.saved_stock_views.user_id`
- **constraints** adicionado (6): `public.saved_stock_views.saved_stock_views_filters_object_check`, `public.saved_stock_views.saved_stock_views_name_len_check`, `public.saved_stock_views.saved_stock_views_pkey`, `public.saved_stock_views.saved_stock_views_use_count_check`, `public.saved_stock_views.saved_stock_views_user_id_fkey`, `public.saved_stock_views.saved_stock_views_user_name_key`
- **functions** alterado (1): `public.handle_updated_at()`
- **grants** adicionado (2): `public.saved_stock_views:authenticated`, `public.saved_stock_views:service_role`
- **indexes** adicionado (3): `public.saved_stock_views_pkey`, `public.saved_stock_views_user_name_key`, `public.saved_stock_views_user_order_idx`
- **lints** adicionado (4): `policy_auth_fn_not_wrapped:public.saved_stock_views.saved_stock_views_delete_own`, `policy_auth_fn_not_wrapped:public.saved_stock_views.saved_stock_views_insert_own`, `policy_auth_fn_not_wrapped:public.saved_stock_views.saved_stock_views_select_own`, `policy_auth_fn_not_wrapped:public.saved_stock_views.saved_stock_views_update_own`
- **migrations** adicionado (1): `20261126130000_create_saved_stock_views`
- **policies (RLS)** adicionado (4): `public.saved_stock_views.saved_stock_views_delete_own`, `public.saved_stock_views.saved_stock_views_insert_own`, `public.saved_stock_views.saved_stock_views_select_own`, `public.saved_stock_views.saved_stock_views_update_own`
- **tabelas** adicionado (1): `public.saved_stock_views`
- **triggers** adicionado (1): `public.saved_stock_views.set_saved_stock_views_updated_at`

## 2026-11-26 14:19 UTC

- **functions** adicionado (1): `public.fn_dev_ops_infra_telemetry(_days integer, _top integer)`
- **functions** alterado (2): `public.fn_dev_medallion_health()`, `public.is_dev(_user_id uuid)`
- **migrations** adicionado (1): `20261126052000_ops_infra_telemetry_dev_rpc`

## 2026-11-26 02:30 UTC

- **colunas** adicionado (21): `ops.pgss_history.calls`, `ops.pgss_history.captured_at`, `ops.pgss_history.fn_name`, `ops.pgss_history.max_exec_time`, `ops.pgss_history.mean_exec_time`, `ops.pgss_history.queryid`, `ops.pgss_history.stddev_exec_time`, `ops.pgss_history.total_exec_time`, `ops.table_size_history.captured_at`, `ops.table_size_history.live_tup`, `ops.table_size_history.schema_name`, `ops.table_size_history.table_name`, `ops.table_size_history.total_bytes`, `ops.wraparound_monitor_log.captured_at`, `ops.wraparound_monitor_log.detail`, `ops.wraparound_monitor_log.id`, `ops.wraparound_monitor_log.metric`, `ops.wraparound_monitor_log.object_name`, `ops.wraparound_monitor_log.unit`, `ops.wraparound_monitor_log.value_numeric`, `ops.wraparound_monitor_log.value_pct`
- **constraints** adicionado (4): `ops.pgss_history.pgss_history_pkey`, `ops.table_size_history.table_size_history_pkey`, `ops.wraparound_monitor_log.wraparound_monitor_log_metric_check`, `ops.wraparound_monitor_log.wraparound_monitor_log_pkey`
- **cron jobs** adicionado (3): `320:table-size-history-daily`, `321:pgss-history-weekly`, `322:wraparound-toast-sequence-monitor`
- **functions** adicionado (2): `public.prevent_non_admin_quote_item_price_change()`, `public.set_quote_sent_at()`
- **functions** alterado (4): `public.can_view_all_sales()`, `public.fn_cron_safe_run(p_key bigint, p_sql text, p_timeout_ms integer, p_job_label text)`, `public.fn_ensure_history_partitions(p_months_ahead integer)`, `public.has_role(_user_id uuid, _role app_role)`
- **indexes** adicionado (6): `ops.idx_pgss_history_fn_captured`, `ops.idx_table_size_history_table_captured`, `ops.idx_wraparound_monitor_log_metric_captured`, `ops.pgss_history_pkey`, `ops.table_size_history_pkey`, `ops.wraparound_monitor_log_pkey`
- **indexes** removido (48): `public.idx_ai_queue_pending`, `public.idx_ai_queue_product_id`, `public.idx_backfill_queue_dispatch`, `public.idx_faixa_v11_dim`, `public.idx_frontend_telemetry_user_id`, `public.idx_kcer_component`, `public.idx_kcer_kit`, `public.idx_kcer_source`, `public.idx_kcpad_kit`, `public.idx_kit_component_enrichment_raw_promoted_component_id`, `public.idx_kit_component_enrichment_raw_promoted_padronizacao_id`, `public.idx_kit_component_padronizacao_raw_id`, `public.idx_kit_components_name`, `public.idx_padvar_pad`, `public.idx_padvar_sem_colorid`, `public.idx_pat_location_code`, `public.idx_pat_tabela`, `public.idx_pkc_color_id`, `public.idx_prod_comm_product`, `public.idx_product_commemorative_dates_category_id`, `public.idx_product_fiscal_ncm_code`, `public.idx_product_fiscal_ncm_id`, `public.idx_product_kit_components_component_product_id`, `public.idx_product_kit_components_padronizacao_id`, `public.idx_product_kit_components_secondary_material_type_id`, `public.idx_product_properties_property_definition_id`, `public.idx_product_supply_sync_status`, `public.idx_products_ncm_id`, `public.idx_products_padronizacao_id`, `public.idx_products_sub_brand_id`, `public.idx_products_xbz_reliability`, `public.idx_produto_ramo_atividade_filho`, `public.idx_produtos_padronizacao_sub_brand_id`, `public.idx_produtos_site_padronizacao_raw_id`, `public.idx_spr_images_pending`, `public.idx_spr_import_batch_id`, `public.idx_spr_variant_id`, `public.idx_sre_supplier_date`, `public.idx_sre_variant_date`, `public.idx_stock_daily_summary_supplier_branch_id` … (+8)
- **lints** adicionado (28): `fk_without_index:public.frontend_telemetry.frontend_telemetry_user_id_fkey`, `fk_without_index:public.kit_component_enrichment_raw.kit_component_enrichment_raw_kit_component_id_fkey`, `fk_without_index:public.kit_component_enrichment_raw.kit_component_enrichment_raw_kit_product_id_fkey`, `fk_without_index:public.kit_component_enrichment_raw.kit_component_enrichment_raw_promoted_component_id_fkey`, `fk_without_index:public.kit_component_enrichment_raw.kit_component_enrichment_raw_promoted_padronizacao_id_fkey`, `fk_without_index:public.kit_component_padronizacao.fk_kcpad_raw_id`, `fk_without_index:public.kit_component_padronizacao.kit_component_padronizacao_kit_product_id_fkey`, `fk_without_index:public.print_area_techniques.print_area_techniques_tabela_preco_id_fkey`, `fk_without_index:public.product_commemorative_dates.product_commemorative_dates_category_id_fkey`, `fk_without_index:public.product_fiscal.product_fiscal_ncm_id_fkey`, `fk_without_index:public.product_kit_components.product_kit_components_color_id_fkey`, `fk_without_index:public.product_kit_components.product_kit_components_component_product_id_fkey`, `fk_without_index:public.product_kit_components.product_kit_components_padronizacao_id_fkey`, `fk_without_index:public.product_kit_components.product_kit_components_secondary_material_type_id_fkey`, `fk_without_index:public.product_properties.product_properties_property_definition_id_fkey`, `fk_without_index:public.products.products_ncm_id_fkey`, `fk_without_index:public.products.products_padronizacao_id_fkey`, `fk_without_index:public.products.products_sub_brand_id_fkey`, `fk_without_index:public.produto_ramo_atividade.produto_ramo_atividade_ramo_atividade_filho_id_fkey`, `fk_without_index:public.produtos_padronizacao.produtos_padronizacao_sub_brand_id_fkey`, `fk_without_index:public.produtos_padronizacao_variantes.produtos_padronizacao_variantes_pad_id_fkey`, `fk_without_index:public.produtos_site_padronizacao.produtos_site_padronizacao_raw_id_fkey`, `fk_without_index:public.stock_daily_summary.stock_daily_summary_supplier_branch_id_fkey`, `fk_without_index:public.stock_daily_summary.stock_daily_summary_supplier_id_fkey`, `fk_without_index:public.supplier_import_batches.supplier_import_batches_supplier_id_fkey`, `fk_without_index:public.supplier_products_raw.supplier_products_raw_import_batch_id_fkey`, `fk_without_index:public.supplier_products_raw.supplier_products_raw_variant_id_fkey`, `fk_without_index:public.variant_supplier_sources.variant_supplier_sources_supplier_branch_id_fkey`
- **migrations** adicionado (7): `20260620190001_populate_quotes_sent_at`, `20260629142224_7e644177-527b-4b92-93a3-79ffee40ca4a`, `20260916211500_e30_ops_table_size_history`, `20260917150000_e40_ops_pgss_history`, `20260917160000_e33_ops_wraparound_monitor`, `20261101210000_sb0007_drop_noop_restrictive_policies`, `20261126030000_perf005_drop_unused_indexes_concurrently`
- **policies (RLS)** removido (10): `public.ai_usage_quotas.rls_restrictive_ai_usage_quotas`, `public.kit_collaborators.rls_restrictive_kit_collaborators`, `public.notification_preferences.rls_restrictive_notification_preferences`, `public.product_ai_content.rls_restrictive_product_ai_content`, `public.product_fiscal.rls_restrictive_product_fiscal`, `public.product_seo.rls_restrictive_product_seo`, `public.product_supply.rls_restrictive_product_supply`, `public.push_subscriptions.rls_restrictive_push_subscriptions`, `public.recently_viewed_products.rls_restrictive_recently_viewed_products`, `public.system_kill_switches.rls_restrictive_system_kill_switches`
- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_29`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_22`
- **tabelas** adicionado (3): `ops.pgss_history`, `ops.table_size_history`, `ops.wraparound_monitor_log`
- **triggers** adicionado (2): `public.quote_items.trg_prevent_non_admin_quote_item_price_change`, `public.quotes.trg_set_quote_sent_at`

## 2026-11-25 23:26 UTC

- **functions** alterado (1): `public.fn_ensure_history_partitions(p_months_ahead integer)`

## 2026-11-25 22:23 UTC

- **indexes** adicionado (1): `public.idx_sds_restock_zero_to_pos_date`
- **migrations** adicionado (1): `20261114160000_perf_idx_sds_restock_counts`

## 2026-11-25 21:18 UTC

- **migrations** adicionado (2): `20261120040000_add_quotes_freight_plan`, `20261125074200_revoke_anon_apply_classification_suggestions`

## 2026-11-25 20:19 UTC

- **cron jobs** removido (1): `235:image-dimensions-backfill`
- **functions** alterado (2): `public.get_edge_function_secret(_name text)`, `public.get_edge_functions_base_url()`
- **migrations** adicionado (2): `20261027230000_cleanup_get_edge_function_secret_allowlist`, `20261108230000_remove_broken_cron_image_dimensions_backfill`

## 2026-11-25 19:15 UTC

- **colunas** adicionado (7): `public.supplier_products_raw_history_default.captured_at`, `public.supplier_products_raw_history_default.content_hash`, `public.supplier_products_raw_history_default.id`, `public.supplier_products_raw_history_default.raw_data`, `public.supplier_products_raw_history_default.raw_id`, `public.supplier_products_raw_history_default.supplier_id`, `public.supplier_products_raw_history_default.supplier_reference`
- **constraints** adicionado (1): `public.supplier_products_raw_history_default.supplier_products_raw_history_default_pkey`
- **cron jobs** adicionado (2): `318:supplier-history-partition-maintenance`, `319:supplier-history-default-partition-alert`
- **functions** adicionado (1): `public.fn_ensure_history_partitions(p_months_ahead integer)`
- **functions** alterado (2): `public.fn_cron_safe_run(p_key bigint, p_sql text, p_timeout_ms integer, p_job_label text)`, `public.is_admin_or_above(_user_id uuid)`
- **grants** adicionado (3): `public.supplier_products_raw_history_default:anon`, `public.supplier_products_raw_history_default:authenticated`, `public.supplier_products_raw_history_default:service_role`
- **indexes** adicionado (1): `public.supplier_products_raw_history_default_pkey`
- **migrations** adicionado (1): `20260916193000_e25_supplier_history_partition_automation`
- **policies (RLS)** adicionado (2): `public.supplier_products_raw_history_default.hist_all_service`, `public.supplier_products_raw_history_default.hist_select_admin`
- **tabelas** adicionado (1): `public.supplier_products_raw_history_default`

## 2026-11-25 18:20 UTC

- **migrations** adicionado (1): `20261125180000_fix_comment_v_tabela_gravacao_publica`
- **views** alterado (1): `public.v_tabela_preco_gravacao_oficial_public`

## 2026-11-25 17:16 UTC

- **functions** alterado (1): `public.fn_market_intelligence_macro(p_days integer, p_supplier_id uuid)`
- **indexes** adicionado (1): `public.idx_sds_summary_date_supplier`
- **migrations** adicionado (1): `20261125173000_idx_sds_summary_date_supplier_aplicavel`

## 2026-11-25 16:23 UTC

- **colunas** adicionado (1): `public.crm_callback_events.updated_at`
- **functions** adicionado (1): `public.fn_market_intelligence_macro(p_days integer, p_supplier_id uuid)`
- **functions** alterado (2): `public.fn_verify_anon_catalog_grants()`, `public.set_updated_at()`
- **grants** adicionado (1): `public.mv_product_compositions:anon`
- **migrations** adicionado (3): `20261115130100_fn_market_intelligence_macro`, `20261119110500_crm_callback_events_updated_at`, `20261125160000_restaura_grant_anon_mv_product_compositions`
- **triggers** adicionado (1): `public.crm_callback_events.trg_crm_callback_events_updated_at`

## 2026-11-25 15:18 UTC

- **grants** removido (1): `public.mv_product_compositions:anon`

## 2026-11-25 14:19 UTC

- **functions** alterado (2): `public.fn_product_active_for_rls(p_id uuid)`, `public.fn_verify_anon_catalog_grants()`
- **lints** adicionado (1): `rpc_anon_executable:public.fn_product_active_for_rls(p_id uuid)`
- **migrations** adicionado (1): `20261125131000_tripwire_anon_v5_reconcilia`
- **views** alterado (3): `public.v_compras_catalogo`, `public.v_compras_precos_faixa`, `public.v_compras_precos_variante`

## 2026-11-25 12:29 UTC

- **functions** alterado (3): `classification_audit.apply_high_confidence_suggestions(p_dry_run boolean, p_min_matches integer)`, `public.fn_verify_anon_catalog_grants()`, `public.has_role(_user_id uuid, _role app_role)`
- **grants** removido (12): `public.collection_products:anon`, `public.collections:anon`, `public.content_articles:anon`, `public.favorite_items:anon`, `public.favorite_lists:anon`, `public.product_ai_content:anon`, `public.product_fiscal:anon`, `public.product_seo:anon`, `public.product_supply:anon`, `public.system_kill_switches:anon`, `public.system_settings:anon`, `public.video_sim_results:anon`
- **grants** alterado (1): `public.favorite_item_reactions:anon`
- **migrations** adicionado (1): `20261125120000_revoke_anon_internal_grants_public`

## 2026-11-25 11:21 UTC

- **functions** alterado (1): `classification_audit.apply_high_confidence_suggestions(p_dry_run boolean, p_min_matches integer)`

## 2026-11-25 01:19 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_28`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_21`

## 2026-11-24 19:15 UTC

- **colunas** removido (1): `public.v_print_area_techniques_public.unit_cost`
- **colunas** alterado (2): `public.v_print_area_techniques_public.created_at`, `public.v_print_area_techniques_public.updated_at`
- **functions** alterado (1): `public.fn_verify_anon_catalog_grants()`
- **grants** removido (1): `public.print_area_techniques:anon`
- **migrations** adicionado (1): `20261124163000_revoke_anon_unit_cost_print_areas`
- **views** alterado (1): `public.v_print_area_techniques_public`

## 2026-11-24 18:21 UTC

- **migrations** adicionado (1): `20261124171500_internal_managed_schema_dictionary`

## 2026-11-24 17:17 UTC

- **colunas** adicionado (7): `internal.managed_schema_dictionary.description`, `internal.managed_schema_dictionary.object_name`, `internal.managed_schema_dictionary.object_type`, `internal.managed_schema_dictionary.partition_of`, `internal.managed_schema_dictionary.reviewed_at`, `internal.managed_schema_dictionary.schema_name`, `internal.managed_schema_dictionary.service_name`
- **colunas** alterado (14): `public.products.sale_price`, `public.products.suggested_price`, `public.quote_templates.delivery_time`, `public.quote_templates.discount_amount`, `public.quote_templates.discount_percent`, `public.quote_templates.payment_method`, `public.quote_templates.payment_terms`, `public.quote_templates.shipping_cost`, `public.quote_templates.shipping_type`, `public.quotes.delivery_time`, `public.quotes.payment_method`, `public.quotes.payment_terms`, `public.quotes.shipping_method`, `public.quotes.shipping_type`
- **constraints** adicionado (2): `internal.managed_schema_dictionary.managed_schema_dictionary_object_type_check`, `internal.managed_schema_dictionary.managed_schema_dictionary_pkey`
- **indexes** adicionado (1): `internal.managed_schema_dictionary_pkey`
- **tabelas** adicionado (1): `internal.managed_schema_dictionary`
- **tabelas** alterado (230): `classification_audit.category_suggestions`, `prod_audit.category_keywords`, `prod_audit.category_suggestions`, `prod_audit.classification_rules`, `prod_audit.product_features`, `prod_audit.test_results`, `public._bkp_kcvs_pre_normalize_20260624`, `public._bkp_kit_dims_20260619`, `public._bkp_orphan_active_variants_20260619`, `public._qa_pct_results`, `public.ai_usage_events`, `public.anon_catalog_grant_audit_log`, `public.art_file_attachments`, `public.asia_image_import_queue`, `public.auto_tag_rules`, `public.backup_produto_ramo_atividade_20260625`, `public.binding_colors`, `public.binding_types`, `public.bot_detection_log`, `public.cart_templates`, `public.category_relationships`, `public.collection_item_reactions`, `public.collection_items_trash`, `public.color_equivalences`, `public.color_groups`, `public.color_nuances`, `public.color_variations`, `public.commemorative_date_colors`, `public.commemorative_date_exclusions`, `public.company_email_patterns`, `public.comparison_reactions`, `public.component_media`, `public.connection_test_history`, `public.conversation_audit_logs`, `public.conversation_delivery_status`, `public.conversation_event_history`, `public.cover_finishes`, `public.cover_materials`, `public.cover_types`, `public.cron_job_timeout_map` … (+190)

## 2026-11-24 16:20 UTC

- **colunas** alterado (142): `public.device_login_notifications.created_at`, `public.device_login_notifications.device_id`, `public.device_login_notifications.email_sent`, `public.device_login_notifications.id`, `public.device_login_notifications.ip_address`, `public.device_login_notifications.location`, `public.device_login_notifications.user_agent`, `public.device_login_notifications.user_id`, `public.notification_preferences.created_at`, `public.notification_preferences.email_notifications`, `public.notification_preferences.id`, `public.notification_preferences.marketing`, `public.notification_preferences.order_updates`, `public.notification_preferences.push_notifications`, `public.notification_preferences.quote_updates`, `public.notification_preferences.system_announcements`, `public.notification_preferences.updated_at`, `public.notification_preferences.user_id`, `public.notifications.action_url`, `public.notifications.created_at`, `public.notifications.data`, `public.notifications.id`, `public.notifications.is_read`, `public.notifications.message`, `public.notifications.priority`, `public.notifications.read_at`, `public.notifications.title`, `public.notifications.type`, `public.notifications.user_id`, `public.order_items.discount_amount`, `public.order_items.personalization_cost`, `public.order_items.product_id`, `public.order_items.quote_item_id`, `public.order_items.subtotal`, `public.order_items.unit_price`, `public.orders.delivery_time`, `public.orders.discount_amount`, `public.orders.paid_amount`, `public.orders.payment_method`, `public.orders.payment_terms` … (+102)
- **tabelas** alterado (10): `public.notification_preferences`, `public.notifications`, `public.organization_members`, `public.organizations`, `public.permissions`, `public.profiles`, `public.push_subscriptions`, `public.role_permissions`, `public.user_notification_preferences`, `public.workspace_notifications`

## 2026-11-24 15:18 UTC

- **functions** alterado (1): `public.can_view_all_sales()`
- **grants** removido (154): `public.ai_routing_decisions:anon`, `public.ai_usage_events:anon`, `public.ai_usage_quotas:anon`, `public.art_file_attachments:anon`, `public.attribute_equivalences:anon`, `public.audit_log_gravacao:anon`, `public.auto_tag_rules:anon`, `public.b2b_collection_products:anon`, `public.b2b_collections:anon`, `public.cart_templates:anon`, `public.category_accessory_categories:anon`, `public.category_ancestors:anon`, `public.category_colors:anon`, `public.category_commemorative_dates:anon`, `public.category_copywriting_config:anon`, `public.category_relationships:anon`, `public.category_target_audiences:anon`, `public.category_variation_types:anon`, `public.classify_functions_registry:anon`, `public.collection_items:anon`, `public.component_media:anon`, `public.connection_test_history:anon`, `public.conversation_delivery_status:anon`, `public.conversation_event_history:anon`, `public.crm_callback_events:anon`, `public.custom_kits:anon`, `public.dashboard_insights_cache:anon`, `public.eco_backfill_log_20260625:anon`, `public.eco_date_reconcile_log_20260626:anon`, `public.eco_material_config:anon`, `public.edge_function_invocations:anon`, `public.expert_conversations:anon`, `public.expert_messages:anon`, `public.external_connections_sync_log:anon`, `public.favorite_items_trash:anon`, `public.feminine_color_config:anon`, `public.file_scan_logs:anon`, `public.follow_up_reminders:anon`, `public.generated_mockups:anon`, `public.geo_allowed_countries:anon` … (+114)
- **grants** alterado (13): `public.content_articles:anon`, `public.favorite_items:anon`, `public.favorite_lists:anon`, `public.kit_typical_dims:anon`, `public.product_ai_content:anon`, `public.product_attributes:anon`, `public.product_commemorative_dates:anon`, `public.product_fiscal:anon`, `public.product_seo:anon`, `public.product_supply:anon`, `public.supplier_sub_brands:anon`, `public.system_settings:anon`, `public.video_sim_results:anon`
- **migrations** adicionado (2): `20261124120000_revoke_anon_write_grants_public`, `20261124140000_close_anon_cost_surface`

## 2026-11-24 14:19 UTC

- **roles** alterado (1): `authenticator`

## 2026-11-24 13:19 UTC

- **colunas** alterado (170): `public.attribute_definitions.created_at`, `public.attribute_definitions.data_type`, `public.attribute_definitions.default_value`, `public.attribute_definitions.description`, `public.attribute_definitions.display_name`, `public.attribute_definitions.display_order`, `public.attribute_definitions.group_id`, `public.attribute_definitions.id`, `public.attribute_definitions.is_active`, `public.attribute_definitions.is_comparable`, `public.attribute_definitions.is_filterable`, `public.attribute_definitions.is_required`, `public.attribute_definitions.is_searchable`, `public.attribute_definitions.is_visible`, `public.attribute_definitions.name`, `public.attribute_definitions.organization_id`, `public.attribute_definitions.possible_values`, `public.attribute_definitions.slug`, `public.attribute_definitions.unit`, `public.attribute_definitions.updated_at`, `public.attribute_definitions.validation_rules`, `public.attribute_groups.created_at`, `public.attribute_groups.description`, `public.attribute_groups.display_order`, `public.attribute_groups.icon`, `public.attribute_groups.id`, `public.attribute_groups.is_active`, `public.attribute_groups.name`, `public.attribute_groups.organization_id`, `public.attribute_groups.slug`, `public.attribute_groups.updated_at`, `public.b2b_collection_products.added_at`, `public.b2b_collection_products.b2b_collection_id`, `public.b2b_collection_products.display_order`, `public.b2b_collection_products.id`, `public.b2b_collection_products.product_id`, `public.b2b_collections.created_at`, `public.b2b_collections.created_by`, `public.b2b_collections.description`, `public.b2b_collections.display_order` … (+130)
- **tabelas** alterado (9): `public.attribute_definitions`, `public.attribute_groups`, `public.b2b_collection_products`, `public.b2b_collections`, `public.category_target_audiences`, `public.collection_items`, `public.collections`, `public.product_target_audiences`, `public.target_audiences`

## 2026-11-24 12:25 UTC

- **colunas** alterado (102): `public.product_variants.CodigoXbz`, `public.product_variants.attributes`, `public.product_variants.bitrix_product_id`, `public.product_variants.color_code`, `public.product_variants.color_hex`, `public.product_variants.color_id`, `public.product_variants.color_name`, `public.product_variants.created_at`, `public.product_variants.id`, `public.product_variants.images`, `public.product_variants.is_active`, `public.product_variants.name`, `public.product_variants.next_entry_date`, `public.product_variants.next_entry_quantity`, `public.product_variants.product_id`, `public.product_variants.size_id`, `public.product_variants.sku`, `public.product_variants.sku_promo`, `public.product_variants.stock_quantity`, `public.product_variants.supplier_external_id`, `public.product_variants.supplier_sku`, `public.product_variants.updated_at`, `public.stock_daily_summary.cost_price_close`, `public.stock_daily_summary.cost_price_open`, `public.stock_daily_summary.created_at`, `public.stock_daily_summary.id`, `public.stock_daily_summary.net_change`, `public.stock_daily_summary.price_changed`, `public.stock_daily_summary.product_id`, `public.stock_daily_summary.restock_count`, `public.stock_daily_summary.restock_detected`, `public.stock_daily_summary.restock_quantity`, `public.stock_daily_summary.stock_close`, `public.stock_daily_summary.stock_max`, `public.stock_daily_summary.stock_min`, `public.stock_daily_summary.stock_open`, `public.stock_daily_summary.summary_date`, `public.stock_daily_summary.supplier_branch_id`, `public.stock_daily_summary.supplier_id`, `public.stock_daily_summary.sync_count` … (+62)
- **tabelas** alterado (1): `public.suppliers`

## 2026-11-24 04:21 UTC

- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_20`

## 2026-11-24 02:23 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_27`

## 2026-11-24 00:35 UTC

- **functions** alterado (4): `public.fn_anon_catalog_grant_audit_run()`, `public.fn_qa_check_image_coverage()`, `public.fn_qa_scan_imageless_products()`, `public.is_admin_or_above(_user_id uuid)`
- **lints** adicionado (4): `view_security_definer:public.categories_tree_visual`, `view_security_definer:public.mv_product_cards`, `view_security_definer:public.mv_product_intelligence`, `view_security_definer:public.mv_stock_velocity`
- **views** alterado (4): `public.categories_tree_visual`, `public.mv_product_cards`, `public.mv_product_intelligence`, `public.mv_stock_velocity`

## 2026-11-23 23:20 UTC

- **functions** alterado (7): `public.can_view_all_sales()`, `public.check_login_rate_limit(_email text, _ip text)`, `public.fn_product_active_for_rls(p_id uuid)`, `public.fn_super_filtro(p_search_term text, p_category_slug text, p_category_id uuid, p_brands text[], p_only_in_stock boolean, p_min_price numeric, p_max_price numeric, p_target_audiences text[], p_is_kit boolean, p_is_textil boolean, p_is_thermal boolean, p_has_gift_box boolean, p_material_groups text[], p_technique_groups text[], p_color_groups text[], p_date_slugs text[], p_endomarketing boolean, p_limit integer, p_offset integer, p_sort text)`, `public.fn_super_filtro_facets(p_search_term text, p_category_slug text, p_category_id uuid, p_brands text[], p_only_in_stock boolean, p_min_price numeric, p_max_price numeric, p_target_audiences text[], p_is_kit boolean, p_is_textil boolean, p_is_thermal boolean, p_has_gift_box boolean, p_material_groups text[], p_technique_groups text[], p_color_groups text[], p_date_slugs text[], p_endomarketing boolean)`, `public.fn_super_filtro_price_range(p_brands text[], p_category_slug text, p_target_audiences text[], p_is_textil boolean, p_is_thermal boolean, p_only_in_stock boolean)`, `public.get_catalog_bestseller_page(p_sort text, p_limit integer, p_offset integer)`
- **lints** removido (7): `policy_auth_fn_not_wrapped:public.order_items.order_items_insert`, `policy_auth_fn_not_wrapped:public.order_items.order_items_select`, `policy_auth_fn_not_wrapped:public.order_items.order_items_update`, `policy_auth_fn_not_wrapped:public.orders.orders_insert`, `policy_auth_fn_not_wrapped:public.orders.orders_select`, `policy_auth_fn_not_wrapped:public.orders.orders_update`, `rpc_anon_executable:public.fn_product_active_for_rls(p_id uuid)`
- **policies (RLS)** alterado (8): `public.order_items.order_items_insert`, `public.order_items.order_items_select`, `public.order_items.order_items_update`, `public.orders.orders_insert`, `public.orders.orders_select`, `public.orders.orders_update`, `public.product_commemorative_dates.pcd_oa_read_all`, `public.product_commemorative_dates.pcd_read_public`
- **views** alterado (3): `public.v_compras_catalogo`, `public.v_compras_precos_faixa`, `public.v_compras_precos_variante`

## 2026-11-23 16:26 UTC

- **indexes** adicionado (2): `public.idx_business_calendar_created_by`, `public.idx_freight_settings_updated_by`
- **lints** removido (2): `fk_without_index:public.business_calendar.business_calendar_created_by_fkey`, `fk_without_index:public.freight_settings.freight_settings_updated_by_fkey`
- **tabelas** alterado (6): `classification_audit.category_suggestions`, `prod_audit.category_keywords`, `prod_audit.category_suggestions`, `prod_audit.classification_rules`, `prod_audit.product_features`, `prod_audit.test_results`

## 2026-11-23 15:34 UTC

- **grants** removido (3): `public.v_compras_catalogo:anon`, `public.v_compras_precos_faixa:anon`, `public.v_compras_precos_variante:anon`

## 2026-11-23 13:01 UTC

- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_19`

## 2026-11-23 11:52 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_26`

## 2026-11-22 19:15 UTC

- **grants** adicionado (2): `public.variant_supplier_sources:anon`, `public.vw_variant_sale_prices:anon`
- **grants** alterado (1): `public.markup_configurations:anon`
- **lints** adicionado (1): `view_security_definer:public.mv_product_compositions`
- **migrations** adicionado (1): `20261122200000_fix_cadeia_views_compras_e_compositions`
- **views** alterado (1): `public.mv_product_compositions`

## 2026-11-22 15:16 UTC

- **lints** adicionado (4): `view_security_definer:public.v_kit_component_media_public`, `view_security_definer:public.v_product_compositions_public`, `view_security_definer:public.v_suppliers_public`, `view_security_definer:public.v_tabela_preco_gravacao_oficial_public`
- **migrations** adicionado (1): `20261122180000_restore_definer_views_p06_e_compras`
- **views** alterado (7): `public.v_compras_catalogo`, `public.v_compras_precos_faixa`, `public.v_compras_precos_variante`, `public.v_kit_component_media_public`, `public.v_product_compositions_public`, `public.v_suppliers_public`, `public.v_tabela_preco_gravacao_oficial_public`

## 2026-11-22 14:17 UTC

- **colunas** adicionado (5): `public.business_calendar.created_at`, `public.business_calendar.created_by`, `public.business_calendar.day`, `public.business_calendar.description`, `public.print_area_techniques.production_days`
- **colunas** alterado (1): `public.products.lead_time_days`
- **constraints** adicionado (4): `public.business_calendar.business_calendar_created_by_fkey`, `public.business_calendar.business_calendar_description_check`, `public.business_calendar.business_calendar_pkey`, `public.print_area_techniques.print_area_techniques_production_days_check`
- **grants** adicionado (2): `public.business_calendar:authenticated`, `public.business_calendar:service_role`
- **indexes** adicionado (1): `public.business_calendar_pkey`
- **lints** adicionado (1): `fk_without_index:public.business_calendar.business_calendar_created_by_fkey`
- **migrations** adicionado (1): `20261120041000_production_lead_time_calendar`
- **policies (RLS)** adicionado (4): `public.business_calendar.business_calendar_delete_admin`, `public.business_calendar.business_calendar_insert_admin`, `public.business_calendar.business_calendar_select_authenticated`, `public.business_calendar.business_calendar_update_admin`
- **tabelas** adicionado (1): `public.business_calendar`

## 2026-11-22 13:16 UTC

- **colunas** adicionado (59): `public.product_variants.supplier_external_id`, `public.products.supplier_external_id`, `public.v_compras_catalogo.color_code`, `public.v_compras_catalogo.color_hex`, `public.v_compras_catalogo.color_id`, `public.v_compras_catalogo.color_name`, `public.v_compras_catalogo.cost_price`, `public.v_compras_catalogo.image_url`, `public.v_compras_catalogo.ipi_rate`, `public.v_compras_catalogo.is_stockout`, `public.v_compras_catalogo.last_stock_update_at`, `public.v_compras_catalogo.lead_time_days`, `public.v_compras_catalogo.min_order_quantity`, `public.v_compras_catalogo.min_order_value`, `public.v_compras_catalogo.min_quantity`, `public.v_compras_catalogo.name`, `public.v_compras_catalogo.ncm_code`, `public.v_compras_catalogo.pim_product_id`, `public.v_compras_catalogo.pim_variant_id`, `public.v_compras_catalogo.price_freshness_threshold_days`, `public.v_compras_catalogo.price_updated_at`, `public.v_compras_catalogo.price_verified_at`, `public.v_compras_catalogo.sale_price`, `public.v_compras_catalogo.size_code`, `public.v_compras_catalogo.sku`, `public.v_compras_catalogo.sku_promo`, `public.v_compras_catalogo.stock_quantity`, `public.v_compras_catalogo.suggested_price`, `public.v_compras_catalogo.supplier_code`, `public.v_compras_catalogo.supplier_external_id`, `public.v_compras_catalogo.supplier_id`, `public.v_compras_catalogo.supplier_name`, `public.v_compras_catalogo.supplier_reference`, `public.v_compras_catalogo.updated_at`, `public.v_compras_catalogo.xbz_stock_reliability_text`, `public.v_compras_precos_faixa.component`, `public.v_compras_precos_faixa.currency`, `public.v_compras_precos_faixa.handling_cost`, `public.v_compras_precos_faixa.hotspot`, `public.v_compras_precos_faixa.location` … (+19)
- **grants** adicionado (9): `public.v_compras_catalogo:anon`, `public.v_compras_catalogo:authenticated`, `public.v_compras_catalogo:service_role`, `public.v_compras_precos_faixa:anon`, `public.v_compras_precos_faixa:authenticated`, `public.v_compras_precos_faixa:service_role`, `public.v_compras_precos_variante:anon`, `public.v_compras_precos_variante:authenticated`, `public.v_compras_precos_variante:service_role`
- **lints** adicionado (3): `view_security_definer:public.v_compras_catalogo`, `view_security_definer:public.v_compras_precos_faixa`, `view_security_definer:public.v_compras_precos_variante`
- **migrations** adicionado (2): `20261121223000_add_supplier_external_id`, `20261122100000_compras_views_canonicas`
- **views** adicionado (3): `public.v_compras_catalogo`, `public.v_compras_precos_faixa`, `public.v_compras_precos_variante`

## 2026-11-22 12:22 UTC

- **functions** alterado (3): `public.create_kit_quote_transactional(_request_id uuid, _quote jsonb, _items jsonb)`, `public.create_quote_transactional(_quote jsonb, _items jsonb)`, `public.fn_check_item_fits(p_packaging_id uuid, p_product_id uuid, p_current_used_liters numeric)`
- **migrations** adicionado (1): `20261121203000_kit_maker_server_revalidation`

## 2026-11-22 00:40 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_25`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_18`

## 2026-11-21 17:15 UTC

- **functions** alterado (3): `public.create_quote_transactional(_quote jsonb, _items jsonb)`, `public.update_quote_transactional(_quote_id uuid, _quote_patch jsonb, _items jsonb, _expected_version integer)`, `public.user_is_org_member(org_id uuid)`
- **migrations** adicionado (1): `20261121120000_fix_quote_rpcs_contract_freight`

## 2026-11-21 16:17 UTC

- **functions** alterado (3): `public.create_quote_transactional(_quote jsonb, _items jsonb)`, `public.update_quote_transactional(_quote_id uuid, _quote_patch jsonb, _items jsonb, _expected_version integer)`, `public.user_is_org_member(org_id uuid)`
- **migrations** adicionado (1): `20261121000000_quote_rpcs_freight_plan`

## 2026-11-21 15:16 UTC

- **colunas** adicionado (3): `public.quotes.freight_mix_mode`, `public.quotes.freight_plan`, `public.quotes.show_freight_plan_to_client`
- **constraints** adicionado (2): `public.quotes.quotes_freight_mix_mode_check`, `public.quotes.quotes_freight_plan_shape_check`

## 2026-11-21 02:22 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_24`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_17`

## 2026-11-20 19:16 UTC

- **colunas** adicionado (8): `public.quote_comments.content`, `public.quote_comments.created_at`, `public.quote_comments.id`, `public.quote_comments.is_edited`, `public.quote_comments.parent_id`, `public.quote_comments.quote_id`, `public.quote_comments.updated_at`, `public.quote_comments.user_id`
- **constraints** adicionado (7): `public.quote_comments.quote_comments_content_length_check`, `public.quote_comments.quote_comments_id_quote_id_key`, `public.quote_comments.quote_comments_not_self_parent_check`, `public.quote_comments.quote_comments_parent_quote_fkey`, `public.quote_comments.quote_comments_pkey`, `public.quote_comments.quote_comments_quote_id_fkey`, `public.quote_comments.quote_comments_user_id_fkey`
- **functions** adicionado (1): `public.enforce_quote_comment_mutation()`
- **grants** adicionado (2): `public.quote_comments:authenticated`, `public.quote_comments:service_role`
- **indexes** adicionado (5): `public.quote_comments_id_quote_id_key`, `public.quote_comments_parent_quote_idx`, `public.quote_comments_pkey`, `public.quote_comments_quote_created_id_idx`, `public.quote_comments_user_id_idx`
- **migrations** adicionado (1): `20261120180000_restore_quote_comments_scoped_threads`
- **policies (RLS)** adicionado (4): `public.quote_comments.quote_comments_delete_own_visible_quote`, `public.quote_comments.quote_comments_insert_own_visible_quote`, `public.quote_comments.quote_comments_select_visible_quote`, `public.quote_comments.quote_comments_update_own_visible_quote`
- **tabelas** adicionado (1): `public.quote_comments`
- **triggers** adicionado (1): `public.quote_comments.quote_comments_enforce_mutation`

## 2026-11-20 17:15 UTC

- **functions** alterado (1): `public.update_quote_transactional(_quote_id uuid, _quote_patch jsonb, _items jsonb, _expected_version integer)`

## 2026-11-20 16:18 UTC

- **functions** alterado (2): `public.is_admin()`, `public.is_admin(_user_id uuid)`

## 2026-11-20 12:24 UTC

- **functions** adicionado (1): `public.fn_auto_assign_org_on_profile()`
- **functions** alterado (2): `public.fn_grant_default_role_on_profile()`, `public.user_is_org_member(org_id uuid)`
- **lints** removido (5): `view_security_definer:public.v_kit_component_media_public`, `view_security_definer:public.v_product_compositions_public`, `view_security_definer:public.v_product_tags_public`, `view_security_definer:public.v_suppliers_public`, `view_security_definer:public.v_tabela_preco_gravacao_oficial_public`
- **migrations** adicionado (2): `20261118172500_security_invoker_views_p06_parcial`, `20261119103000_onboarding_auto_assign_org_reemissao`
- **triggers** adicionado (1): `public.profiles.trg_auto_assign_org`
- **views** alterado (5): `public.v_kit_component_media_public`, `public.v_product_compositions_public`, `public.v_product_tags_public`, `public.v_suppliers_public`, `public.v_tabela_preco_gravacao_oficial_public`

## 2026-11-20 11:18 UTC

- **colunas** alterado (2): `public.freight_settings.default_fill_factor`, `public.freight_settings.updated_by`
- **constraints** adicionado (9): `public.freight_settings.freight_settings_cubic_divisor_correios_range`, `public.freight_settings.freight_settings_cubic_divisor_rodoviario_range`, `public.freight_settings.freight_settings_internal_buffer_days_ceiling`, `public.shipping_boxes.shipping_boxes_code_format`, `public.shipping_boxes.shipping_boxes_max_weight_g_ceiling`, `public.shipping_boxes.shipping_boxes_name_format`, `public.shipping_boxes.shipping_boxes_outer_height_cm_range`, `public.shipping_boxes.shipping_boxes_outer_length_cm_range`, `public.shipping_boxes.shipping_boxes_outer_width_cm_range`
- **functions** adicionado (2): `public.guard_freight_settings_row()`, `public.guard_shipping_boxes_row()`
- **functions** alterado (1): `public.update_updated_at_column()`
- **grants** removido (2): `public.freight_settings:anon`, `public.shipping_boxes:anon`
- **grants** alterado (2): `public.freight_settings:authenticated`, `public.shipping_boxes:authenticated`
- **migrations** adicionado (2): `20261120030000_harden_freight_tables`, `20261120030100_seed_shipping_boxes`
- **policies (RLS)** removido (1): `public.shipping_boxes.shipping_boxes_delete_admin`
- **triggers** adicionado (2): `public.freight_settings.guard_freight_settings_row`, `public.shipping_boxes.guard_shipping_boxes_row`

## 2026-11-20 03:20 UTC

- **colunas** adicionado (1): `public.products.ships_separately`
- **migrations** adicionado (1): `20261120013000_add_products_ships_separately`
- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_23`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_16`

## 2026-11-19 23:16 UTC

- **colunas** adicionado (27): `public.freight_settings.cubic_divisor_correios`, `public.freight_settings.cubic_divisor_rodoviario`, `public.freight_settings.default_fill_factor`, `public.freight_settings.id`, `public.freight_settings.internal_buffer_days`, `public.freight_settings.multi_personalization_rule`, `public.freight_settings.origin_cep`, `public.freight_settings.updated_at`, `public.freight_settings.updated_by`, `public.shipping_boxes.code`, `public.shipping_boxes.created_at`, `public.shipping_boxes.deleted_at`, `public.shipping_boxes.empty_weight_g`, `public.shipping_boxes.fill_factor`, `public.shipping_boxes.id`, `public.shipping_boxes.inner_height_cm`, `public.shipping_boxes.inner_length_cm`, `public.shipping_boxes.inner_width_cm`, `public.shipping_boxes.is_active`, `public.shipping_boxes.max_weight_g`, `public.shipping_boxes.name`, `public.shipping_boxes.outer_height_cm`, `public.shipping_boxes.outer_length_cm`, `public.shipping_boxes.outer_width_cm`, `public.shipping_boxes.sort_order`, `public.shipping_boxes.updated_at`, `public.shipping_boxes.wall_thickness_mm`
- **constraints** adicionado (20): `public.freight_settings.freight_settings_cubic_divisor_correios_check`, `public.freight_settings.freight_settings_cubic_divisor_rodoviario_check`, `public.freight_settings.freight_settings_default_fill_factor_check`, `public.freight_settings.freight_settings_id_check`, `public.freight_settings.freight_settings_internal_buffer_days_check`, `public.freight_settings.freight_settings_multi_personalization_rule_check`, `public.freight_settings.freight_settings_origin_cep_check`, `public.freight_settings.freight_settings_pkey`, `public.freight_settings.freight_settings_updated_by_fkey`, `public.shipping_boxes.shipping_boxes_check`, `public.shipping_boxes.shipping_boxes_empty_weight_g_check`, `public.shipping_boxes.shipping_boxes_fill_factor_check`, `public.shipping_boxes.shipping_boxes_inner_height_positive`, `public.shipping_boxes.shipping_boxes_inner_length_positive`, `public.shipping_boxes.shipping_boxes_inner_width_positive`, `public.shipping_boxes.shipping_boxes_outer_height_cm_check`, `public.shipping_boxes.shipping_boxes_outer_length_cm_check`, `public.shipping_boxes.shipping_boxes_outer_width_cm_check`, `public.shipping_boxes.shipping_boxes_pkey`, `public.shipping_boxes.shipping_boxes_wall_thickness_mm_check`
- **functions** adicionado (3): `public.fn_ema_coverage_stats()`, `public.fn_ruptura_forecast_7_15_30()`, `public.fn_whatif_scenario(p_delta_units_per_sku numeric, p_nivel_filter text, p_supplier_id uuid)`
- **functions** alterado (3): `public.is_admin()`, `public.is_admin(_user_id uuid)`, `public.update_updated_at_column()`
- **grants** adicionado (6): `public.freight_settings:anon`, `public.freight_settings:authenticated`, `public.freight_settings:service_role`, `public.shipping_boxes:anon`, `public.shipping_boxes:authenticated`, `public.shipping_boxes:service_role`
- **indexes** adicionado (4): `public.freight_settings_pkey`, `public.shipping_boxes_active_sort_idx`, `public.shipping_boxes_code_unique_active`, `public.shipping_boxes_pkey`
- **lints** adicionado (1): `fk_without_index:public.freight_settings.freight_settings_updated_by_fkey`
- **migrations** adicionado (3): `20261119213000_create_shipping_boxes`, `20261119213100_create_freight_settings`, `20261119220000_create_ema_sister_functions`
- **policies (RLS)** adicionado (6): `public.freight_settings.freight_settings_select_authenticated`, `public.freight_settings.freight_settings_update_admin`, `public.shipping_boxes.shipping_boxes_delete_admin`, `public.shipping_boxes.shipping_boxes_insert_admin`, `public.shipping_boxes.shipping_boxes_select_authenticated`, `public.shipping_boxes.shipping_boxes_update_admin`
- **tabelas** adicionado (2): `public.freight_settings`, `public.shipping_boxes`
- **triggers** adicionado (2): `public.freight_settings.set_freight_settings_updated_at`, `public.shipping_boxes.set_shipping_boxes_updated_at`

## 2026-11-19 22:16 UTC

- **functions** adicionado (1): `public.fn_variant_sparkline(p_variant_id uuid, p_days integer)`
- **functions** alterado (1): `public.fn_ema_kpi_by_level(p_preferred_only boolean)`
- **migrations** adicionado (1): `20261119212000_fix_f12_sparkline_ema_kpi`

## 2026-11-19 16:19 UTC

- **functions** alterado (1): `public.set_updated_at()`

## 2026-11-19 15:18 UTC

- **migrations** adicionado (1): `20261119094500_reafirma_revogacoes_anteriores_ao_baseline`

## 2026-11-19 11:17 UTC

- **cron jobs** alterado (7): `209:connections-health-check`, `211:connections-auto-test`, `212:refresh-mv-supplier-reliability`, `222:backfill-image-dimensions`, `242:generate-blurhashes`, `243:hash-product-images`, `281:pgrst-schema-reload`
- **functions** alterado (8): `public.confirm_notifications_dispatched(p_ids uuid[])`, `public.fn_backfill_queue_reap_stuck(p_stuck_minutes integer, p_max_attempts integer)`, `public.fn_detect_recurring_errors_last_hour(_min_occurrences integer)`, `public.fn_global_search(p_term text, p_limit integer, p_types text[])`, `public.fn_notify_user(_target_user_id uuid, _title text, _message text, _type text, _category text, _action_url text, _metadata jsonb)`, `public.get_quote_token_public(_token text)`, `public.registrar_entrada_estoque(p_variant_sku character varying, p_quantity integer, p_unit_cost numeric, p_supplier_name character varying, p_document_number character varying, p_notes text, p_user_id uuid)`, `public.registrar_saida_estoque(p_variant_sku character varying, p_quantity integer, p_movement_type character varying, p_document_number character varying, p_notes text, p_user_id uuid, p_allow_negative boolean)`
- **migrations** adicionado (3): `20261022000000_revoke_fn_backfill_queue_reap_stuck_public_grant`, `20261022000100_revoke_fn_detect_recurring_errors_public_grant`, `20261114120000_cron004_reduz_frequencia_jobs_ociosos`

## 2026-11-19 10:18 UTC

- **colunas** adicionado (14): `public.endomarketing_themes.created_at`, `public.endomarketing_themes.display_order`, `public.endomarketing_themes.id`, `public.endomarketing_themes.is_active`, `public.endomarketing_themes.name`, `public.endomarketing_themes.slug`, `public.endomarketing_themes.updated_at`, `public.product_endomarketing.created_at`, `public.product_endomarketing.id`, `public.product_endomarketing.is_active`, `public.product_endomarketing.product_id`, `public.product_endomarketing.source`, `public.product_endomarketing.theme_id`, `public.product_endomarketing.updated_at`
- **constraints** adicionado (8): `public.endomarketing_themes.endomarketing_themes_name_key`, `public.endomarketing_themes.endomarketing_themes_pkey`, `public.endomarketing_themes.endomarketing_themes_slug_key`, `public.product_endomarketing.product_endomarketing_pkey`, `public.product_endomarketing.product_endomarketing_product_id_fkey`, `public.product_endomarketing.product_endomarketing_source_check`, `public.product_endomarketing.product_endomarketing_theme_id_fkey`, `public.product_endomarketing.uq_product_endomarketing`
- **functions** alterado (1): `public.set_updated_at()`
- **grants** adicionado (4): `public.endomarketing_themes:authenticated`, `public.endomarketing_themes:service_role`, `public.product_endomarketing:authenticated`, `public.product_endomarketing:service_role`
- **indexes** adicionado (6): `public.endomarketing_themes_name_key`, `public.endomarketing_themes_pkey`, `public.endomarketing_themes_slug_key`, `public.idx_product_endomarketing_theme_id`, `public.product_endomarketing_pkey`, `public.uq_product_endomarketing`
- **migrations** adicionado (1): `20261113140000_marketing_tab_links_rls_and_endomarketing`
- **policies (RLS)** adicionado (12): `public.endomarketing_themes.endomarketing_themes_auth_read`, `public.product_commemorative_dates.pcd_oa_del`, `public.product_commemorative_dates.pcd_oa_ins`, `public.product_commemorative_dates.pcd_oa_read_all`, `public.product_commemorative_dates.pcd_oa_upd`, `public.product_endomarketing.product_endomarketing_auth_read`, `public.product_endomarketing.product_endomarketing_oa_del`, `public.product_endomarketing.product_endomarketing_oa_ins`, `public.product_endomarketing.product_endomarketing_oa_upd`, `public.product_target_audiences.pta_oa_del`, `public.product_target_audiences.pta_oa_ins`, `public.product_target_audiences.pta_oa_upd`
- **tabelas** adicionado (2): `public.endomarketing_themes`, `public.product_endomarketing`
- **triggers** adicionado (2): `public.endomarketing_themes.set_updated_at_trigger`, `public.product_endomarketing.set_updated_at_trigger`

## 2026-11-19 09:19 UTC

- **migrations** adicionado (1): `20261119081500_elevenlabs_credential_reemissao`

## 2026-11-19 08:22 UTC

- **migrations** adicionado (1): `20261119073000_supplier_stricker_rls_deny_all_reemissao`
- **policies (RLS)** adicionado (17): `supplier_stricker.canceled_products.deny_all`, `supplier_stricker.category_mappings.deny_all`, `supplier_stricker.colors.deny_all`, `supplier_stricker.customization_options.deny_all`, `supplier_stricker.customization_tables.deny_all`, `supplier_stricker.optionals.deny_all`, `supplier_stricker.product_types.deny_all`, `supplier_stricker.products.deny_all`, `supplier_stricker.stg_colors.deny_all`, `supplier_stricker.stg_customizations.deny_all`, `supplier_stricker.stg_images.deny_all`, `supplier_stricker.stg_optionals.deny_all`, `supplier_stricker.stg_product_types.deny_all`, `supplier_stricker.stg_products.deny_all`, `supplier_stricker.stg_stock.deny_all`, `supplier_stricker.stocks.deny_all`, `supplier_stricker.sync_log.deny_all`
- **tabelas** alterado (17): `supplier_stricker.canceled_products`, `supplier_stricker.category_mappings`, `supplier_stricker.colors`, `supplier_stricker.customization_options`, `supplier_stricker.customization_tables`, `supplier_stricker.optionals`, `supplier_stricker.product_types`, `supplier_stricker.products`, `supplier_stricker.stg_colors`, `supplier_stricker.stg_customizations`, `supplier_stricker.stg_images`, `supplier_stricker.stg_optionals`, `supplier_stricker.stg_product_types`, `supplier_stricker.stg_products`, `supplier_stricker.stg_stock`, `supplier_stricker.stocks`, `supplier_stricker.sync_log`

## 2026-11-19 07:19 UTC

- **functions** adicionado (1): `public.rpc_sales_assistant_candidates(p_ramo_pai_id uuid, p_color_group_ids uuid[], p_price_min numeric, p_price_max numeric, p_limit integer, p_max_per_category integer, p_min_score integer)`
- **migrations** adicionado (2): `20260916202000_e23_force_rls_secret_tables`, `20261115034500_rpc_sales_assistant_candidates`
- **tabelas** alterado (5): `public.external_connections`, `public.integration_credentials`, `public.secret_rotation_log`, `public.step_up_tokens`, `public.user_token_revocations`

## 2026-11-19 06:28 UTC

- **functions** alterado (1): `public.get_quote_token_public(_token text)`
- **lints** removido (1): `rpc_anon_executable:public.get_quote_token_public(_token text)`
- **migrations** adicionado (1): `20261119051500_fix_get_quote_token_public_expiracao_pg_temp`

## 2026-11-19 05:18 UTC

- **migrations** adicionado (1): `20261108235500_restrict_art_files_public_read_to_quotes`
- **policies (RLS)** adicionado (2): `storage.objects.art_files_auth_read`, `storage.objects.art_files_quotes_public_read`
- **policies (RLS)** removido (1): `storage.objects.art_files_public_read`

## 2026-11-19 01:23 UTC

- **functions** adicionado (1): `public.fn_supplier_risk_breakdown(p_preferred_only boolean)`
- **functions** alterado (2): `public.fn_rupture_by_level(p_nivel text, p_limit integer, p_offset integer, p_preferred boolean)`, `public.is_supervisor_or_above(_user_id uuid)`
- **migrations** adicionado (1): `20261118223000_fn_supplier_risk_breakdown`
- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_22`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_15`

## 2026-11-18 15:17 UTC

- **functions** alterado (1): `public.fn_global_search(p_term text, p_limit integer, p_types text[])`
- **lints** removido (1): `rpc_anon_executable:public.fn_global_search(p_term text, p_limit integer, p_types text[])`
- **migrations** adicionado (1): `20261115130300_fn_global_search_clamp_limit_hardened`

## 2026-11-18 12:23 UTC

- **functions** alterado (1): `public.get_edge_functions_base_url()`

## 2026-11-18 04:20 UTC

- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_14`

## 2026-11-18 02:23 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_21`

## 2026-11-17 13:22 UTC

- **functions** alterado (1): `public.fn_get_rupture_alerts()`

## 2026-11-17 09:20 UTC

- **lints** removido (1): `view_security_definer:public.v_product_properties_public`
- **migrations** adicionado (1): `20261117073000_p06_security_invoker_v_product_properties_public`
- **views** alterado (1): `public.v_product_properties_public`

## 2026-11-17 08:22 UTC

- **functions** alterado (2): `public.fn_product_active_for_rls(p_id uuid)`, `public.user_belongs_to_org(org_id uuid)`

## 2026-11-17 07:19 UTC

- **grants** alterado (1): `public.color_synonym_map:anon`
- **migrations** adicionado (1): `20261101000002_revoke_anon_color_synonym_map_p15`
- **policies (RLS)** removido (1): `public.color_synonym_map.rls_anon_read_color_synonym_map`

## 2026-11-17 02:24 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_20`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_13`

## 2026-11-16 22:16 UTC

- **cron jobs** alterado (1): `234:refresh-all-materialized-views`
- **migrations** adicionado (1): `20261114120100_cron005_refresh_all_mvs_diario_timeout_real`

## 2026-11-16 10:21 UTC

- **functions** alterado (106): `public.fn_audit_role_changes()`, `public.fn_auto_classify_kit_product()`, `public.fn_auto_classify_packing()`, `public.fn_auto_classify_product_image()`, `public.fn_auto_criar_equivalencia_spot()`, `public.fn_auto_link_eco_material()`, `public.fn_auto_link_feminine_color()`, `public.fn_auto_set_same_supplier()`, `public.fn_auto_vincular_cor_variante()`, `public.fn_block_unauthorized_product_deactivation()`, `public.fn_category_copywriting_updated()`, `public.fn_color_equiv_clear_primary_on_inactive()`, `public.fn_color_equiv_ensure_primary()`, `public.fn_color_equiv_ensure_primary_stmt()`, `public.fn_cor_generate_slug()`, `public.fn_cor_updated_at()`, `public.fn_custom_kits_sync_user_id()`, `public.fn_dar_check_valid_until_future()`, `public.fn_dar_set_snapshot_hash()`, `public.fn_enforce_inactive_variant_zero_stock()`, `public.fn_ensure_single_primary_image()`, `public.fn_force_user_logout()`, `public.fn_hex_to_rgb()`, `public.fn_image_types_check_constraint_reminder()`, `public.fn_inherit_techniques_from_material()`, `public.fn_kit_component_calc_circumference()`, `public.fn_kit_component_inherit_personalization()`, `public.fn_kit_print_area_normalizar_eixos()`, `public.fn_log_login_attempt()`, `public.fn_log_price_change()`, `public.fn_log_step_up_event()`, `public.fn_normalize_image_format()`, `public.fn_normalize_source_supplier()`, `public.fn_normalize_source_supplier_videos()`, `public.fn_order_items_calc_subtotal()`, `public.fn_orders_sync_seller()`, `public.fn_pad_sync_status()`, `public.fn_pbd_before_write()`, `public.fn_pbd_block_system_delete()`, `public.fn_pipeline_steps_updated_at()` … (+66)
- **migrations** adicionado (1): `20261115130200_sec001_revoke_anon_execute_trigger_functions`

## 2026-11-16 03:22 UTC

- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_12`

## 2026-11-16 00:44 UTC

- **migrations** adicionado (1): `20261115230000_ai_function_routing_mockup_assistant`
- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_19`

## 2026-11-15 16:17 UTC

- **functions** alterado (6): `public.fn_anon_insert_rate_guard()`, `public.fn_cron_safe_run(p_key bigint, p_sql text, p_timeout_ms integer, p_job_label text)`, `public.fn_get_stock_notification_counts(p_since date)`, `public.fn_global_search(p_term text, p_limit integer, p_types text[])`, `public.fn_product_market_intelligence(p_product_id uuid, p_days integer)`, `public.refresh_all_materialized_views()`

## 2026-11-15 02:57 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_18`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_11`

## 2026-11-15 02:47 UTC

- **functions** alterado (4): `public.confirm_notifications_dispatched(p_ids uuid[])`, `public.fn_notify_user(_target_user_id uuid, _title text, _message text, _type text, _category text, _action_url text, _metadata jsonb)`, `public.registrar_entrada_estoque(p_variant_sku character varying, p_quantity integer, p_unit_cost numeric, p_supplier_name character varying, p_document_number character varying, p_notes text, p_user_id uuid)`, `public.registrar_saida_estoque(p_variant_sku character varying, p_quantity integer, p_movement_type character varying, p_document_number character varying, p_notes text, p_user_id uuid, p_allow_negative boolean)`
- **migrations** adicionado (1): `20260917061500_e18_revoke_authenticated_authz_gaps`

## 2026-11-15 01:59 UTC

- **functions** alterado (1): `public.set_updated_at()`

## 2026-11-15 01:28 UTC

- **functions** alterado (1): `public.get_quote_token_public(_token text)`

## 2026-11-14 23:47 UTC

- **colunas** adicionado (4): `public.crm_seller_identity_links.auth_user_id`, `public.crm_seller_identity_links.created_at`, `public.crm_seller_identity_links.crm_seller_id`, `public.crm_seller_identity_links.link_source`
- **constraints** adicionado (5): `public.crm_seller_identity_links.crm_seller_identity_links_auth_user_id_fkey`, `public.crm_seller_identity_links.crm_seller_identity_links_crm_seller_id_check`, `public.crm_seller_identity_links.crm_seller_identity_links_crm_seller_id_key`, `public.crm_seller_identity_links.crm_seller_identity_links_link_source_check`, `public.crm_seller_identity_links.crm_seller_identity_links_pkey`
- **grants** adicionado (1): `public.crm_seller_identity_links:service_role`
- **indexes** adicionado (2): `public.crm_seller_identity_links_crm_seller_id_key`, `public.crm_seller_identity_links_pkey`
- **lints** adicionado (1): `rls_no_policies:public.crm_seller_identity_links`
- **migrations** adicionado (1): `20261107134429_create_crm_seller_identity_links`
- **tabelas** adicionado (1): `public.crm_seller_identity_links`

## 2026-11-14 22:27 UTC

- **policies (RLS)** alterado (6): `public.order_items.order_items_insert`, `public.order_items.order_items_select`, `public.order_items.order_items_update`, `public.orders.orders_insert`, `public.orders.orders_select`, `public.orders.orders_update`

## 2026-11-14 22:18 UTC

- **lints** adicionado (6): `policy_auth_fn_not_wrapped:public.order_items.order_items_insert`, `policy_auth_fn_not_wrapped:public.order_items.order_items_select`, `policy_auth_fn_not_wrapped:public.order_items.order_items_update`, `policy_auth_fn_not_wrapped:public.orders.orders_insert`, `policy_auth_fn_not_wrapped:public.orders.orders_select`, `policy_auth_fn_not_wrapped:public.orders.orders_update`
- **migrations** adicionado (2): `20261114170845_fix_workspace_notifications_insert_policy_reapply`, `20261114170921_fix_rls_orders_order_items_seller_scope`
- **policies (RLS)** adicionado (1): `public.workspace_notifications.Authenticated can insert own notifications`
- **policies (RLS)** removido (1): `public.workspace_notifications.Authenticated can insert notifications for valid users`

## 2026-11-14 20:13 UTC

- **colunas** adicionado (1): `public.user_known_devices.is_trusted`
- **indexes** adicionado (7): `public.idx_crm_callback_events_type`, `public.idx_fit_expires_at`, `public.idx_stock_snapshots_variant_supplier`, `public.idx_token_revocations_expires`, `public.idx_token_revocations_jti`, `public.idx_webhook_delivery_locks_claimed_at`, `public.idx_workspace_notifications_category`
- **migrations** adicionado (2): `20261114014100_idx_fk_stock_and_missing_perf_indexes`, `20261114031000_fix_user_known_devices_is_trusted`

## 2026-11-14 19:56 UTC

- **migrations** adicionado (362): `20260511235900_`, `20260512000000_`, `20260525232003_`, `20260526103000_`, `20260526141234_`, `20260526200904_`, `20260526201213_`, `20260526201551_`, `20260526210100_`, `20260526210206_`, `20260526220000_`, `20260527120000_`, `20260527164916_`, `20260527200232_`, `20260527200532_`, `20260527214038_`, `20260527214425_`, `20260527214510_`, `20260527214617_`, `20260528102501_`, `20260528102502_`, `20260529145000_`, `20260529150000_`, `20260529150200_`, `20260530001500_`, `20260530030000_`, `20260530150000_`, `20260530160000_`, `20260530170000_`, `20260531120000_`, `20260531135255_`, `20260531211352_`, `20260531220000_`, `20260601000001_`, `20260601104248_`, `20260601140000_`, `20260601140100_`, `20260601140841_`, `20260602020000_`, `20260602030000_` … (+322)

## 2026-11-14 19:26 UTC

- **functions** alterado (6): `public.can_view_all_sales()`, `public.convert_quote_to_order(p_quote_id uuid, p_seller_id uuid, p_organization_id uuid)`, `public.fn_notify_user(_target_user_id uuid, _title text, _message text, _type text, _category text, _action_url text, _metadata jsonb)`, `public.get_user_org_ids(_user_id uuid)`, `public.has_role(_user_id uuid, _role app_role)`, `public.user_is_org_member(org_id uuid)`

## 2026-11-14 17:39 UTC

- **indexes** adicionado (7): `public.idx_stock_notes_created_by`, `public.idx_stock_notes_supplier_id`, `public.idx_stock_snapshots_product_id`, `public.idx_stock_snapshots_supplier_branch_id`, `public.idx_stock_snapshots_supplier_id`, `public.idx_stock_snapshots_variant_id`, `public.idx_stock_snapshots_variant_supplier_source_id`
- **lints** removido (10): `fk_without_index:public.stock_notes.stock_notes_created_by_fkey`, `fk_without_index:public.stock_notes.stock_notes_supplier_id_fkey`, `fk_without_index:public.stock_snapshots.stock_snapshots_product_id_fkey`, `fk_without_index:public.stock_snapshots.stock_snapshots_supplier_branch_id_fkey`, `fk_without_index:public.stock_snapshots.stock_snapshots_supplier_id_fkey`, `fk_without_index:public.stock_snapshots.stock_snapshots_variant_id_fkey`, `fk_without_index:public.stock_snapshots.stock_snapshots_variant_supplier_source_id_fkey`, `policy_auth_fn_not_wrapped:public.stock_notes.stock_notes_delete_own`, `policy_auth_fn_not_wrapped:public.stock_notes.stock_notes_insert_own`, `policy_auth_fn_not_wrapped:public.stock_notes.stock_notes_update_own`
- **policies (RLS)** alterado (3): `public.stock_notes.stock_notes_delete_own`, `public.stock_notes.stock_notes_insert_own`, `public.stock_notes.stock_notes_update_own`

## 2026-11-14 11:38 UTC

- **functions** adicionado (1): `public.request_password_reset(p_email text)`
- **functions** alterado (3): `public.audit_security_definer_acl()`, `public.fn_admin_sync_external_connections()`, `public.is_dev(_user_id uuid)`
- **lints** adicionado (1): `rpc_anon_executable:public.request_password_reset(p_email text)`
- **migrations** adicionado (3): `20261112120700_fix_grant_fn_admin_sync_external_connections`, `20261112120800_query_telemetry_delete_dev_policy`, `20261112120900_fix_password_reset_request_rpc_anon`
- **policies (RLS)** adicionado (1): `public.query_telemetry.query_telemetry_delete_dev`

## 2026-11-14 11:28 UTC

- **functions** adicionado (3): `public.admin_execute_role_migration_batch(_label text, _reason text, _items jsonb, _dry_run boolean)`, `public.fn_dev_medallion_health()`, `public.fn_insights_cache_count(p_function_name text, p_since timestamp with time zone)`
- **functions** alterado (8): `public.can_view_telemetry(_user_id uuid)`, `public.claim_next_optimization()`, `public.complete_optimization(_id uuid, _status text, _notes text, _guardrail_status text, _result jsonb, _error text)`, `public.enqueue_optimization(_title text, _description text, _category text, _priority integer)`, `public.execute_role_migration_batch(_label text, _reason text, _items jsonb, _dry_run boolean)`, `public.has_role(_user_id uuid, _role app_role)`, `public.is_dev(_user_id uuid)`, `public.reset_optimization_queue(_only_running boolean)`
- **grants** adicionado (1): `public.v_kill_switch_hits_summary:authenticated`
- **migrations** adicionado (4): `20261112120300_fix_medallion_health_dev_rpc`, `20261112120400_fn_insights_cache_count`, `20261112120500_fix_optimization_queue_rpcs_dev_access`, `20261112120600_admin_execute_role_migration_batch_rpc`
- **views** alterado (1): `public.v_kill_switch_hits_summary`

## 2026-11-14 11:20 UTC

- **functions** adicionado (3): `public.fn_admin_run_smoke_tests()`, `public.fn_admin_smoke_tests_dashboard()`, `public.fn_get_supplier_reliability()`
- **functions** alterado (15): `public.audit_security_definer_acl()`, `public.can_view_telemetry(_user_id uuid)`, `public.check_telemetry_regression()`, `public.execute_role_migration_batch(_label text, _reason text, _items jsonb, _dry_run boolean)`, `public.fn_admin_sync_external_connections()`, `public.fn_auto_revoke_secdef_public_execute()`, `public.fn_run_and_persist_smoke_tests()`, `public.get_quote_token_public(_token text)`, `public.has_role(_user_id uuid, _role app_role)`, `public.is_admin_or_above(_user_id uuid)`, `public.is_dev(_user_id uuid)`, `public.is_supervisor_or_above(_user_id uuid)`, `public.sync_external_connections_from_credentials()`, `public.sync_external_connections_from_credentials(_trigger_secret_name text, _trigger_op text, _trigger_user_id uuid)`, `public.trg_sync_external_connections()`
- **migrations** adicionado (3): `20261112120000_fix_fn_get_supplier_reliability`, `20261112120100_fix_smoke_tests_dashboard_admin_rpc`, `20261112120200_fix_kill_switch_obs_grant_summary_view`

## 2026-11-14 06:26 UTC

- **cron jobs** removido (1): `268:xbz-image-uploader`
- **functions** alterado (2): `public.fn_cron_safe_run(p_key bigint, p_sql text, p_timeout_ms integer, p_job_label text)`, `public.get_edge_function_secret(_name text)`
- **migrations** adicionado (1): `20261114003000_fix_unschedule_cron_xbz_image_uploader`

## 2026-11-14 05:20 UTC

- **cron jobs** alterado (21): `206:sm-variant-coherence-guard`, `207:sm-stock-guard`, `213:sm-category-enqueue`, `214:sm-category-collect`, `219:sm-url-discover-search`, `224:asia-enqueue-new-products`, `225:spot-relink-family-images`, `234:refresh-all-materialized-views`, `263:sm-url-discover-collect`, `264:sm-site-scrape-auth`, `265:spot-stock-fast-sync`, `266:xbz-enrich-gold-extractors`, `268:xbz-image-uploader`, `269:xbz-site-scrape`, `273:process-pending-products`, `276:sm-site-scrape`, `277:xbz-stock-sync`, `278:asia-image-uploader`, `284:kit-ficha-parse-site`, `285:kit-ficha-fetch`, `58:asia-stock-sync`
- **migrations** adicionado (1): `20261113235800_cron003_reagendamento_noturno_fornecedores`

## 2026-11-14 04:24 UTC

- **migrations** adicionado (1): `20261114040000_fix_authenticator_idle_session_timeout_pgrst_listener`
- **roles** alterado (1): `authenticator`

## 2026-11-14 02:56 UTC

- **indexes** adicionado (1): `public.idx_products_active_created_at_desc`
- **migrations** adicionado (1): `20261113235000_perf_idx_products_active_created_at_desc`

## 2026-11-14 02:34 UTC

- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_10`

## 2026-11-14 00:50 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_17`

## 2026-11-13 18:37 UTC

- **functions** alterado (1): `public.is_admin_or_above(_user_id uuid)`
- **migrations** adicionado (1): `20261112140000_fix_rls_supplier_products_raw_history_p2027`
- **policies (RLS)** adicionado (20): `public.supplier_products_raw_history_p2027_03.hist_all_service`, `public.supplier_products_raw_history_p2027_03.hist_select_admin`, `public.supplier_products_raw_history_p2027_04.hist_all_service`, `public.supplier_products_raw_history_p2027_04.hist_select_admin`, `public.supplier_products_raw_history_p2027_05.hist_all_service`, `public.supplier_products_raw_history_p2027_05.hist_select_admin`, `public.supplier_products_raw_history_p2027_06.hist_all_service`, `public.supplier_products_raw_history_p2027_06.hist_select_admin`, `public.supplier_products_raw_history_p2027_07.hist_all_service`, `public.supplier_products_raw_history_p2027_07.hist_select_admin`, `public.supplier_products_raw_history_p2027_08.hist_all_service`, `public.supplier_products_raw_history_p2027_08.hist_select_admin`, `public.supplier_products_raw_history_p2027_09.hist_all_service`, `public.supplier_products_raw_history_p2027_09.hist_select_admin`, `public.supplier_products_raw_history_p2027_10.hist_all_service`, `public.supplier_products_raw_history_p2027_10.hist_select_admin`, `public.supplier_products_raw_history_p2027_11.hist_all_service`, `public.supplier_products_raw_history_p2027_11.hist_select_admin`, `public.supplier_products_raw_history_p2027_12.hist_all_service`, `public.supplier_products_raw_history_p2027_12.hist_select_admin`
- **tabelas** alterado (10): `public.supplier_products_raw_history_p2027_03`, `public.supplier_products_raw_history_p2027_04`, `public.supplier_products_raw_history_p2027_05`, `public.supplier_products_raw_history_p2027_06`, `public.supplier_products_raw_history_p2027_07`, `public.supplier_products_raw_history_p2027_08`, `public.supplier_products_raw_history_p2027_09`, `public.supplier_products_raw_history_p2027_10`, `public.supplier_products_raw_history_p2027_11`, `public.supplier_products_raw_history_p2027_12`

## 2026-11-13 12:46 UTC

- **functions** alterado (1): `public.get_sitemap_public(p_limit integer, p_offset integer)`
- **migrations** adicionado (1): `20261111191000_restore_get_sitemap_public_anon_execute`

## 2026-11-13 08:50 UTC

- **functions** removido (1): `public.perf002_drop_unused_snapshot_indexes()`
- **functions** alterado (3): `public.get_edge_function_secret(_name text)`, `public.get_sitemap_public(p_limit integer, p_offset integer)`, `public.has_role(_user_id uuid, _role app_role)`
- **migrations** adicionado (2): `20260511235950_add_categories_level_drift`, `20261108223100_drop_perf002_incident_ddl_survivor`

## 2026-11-13 05:01 UTC

- **functions** alterado (1): `public.get_sitemap_public(p_limit integer, p_offset integer)`
- **lints** adicionado (1): `rpc_anon_executable:public.get_sitemap_public(p_limit integer, p_offset integer)`
- **migrations** adicionado (1): `20261112130000_fix_get_sitemap_public_anon_grant`

## 2026-11-13 04:15 UTC

- **colunas** adicionado (18): `public.e2e_cleanup_audit.created_at`, `public.e2e_cleanup_audit.deleted_by_table`, `public.e2e_cleanup_audit.dry_run`, `public.e2e_cleanup_audit.duration_ms`, `public.e2e_cleanup_audit.email`, `public.e2e_cleanup_audit.errors`, `public.e2e_cleanup_audit.id`, `public.e2e_cleanup_audit.ip`, `public.e2e_cleanup_audit.name_filter_prefix`, `public.e2e_cleanup_audit.reason`, `public.e2e_cleanup_audit.seller_id`, `public.e2e_cleanup_audit.seller_scope`, `public.e2e_cleanup_audit.status`, `public.e2e_cleanup_audit.total_deleted`, `public.e2e_cleanup_audit.total_ms`, `public.e2e_cleanup_audit.totals`, `public.e2e_cleanup_audit.user_agent`, `public.e2e_cleanup_audit.user_id`
- **constraints** adicionado (2): `public.e2e_cleanup_audit.e2e_cleanup_audit_pkey`, `public.e2e_cleanup_audit.e2e_cleanup_audit_status_check`
- **grants** adicionado (2): `public.e2e_cleanup_audit:authenticated`, `public.e2e_cleanup_audit:service_role`
- **indexes** adicionado (6): `public.e2e_cleanup_audit_pkey`, `public.idx_e2e_cleanup_audit_created_at`, `public.idx_e2e_cleanup_audit_email`, `public.idx_e2e_cleanup_audit_seller_id`, `public.idx_e2e_cleanup_audit_status`, `public.idx_e2e_cleanup_audit_user_id`
- **migrations** adicionado (1): `20261108001500_reconcile_e2e_cleanup_audit`
- **policies (RLS)** adicionado (1): `public.e2e_cleanup_audit.admins_select_e2e_cleanup_audit`
- **tabelas** adicionado (1): `public.e2e_cleanup_audit`

## 2026-11-13 00:50 UTC

- **functions** adicionado (1): `public.fn_get_rupture_alerts()`
- **functions** alterado (1): `public.is_supervisor_or_above(_user_id uuid)`
- **migrations** adicionado (1): `20261112011000_fix_sb0003_fn_get_rupture_alerts`
- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_16`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_09`

## 2026-11-12 23:03 UTC

- **functions** alterado (1): `public.get_sitemap_public(p_limit integer, p_offset integer)`

## 2026-11-12 11:44 UTC

- **functions** alterado (2): `public.admin_revoke_user_sessions(_user_id uuid)`, `public.has_role(_user_id uuid, _role app_role)`

## 2026-11-12 03:44 UTC

- **colunas** adicionado (70): `public.supplier_products_raw_history_p2027_03.captured_at`, `public.supplier_products_raw_history_p2027_03.content_hash`, `public.supplier_products_raw_history_p2027_03.id`, `public.supplier_products_raw_history_p2027_03.raw_data`, `public.supplier_products_raw_history_p2027_03.raw_id`, `public.supplier_products_raw_history_p2027_03.supplier_id`, `public.supplier_products_raw_history_p2027_03.supplier_reference`, `public.supplier_products_raw_history_p2027_04.captured_at`, `public.supplier_products_raw_history_p2027_04.content_hash`, `public.supplier_products_raw_history_p2027_04.id`, `public.supplier_products_raw_history_p2027_04.raw_data`, `public.supplier_products_raw_history_p2027_04.raw_id`, `public.supplier_products_raw_history_p2027_04.supplier_id`, `public.supplier_products_raw_history_p2027_04.supplier_reference`, `public.supplier_products_raw_history_p2027_05.captured_at`, `public.supplier_products_raw_history_p2027_05.content_hash`, `public.supplier_products_raw_history_p2027_05.id`, `public.supplier_products_raw_history_p2027_05.raw_data`, `public.supplier_products_raw_history_p2027_05.raw_id`, `public.supplier_products_raw_history_p2027_05.supplier_id`, `public.supplier_products_raw_history_p2027_05.supplier_reference`, `public.supplier_products_raw_history_p2027_06.captured_at`, `public.supplier_products_raw_history_p2027_06.content_hash`, `public.supplier_products_raw_history_p2027_06.id`, `public.supplier_products_raw_history_p2027_06.raw_data`, `public.supplier_products_raw_history_p2027_06.raw_id`, `public.supplier_products_raw_history_p2027_06.supplier_id`, `public.supplier_products_raw_history_p2027_06.supplier_reference`, `public.supplier_products_raw_history_p2027_07.captured_at`, `public.supplier_products_raw_history_p2027_07.content_hash`, `public.supplier_products_raw_history_p2027_07.id`, `public.supplier_products_raw_history_p2027_07.raw_data`, `public.supplier_products_raw_history_p2027_07.raw_id`, `public.supplier_products_raw_history_p2027_07.supplier_id`, `public.supplier_products_raw_history_p2027_07.supplier_reference`, `public.supplier_products_raw_history_p2027_08.captured_at`, `public.supplier_products_raw_history_p2027_08.content_hash`, `public.supplier_products_raw_history_p2027_08.id`, `public.supplier_products_raw_history_p2027_08.raw_data`, `public.supplier_products_raw_history_p2027_08.raw_id` … (+30)
- **constraints** adicionado (10): `public.supplier_products_raw_history_p2027_03.supplier_products_raw_history_p2027_03_pkey`, `public.supplier_products_raw_history_p2027_04.supplier_products_raw_history_p2027_04_pkey`, `public.supplier_products_raw_history_p2027_05.supplier_products_raw_history_p2027_05_pkey`, `public.supplier_products_raw_history_p2027_06.supplier_products_raw_history_p2027_06_pkey`, `public.supplier_products_raw_history_p2027_07.supplier_products_raw_history_p2027_07_pkey`, `public.supplier_products_raw_history_p2027_08.supplier_products_raw_history_p2027_08_pkey`, `public.supplier_products_raw_history_p2027_09.supplier_products_raw_history_p2027_09_pkey`, `public.supplier_products_raw_history_p2027_10.supplier_products_raw_history_p2027_10_pkey`, `public.supplier_products_raw_history_p2027_11.supplier_products_raw_history_p2027_11_pkey`, `public.supplier_products_raw_history_p2027_12.supplier_products_raw_history_p2027_12_pkey`
- **grants** adicionado (30): `public.supplier_products_raw_history_p2027_03:anon`, `public.supplier_products_raw_history_p2027_03:authenticated`, `public.supplier_products_raw_history_p2027_03:service_role`, `public.supplier_products_raw_history_p2027_04:anon`, `public.supplier_products_raw_history_p2027_04:authenticated`, `public.supplier_products_raw_history_p2027_04:service_role`, `public.supplier_products_raw_history_p2027_05:anon`, `public.supplier_products_raw_history_p2027_05:authenticated`, `public.supplier_products_raw_history_p2027_05:service_role`, `public.supplier_products_raw_history_p2027_06:anon`, `public.supplier_products_raw_history_p2027_06:authenticated`, `public.supplier_products_raw_history_p2027_06:service_role`, `public.supplier_products_raw_history_p2027_07:anon`, `public.supplier_products_raw_history_p2027_07:authenticated`, `public.supplier_products_raw_history_p2027_07:service_role`, `public.supplier_products_raw_history_p2027_08:anon`, `public.supplier_products_raw_history_p2027_08:authenticated`, `public.supplier_products_raw_history_p2027_08:service_role`, `public.supplier_products_raw_history_p2027_09:anon`, `public.supplier_products_raw_history_p2027_09:authenticated`, `public.supplier_products_raw_history_p2027_09:service_role`, `public.supplier_products_raw_history_p2027_10:anon`, `public.supplier_products_raw_history_p2027_10:authenticated`, `public.supplier_products_raw_history_p2027_10:service_role`, `public.supplier_products_raw_history_p2027_11:anon`, `public.supplier_products_raw_history_p2027_11:authenticated`, `public.supplier_products_raw_history_p2027_11:service_role`, `public.supplier_products_raw_history_p2027_12:anon`, `public.supplier_products_raw_history_p2027_12:authenticated`, `public.supplier_products_raw_history_p2027_12:service_role`
- **indexes** adicionado (10): `public.supplier_products_raw_history_p2027_03_pkey`, `public.supplier_products_raw_history_p2027_04_pkey`, `public.supplier_products_raw_history_p2027_05_pkey`, `public.supplier_products_raw_history_p2027_06_pkey`, `public.supplier_products_raw_history_p2027_07_pkey`, `public.supplier_products_raw_history_p2027_08_pkey`, `public.supplier_products_raw_history_p2027_09_pkey`, `public.supplier_products_raw_history_p2027_10_pkey`, `public.supplier_products_raw_history_p2027_11_pkey`, `public.supplier_products_raw_history_p2027_12_pkey`
- **migrations** adicionado (1): `20261104100000_partitions_supplier_products_raw_history_2027`
- **tabelas** adicionado (10): `public.supplier_products_raw_history_p2027_03`, `public.supplier_products_raw_history_p2027_04`, `public.supplier_products_raw_history_p2027_05`, `public.supplier_products_raw_history_p2027_06`, `public.supplier_products_raw_history_p2027_07`, `public.supplier_products_raw_history_p2027_08`, `public.supplier_products_raw_history_p2027_09`, `public.supplier_products_raw_history_p2027_10`, `public.supplier_products_raw_history_p2027_11`, `public.supplier_products_raw_history_p2027_12`

## 2026-11-12 02:07 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_15`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_08`

## 2026-11-11 18:58 UTC

- **functions** alterado (7): `public.audit_rls_coverage()`, `public.check_ai_quota(_user_id uuid)`, `public.ensure_default_favorite_list(_user_id uuid)`, `public.execute_role_migration_batch(_label text, _reason text, _items jsonb, _dry_run boolean)`, `public.has_role(_user_id uuid, _role app_role)`, `public.increment_kit_template_usage(_template_id uuid)`, `public.record_platform_failure(p_operation text, p_table text, p_rpc_name text, p_duration_ms integer, p_error_message text, p_is_503 boolean, p_is_cold_start boolean, p_retry_count integer)`

## 2026-11-11 01:14 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_14`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_07`

## 2026-11-10 03:16 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_13`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_06`

## 2026-11-09 19:15 UTC

- **functions** alterado (7): `public.audit_rls_coverage()`, `public.check_ai_quota(_user_id uuid)`, `public.ensure_default_favorite_list(_user_id uuid)`, `public.execute_role_migration_batch(_label text, _reason text, _items jsonb, _dry_run boolean)`, `public.has_role(_user_id uuid, _role app_role)`, `public.increment_kit_template_usage(_template_id uuid)`, `public.record_platform_failure(p_operation text, p_table text, p_rpc_name text, p_duration_ms integer, p_error_message text, p_is_503 boolean, p_is_cold_start boolean, p_retry_count integer)`

## 2026-11-09 05:11 UTC

- **functions** alterado (1): `public.fn_check_item_fits(p_packaging_id uuid, p_product_id uuid, p_current_used_liters numeric)`
- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_12`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_05`

## 2026-11-08 21:01 UTC

- **functions** alterado (2): `public.fn_standardize_supplier(p_supplier_id uuid, p_limit integer)`, `public.is_admin_or_above(_user_id uuid)`

## 2026-11-08 05:24 UTC

- **grants** alterado (1): `public.suppliers:authenticated`
- **migrations** adicionado (1): `20261107180000_security_fix_suppliers_authenticated_credential_leak_v2`

## 2026-11-08 04:17 UTC

- **functions** alterado (1): `public.has_role(_user_id uuid, _role app_role)`

## 2026-11-08 00:40 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_11`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_04`

## 2026-11-07 02:05 UTC

- **functions** alterado (1): `public.handle_updated_at()`
- **migrations** adicionado (1): `20261106232045_fix_handle_updated_at_search_path`

## 2026-11-07 01:53 UTC

- **lints** adicionado (1): `view_security_definer:public.vw_system_health_quick`
- **migrations** adicionado (1): `20261101201000_fix_health_view_backup_check`
- **views** alterado (1): `public.vw_system_health_quick`

## 2026-11-07 00:48 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_10`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_03`

## 2026-11-06 16:13 UTC

- **colunas** adicionado (9): `public.stock_notes.created_at`, `public.stock_notes.created_by`, `public.stock_notes.deleted_at`, `public.stock_notes.id`, `public.stock_notes.is_pinned`, `public.stock_notes.note`, `public.stock_notes.supplier_id`, `public.stock_notes.updated_at`, `public.stock_notes.variant_id`
- **constraints** adicionado (4): `public.stock_notes.stock_notes_created_by_fkey`, `public.stock_notes.stock_notes_pkey`, `public.stock_notes.stock_notes_supplier_id_fkey`, `public.stock_notes.stock_notes_variant_id_fkey`
- **functions** adicionado (1): `public.handle_updated_at()`
- **grants** adicionado (3): `public.stock_notes:anon`, `public.stock_notes:authenticated`, `public.stock_notes:service_role`
- **indexes** adicionado (3): `public.stock_notes_active_idx`, `public.stock_notes_pkey`, `public.stock_notes_variant_idx`
- **lints** adicionado (5): `fk_without_index:public.stock_notes.stock_notes_created_by_fkey`, `fk_without_index:public.stock_notes.stock_notes_supplier_id_fkey`, `policy_auth_fn_not_wrapped:public.stock_notes.stock_notes_delete_own`, `policy_auth_fn_not_wrapped:public.stock_notes.stock_notes_insert_own`, `policy_auth_fn_not_wrapped:public.stock_notes.stock_notes_update_own`
- **migrations** adicionado (1): `20261031000000_create_stock_notes`
- **policies (RLS)** adicionado (4): `public.stock_notes.stock_notes_delete_own`, `public.stock_notes.stock_notes_insert_own`, `public.stock_notes.stock_notes_select_authenticated`, `public.stock_notes.stock_notes_update_own`
- **tabelas** adicionado (1): `public.stock_notes`
- **triggers** adicionado (1): `public.stock_notes.set_stock_notes_updated_at`

## 2026-11-06 01:55 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_09`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_02`

## 2026-11-05 07:19 UTC

- **realtime** adicionado (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_08`
- **realtime** removido (1): `supabase_realtime_messages_publication:realtime.messages_2026_11_01`

## 2026-11-04 12:22 UTC

- Snapshot inicial.

