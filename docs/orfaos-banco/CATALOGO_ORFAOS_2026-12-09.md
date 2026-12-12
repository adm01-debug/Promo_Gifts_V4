# Catálogo de funções e tabelas órfãs do banco — 2026-12-09

Regra do dono: nenhuma função ou tabela órfã é descartada. Cada uma ganha UI/código/regra (PR do lote) ou fica documentada como legado/mantida (comentário no próprio banco, migration `20261209220000`).

Definição de órfã: função sem referência por nome em outras funções, views, policies, crons do dump (`supabase/baseline/20261208120000_baseline_schema.sql`), em `src/` e em `supabase/functions/`; tabela sem acesso direto por `.from` em `src/`/edges. Classificação por leitura do corpo e do histórico (agentes), 685 objetos (475 funções, incluindo 58 de gatilho sem gatilho, e 210 tabelas).

## Resumo

| Decisão | Qtde |
|---|---|
| DEPRECAR_COM_COMMENT | 300 |
| DOCUMENTAR_E_MANTER | 182 |
| LIGAR_EM_TELA_EXISTENTE | 114 |
| IMPLEMENTAR_UI_E_CODIGO | 46 |
| PRECISA_DECISAO_DONO | 33 |
| CORRIGIR_SEGURANCA | 10 |

| Classe | Qtde |
|---|---|
| LEGADO_SUPERADO | 314 |
| FEATURE_PARCIAL | 101 |
| ATIVO_INTERNO_NAO_ORFAO | 89 |
| FEATURE_SEM_UI | 83 |
| DIAGNOSTICO_OPS | 75 |
| ARQUIVO_BACKUP | 15 |
| RISCO_SEGURANCA | 8 |

## Objetos

Destino: `#N` = PR que dá UI/código/correção; `comentário` = documentado no banco pela migration 20261209220000; `decisão` = aguarda decisão do dono.

| Objeto | Tipo | Domínio | Classe | Decisão | Prio | Destino |
|---|---|---|---|---|---|---|
| `current_user_role` | funcao | auth/seguranca | RISCO_SEGURANCA | CORRIGIR_SEGURANCA | P2 | #4720 |
| `deactivate_products` | funcao | catalogo | RISCO_SEGURANCA | CORRIGIR_SEGURANCA | P1 | #4733 |
| `enforce_created_by_owner` | fn-gatilho | auth/seguranca | FEATURE_PARCIAL | CORRIGIR_SEGURANCA | P2 | #4733 |
| `fn_rupture_by_level` | funcao | estoque/ruptura | RISCO_SEGURANCA | CORRIGIR_SEGURANCA | P1 | #4720 |
| `is_org_member` | funcao | auth/seguranca (multi-organiza | RISCO_SEGURANCA | CORRIGIR_SEGURANCA | P2 | #4733 |
| `start_step_up_challenge` | funcao | auth/seguranca | RISCO_SEGURANCA | CORRIGIR_SEGURANCA | P2 | #4720 |
| `step_up_challenges` | tabela | auth/seguranca | RISCO_SEGURANCA | CORRIGIR_SEGURANCA | P0 | #4720 |
| `step_up_token_create` | funcao | auth/seguranca | RISCO_SEGURANCA | CORRIGIR_SEGURANCA | P1 | #4720 |
| `verify_step_up_password` | funcao | auth/seguranca | RISCO_SEGURANCA | CORRIGIR_SEGURANCA | P1 | #4720 |
| `xbz_upload_mapping` | tabela | fornecedores/pipeline XBZ (ima | ATIVO_INTERNO_NAO_ORFAO | CORRIGIR_SEGURANCA | P2 | #4727 |
| `_qa_pct_results` | tabela | observabilidade | DIAGNOSTICO_OPS | DEPRECAR_COM_COMMENT | P3 | comentário |
| `analytics_events` | tabela | observabilidade | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `attribute_equivalences` | tabela | fornecedores/pipeline | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `audit_mcp_key_revoke` | fn-gatilho | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `backup_produto_ramo_atividade_20260625` | tabela | catalogo/ramos-atividade | ARQUIVO_BACKUP | DEPRECAR_COM_COMMENT | P3 | comentário |
| `block_ip_temp` | funcao | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `build_full_scope_grants_v` | funcao | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `calculate_quote_item_pricing` | funcao | orcamentos | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `can_approve_discount` | funcao | orcamentos | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `category_relationships` | tabela | catalogo/categorias | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `check_geo_country_allowed` | funcao | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `check_owner_email` | funcao | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `classify_bowl` | funcao | catalogo | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `classify_camiseta` | funcao | catalogo | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `classify_functions_registry` | tabela | catalogo/classificacao | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `classify_product_universal` | funcao | catalogo | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `classify_tech_product` | funcao | catalogo | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `classify_tulipa` | funcao | catalogo | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `classify_xicara` | funcao | catalogo | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `cleanup_expired_favorite_trash` | funcao | favoritos | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `cleanup_expired_public_comparisons` | funcao | comparador | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `cleanup_expired_step_up` | funcao | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `clear_auth_attempts` | funcao | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `clear_user_token_revocations` | funcao | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `cnpj_backfill_audit` | tabela | clientes/cnpj | ARQUIVO_BACKUP | DEPRECAR_COM_COMMENT | P3 | comentário |
| `company_email_patterns` | tabela | crm/prospeccao | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `compare_quote_versions` | funcao | orcamentos | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `consolidate_variant_stock` | funcao | estoque | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `conversation_audit_logs` | tabela | ia/expert-chat | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `conversation_delivery_status` | tabela | ia/expert-chat | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `conversation_event_history` | tabela | ia/expert-chat | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `create_organization_with_owner` | funcao | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P2 | comentário |
| `cron_invoke_edge` | funcao | observabilidade | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `eco_backfill_log_20260625` | tabela | catalogo/ecologia | ARQUIVO_BACKUP | DEPRECAR_COM_COMMENT | P3 | comentário |
| `eco_date_reconcile_log_20260626` | tabela | catalogo/ecologia | ARQUIVO_BACKUP | DEPRECAR_COM_COMMENT | P3 | comentário |
| `enable_step_up_for_user` | funcao | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `enriched_contacts` | tabela | crm | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `enrichment_log` | tabela | crm | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `ensure_single_primary_image` | fn-gatilho | catalogo | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `expert_chat_create_conversation` | funcao | ia/expert-chat | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `expert_chat_get_conversation` | funcao | ia/expert-chat | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `expert_chat_get_messages` | funcao | ia/expert-chat | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `expert_chat_log_event` | funcao | ia/expert-chat | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fill_integration_credential_metadata` | fn-gatilho | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_asia_complete_image_upload` | funcao | fornecedores/pipeline | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_asia_complete_image_upload_batch` | funcao | fornecedores/pipeline | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_asia_ingest_all_pages` | funcao | fornecedores/pipeline | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_asia_legacy_run_cycle` | funcao | fornecedores/pipeline | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_asia_mark_upload_error` | funcao | fornecedores/pipeline | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_audit_role_changes` | fn-gatilho | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_auto_classify_packing` | fn-gatilho | catalogo (embalagem) | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_backfill_eco_links` | funcao | catalogo (ecologia/datas comem | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_backfill_feminine_links` | funcao | catalogo (público-alvo/datas c | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_backfill_product_categories` | funcao | catalogo (categorias) | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_cf_collect_sm_legacy_dispatch` | funcao | imagens/cloudflare | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_cf_collect_sm_legacy_harvest` | funcao | imagens/cloudflare | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_cf_sm_legacy_insert_batch` | funcao | imagens/cloudflare | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_cor_generate_slug` | fn-gatilho | catalogo/cores | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_cor_updated_at` | fn-gatilho | catalogo/cores | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_create_import_batch` | funcao | fornecedores/pipeline | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_create_quote_v3` | funcao | orcamentos | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_cron_guard` | funcao | observabilidade/cron | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_cron_watchdog` | funcao | observabilidade/cron | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_detecta_familia_cor` | funcao | catalogo | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_dryrun_raw_v2` | funcao | fornecedores/pipeline | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_enrich_asia_components_batch` | funcao | kit-maker | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_enrich_pen_categories` | funcao | catalogo | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_extract_optional_packaging_ref` | funcao | kit-maker | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_finish_import_batch` | funcao | fornecedores/pipeline | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_force_user_logout` | fn-gatilho | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_format_capacity_display` | funcao | catalogo | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_generate_category_jsonld` | funcao | seo | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_get_asia_product_dims_for_kit` | funcao | fornecedores/pipeline | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_get_cf_account_id` | funcao | fornecedores/pipeline | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_get_cf_api_token` | funcao | fornecedores/pipeline | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_get_price_by_quantity` | funcao | orcamentos | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_get_product_dates` | funcao | catalogo | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_get_products_with_gift_box` | funcao | catalogo | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_get_sm_session_cookie` | funcao | fornecedores/pipeline | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_get_spot_feb2026_ids` | funcao | fornecedores/pipeline | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_handle_new_user` | fn-gatilho | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_hex_to_rgb` | fn-gatilho | catalogo | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_import_xbz_image` | funcao | fornecedores/pipeline (imagens | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_ingest_asia_hg_batch_debug` | funcao | fornecedores/pipeline (Asia Im | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_ingest_asia_hg_debug_sample` | funcao | fornecedores/pipeline (Asia Im | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_ingest_asia_page` | funcao | fornecedores/pipeline (Asia Im | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_inherit_techniques_from_material` | fn-gatilho | kit-maker (gravacao por area) | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_is_admin_user` | funcao | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_link_cf_image` | funcao | catalogo/midia | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_link_sm_colors_from_title` | funcao | catalogo/cores | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_log_login_attempt` | fn-gatilho | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_log_step_up_event` | fn-gatilho | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_mapear_oficial_para_staging` | funcao | catalogo/gravacao | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_normalize_product_dimensions` | funcao | catalogo/dimensoes | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_normalize_silver_all` | funcao | catalogo/medallion | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_notify_user` | funcao | notificacoes | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_pipeline_complete_step` | funcao | fornecedores/pipeline | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_pipeline_error_step` | funcao | fornecedores/pipeline | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_pipeline_start_step` | funcao | fornecedores/pipeline | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_pipeline_status` | funcao | fornecedores/pipeline | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_process_all_composite_materials` | funcao | catalogo/materiais | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_process_all_products_materials` | funcao | catalogo/materiais | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_process_all_staged_products` | funcao | catalogo/medallion | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_process_staged_product` | funcao | catalogo/medallion | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_process_staging_batch` | funcao | fornecedores/pipeline | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_promote_customization_to_gold` | funcao | fornecedores/pipeline | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P2 | comentário |
| `fn_propagate_category_min_quantity` | funcao | catalogo | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_recalculate_all_sale_prices` | funcao | precos | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_refresh_media_health` | funcao | observabilidade | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_reprocessar_variantes_sem_cor` | funcao | catalogo/cores | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_resolve_color_for_variant` | funcao | catalogo/cores | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_resync_categories_products_count` | funcao | catalogo | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_silver_set_updated_at` | fn-gatilho | catalogo/medallion | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_simular_combo_gravacao_v10` | funcao | orcamentos/gravacao | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_sm_batch_to_silver` | funcao | catalogo/medallion | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_sm_promote_videos_from_site` | funcao | fornecedores/somarcas/video | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_spot_batch_to_silver` | funcao | catalogo/medallion | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_spot_eu_diff_get_refs` | funcao | fornecedores/pipeline (SPOT) | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_spr_history_purge` | funcao | fornecedores/pipeline (retençã | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_stage_product` | funcao | fornecedores/pipeline (staging | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_stage_variant` | funcao | fornecedores/pipeline (staging | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_sync_novelty_to_product` | fn-gatilho | catalogo/novidades | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_sync_stock_bronze_to_gold` | funcao | estoque/pipeline (SPOT) | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_sync_stock_bronze_to_gold_spot` | funcao | estoque/pipeline (SPOT) | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_sync_vss_to_variant` | fn-gatilho | estoque | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_test_guc_visibility` | funcao | banco/depuração | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_trigger_auto_sync_dimensions` | fn-gatilho | catalogo/dimensões | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_trigger_variant_price` | fn-gatilho | orçamentos/preço | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_update_product_dimensions` | funcao | catalogo/dimensões | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P2 | comentário |
| `fn_update_product_search_vector` | fn-gatilho | catalogo/busca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_upsert_stock_to_bronze` | funcao | estoque/pipeline (SPOT) | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_validate_role_change` | fn-gatilho | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_xbz_batch_to_silver` | funcao | fornecedores/pipeline-xbz | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_xbz_enrich_stock` | funcao | fornecedores/pipeline-xbz | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_xbz_populate_images_from_site` | funcao | fornecedores/pipeline-xbz | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P2 | comentário |
| `fn_xbz_stock_fast_sync` | funcao | fornecedores/pipeline-xbz | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `fn_xbz_stock_fast_sync_v2` | funcao | fornecedores/pipeline-xbz | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `force_logout_all_users` | funcao | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `generate_order_number` | fn-gatilho | pedidos | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `generate_order_number_v3` | fn-gatilho | pedidos | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `generate_promo_sku` | funcao | catalogo/sku | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `generate_slug` | funcao | catalogo/seo | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `generate_variant_sku_by_color_code` | funcao | catalogo/sku | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `gerar_resumo_alertas_bitrix` | funcao | fornecedores/pipeline | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `get_active_novelties` | funcao | catalogo | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `get_app_setting` | funcao | observabilidade | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `get_category_breadcrumbs` | funcao | catalogo | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `get_category_children` | funcao | catalogo | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `get_category_path` | funcao | catalogo | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `get_category_siblings` | funcao | catalogo | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `get_category_tree` | funcao | catalogo | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `get_cloudflare_image_url` | funcao | catalogo | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `get_cloudflare_video_embed_url` | funcao | catalogo | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `get_cloudflare_video_hls_url` | funcao | catalogo | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `get_commemorative_dates_by_product` | funcao | catalogo | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `get_commemorative_dates_by_variant` | funcao | catalogo | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `get_image_full_metadata` | funcao | catalogo/midia | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `get_image_url_cdn` | funcao | catalogo/midia | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `get_login_attempts_status` | funcao | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `get_material_types_by_group_id` | funcao | catalogo/materiais | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `get_mcp_key_status` | funcao | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `get_my_grantor_status` | funcao | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `get_pending_images_for_sync` | funcao | catalogo/midia | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `get_price_details` | funcao | orcamentos/preco | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `get_price_table_for_area` | funcao | orcamentos/gravacao | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `get_product_images_by_type` | funcao | catalogo/midia | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `get_product_media_summary` | funcao | catalogo/midia | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `get_product_primary_image` | funcao | catalogo/midia | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `get_product_variants_with_prices` | funcao | catalogo/variantes | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P2 | comentário |
| `get_products_by_category_colors` | funcao | catalogo/cores | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `get_products_for_regeneration` | funcao | ia/catalogo | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `get_products_pending_ai` | funcao | ia/catalogo | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `get_sale_price` | funcao | catalogo/precos | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `get_step_up_user_settings` | funcao | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `get_unprocessed_color_variants` | funcao | catalogo/cores | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `get_unread_count` | funcao | notificacoes | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `get_variant_with_suppliers` | funcao | catalogo/fornecedores | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `get_variants_by_commemorative_date` | funcao | catalogo/calendario | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `guard_mcp_api_keys_writes` | fn-gatilho | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `has_active_step_up_challenge` | funcao | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `insert_or_update_product` | funcao | catalogo/medallion | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P2 | comentário |
| `insert_xbz_image_staging` | funcao | fornecedores/pipeline | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P2 | comentário |
| `is_order_owner` | funcao | orcamentos/pedidos (RLS) | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `is_org_admin` | funcao | auth/seguranca (multi-organiza | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `is_seller_only` | funcao | orcamentos (escopo de vendedor | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `kit_share_tokens` | tabela | kit-maker | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `limit_recently_viewed_products` | fn-gatilho | catalogo (vistos recentemente) | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `limpar_nome_produto_spot` | funcao | catalogo (higiene de nome de p | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `log_mcp_key_revocation` | fn-gatilho | auth/seguranca (chaves MCP, au | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `log_price_change` | fn-gatilho | catalogo/precos (histórico) | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `magazine_add_items_atomic` | funcao | magazine | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `magazine_duplicate_atomic` | funcao | magazine | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `magazine_publish_atomic` | funcao | magazine | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `magazine_remove_items_atomic` | funcao | magazine | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `magazine_reorder_items_atomic` | funcao | magazine | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `magazine_update_metadata_atomic` | funcao | magazine | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `magic_up_audit_changes` | fn-gatilho | mockup/magic-up (auditoria) | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `magic_up_calculate_score` | funcao | mockup/magic-up (score de qual | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `magic_up_create_brand_kit` | funcao | magic-up | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `magic_up_create_campaign` | funcao | magic-up | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `magic_up_get_brand_kit` | funcao | magic-up | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `magic_up_get_campaign` | funcao | magic-up | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `magic_up_get_dashboard` | funcao | magic-up | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `magic_up_increment_metric` | funcao | magic-up | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `magic_up_save_generation` | funcao | magic-up | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `maintain_webhook_metrics` | funcao | observabilidade | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `mark_all_notifications_read` | funcao | notificacoes | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `mark_for_processing_trigger` | fn-gatilho | fornecedores/pipeline | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `mark_notification_read` | funcao | notificacoes | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `mcp_record_access_violation` | funcao | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `move_favorite_to_trash` | fn-gatilho | favoritos | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `move_favorites_to_trash` | funcao | favoritos | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `next_in_step_up_queue` | funcao | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `normalize_product_name` | funcao | catalogo | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `notification_preferences` | tabela | notificacoes | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `ownership_audit` | funcao | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `ownership_check_orphans` | funcao | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `ownership_repair` | funcao | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `parse_supplier_image_filename` | funcao | catalogo/imagens-fornecedor | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `parse_xbz_dimensions` | funcao | fornecedores/pipeline | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `populate_import_staging` | funcao | catalogo/imagens-fornecedor | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `prevent_profile_role_change` | fn-gatilho | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `prevent_role_self_update` | fn-gatilho | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `process_step_up_queue` | funcao | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `process_supplier_product` | funcao | fornecedores/pipeline | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `process_supplier_product_data` | funcao | fornecedores/pipeline | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `process_supplier_products_batch` | funcao | fornecedores/pipeline | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `product_attributes` | tabela | catalogo | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `product_packaging` | tabela | catalogo/embalagens | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `product_packagings` | tabela | catalogo/embalagens | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `product_search_logs` | tabela | busca/analytics | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `purge_favorite_trash_old` | funcao | catalogo/favoritos | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `purge_old_audit_logs` | funcao | observabilidade | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `purge_old_login_attempts` | funcao | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `quote_drafts` | tabela | orcamentos | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `quote_versions` | tabela | orcamentos | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `rate_limit_check` | funcao | observabilidade | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `recalculate_sale_prices` | funcao | catalogo/precos | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `reconcile_cf_image_status` | funcao | catalogo/imagens | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `record_auth_attempt` | funcao | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `refresh_full_scope_grants_view` | funcao | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `refresh_materialized_views` | funcao | observabilidade | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `registrar_entrada_estoque` | funcao | estoque | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `registrar_saida_estoque` | funcao | estoque | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `reset_mockup_credit_limits` | funcao | mockup | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `reset_user_step_up_state` | funcao | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `restore_collection_item_from_trash` | funcao | coleções | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `restore_favorite_item_from_trash` | funcao | favoritos | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `revoke_user_step_up` | funcao | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `rls_matrix_export` | funcao | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `rotate_mcp_key` | funcao | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `save_step_up_audit` | funcao | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `search_queries` | tabela | busca/observabilidade | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `set_is_imported_from_origin` | fn-gatilho | catalogo | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `sincronizar_estoque_spot` | funcao | estoque | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `sm_worker_partitions` | tabela | fornecedores/pipeline (Só Marc | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `standardize_product_name` | funcao | catalogo | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `step_up_challenge_create` | funcao | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `step_up_challenge_verify` | funcao | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `step_up_token_revoke` | funcao | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `store_user_token_revocation` | funcao | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `supplier_attribute_definitions` | tabela | fornecedores/pipeline | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `supplier_field_priority` | tabela | fornecedores/pipeline | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `supplier_subtype_category_map` | tabela | fornecedores/pipeline | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `sync_order_payment_status` | fn-gatilho | pedidos | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `test_classify_batch` | funcao | catalogo | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `tg_magazines_on_publish` | fn-gatilho | magazine | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `tg_set_updated_at` | fn-gatilho | observabilidade/cotacoes | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `track_voice_command` | funcao | ia/voz | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `trg_validate_allowed_techniques` | fn-gatilho | personalizacao/gravacao | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `trigger_auto_classify_product` | fn-gatilho | catalogo/classificacao | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `trigger_gerar_nome_variante` | fn-gatilho | catalogo/variantes | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `trigger_mark_for_processing` | fn-gatilho | fornecedores/pipeline | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `trigger_set_updated_at` | fn-gatilho | infra/utilitario | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `unblock_ip` | funcao | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `update_app_settings_timestamp` | fn-gatilho | infra/utilitario | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `update_categories_updated_at` | fn-gatilho | catalogo/categorias | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `update_notebook_tables_timestamp` | fn-gatilho | catalogo/notebooks | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `update_print_area_images_updated_at` | fn-gatilho | personalizacao/gravacao | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `update_product_images_timestamp` | fn-gatilho | catalogo/imagens | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `update_product_videos_timestamp` | fn-gatilho | catalogo/videos | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `update_staging_updated_at` | fn-gatilho | fornecedores/pipeline | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `update_step_up_user_settings` | funcao | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `user_allowed_ips` | tabela | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `user_favorites` | tabela | favoritos | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `user_filter_presets` | tabela | catalogo | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `validate_discount_approval_status` | fn-gatilho | orcamentos/aprovacao-desconto | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `validate_ip_access_control` | fn-gatilho | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `validate_product_total_percentage` | funcao | catalogo/materiais | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `validate_secret_rotation_action_type` | fn-gatilho | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `variant_commemorative_dates` | tabela | catalogo | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `variation_types` | tabela | catalogo | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `variation_values` | tabela | catalogo | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `vault_delete_secret` | funcao | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `vault_get_secret` | funcao | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `vault_list_secret_names` | funcao | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `vault_set_secret` | funcao | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `verify_user_step_up_required` | funcao | auth/seguranca | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `video_sim_results` | tabela | catalogo/videos (pipeline) | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `voice_command_audit` | fn-gatilho | ia/voz | LEGADO_SUPERADO | DEPRECAR_COM_COMMENT | P3 | comentário |
| `_archive_product_ai_20260626` | tabela | catalogo | ARQUIVO_BACKUP | DOCUMENTAR_E_MANTER | P3 | comentário |
| `_archive_product_seo_20260626` | tabela | seo | ARQUIVO_BACKUP | DOCUMENTAR_E_MANTER | P3 | comentário |
| `_archive_supplier_price_tiers_20260626` | tabela | fornecedores/pipeline | ARQUIVO_BACKUP | DOCUMENTAR_E_MANTER | P3 | comentário |
| `_bkp_kcvs_pre_normalize_20260624` | tabela | kit-maker | ARQUIVO_BACKUP | DOCUMENTAR_E_MANTER | P3 | comentário |
| `_bkp_kit_color_from_name_20260624` | tabela | kit-maker | ARQUIVO_BACKUP | DOCUMENTAR_E_MANTER | P3 | comentário |
| `_bkp_kit_dims_20260619` | tabela | kit-maker | ARQUIVO_BACKUP | DOCUMENTAR_E_MANTER | P2 | comentário |
| `_bkp_kit_packing_type_20260624` | tabela | kit-maker | ARQUIVO_BACKUP | DOCUMENTAR_E_MANTER | P3 | comentário |
| `_bkp_kit_pkg_material_20260624` | tabela | kit-maker | ARQUIVO_BACKUP | DOCUMENTAR_E_MANTER | P3 | comentário |
| `_bkp_orphan_active_variants_20260619` | tabela | estoque | ARQUIVO_BACKUP | DOCUMENTAR_E_MANTER | P2 | comentário |
| `anon_insert_rate` | tabela | auth/seguranca | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `asia_image_import_queue` | tabela | fornecedores/pipeline | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `asia_upload_mapping` | tabela | fornecedores/pipeline | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `binding_colors` | tabela | catalogo/cadernos | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `binding_types` | tabela | catalogo/cadernos | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `category_ancestors` | tabela | catalogo/categorias | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `cf_recon_inflight` | tabela | imagens/cloudflare | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `classify_product_origin` | funcao | catalogo | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `cleanup_discount_test_data` | funcao | orcamentos | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `cm_to_mm` | funcao | catalogo | LEGADO_SUPERADO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `color_equivalences` | tabela | catalogo/cores | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `color_synonym_map` | tabela | catalogo/cores | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `convert_string_to_unit` | funcao | catalogo | LEGADO_SUPERADO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `cover_finishes` | tabela | catalogo/cadernos | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `cover_materials` | tabela | catalogo/cadernos | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `cover_types` | tabela | catalogo/cadernos | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `create_materials_batch` | funcao | catalogo/fornecedores-pipeline | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `dashboard_insights_cache` | tabela | ia/inteligencia-de-mercado | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `debug_automations` | funcao | catalogo/fornecedores-pipeline | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `debug_link_material` | funcao | catalogo/fornecedores-pipeline | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `disable_classify_function` | funcao | catalogo/classificacao | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `e2e_cleanup_rate_limit` | tabela | qa/e2e | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `edge_rate_limits` | tabela | seguranca/rate-limit | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `enable_classify_function` | funcao | catalogo/classificacao | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `extract_xbz_color_code` | funcao | fornecedores/pipeline | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `extract_xbz_material_group` | funcao | fornecedores/pipeline | FEATURE_PARCIAL | DOCUMENTAR_E_MANTER | P3 | comentário |
| `extract_xbz_materials_array` | funcao | fornecedores/pipeline | FEATURE_PARCIAL | DOCUMENTAR_E_MANTER | P3 | comentário |
| `extract_xbz_product_code` | funcao | fornecedores/pipeline | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `feminine_color_config` | tabela | catalogo | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_asia_find_not_found` | funcao | fornecedores/pipeline | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_asia_fix_multi_main_images` | funcao | fornecedores/pipeline | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_asia_monitor_variants` | funcao | fornecedores/pipeline | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_asia_stock_fast_sync` | funcao | fornecedores/pipeline (estoque | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_backfill_asia_properties` | funcao | fornecedores/pipeline (proprie | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_backfill_is_thermal` | funcao | catalogo (atributos) | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_batch_extract_materials_from_name` | funcao | catalogo (materiais) | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_batch_populate_packing` | funcao | catalogo (embalagem) | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_bronze_mark_absent` | funcao | fornecedores/pipeline (descont | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_cf_recon_collect` | funcao | imagens/cloudflare | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_cf_recon_dispatch` | funcao | imagens/cloudflare | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_check_rowtype_staleness` | funcao | banco/qualidade-dev | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_decompose_kit_from_ficha` | funcao | kit-maker | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_dryrun_standardize_supplier` | funcao | fornecedores/pipeline | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_extract_item_dims_xbz_from_bronze` | funcao | kit-maker | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_extract_pkg_dims_from_bronze` | funcao | kit-maker | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_get_image_upload_queue` | funcao | fornecedores/pipeline | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_ingest_asia_hg_batch` | funcao | fornecedores/pipeline (Asia Im | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_ingest_colors_batch` | funcao | fornecedores/pipeline (cores S | FEATURE_PARCIAL | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_ingest_customization_options_batch` | funcao | fornecedores/pipeline (persona | FEATURE_PARCIAL | DOCUMENTAR_E_MANTER | P2 | comentário |
| `fn_ingest_supplier_raw` | funcao | fornecedores/pipeline (porta B | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_ingestion_run_close` | funcao | fornecedores/pipeline (contrat | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_ingestion_run_open` | funcao | fornecedores/pipeline (contrat | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_is_bulk_import_mode` | funcao | fornecedores/pipeline (helper  | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_kit_from_ficha` | funcao | kit-maker (composicao por fich | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_kit_material_reconcile` | funcao | kit-maker (material das pecas) | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_link_asia_colors_from_bronze` | funcao | catalogo/cores (Asia Import) | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_parse_kit_page_dimensions` | funcao | kit-maker | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_process_all_kit_component_enrichments` | funcao | kit-maker | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_recalculate_all_stock` | funcao | estoque | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_refresh_sub_brand_counts` | funcao | catalogo | FEATURE_PARCIAL | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_refresh_supplier_sync_telemetry` | funcao | fornecedores/pipeline | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_repair_canonical_chains` | funcao | catalogo/imagens | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_resync_full_path_readable` | funcao | catalogo | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_resync_product_media` | funcao | catalogo/imagens | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_run_schema_drift_check` | funcao | observabilidade | LEGADO_SUPERADO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_sm_category_seed` | funcao | fornecedores/somarcas | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_sm_populate_colors` | funcao | fornecedores/somarcas/cores | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P2 | comentário |
| `fn_sm_populate_videos_from_site` | funcao | fornecedores/somarcas/video | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P2 | comentário |
| `fn_spot_detect_new_images` | funcao | fornecedores/spot/imagens | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_spot_direct_prices_gold` | funcao | fornecedores/spot/preco | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_spot_direct_stock_gold` | funcao | fornecedores/spot/estoque | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_sync_all_is_new` | funcao | catalogo/novidades | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_sync_asia_colors` | funcao | fornecedores/pipeline (ASIA, c | FEATURE_PARCIAL | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_sync_products_videos_cache` | funcao | catalogo/vídeos | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_test_dimension_parsers` | funcao | catalogo/qualidade de dados (d | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_xbz_enrich_stock_batch` | funcao | fornecedores/pipeline-xbz | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P2 | comentário |
| `fn_xbz_extract_min_quantity` | funcao | fornecedores/pipeline-xbz | LEGADO_SUPERADO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_xbz_link_images_to_colors` | funcao | fornecedores/pipeline-xbz | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `fn_xbz_parse_price` | funcao | fornecedores/pipeline-xbz | LEGADO_SUPERADO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `g_to_kg` | funcao | kit-maker/unidades | LEGADO_SUPERADO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `get_active_step_up_tokens` | funcao | auth/seguranca | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `get_classify_functions` | funcao | catalogo | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `get_supplier_code` | funcao | fornecedores | LEGADO_SUPERADO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `get_user_role_history` | funcao | auth/seguranca | FEATURE_SEM_UI | DOCUMENTAR_E_MANTER | P3 | comentário |
| `get_vault_secret` | funcao | auth/seguranca | LEGADO_SUPERADO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `get_webhook_delivery_summary` | funcao | observabilidade | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `has_permission` | funcao | auth/rbac | FEATURE_SEM_UI | DOCUMENTAR_E_MANTER | P3 | comentário |
| `hex_to_color_name` | funcao | catalogo/cores | LEGADO_SUPERADO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `image_backfill_queue` | tabela | catalogo/imagens | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `image_types` | tabela | catalogo | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `import_pipeline_steps` | tabela | fornecedores/pipeline | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `ingestion_run_log` | tabela | fornecedores/pipeline | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `insert_cloudflare_video` | funcao | catalogo/midia | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `kg_to_g` | funcao | catalogo (normalização de unid | LEGADO_SUPERADO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `kit_component_enrichment_raw` | tabela | kit-maker/pipeline | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `kit_component_ficha_staging` | tabela | kit-maker/pipeline | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `kit_component_padronizacao` | tabela | kit-maker/pipeline | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `kit_component_variant_skus` | tabela | kit-maker/pipeline | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `kit_ficha_session_log` | tabela | kit-maker/pipeline | ARQUIVO_BACKUP | DOCUMENTAR_E_MANTER | P3 | comentário |
| `kit_save_requests` | tabela | kit-maker | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `kit_typical_dims` | tabela | kit-maker/pipeline | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `l_to_ml` | funcao | catalogo (normalização de unid | LEGADO_SUPERADO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `m_to_cm` | funcao | catalogo (normalização de unid | LEGADO_SUPERADO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `magazine_duplicate_requests` | tabela | magazine | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `magazine_templates_catalog` | tabela | magazine | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `magazine_view_rollup_watermark` | tabela | magazine | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `material_equivalences` | tabela | catalogo/materiais | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `material_reconcile_log_20260626` | tabela | catalogo/materiais | ARQUIVO_BACKUP | DOCUMENTAR_E_MANTER | P3 | comentário |
| `material_variations` | tabela | catalogo/materiais | FEATURE_PARCIAL | DOCUMENTAR_E_MANTER | P3 | comentário |
| `mcp_kv` | tabela | auth/seguranca | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `mcp_sessions` | tabela | auth/seguranca | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `ml_to_l` | funcao | catalogo | LEGADO_SUPERADO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `mm_to_cm` | funcao | catalogo | LEGADO_SUPERADO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `mockup_credit_transactions` | tabela | mockup | LEGADO_SUPERADO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `mockup_credits` | tabela | mockup | LEGADO_SUPERADO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `mockup_generation_jobs` | tabela | mockup | LEGADO_SUPERADO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `ncm_codes` | tabela | catalogo/fiscal | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `notebook_features` | tabela | catalogo/material-grafico | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `ops_grant_audit` | tabela | observabilidade/seguranca | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `organization_members` | tabela | auth/multi-organizacao | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `organizations` | tabela | auth/multi-organizacao | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `packaging_compatibility_config` | tabela | embalagens | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `paper_colors` | tabela | catalogo/material-grafico | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `paper_formats` | tabela | catalogo/material-grafico | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `paper_rulings` | tabela | catalogo/material-grafico | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `paper_weights` | tabela | catalogo/material-grafico | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `personalization_technique_mappings` | tabela | personalizacao/catalogo | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `pipeline_control` | tabela | fornecedores/pipeline | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `pipeline_run_log` | tabela | observabilidade/fornecedores-p | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `product_ai_content` | tabela | ia | FEATURE_PARCIAL | DOCUMENTAR_E_MANTER | P3 | comentário |
| `product_customization_prices` | tabela | personalizacao/compras | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `product_deactivation_requests` | tabela | catalogo/descontinuados | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `product_deactivation_tokens` | tabela | catalogo/descontinuados | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `product_fiscal` | tabela | catalogo/fiscal | FEATURE_PARCIAL | DOCUMENTAR_E_MANTER | P3 | comentário |
| `product_physical` | tabela | catalogo | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `product_qa_image_alerts` | tabela | catalogo/qualidade-de-imagem | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `product_seo` | tabela | seo | FEATURE_PARCIAL | DOCUMENTAR_E_MANTER | P3 | comentário |
| `product_supply` | tabela | catalogo/fornecedores | FEATURE_PARCIAL | DOCUMENTAR_E_MANTER | P3 | comentário |
| `produtos_padronizacao` | tabela | fornecedores/pipeline (Medalli | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `produtos_padronizacao_variantes` | tabela | fornecedores/pipeline (Medalli | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `produtos_site_padronizacao` | tabela | fornecedores/pipeline (Medalli | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `ramo_atividade_filho` | tabela | crm/ramos-de-atividade | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `saved_stock_views` | tabela | estoque | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `schema_drift_allowlist` | tabela | observabilidade/integridade-de | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `schema_drift_log` | tabela | observabilidade/integridade-de | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `schema_signature_baseline` | tabela | observabilidade/integridade-de | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P2 | comentário |
| `schema_signature_drift_allowlist` | tabela | observabilidade/integridade-de | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `schema_signature_drift_log` | tabela | observabilidade/integridade-de | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `seed_discount_test_users` | funcao | orcamentos | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `sm_category_pages` | tabela | fornecedores/pipeline (Só Marc | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `sm_site_url_map` | tabela | fornecedores/pipeline (Só Marc | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `smoke_test_runs` | tabela | observabilidade | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `spot_typecode_map` | tabela | fornecedores/pipeline (Spot) | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `stock_snapshots` | tabela | estoque | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P2 | comentário |
| `supplier_categories` | tabela | catalogo/de-para | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P2 | comentário |
| `supplier_colors` | tabela | catalogo/cores | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `supplier_field_mappings` | tabela | fornecedores/pipeline | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P2 | comentário |
| `supplier_import_batches` | tabela | fornecedores/pipeline | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `supplier_materials` | tabela | catalogo/materiais | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `supplier_products_raw_history` | tabela | fornecedores/pipeline | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `supplier_property_mappings` | tabela | fornecedores/pipeline | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `supplier_replenishment_events` | tabela | fornecedores/estoque | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `supplier_unit_conversions` | tabela | fornecedores/pipeline | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `supplier_value_mappings` | tabela | fornecedores/pipeline | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `supplier_video_requirements` | tabela | midia | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `system_changelog` | tabela | observabilidade | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `system_documentation` | tabela | observabilidade | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `user_organizations` | tabela | auth/seguranca | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `validate_edge_functions_base_url` | funcao | observabilidade/config | DIAGNOSTICO_OPS | DOCUMENTAR_E_MANTER | P3 | comentário |
| `video_import_queue` | tabela | catalogo/videos (pipeline) | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P2 | comentário |
| `webhook_delivery_locks` | tabela | integracoes/webhooks de saída | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `xbz_gallery_staging` | tabela | fornecedores/pipeline XBZ (ima | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P1 | comentário |
| `zapp_catalog_stats` | funcao | catalogo/integracao-zapp | ATIVO_INTERNO_NAO_ORFAO | DOCUMENTAR_E_MANTER | P3 | comentário |
| `attribute_definitions` | tabela | catalogo | FEATURE_SEM_UI | IMPLEMENTAR_UI_E_CODIGO | P2 | #4732 |
| `attribute_groups` | tabela | catalogo | FEATURE_SEM_UI | IMPLEMENTAR_UI_E_CODIGO | P2 | #4732 |
| `auto_tag_rules` | tabela | catalogo | FEATURE_SEM_UI | IMPLEMENTAR_UI_E_CODIGO | P2 | #4724 |
| `cleanup_expired_collection_trash` | funcao | coletaneas | FEATURE_PARCIAL | IMPLEMENTAR_UI_E_CODIGO | P2 | #4729 |
| `cleanup_old_telemetry` | fn-gatilho | observabilidade | FEATURE_PARCIAL | IMPLEMENTAR_UI_E_CODIGO | P1 | #4729 |
| `cleanup_rate_limits` | funcao | auth/seguranca | FEATURE_PARCIAL | IMPLEMENTAR_UI_E_CODIGO | P1 | #4729 |
| `commemorative_date_colors` | tabela | catalogo/datas-comemorativas | FEATURE_PARCIAL | IMPLEMENTAR_UI_E_CODIGO | P2 | #4723 |
| `commemorative_date_exclusions` | tabela | catalogo/datas-comemorativas | FEATURE_PARCIAL | IMPLEMENTAR_UI_E_CODIGO | P2 | #4723 |
| `compare_product_ai_versions` | funcao | ia | FEATURE_SEM_UI | IMPLEMENTAR_UI_E_CODIGO | P2 | #4735 |
| `comparison_reactions` | tabela | catalogo/comparador | FEATURE_PARCIAL | IMPLEMENTAR_UI_E_CODIGO | P2 | #4738 |
| `convert_quote_to_order` | funcao | orcamentos | FEATURE_SEM_UI | IMPLEMENTAR_UI_E_CODIGO | P1 | #4731 |
| `fn_add_packaging_compatibility` | funcao | embalagens | FEATURE_SEM_UI | IMPLEMENTAR_UI_E_CODIGO | P2 | #4737 |
| `fn_add_supplier_mapping` | funcao | fornecedores/pipeline | FEATURE_SEM_UI | IMPLEMENTAR_UI_E_CODIGO | P2 | #4725 |
| `fn_backfill_all_product_tags` | funcao | catalogo (tags) | FEATURE_PARCIAL | IMPLEMENTAR_UI_E_CODIGO | P1 | #4724 |
| `fn_find_compatible_packagings` | funcao | embalagens | FEATURE_SEM_UI | IMPLEMENTAR_UI_E_CODIGO | P2 | #4736 |
| `fn_format_dimensions_display` | funcao | catalogo | FEATURE_PARCIAL | IMPLEMENTAR_UI_E_CODIGO | P3 | #4724 |
| `fn_get_navigation_patterns` | funcao | bi/inteligencia | FEATURE_SEM_UI | IMPLEMENTAR_UI_E_CODIGO | P1 | #4721 |
| `fn_get_product_accessories` | funcao | catalogo | FEATURE_SEM_UI | IMPLEMENTAR_UI_E_CODIGO | P2 | #4737 |
| `fn_get_product_properties` | funcao | catalogo | FEATURE_SEM_UI | IMPLEMENTAR_UI_E_CODIGO | P2 | #4734 |
| `fn_mark_removed_from_spot` | funcao | fornecedores/pipeline (SPOT) | FEATURE_SEM_UI | IMPLEMENTAR_UI_E_CODIGO | P1 | #4726 |
| `fn_spot_customization_prices_to_gold` | funcao | fornecedores/spot/personalizac | FEATURE_PARCIAL | IMPLEMENTAR_UI_E_CODIGO | P2 | #4726 |
| `get_abc_curve` | funcao | bi/relatorios | FEATURE_PARCIAL | IMPLEMENTAR_UI_E_CODIGO | P1 | #4721 |
| `grant_mcp_full_to_user` | funcao | auth/seguranca | FEATURE_SEM_UI | IMPLEMENTAR_UI_E_CODIGO | P2 | #4720 |
| `magazine_templates` | tabela | magazine | FEATURE_SEM_UI | IMPLEMENTAR_UI_E_CODIGO | P2 | #4738 |
| `magic_up_comments` | tabela | ia/magic-up | FEATURE_SEM_UI | IMPLEMENTAR_UI_E_CODIGO | P3 | #4738 |
| `magic_up_public_shares` | tabela | ia/magic-up | FEATURE_SEM_UI | IMPLEMENTAR_UI_E_CODIGO | P3 | #4738 |
| `magic_up_reactions` | tabela | ia/magic-up | FEATURE_SEM_UI | IMPLEMENTAR_UI_E_CODIGO | P3 | #4738 |
| `markup_configurations` | tabela | precificacao | FEATURE_PARCIAL | IMPLEMENTAR_UI_E_CODIGO | P2 | #4734 |
| `mockup_approval_links` | tabela | mockup | FEATURE_SEM_UI | IMPLEMENTAR_UI_E_CODIGO | P2 | #4731 |
| `mockup_templates` | tabela | mockup | FEATURE_SEM_UI | IMPLEMENTAR_UI_E_CODIGO | P3 | #4731 |
| `notification_templates` | tabela | notificacoes | FEATURE_SEM_UI | IMPLEMENTAR_UI_E_CODIGO | P3 | #4738 |
| `product_faqs` | tabela | seo | FEATURE_SEM_UI | IMPLEMENTAR_UI_E_CODIGO | P2 | #4724 |
| `product_similarity_group_members` | tabela | catalogo/produtos-similares | FEATURE_PARCIAL | IMPLEMENTAR_UI_E_CODIGO | P2 | #4724 |
| `product_similarity_groups` | tabela | catalogo/produtos-similares | FEATURE_PARCIAL | IMPLEMENTAR_UI_E_CODIGO | P2 | #4724 |
| `property_definitions` | tabela | catalogo/propriedades-do-produ | FEATURE_SEM_UI | IMPLEMENTAR_UI_E_CODIGO | P2 | #4724 |
| `purge_old_rate_limits` | funcao | observabilidade | DIAGNOSTICO_OPS | IMPLEMENTAR_UI_E_CODIGO | P2 | #4729 |
| `push_subscriptions` | tabela | notificacoes/push-web | FEATURE_PARCIAL | IMPLEMENTAR_UI_E_CODIGO | P2 | #4738 |
| `record_app_vital` | funcao | observabilidade | FEATURE_PARCIAL | IMPLEMENTAR_UI_E_CODIGO | P2 | #4739 |
| `revoke_mcp_full_from_user` | funcao | auth/seguranca | FEATURE_SEM_UI | IMPLEMENTAR_UI_E_CODIGO | P2 | #4733 |
| `search_notebooks_by_size` | funcao | catalogo | FEATURE_SEM_UI | IMPLEMENTAR_UI_E_CODIGO | P3 | #4732 |
| `supplier_customization_options_raw` | tabela | personalizacao/preco de gravac | FEATURE_PARCIAL | IMPLEMENTAR_UI_E_CODIGO | P1 | #4730 |
| `supplier_customization_raw` | tabela | personalizacao/preco de gravac | FEATURE_PARCIAL | IMPLEMENTAR_UI_E_CODIGO | P1 | #4730 |
| `supplier_sub_brands` | tabela | catalogo | FEATURE_PARCIAL | IMPLEMENTAR_UI_E_CODIGO | P3 | #4726 |
| `update_video_from_cloudflare` | funcao | catalogo/midia-video | FEATURE_PARCIAL | IMPLEMENTAR_UI_E_CODIGO | P3 | #4727 |
| `webhook_delivery_metrics` | tabela | observabilidade | FEATURE_PARCIAL | IMPLEMENTAR_UI_E_CODIGO | P2 | #4731 |
| `webhook_outbox` | tabela | integracoes/webhooks de saída | FEATURE_PARCIAL | IMPLEMENTAR_UI_E_CODIGO | P1 | #4730 |
| `ai_routing_decisions` | tabela | ia | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P2 | #4734 |
| `audit_log_gravacao` | tabela | catalogo | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P2 | #4731 |
| `b2b_collection_products` | tabela | catalogo/colecoes | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P1 | #4723 |
| `b2b_collections` | tabela | catalogo/colecoes | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P1 | #4723 |
| `category_accessory_categories` | tabela | catalogo/categorias | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P2 | #4723 |
| `category_attributes` | tabela | catalogo/categorias | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P2 | #4723 |
| `category_colors` | tabela | catalogo/categorias | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P2 | #4723 |
| `category_commemorative_dates` | tabela | catalogo/marketing | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P3 | #4722 |
| `category_copywriting_config` | tabela | ia/copywriting | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P1 | #4722 |
| `category_target_audiences` | tabela | catalogo/marketing | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P3 | #4722 |
| `category_variation_types` | tabela | catalogo/categorias | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P3 | #4722 |
| `check_image_quality_report` | funcao | catalogo | DIAGNOSTICO_OPS | LIGAR_EM_TELA_EXISTENTE | P2 | #4726 |
| `check_video_health` | funcao | catalogo | DIAGNOSTICO_OPS | LIGAR_EM_TELA_EXISTENTE | P2 | #4726 |
| `classify_kit_executivo` | funcao | catalogo | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P2 | #4722 |
| `classify_porta_caneta` | funcao | catalogo | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P2 | #4722 |
| `classify_porta_copo` | funcao | catalogo | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P2 | #4722 |
| `classify_porta_garrafa` | funcao | catalogo | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P3 | #4722 |
| `classify_porta_retrato` | funcao | catalogo | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P2 | #4722 |
| `classify_porta_whisky` | funcao | catalogo | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P3 | #4722 |
| `db_connection_snapshots` | tabela | observabilidade/banco | DIAGNOSTICO_OPS | LIGAR_EM_TELA_EXISTENTE | P2 | #4725 |
| `eco_material_config` | tabela | catalogo/ecologia | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P3 | #4735 |
| `expert_chat_send_message` | funcao | ia/expert-chat | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P3 | #4738 |
| `extract_product_material` | funcao | catalogo | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P2 | #4734 |
| `fn_assert_public_contract` | funcao | observabilidade | DIAGNOSTICO_OPS | LIGAR_EM_TELA_EXISTENTE | P1 | #4728 |
| `fn_audit_category_health` | funcao | catalogo (categorias) | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P2 | #4739 |
| `fn_auto_discover_all_compatible_packagings` | funcao | kit-maker/embalagens | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P2 | #4736 |
| `fn_backfill_product_attributes_safe` | funcao | catalogo (qualidade de cadastr | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P2 | #4722 |
| `fn_best_packaging_price` | funcao | kit-maker/embalagens | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P3 | #4736 |
| `fn_bulk_request_deactivation` | funcao | catalogo/descontinuados | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P2 | #4735 |
| `fn_calculate_kit_dimensions` | funcao | kit-maker | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P2 | #4735 |
| `fn_capacity_forecast` | funcao | observabilidade | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P3 | #4729 |
| `fn_categories_health_check` | funcao | catalogo/categorias | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P3 | #4739 |
| `fn_check_coverage_regression` | funcao | medallion/qualidade-dados | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P2 | #4729 |
| `fn_check_geo_access` | funcao | auth/seguranca | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P2 | #4733 |
| `fn_circumference_to_diameter` | funcao | catalogo/dimensoes | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P3 | #4735 |
| `fn_count_products_by_packing` | funcao | catalogo/embalagem | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P3 | #4736 |
| `fn_deploy_readiness_check` | funcao | observabilidade | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P2 | #4739 |
| `fn_detect_recurring_errors_last_hour` | funcao | observabilidade | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P2 | #4728 |
| `fn_enrich_properties_batch` | funcao | catalogo | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P2 | #4734 |
| `fn_extract_material_from_name_or_desc` | funcao | catalogo | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P3 | #4734 |
| `fn_extract_properties_text_from_raw` | funcao | catalogo | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P2 | #4734 |
| `fn_get_conversion_funnel` | funcao | bi/inteligencia | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P1 | #4721 |
| `fn_get_ncm_description` | funcao | catalogo | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P3 | #4732 |
| `fn_get_product_packaging_summary` | funcao | catalogo | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P2 | #4737 |
| `fn_get_supplier_mappings` | funcao | catalogo | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P3 | #4726 |
| `fn_health_check_gravacao` | funcao | gravacao/personalizacao | DIAGNOSTICO_OPS | LIGAR_EM_TELA_EXISTENTE | P2 | #4731 |
| `fn_index_usage_report` | funcao | observabilidade (infra do banc | DIAGNOSTICO_OPS | LIGAR_EM_TELA_EXISTENTE | P3 | #4739 |
| `fn_ingestion_health` | funcao | observabilidade (esteira de in | DIAGNOSTICO_OPS | LIGAR_EM_TELA_EXISTENTE | P3 | #4739 |
| `fn_notebook_specs_health` | funcao | catalogo/cadernos | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P2 | #4732 |
| `fn_product_has_packaging` | funcao | catalogo | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P3 | #4737 |
| `fn_product_images_health_check` | funcao | observabilidade | DIAGNOSTICO_OPS | LIGAR_EM_TELA_EXISTENTE | P2 | #4739 |
| `fn_product_market_intelligence` | funcao | estoque/inteligencia | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P2 | #4721 |
| `fn_recomendar_tecnica` | funcao | orcamentos | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P2 | #4730 |
| `fn_rupture_anomalia_report` | funcao | estoque | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P2 | #4739 |
| `fn_save_quote_draft` | funcao | orcamentos | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P3 | #4731 |
| `fn_simular_combo_gravacao` | funcao | orcamentos/gravacao | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P2 | #4730 |
| `fn_simular_combo_gravacao_kit_v1` | funcao | kit-maker/gravacao | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P2 | #4730 |
| `fn_site_pipeline_health` | funcao | fornecedores/pipeline | DIAGNOSTICO_OPS | LIGAR_EM_TELA_EXISTENTE | P2 | #4725 |
| `fn_sm_pipeline_health` | funcao | fornecedores/somarcas | DIAGNOSTICO_OPS | LIGAR_EM_TELA_EXISTENTE | P2 | #4725 |
| `fn_smoke_tests_categorization` | funcao | observabilidade/catalogo | DIAGNOSTICO_OPS | LIGAR_EM_TELA_EXISTENTE | P2 | #4728 |
| `fn_vacuum_high_dead_tuples` | funcao | observabilidade/infra | DIAGNOSTICO_OPS | LIGAR_EM_TELA_EXISTENTE | P3 | #4729 |
| `fn_validate_print_area_dimensions` | funcao | orcamentos/gravacao | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P2 | #4731 |
| `fn_video_queue_stats` | funcao | catalogo/midia-video | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P3 | #4727 |
| `fn_xbz_run_image_cycle` | funcao | fornecedores/pipeline-xbz | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P1 | #4727 |
| `get_ai_generation_stats` | funcao | ia | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P2 | #4734 |
| `get_automation_stats` | funcao | catalogo | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P3 | #4725 |
| `get_category_colors` | funcao | catalogo | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P3 | #4723 |
| `get_full_scope_grants` | funcao | auth/seguranca | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P3 | #4733 |
| `get_novelties_stats` | funcao | catalogo/novidades | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P2 | #4729 |
| `get_product_ai_history` | funcao | ia/catalogo | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P2 | #4735 |
| `get_product_composition` | funcao | catalogo/materiais | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P3 | #4723 |
| `get_step_up_audit` | funcao | auth/seguranca | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P3 | #4740 |
| `get_voice_command_stats` | funcao | observabilidade/ia | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P3 | #4740 |
| `included_packaging_print_areas` | tabela | catalogo/embalagens | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P2 | #4736 |
| `included_packaging_techniques` | tabela | catalogo/embalagens | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P2 | #4736 |
| `kit_component_types` | tabela | kit-maker/catalogo | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P2 | #4735 |
| `mcp_access_violations` | tabela | auth/seguranca | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P2 | #4733 |
| `medallion_coverage_snapshots` | tabela | observabilidade/pipeline | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P2 | #4729 |
| `notify_hardening_regression` | funcao | auth/seguranca | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P1 | #4733 |
| `optimization_queue_runs` | tabela | observabilidade/telemetria | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P3 | #4728 |
| `packaging_types` | tabela | embalagens | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P3 | #4736 |
| `pipeline_health_log` | tabela | fornecedores/pipeline | DIAGNOSTICO_OPS | LIGAR_EM_TELA_EXISTENTE | P3 | #4726 |
| `pipeline_known_issues` | tabela | fornecedores/pipeline | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P2 | #4726 |
| `product_ai_history` | tabela | ia | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P2 | #4735 |
| `product_included_packagings` | tabela | catalogo/embalagens | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P2 | #4736 |
| `product_notebook_features` | tabela | catalogo/cadernos | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P2 | #4732 |
| `product_notebook_specs` | tabela | catalogo/cadernos | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P2 | #4732 |
| `product_packaging_compatibility` | tabela | catalogo/embalagens | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P2 | #4736 |
| `product_print_positions` | tabela | personalizacao | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P3 | #4730 |
| `product_properties` | tabela | catalogo/propriedades | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P2 | #4724 |
| `qa_image_coverage_log` | tabela | catalogo/qualidade-de-imagem | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P3 | #4726 |
| `recently_viewed_products` | tabela | catalogo/experiencia-do-vended | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P3 | #4741 |
| `record_platform_failure` | funcao | observabilidade | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P2 | #4739 |
| `reprocess_all_automations` | funcao | catalogo | DIAGNOSTICO_OPS | LIGAR_EM_TELA_EXISTENTE | P2 | #4722 |
| `reprocess_all_products` | funcao | catalogo | DIAGNOSTICO_OPS | LIGAR_EM_TELA_EXISTENTE | P2 | #4722 |
| `reprocess_product_materials` | funcao | catalogo | DIAGNOSTICO_OPS | LIGAR_EM_TELA_EXISTENTE | P3 | #4722 |
| `restore_product` | funcao | catalogo | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P2 | #4734 |
| `rpc_enrich_kit_component` | funcao | kit-maker | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P2 | #4735 |
| `search_products_fulltext` | funcao | busca | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P2 | #4732 |
| `search_suggestions` | funcao | busca | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P2 | #4732 |
| `seo_audit_log` | tabela | seo | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P2 | #4724 |
| `seo_redirects` | tabela | seo | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P3 | #4724 |
| `set_optimization_queue_updated_at` | fn-gatilho | observabilidade | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P2 | #4739 |
| `snapshot_hardening_status` | funcao | auth/seguranca | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P2 | #4733 |
| `soft_delete_quote` | funcao | orcamentos | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P1 | #4731 |
| `spot_health_log` | tabela | fornecedores/pipeline (Spot) | DIAGNOSTICO_OPS | LIGAR_EM_TELA_EXISTENTE | P3 | #4725 |
| `supplier_category_mappings` | tabela | catalogo/de-para | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P1 | #4725 |
| `supplier_packagings` | tabela | embalagens/fornecedores | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P3 | #4736 |
| `trg_sync_external_connections` | fn-gatilho | conexoes/integracoes | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P2 | #4725 |
| `trim_connection_test_history` | fn-gatilho | conexoes/integracoes | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P2 | #4725 |
| `user_search_history` | tabela | busca | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P3 | #4738 |
| `video_types` | tabela | catalogo/videos | FEATURE_PARCIAL | LIGAR_EM_TELA_EXISTENTE | P2 | #4727 |
| `video_validation_log` | tabela | catalogo/videos (qualidade) | FEATURE_SEM_UI | LIGAR_EM_TELA_EXISTENTE | P2 | #4727 |
| `webhook_dispatcher_log` | tabela | integracoes/webhooks de saída  | DIAGNOSTICO_OPS | LIGAR_EM_TELA_EXISTENTE | P2 | #4730 |
| `classify_bone` | funcao | catalogo | FEATURE_PARCIAL | PRECISA_DECISAO_DONO | P3 | decisão |
| `classify_coqueteleira` | funcao | catalogo | FEATURE_PARCIAL | PRECISA_DECISAO_DONO | P3 | decisão |
| `classify_guarda_chuva` | funcao | catalogo | FEATURE_PARCIAL | PRECISA_DECISAO_DONO | P3 | decisão |
| `classify_marmita` | funcao | catalogo | FEATURE_PARCIAL | PRECISA_DECISAO_DONO | P3 | decisão |
| `classify_petisqueira` | funcao | catalogo | FEATURE_PARCIAL | PRECISA_DECISAO_DONO | P3 | decisão |
| `classify_sacochila` | funcao | catalogo | FEATURE_PARCIAL | PRECISA_DECISAO_DONO | P3 | decisão |
| `classify_umidificador` | funcao | catalogo | FEATURE_PARCIAL | PRECISA_DECISAO_DONO | P3 | decisão |
| `collection_item_reactions` | tabela | catalogo/colecoes | FEATURE_SEM_UI | PRECISA_DECISAO_DONO | P3 | decisão |
| `content_articles` | tabela | seo | FEATURE_SEM_UI | PRECISA_DECISAO_DONO | P3 | decisão |
| `cron_job_timeout_map` | tabela | observabilidade/cron | DIAGNOSTICO_OPS | PRECISA_DECISAO_DONO | P3 | decisão |
| `cron_watchdog_log` | tabela | observabilidade/cron | DIAGNOSTICO_OPS | PRECISA_DECISAO_DONO | P3 | decisão |
| `expert_chat_update_status` | funcao | ia/expert-chat | FEATURE_PARCIAL | PRECISA_DECISAO_DONO | P3 | decisão |
| `favorite_item_reactions` | tabela | favoritos | FEATURE_PARCIAL | PRECISA_DECISAO_DONO | P2 | decisão |
| `fn_asia_enqueue_videos` | funcao | fornecedores/pipeline | FEATURE_PARCIAL | PRECISA_DECISAO_DONO | P2 | decisão |
| `fn_asia_import_youtube_videos` | funcao | fornecedores/pipeline | FEATURE_PARCIAL | PRECISA_DECISAO_DONO | P2 | decisão |
| `fn_asia_populate_image_queue` | funcao | fornecedores/pipeline (imagens | FEATURE_PARCIAL | PRECISA_DECISAO_DONO | P2 | decisão |
| `fn_auto_similarity_groups_v2` | funcao | catalogo (produtos similares) | FEATURE_PARCIAL | PRECISA_DECISAO_DONO | P2 | decisão |
| `fn_auto_similarity_groups_v3` | funcao | catalogo (produtos similares) | FEATURE_PARCIAL | PRECISA_DECISAO_DONO | P2 | decisão |
| `fn_enrich_commercial_xbz` | funcao | fornecedores/pipeline | FEATURE_PARCIAL | PRECISA_DECISAO_DONO | P2 | decisão |
| `fn_import_stock_xbz` | funcao | fornecedores/pipeline (estoque | LEGADO_SUPERADO | PRECISA_DECISAO_DONO | P0 | decisão |
| `fn_ingest_bronze_batch` | funcao | fornecedores/pipeline (contrat | FEATURE_PARCIAL | PRECISA_DECISAO_DONO | P2 | decisão |
| `fn_sm_enqueue_videos` | funcao | fornecedores/somarcas/video | FEATURE_PARCIAL | PRECISA_DECISAO_DONO | P3 | decisão |
| `fn_upsert_asia_wp_batch` | funcao | fornecedores/pipeline (ASIA, t | FEATURE_PARCIAL | PRECISA_DECISAO_DONO | P2 | decisão |
| `get_pending_videos_for_sync` | funcao | catalogo/midia | FEATURE_PARCIAL | PRECISA_DECISAO_DONO | P3 | decisão |
| `li_upsert_enriched_contact` | funcao | crm (enriquecimento de contato | FEATURE_SEM_UI | PRECISA_DECISAO_DONO | P3 | decisão |
| `marcar_alertas_notificados_bitrix` | funcao | fornecedores/pipeline | LEGADO_SUPERADO | PRECISA_DECISAO_DONO | P3 | decisão |
| `mcp_full_grantors` | tabela | auth/seguranca | FEATURE_PARCIAL | PRECISA_DECISAO_DONO | P2 | decisão |
| `notify_new_order` | fn-gatilho | orcamentos/pedidos | FEATURE_SEM_UI | PRECISA_DECISAO_DONO | P3 | decisão |
| `order_item_personalizations` | tabela | pedidos/personalizacao | FEATURE_SEM_UI | PRECISA_DECISAO_DONO | P3 | decisão |
| `packagings` | tabela | embalagens | FEATURE_SEM_UI | PRECISA_DECISAO_DONO | P2 | decisão |
| `registrar_mudancas_preco_spot` | funcao | fornecedores/pipeline | FEATURE_PARCIAL | PRECISA_DECISAO_DONO | P3 | decisão |
| `toggle_user_step_up` | funcao | auth/seguranca | FEATURE_PARCIAL | PRECISA_DECISAO_DONO | P2 | decisão |
| `trg_update_is_thermal` | fn-gatilho | catalogo | FEATURE_PARCIAL | PRECISA_DECISAO_DONO | P2 | decisão |
