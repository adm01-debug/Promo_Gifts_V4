# Métricas (voláteis — mudam sem alteração de schema)

Valores aproximados de propósito, para não gerar commits a cada coleta. Fora de `snapshot.json`; o bruto está em `stats.json`.

## Banco

| métrica | valor |
|---|---|
| tamanho | 5.6 GB |
| schema public | 5.3 GB |
| schema cf_recon | 28.7 MB |
| schema analytics | 27.6 MB |
| schema prod_audit | 12.8 MB |
| schema classification_audit | 3.0 MB |
| schema internal | 2.6 MB |
| schema ops | 1.7 MB |
| schema supplier_stricker | 592.0 KB |


## Tabelas (ordenadas por tamanho)

| tabela | linhas (~) | total | heap | índices | linhas mortas (~) | seq scans (~) | idx scans (~) | último autovacuum |
|---|---|---|---|---|---|---|---|---|
| public.stock_daily_summary | ~3.5M | 1.3 GB | 692.2 MB | 659.5 MB | ~40.6k | ~10 | ~3M |  |
| public.stock_snapshots | ~170.6k | 793.5 MB | 657.4 MB | 135.9 MB | ~2.4k | ~40 | ~15k | 2026-12-10 |
| public.supplier_products_raw_history_p2026_09 | ~496k | 704.6 MB | 676.1 MB | 25.4 MB | 0 | ~20 | 7 |  |
| public.supplier_products_raw_history_p2026_10 | ~348.6k | 501.6 MB | 480.3 MB | 18.0 MB | 0 | ~20 | 7 |  |
| public.supplier_products_raw | ~21.2k | 374.1 MB | 257.0 MB | 24.3 MB | ~40 | 5 | ~1.1M | 2026-12-10 |
| public.products | ~10.5k | 180.4 MB | 43.8 MB | 42.9 MB | 6 | ~99.2k | ~346.4M | 2026-12-10 |
| public.supplier_customization_options_raw | ~46.9k | 154.9 MB | 144.8 MB | 10.0 MB | 0 | 0 | 4 |  |
| public.product_images | ~72k | 143.8 MB | 81.9 MB | 61.9 MB | 0 | ~32.4k | ~1.7M |  |
| public.bot_detection_log | ~110.6k | 120.5 MB | 110.8 MB | 9.7 MB | ~1.6k | 4 | ~730 |  |
| public.frontend_telemetry | ~135.2k | 101.2 MB | 92.9 MB | 6.8 MB | 2 | ~10 | 9 |  |
| public.image_backfill_queue | ~116.4k | 77.2 MB | 52.3 MB | 24.8 MB | 0 | 6 | ~1.1k |  |
| public.product_relationships | ~154.8k | 73.7 MB | 28.3 MB | 45.3 MB | 0 | 0 | 5 |  |
| public.supplier_products_raw_history_p2026_11 | ~41.5k | 67.1 MB | 62.7 MB | 2.1 MB | 0 | ~20 | 8 |  |
| public.variant_supplier_sources | ~21.1k | 66.4 MB | 56.1 MB | 10.2 MB | 0 | ~1.8k | ~4.3M | 2026-12-10 |
| public.login_attempts | ~56.4k | 57.1 MB | 32.6 MB | 24.5 MB | ~500 | ~620 | ~16k |  |
| public.produtos_padronizacao_variantes | ~21.1k | 42.0 MB | 33.5 MB | 8.0 MB | 0 | ~100 | ~244.6k | 2026-12-09 |
| public.seo_audit_log | ~93.9k | 37.5 MB | 33.6 MB | 3.9 MB | 0 | ~10 | 5 |  |
| public.product_variants | ~26.4k | 35.0 MB | 26.6 MB | 8.4 MB | ~60 | ~54.4k | ~10.6M | 2026-12-10 |
| public.product_customization_prices | ~28.4k | 32.2 MB | 25.3 MB | 6.8 MB | 0 | ~20 | ~20 |  |
| public.produtos_padronizacao | ~8.5k | 27.1 MB | 23.7 MB | 3.0 MB | 0 | ~140 | ~272.3k | 2026-12-09 |
| public.product_seo | ~7.7k | 25.9 MB | 23.9 MB | 1.6 MB | 0 | 9 | ~20 |  |
| public.produto_ramo_atividade | ~54.4k | 24.2 MB | 9.4 MB | 14.8 MB | 0 | 0 | ~10 |  |
| public.supplier_products_raw_history_p2026_12 | ~14.9k | 24.1 MB | 22.5 MB | 744.0 KB | 0 | ~20 | ~100 | 2026-12-09 |
| cf_recon.cf_image | ~65.5k | 22.2 MB | 14.2 MB | 7.9 MB | 0 | 0 | 6 |  |
| public.product_properties | ~34.2k | 19.6 MB | 13.3 MB | 5.9 MB | 0 | ~20 | ~304.9k |  |
| public.admin_audit_log | ~21.1k | 15.2 MB | 13.2 MB | 2.0 MB | 0 | 5 | ~20 |  |
| public.product_ai_history | ~8.2k | 13.1 MB | 12.2 MB | 768.0 KB | 0 | ~10 | ~10 |  |
| public.xbz_upload_mapping | ~42k | 12.6 MB | 9.1 MB | 3.5 MB | 0 | 2 | 4 |  |
| public.xbz_gallery_staging | ~18.6k | 11.4 MB | 7.7 MB | 3.7 MB | 0 | 4 | 5 |  |
| prod_audit.product_features | ~6.1k | 11.4 MB | 4.5 MB | 6.9 MB | 0 | 0 | 0 |  |
| public.product_tags | ~51k | 11.2 MB | 4.2 MB | 6.9 MB | ~20 | ~20 | ~65.9k |  |
| public.product_ai_content | ~7.3k | 11.0 MB | 10.1 MB | 792.0 KB | 0 | 4 | ~810 |  |
| public.product_category_assignments | ~34.5k | 10.2 MB | 4.3 MB | 5.9 MB | ~20 | 1 | ~615.8k |  |
| public.print_area_techniques | ~25.3k | 9.9 MB | 5.3 MB | 4.6 MB | 0 | ~5.8k | ~16.2M |  |
| public.workspace_notifications | ~4.2k | 9.7 MB | 8.5 MB | 1.1 MB | ~40 | ~30.7k | ~134.1k | 2026-12-07 |
| public.supplier_import_batches | ~1000 | 9.3 MB | 7.4 MB | 1.9 MB | 9 | 6 | ~570 |  |
| public.supplier_replenishment_events | ~23.4k | 9.0 MB | 4.5 MB | 4.4 MB | ~560 | ~23.9k | ~5.1k |  |
| public.produtos_site_padronizacao | ~3.1k | 8.8 MB | 7.6 MB | 704.0 KB | 0 | ~120 | ~151.2k |  |
| public.db_connection_snapshots | ~10.1k | 8.1 MB | 7.1 MB | 968.0 KB | 0 | 0 | 8 |  |
| public.kit_component_enrichment_raw | ~6.8k | 7.7 MB | 6.3 MB | 1.4 MB | 0 | 2 | 6 |  |
| public.product_commemorative_dates | ~35.2k | 7.5 MB | 4.3 MB | 3.2 MB | 4 | ~30 | ~20.9k |  |
| cf_recon.cf_ghost_check_queue | ~17.8k | 5.7 MB | 4.1 MB | 1.6 MB | 0 | 0 | 0 |  |
| public.product_novelties | ~2.3k | 5.6 MB | 3.3 MB | 2.3 MB | ~20 | ~200 | ~280.8k |  |
| public.magazine_items | ~2.4k | 5.5 MB | 5.0 MB | 456.0 KB | ~20 | 5 | ~30.4k |  |
| public.product_kit_components | ~3.6k | 5.4 MB | 3.4 MB | 2.0 MB | ~70 | ~70 | ~2.3k |  |
| public.asia_upload_mapping | ~16.2k | 5.0 MB | 3.3 MB | 1.7 MB | ~270 | 3 | ~210 |  |
| public.kit_component_padronizacao | ~6.8k | 5.0 MB | 2.7 MB | 2.2 MB | ~140 | 2 | ~400 |  |
| public.product_materials | ~13.5k | 4.9 MB | 2.0 MB | 2.8 MB | ~30 | ~40 | ~553.9k |  |
| public.product_packaging_compatibility | ~10.2k | 4.6 MB | 2.8 MB | 1.7 MB | 0 | 6 | ~23.1k |  |
| public.supplier_customization_raw | ~330 | 4.3 MB | 4.1 MB | 136.0 KB | 0 | 0 | 4 |  |
| public.qa_image_coverage_log | ~2.7k | 4.1 MB | 4.0 MB | 112.0 KB | 0 | 0 | 4 |  |
| public.request_rate_limits | ~18.6k | 4.0 MB | 2.0 MB | 1.9 MB | ~80 | 6 | ~29.9k |  |
| public.product_attributes | ~15.6k | 4.0 MB | 2.3 MB | 1.6 MB | 0 | 3 | ~20 |  |
| public.pipeline_run_log | ~2.3k | 3.6 MB | 2.9 MB | 608.0 KB | ~90 | ~90 | ~620 |  |
| public.schema_signature_drift_log | ~380 | 3.4 MB | 1.1 MB | 96.0 KB | 0 | 4 | ~30 |  |
| public.ai_enrichment_queue | ~8k | 3.3 MB | 1.8 MB | 1.5 MB | 0 | ~110 | ~4k | 2026-12-10 |
| public.schema_drift_log | ~420 | 3.3 MB | 832.0 KB | 104.0 KB | 0 | 4 | 0 |  |
| public.b2b_collection_products | ~6.5k | 3.2 MB | 1.2 MB | 2.0 MB | ~40 | 8 | ~10.9k |  |
| public.categories | ~480 | 3.0 MB | 2.2 MB | 768.0 KB | ~10 | ~83.6k | ~656.9k |  |
| classification_audit.category_suggestions | ~6.7k | 3.0 MB | 1.4 MB | 1.5 MB | 0 | 0 | 0 |  |
| public.schema_signature_baseline | ~7.2k | 2.9 MB | 1.9 MB | 992.0 KB | 0 | ~30 | ~50 |  |
| public.tags | ~90 | 2.8 MB | 2.5 MB | 272.0 KB | ~30 | ~7.4k | ~17.6k |  |
| public.magazines | ~2.9k | 2.7 MB | 1.7 MB | 1.0 MB | ~550 | 0 | ~1.5M | 2026-12-09 |
| public.audit_log_gravacao | ~1.1k | 2.6 MB | 1.1 MB | 80.0 KB | 0 | 4 | 7 |  |
| public.product_physical | ~8.4k | 2.4 MB | 1.6 MB | 760.0 KB | ~20 | 4 | ~20.5k |  |
| public.kit_component_print_areas | ~6.1k | 2.2 MB | 920.0 KB | 1.3 MB | 0 | 7 | ~40 |  |
| public.product_similarity_group_members | ~7k | 2.2 MB | 936.0 KB | 1.3 MB | 0 | 2 | ~10 |  |
| public.product_print_positions | ~3.8k | 2.0 MB | 1.5 MB | 512.0 KB | 0 | ~10 | 7 |  |
| public.catalog_analytics | ~2.8k | 1.9 MB | 1.7 MB | 200.0 KB | 0 | 9 | 7 |  |
| public.product_supply | ~8k | 1.9 MB | 1.2 MB | 720.0 KB | 0 | 4 | 4 |  |
| public.product_fiscal | ~8.5k | 1.9 MB | 1.1 MB | 800.0 KB | ~210 | ~40 | ~580 |  |
| public.generated_mockups | 1 | 1.9 MB | 8.0 KB | 112.0 KB | 0 | ~1.6k | 0 |  |
| public.kit_component_variant_skus | ~4.2k | 1.9 MB | 760.0 KB | 1.1 MB | 0 | ~20 | ~63.8k |  |
| public.product_videos | ~1.1k | 1.8 MB | 1.3 MB | 440.0 KB | 0 | 4 | ~2k |  |
| public.product_packaging | ~6.6k | 1.5 MB | 1.1 MB | 424.0 KB | 0 | 0 | 4 |  |
| public.video_import_queue | ~1k | 1.5 MB | 1.2 MB | 256.0 KB | 0 | ~370 | 7 |  |
| ops.table_size_history | ~6.2k | 1.5 MB | 520.0 KB | 960.0 KB | 0 | 0 | 1 |  |
| public.asia_image_import_queue | ~60 | 1.5 MB | 24.0 KB | 1.4 MB | ~40 | ~60 | ~700 | 2026-12-10 |
| public.product_views | ~3.4k | 1.1 MB | 544.0 KB | 568.0 KB | 0 | ~20 | ~4.5k |  |
| public.included_packaging_print_areas | ~2.6k | 1.0 MB | 472.0 KB | 528.0 KB | 0 | 2 | 5 |  |
| public.product_included_packagings | ~1.2k | 1008.0 KB | 680.0 KB | 288.0 KB | 0 | 9 | ~30 |  |
| public.product_qa_image_alerts | ~360 | 944.0 KB | 600.0 KB | 304.0 KB | 2 | ~180 | ~28.1k |  |
| public.included_packaging_techniques | ~2.8k | 928.0 KB | 448.0 KB | 440.0 KB | 0 | 0 | 5 |  |
| public.video_validation_log | ~2.2k | 912.0 KB | 784.0 KB | 88.0 KB | 0 | 5 | 5 |  |
| public.product_deactivation_requests | ~1.4k | 896.0 KB | 552.0 KB | 304.0 KB | 0 | ~10 | ~270 |  |
| public.magazine_public_view_events_2026_11 | ~1.4k | 848.0 KB | 448.0 KB | 368.0 KB | 0 | 6 | 0 |  |
| public.sm_site_url_map | ~1.5k | 840.0 KB | 440.0 KB | 360.0 KB | 0 | ~540 | ~11.9k |  |
| public.magic_up_generations | 0 | 816.0 KB | 8.0 KB | 32.0 KB | 0 | ~580 | 0 |  |
| public.mcp_access_violations | ~1.2k | 752.0 KB | 632.0 KB | 88.0 KB | 0 | 6 | 0 |  |
| prod_audit.category_keywords | ~440 | 712.0 KB | 240.0 KB | 432.0 KB | 0 | 0 | 0 |  |
| public.product_notebook_specs | ~780 | 584.0 KB | 256.0 KB | 288.0 KB | 0 | ~20 | ~90 |  |
| public.product_packagings | ~1.4k | 560.0 KB | 224.0 KB | 296.0 KB | 0 | 9 | ~20 |  |
| public.product_notebook_features | ~1k | 544.0 KB | 200.0 KB | 304.0 KB | 0 | ~10 | ~690 |  |
| public.tabela_preco_gravacao_oficial_faixa | ~950 | 536.0 KB | 128.0 KB | 376.0 KB | 0 | ~20 | ~550 |  |
| public.magazine_public_view_events_2026_12 | ~820 | 520.0 KB | 256.0 KB | 232.0 KB | 0 | 6 | ~100 |  |
| public.seo_redirects | ~750 | 464.0 KB | 320.0 KB | 112.0 KB | 0 | 6 | 0 |  |
| public.color_variations | ~90 | 448.0 KB | 32.0 KB | 376.0 KB | 0 | ~13.6k | ~24.7k |  |
| cf_recon.remediation | ~340 | 440.0 KB | 352.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.quotes | 4 | 432.0 KB | 16.0 KB | 376.0 KB | 0 | ~21.7k | ~73k |  |
| public.seller_cart_items | ~40 | 432.0 KB | 208.0 KB | 184.0 KB | 1 | 0 | ~30 |  |
| public._bkp_kit_material_20261205 | ~3.8k | 416.0 KB | 376.0 KB | 0 B | 0 | 4 |  |  |
| prod_audit.category_suggestions | ~450 | 408.0 KB | 200.0 KB | 176.0 KB | 0 | 0 | 0 |  |
| public.price_history | ~640 | 408.0 KB | 232.0 KB | 144.0 KB | 0 | ~20 | 4 |  |
| public.supplier_colors | ~290 | 400.0 KB | 120.0 KB | 240.0 KB | 0 | ~20 | ~700 | 2026-12-09 |
| public.tabela_preco_gravacao_oficial | ~90 | 384.0 KB | 160.0 KB | 112.0 KB | 1 | ~6.3k | ~15.9k |  |
| public.color_equivalences | ~290 | 352.0 KB | 128.0 KB | 184.0 KB | ~20 | ~20 | ~90 |  |
| public.category_relationships | ~270 | 344.0 KB | 136.0 KB | 168.0 KB | 0 | 0 | 4 |  |
| public.query_telemetry | ~1000 | 320.0 KB | 232.0 KB | 56.0 KB | 0 | 7 | 0 |  |
| public.anon_catalog_grant_audit_log | ~310 | 312.0 KB | 248.0 KB | 32.0 KB | 0 | 4 | 0 |  |
| public.e2e_cleanup_audit | ~280 | 304.0 KB | 112.0 KB | 160.0 KB | 0 | 4 | 0 |  |
| cf_recon.action_log | ~480 | 296.0 KB | 232.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.collection_items | 0 | 296.0 KB | 8.0 KB | 264.0 KB | 0 | ~1.1k | 0 |  |
| public.medallion_coverage_snapshots | ~1.2k | 296.0 KB | 208.0 KB | 56.0 KB | 0 | 8 | 0 |  |
| public.search_analytics | ~360 | 296.0 KB | 48.0 KB | 208.0 KB | 0 | ~20 | ~6.7k |  |
| prod_audit.test_results | ~920 | 264.0 KB | 160.0 KB | 72.0 KB | 0 | 1 | 0 |  |
| public._bkp_categoria_20261205 | ~310 | 264.0 KB | 256.0 KB | 0 B | 0 | 4 |  |  |
| public.favorite_items | 2 | 264.0 KB | 8.0 KB | 216.0 KB | 0 | ~13.6k | ~13.4k |  |
| public.kit_component_ficha_staging | ~430 | 264.0 KB | 152.0 KB | 72.0 KB | 0 | 2 | ~1.1k |  |
| public.quote_items | ~10 | 264.0 KB | 16.0 KB | 208.0 KB | 0 | ~20.4k | ~77.1k |  |
| public.suppliers | 5 | 264.0 KB | 144.0 KB | 80.0 KB | 0 | ~14.1k | ~9M |  |
| public.profiles | ~80 | 248.0 KB | 96.0 KB | 112.0 KB | 0 | ~40 | ~66.7k |  |
| public.supplier_categories | ~430 | 240.0 KB | 64.0 KB | 136.0 KB | 0 | 8 | ~10 |  |
| public.ai_routing_decisions | ~20 | 232.0 KB | 136.0 KB | 64.0 KB | 0 | 7 | 0 |  |
| public.material_equivalences | ~330 | 232.0 KB | 64.0 KB | 128.0 KB | ~20 | 7 | ~19.2k |  |
| public.ai_usage_logs | ~60 | 224.0 KB | 88.0 KB | 96.0 KB | 0 | ~10 | ~940 |  |
| public.category_ancestors | ~1k | 224.0 KB | 72.0 KB | 120.0 KB | 0 | ~40 | 0 | 2026-12-10 |
| public.mockup_drafts | 3 | 224.0 KB | 160.0 KB | 32.0 KB | 1 | 0 | 9 |  |
| public.edge_rate_limits | 0 | 216.0 KB | 8.0 KB | 184.0 KB | ~20 | ~100 | ~8.1k | 2026-12-10 |
| public.ncm_codes | ~260 | 216.0 KB | 96.0 KB | 80.0 KB | 0 | ~10 | ~39.1k |  |
| public.discount_approval_audit | 0 | 208.0 KB | 8.0 KB | 176.0 KB | 0 | 4 | 0 |  |
| public.discount_approval_requests | 0 | 208.0 KB | 8.0 KB | 160.0 KB | 0 | ~690 | 0 |  |
| public.video_sim_results | ~1k | 208.0 KB | 104.0 KB | 72.0 KB | 0 | 7 | 0 |  |
| public.product_deactivation_tokens | ~390 | 200.0 KB | 64.0 KB | 104.0 KB | 0 | ~50 | 0 |  |
| public.user_roles | ~80 | 192.0 KB | 8.0 KB | 152.0 KB | 0 | ~52.5k | ~86.9M |  |
| public.markup_configurations | 3 | 184.0 KB | 8.0 KB | 136.0 KB | 0 | ~318.9k | ~111.6k |  |
| public.pipeline_health_log | ~40 | 184.0 KB | 112.0 KB | 32.0 KB | ~20 | ~30 | 0 |  |
| public.quote_history | ~10 | 184.0 KB | 16.0 KB | 128.0 KB | 0 | 4 | 0 |  |
| public.seller_discount_limits | ~80 | 184.0 KB | 24.0 KB | 120.0 KB | 0 | ~10 | ~580 |  |
| public.supplier_materials | ~280 | 184.0 KB | 48.0 KB | 96.0 KB | 0 | ~4.9k | ~110 |  |
| public.category_copywriting_config | ~40 | 176.0 KB | 104.0 KB | 32.0 KB | 0 | 1 | 6 |  |
| public.supplier_category_mappings | ~430 | 176.0 KB | 48.0 KB | 104.0 KB | 0 | 9 | ~20 |  |
| public.ip_access_control | ~20 | 168.0 KB | 48.0 KB | 80.0 KB | 7 | 1 | ~31.2k |  |
| public.product_badge_definitions | ~30 | 168.0 KB | 32.0 KB | 96.0 KB | 0 | 4 | 0 |  |
| public.seller_carts | ~90 | 160.0 KB | 40.0 KB | 80.0 KB | 1 | 0 | ~39.3k |  |
| public.supplier_property_mappings | ~280 | 160.0 KB | 40.0 KB | 88.0 KB | 5 | ~10 | ~10 |  |
| public.custom_kits | ~20 | 152.0 KB | 56.0 KB | 40.0 KB | ~30 | ~1.5k | ~3.7k |  |
| public.product_similarity_groups | ~270 | 152.0 KB | 80.0 KB | 32.0 KB | 0 | 7 | 0 |  |
| public.quote_item_personalizations | 0 | 152.0 KB | 8.0 KB | 104.0 KB | 0 | ~20 | 4 |  |
| public.webhook_dispatcher_log | 3 | 152.0 KB | 16.0 KB | 96.0 KB | 0 | 7 | ~1.1k |  |
| public.anon_insert_rate | 0 | 144.0 KB | 8.0 KB | 96.0 KB | ~40 | ~370 | ~530 | 2026-12-09 |
| public.ops_grant_audit | ~600 | 144.0 KB | 80.0 KB | 32.0 KB | 0 | 4 | 0 |  |
| public.orders | 5 | 144.0 KB | 8.0 KB | 96.0 KB | 0 | ~27.9k | ~30.2k |  |
| public.crm_callback_events | ~110 | 136.0 KB | 16.0 KB | 80.0 KB | 0 | 4 | ~10 |  |
| public.kit_component_types | ~130 | 136.0 KB | 32.0 KB | 64.0 KB | 0 | 9 | ~5.6k |  |
| public.smoke_test_runs | ~310 | 136.0 KB | 48.0 KB | 56.0 KB | 0 | 8 | 4 |  |
| public.supplier_field_mappings | ~190 | 136.0 KB | 48.0 KB | 56.0 KB | 0 | 7 | ~700 |  |
| ops.wraparound_monitor_log | ~350 | 128.0 KB | 64.0 KB | 32.0 KB | 0 | 1 | 3 |  |
| public.mockup_credit_transactions | 4 | 128.0 KB | 8.0 KB | 80.0 KB | 0 | 6 | 0 |  |
| public.sm_category_pages | ~50 | 128.0 KB | 40.0 KB | 48.0 KB | 0 | 4 | ~360 |  |
| public.variation_values | ~170 | 128.0 KB | 24.0 KB | 64.0 KB | 0 | 5 | 1 |  |
| public.kill_switch_hits | 0 | 120.0 KB | 8.0 KB | 88.0 KB | 0 | 8 | 5 |  |
| public.organization_members | ~90 | 120.0 KB | 24.0 KB | 64.0 KB | 0 | 1 | ~150 | 2026-12-07 |
| public.ai_function_routing | ~20 | 112.0 KB | 16.0 KB | 64.0 KB | 0 | 9 | ~20 |  |
| public.color_groups | ~20 | 112.0 KB | 8.0 KB | 64.0 KB | 2 | ~49.9k | ~11.6k |  |
| public.favorite_lists | ~20 | 112.0 KB | 8.0 KB | 64.0 KB | 0 | ~12.5k | ~52.4k |  |
| public.integration_credentials | ~20 | 112.0 KB | 8.0 KB | 64.0 KB | 0 | ~23.3k | 0 |  |
| public.material_types | ~100 | 112.0 KB | 24.0 KB | 48.0 KB | 7 | ~82.6k | ~22.3k |  |
| public.user_organizations | ~90 | 112.0 KB | 16.0 KB | 64.0 KB | 0 | ~31.1M | ~2B | 2026-12-07 |
| public.dashboard_insights_cache | 1 | 104.0 KB | 8.0 KB | 48.0 KB | 8 | ~700 | 8 |  |
| public.magazine_reader_state | 0 | 104.0 KB | 8.0 KB | 72.0 KB | 0 | 8 | 0 |  |
| public.navigation_analytics | ~70 | 104.0 KB | 16.0 KB | 32.0 KB | 0 | ~20 | 0 |  |
| public.supplier_subtype_category_map | ~100 | 104.0 KB | 24.0 KB | 48.0 KB | 0 | 7 | 4 |  |
| public.admin_settings | 1 | 96.0 KB | 16.0 KB | 48.0 KB | 0 | ~320.8k | 0 |  |
| public.attribute_definitions | ~50 | 96.0 KB | 8.0 KB | 48.0 KB | 0 | 8 | 1 |  |
| public.color_synonym_map | ~10 | 96.0 KB | 16.0 KB | 48.0 KB | 0 | 5 | 0 |  |
| public.commemorative_dates | ~40 | 96.0 KB | 16.0 KB | 48.0 KB | 0 | ~3.7k | ~18.7k |  |
| public.enriched_contacts | ~50 | 96.0 KB | 24.0 KB | 32.0 KB | 0 | 3 | 4 |  |
| public.import_pipeline_steps | ~50 | 96.0 KB | 24.0 KB | 32.0 KB | 0 | 9 | 4 |  |
| public.inbound_webhook_events | ~60 | 96.0 KB | 16.0 KB | 48.0 KB | 0 | 8 | 0 |  |
| public.material_groups | ~10 | 96.0 KB | 8.0 KB | 48.0 KB | 0 | ~17.7k | ~23.2k |  |
| public.material_variations | ~20 | 96.0 KB | 8.0 KB | 48.0 KB | 0 | 5 | 0 |  |
| public.pipeline_known_issues | 8 | 96.0 KB | 16.0 KB | 48.0 KB | 0 | ~10 | 0 |  |
| public.ramo_atividade_filho | ~110 | 96.0 KB | 16.0 KB | 48.0 KB | 0 | ~22.5k | ~10 |  |
| public.role_permissions | ~120 | 96.0 KB | 16.0 KB | 48.0 KB | 0 | ~39.3k | 0 |  |
| public.supplier_attribute_definitions | ~10 | 96.0 KB | 8.0 KB | 48.0 KB | 0 | 5 | 0 |  |
| public.supplier_branches | 7 | 96.0 KB | 8.0 KB | 48.0 KB | 0 | ~150.1k | 0 |  |
| public.category_attributes | ~100 | 88.0 KB | 24.0 KB | 32.0 KB | 0 | 7 | 2 |  |
| public.collections | ~100 | 88.0 KB | 16.0 KB | 32.0 KB | ~70 | ~580 | ~39.3k |  |
| public.follow_up_reminders | ~150 | 88.0 KB | 40.0 KB | 16.0 KB | 0 | 6 | 0 |  |
| public.spot_stock_collect_log | ~160 | 88.0 KB | 24.0 KB | 32.0 KB | ~70 | ~110 | ~610 |  |
| public.supplier_value_mappings | ~100 | 88.0 KB | 24.0 KB | 32.0 KB | 0 | 6 | 0 |  |
| ops.pgss_history | ~70 | 80.0 KB | 16.0 KB | 32.0 KB | 0 | 1 | 0 |  |
| public.ai_providers | 5 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | 8 | ~10 |  |
| public.audit_log | 0 | 80.0 KB | 0 B | 56.0 KB | 0 | 6 | 0 |  |
| public.b2b_collections | 9 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | ~40 | 8 |  |
| public.category_commemorative_dates | ~50 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | ~10 | ~20 |  |
| public.cf_recon_inflight | 0 | 80.0 KB | 8.0 KB | 56.0 KB | 0 | 6 | 0 |  |
| public.color_nuances | 7 | 80.0 KB | 8.0 KB | 32.0 KB | ~10 | ~5.3k | 2 |  |
| public.magazine_public_reactions | 0 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | 4 | 0 |  |
| public.organizations | 1 | 80.0 KB | 8.0 KB | 32.0 KB | 0 | ~39.4k | 0 |  |
| public.password_reset_requests | 0 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | ~610 | 0 |  |
| public.property_definitions | ~100 | 80.0 KB | 16.0 KB | 32.0 KB | 2 | ~14.8k | ~70 |  |
| public.sm_worker_partitions | ~10 | 80.0 KB | 8.0 KB | 32.0 KB | 0 | 5 | 0 |  |
| public.supplier_settings | 5 | 80.0 KB | 8.0 KB | 32.0 KB | 0 | ~66.8k | ~560 |  |
| public.supplier_video_requirements | 4 | 80.0 KB | 8.0 KB | 32.0 KB | 0 | 5 | 0 |  |
| public.user_onboarding | 2 | 80.0 KB | 8.0 KB | 32.0 KB | 0 | ~40k | 0 |  |
| public.variation_types | ~20 | 80.0 KB | 8.0 KB | 32.0 KB | 0 | ~10 | 3 |  |
| public._qa_pct_results | ~320 | 72.0 KB | 24.0 KB | 16.0 KB | 0 | 4 | 0 |  |
| public.category_accessory_categories | 3 | 72.0 KB | 8.0 KB | 64.0 KB | 0 | ~10 | ~10 |  |
| public.category_variation_types | ~20 | 72.0 KB | 8.0 KB | 64.0 KB | 0 | 9 | ~20 |  |
| public.collection_products | ~30 | 72.0 KB | 8.0 KB | 64.0 KB | 0 | 4 | 3 |  |
| public.content_articles | 0 | 72.0 KB | 8.0 KB | 56.0 KB | 0 | 4 | 0 |  |
| public.ingestion_run_log | ~100 | 72.0 KB | 16.0 KB | 16.0 KB | 0 | ~10 | 0 |  |
| public.mockup_credits | 4 | 72.0 KB | 8.0 KB | 32.0 KB | 0 | 6 | 0 |  |
| public.spot_health_log | ~100 | 72.0 KB | 24.0 KB | 16.0 KB | 0 | 6 | 1 |  |
| public.system_documentation | ~40 | 72.0 KB | 24.0 KB | 16.0 KB | 0 | 7 | 0 |  |
| public.user_comparisons | 0 | 72.0 KB | 8.0 KB | 56.0 KB | 1 | ~1.1k | 0 |  |
| supplier_stricker.customization_tables | 8 | 72.0 KB | 8.0 KB | 64.0 KB | 0 | 0 | 0 |  |
| supplier_stricker.optionals | 0 | 72.0 KB | 0 B | 64.0 KB | 0 | 0 | 0 |  |
| internal.managed_schema_dictionary | ~70 | 64.0 KB | 16.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.ai_models | ~20 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | ~10 | 4 |  |
| public.auto_tag_rules | ~80 | 64.0 KB | 16.0 KB | 16.0 KB | 0 | 6 | 0 |  |
| public.category_area_techniques | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 4 | ~52.8k |  |
| public.collection_items_trash | 0 | 64.0 KB | 0 B | 40.0 KB | 0 | ~10 | 0 |  |
| public.edge_function_invocations | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 4 | 0 |  |
| public.endomarketing_themes | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 4 | 0 |  |
| public.inbound_webhook_endpoints | 2 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 4 | 0 |  |
| public.kit_typical_dims | ~90 | 64.0 KB | 16.0 KB | 16.0 KB | 0 | 4 | 8 |  |
| public.magazine_public_view_events_2026_10 | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 6 | 0 |  |
| public.order_items | 9 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | ~21.5k | 0 |  |
| public.packagings | ~10 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | ~10 | ~30 |  |
| public.personalization_technique_mappings | ~10 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 7 | 0 |  |
| public.product_faqs | 6 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | ~32.5k | 0 |  |
| public.ramo_atividade | ~20 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | ~22.8k | ~50 |  |
| public.shipping_boxes | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 4 | ~1.7k |  |
| public.supplier_field_priority | ~10 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 6 | 0 |  |
| public.system_changelog | ~30 | 64.0 KB | 16.0 KB | 16.0 KB | 0 | 6 | 0 |  |
| public.target_audiences | ~40 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 6 | 3 |  |
| public.voice_command_logs | ~50 | 64.0 KB | 16.0 KB | 16.0 KB | 0 | ~30 | 0 |  |
| public.category_colors | ~30 | 56.0 KB | 8.0 KB | 48.0 KB | 0 | ~40 | ~100 |  |
| public.category_target_audiences | ~10 | 56.0 KB | 8.0 KB | 48.0 KB | 0 | 7 | 0 |  |
| public.commemorative_date_colors | ~30 | 56.0 KB | 8.0 KB | 48.0 KB | 0 | 6 | 0 |  |
| public.favorite_items_trash | 0 | 56.0 KB | 8.0 KB | 40.0 KB | 0 | ~580 | 0 |  |
| public.kit_save_requests | 1 | 56.0 KB | 8.0 KB | 48.0 KB | 0 | 5 | 0 |  |
| public.magazine_public_view_events_2026_07 | 0 | 56.0 KB | 8.0 KB | 40.0 KB | 0 | 6 | 0 |  |
| public.magazine_view_rollup_watermark | 1 | 56.0 KB | 8.0 KB | 16.0 KB | ~40 | ~200 | 0 | 2026-12-08 |
| public.mockup_approval_links | 0 | 56.0 KB | 8.0 KB | 40.0 KB | 0 | 4 | 0 |  |
| public.mockup_generation_jobs | 0 | 56.0 KB | 8.0 KB | 40.0 KB | 0 | 5 | 0 |  |
| public.outbound_webhooks | 1 | 56.0 KB | 8.0 KB | 40.0 KB | 0 | ~100 | 0 |  |
| public.product_target_audiences | 0 | 56.0 KB | 8.0 KB | 48.0 KB | 0 | 4 | 0 |  |
| public.quote_comments | 0 | 56.0 KB | 0 B | 48.0 KB | 0 | 4 | 0 |  |
| public.secret_rotation_log | 0 | 56.0 KB | 8.0 KB | 40.0 KB | 0 | ~90 | 0 |  |
| public.supplier_packagings | ~10 | 56.0 KB | 8.0 KB | 48.0 KB | 0 | 9 | ~10 |  |
| public.webhook_delivery_locks | 0 | 56.0 KB | 8.0 KB | 40.0 KB | 0 | ~100 | 0 |  |
| prod_audit.classification_rules | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.attribute_groups | 8 | 48.0 KB | 8.0 KB | 32.0 KB | 1 | ~10 | 0 |  |
| public.binding_types | 8 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~20 | ~330 |  |
| public.business_calendar | ~30 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 6 | 0 |  |
| public.category_print_areas | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~26.4k | ~10 |  |
| public.city_whitelist | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 4 | 0 |  |
| public.classify_functions_registry | ~20 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~10 | 0 |  |
| public.cover_finishes | 9 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~20 | ~30 |  |
| public.cover_materials | ~20 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~20 | ~670 |  |
| public.cover_types | 3 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~20 | ~280 |  |
| public.crm_seller_identity_links | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 4 | ~4.1k |  |
| public.device_login_notifications | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~30 | 0 |  |
| public.expert_conversations | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~38.6k | 0 |  |
| public.freight_settings | 1 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~1.9k | 0 |  |
| public.image_types | ~20 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~30 | ~120 |  |
| public.ip_whitelist | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 5 | 0 |  |
| public.kit_quote_requests | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 5 | 0 |  |
| public.notebook_features | ~20 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 5 | ~780 |  |
| public.notification_templates | 7 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 7 | 0 |  |
| public.packaging_compatibility_config | ~20 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~107.9k | 0 |  |
| public.packaging_types | ~10 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 7 | 5 |  |
| public.paper_colors | 4 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~20 | ~260 |  |
| public.paper_formats | 6 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~20 | ~230 |  |
| public.paper_rulings | 5 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~20 | ~590 |  |
| public.personalization_techniques | ~10 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~8.7k | 0 |  |
| public.roles | 7 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 4 | 0 |  |
| public.sales_goals | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 4 | ~1.1k |  |
| public.schema_signature_drift_allowlist | 1 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~50 | 0 |  |
| public.stock_notes | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | 4 | 0 |  |
| public.supplier_sub_brands | 4 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~28.3k | 0 |  |
| public.system_kill_switches | 7 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~2.5k | 2 |  |
| public.user_2fa_settings | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 4 | 0 |  |
| public.user_known_devices | 0 | 48.0 KB | 8.0 KB | 32.0 KB | ~30 | ~140 | 0 |  |
| public.video_types | ~10 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 7 | 0 |  |
| public.webhook_deliveries | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 9 | 0 |  |
| public.webhook_outbox | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 6 | 0 |  |
| supplier_stricker.customization_options | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | 0 | 0 |  |
| public._bkp_kit_material_20261205b | ~210 | 40.0 KB | 32.0 KB | 0 B | 0 | 1 |  |  |
| public.ai_usage_quotas | 7 | 40.0 KB | 8.0 KB | 32.0 KB | 0 | ~580 | 0 |  |
| public.binding_colors | 4 | 40.0 KB | 8.0 KB | 32.0 KB | 0 | ~20 | ~70 |  |
| public.commemorative_date_exclusions | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 6 | 0 |  |
| public.enrichment_log | 0 | 40.0 KB | 8.0 KB | 24.0 KB | 0 | 6 | 0 |  |
| public.external_connections | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | ~190 | 0 |  |
| public.file_scan_logs | 0 | 40.0 KB | 8.0 KB | 24.0 KB | 0 | 4 | 0 |  |
| public.kit_templates | 0 | 40.0 KB | 8.0 KB | 24.0 KB | 0 | ~3.4k | 0 |  |
| public.magazine_templates | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 9 | 0 |  |
| public.paper_weights | 9 | 40.0 KB | 8.0 KB | 32.0 KB | 0 | ~20 | ~30 |  |
| public.supplier_unit_conversions | ~20 | 40.0 KB | 8.0 KB | 32.0 KB | 0 | 5 | 0 |  |
| public.tecnicas_gravacao | ~20 | 40.0 KB | 8.0 KB | 32.0 KB | 0 | ~20 | 2 |  |
| public.user_token_revocations | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | ~1.7k | 0 |  |
| public.variant_commemorative_dates | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | ~21.1k | 0 |  |
| supplier_stricker.product_types | 0 | 40.0 KB | 0 B | 40.0 KB | 0 | 0 | 0 |  |
| supplier_stricker.stg_optionals | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 0 | 0 |  |
| supplier_stricker.sync_log | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 0 | 0 |  |
| cf_recon.crawl_run | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| cf_recon.metric_snapshot | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.access_blocked_log | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 4 | 0 |  |
| public.analytics_events | 3 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 7 | 0 |  |
| public.art_file_attachments | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 5 | 0 |  |
| public.attribute_equivalences | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 4 | 0 |  |
| public.cron_job_timeout_map | ~30 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 4 | 0 |  |
| public.e2e_cleanup_rate_limit | 2 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 4 | 0 |  |
| public.eco_material_config | 7 | 32.0 KB | 8.0 KB | 16.0 KB | 2 | ~40 | 0 |  |
| public.expert_messages | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 8 | 0 |  |
| public.favorite_item_reactions | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 6 | 0 |  |
| public.feminine_color_config | 2 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~610 | 0 |  |
| public.geo_allowed_countries | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 5 | 0 |  |
| public.kit_comments | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 4 | 0 |  |
| public.kit_ficha_session_log | ~30 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 4 | 0 |  |
| public.kit_share_tokens | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 5 | 0 |  |
| public.magazine_duplicate_requests | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 4 | 0 |  |
| public.magazine_public_view_events_2026_08 | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 6 | 0 |  |
| public.magazine_public_view_events_2026_09 | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 6 | 0 |  |
| public.magazine_public_view_events_2027_01 | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 6 | 0 |  |
| public.magazine_public_view_events_2027_02 | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 6 | 0 |  |
| public.magazine_public_view_events_2027_03 | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 6 | 0 |  |
| public.magazine_public_view_events_default | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~10 | 0 |  |
| public.magazine_templates_catalog | ~10 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~1.2k | 0 |  |
| public.mcp_api_keys | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 5 | 0 |  |
| public.mcp_kv | 1 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 5 | 0 |  |
| public.mcp_sessions | 1 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 5 | 0 |  |
| public.mockup_templates | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 5 | 0 |  |
| public.optimization_queue | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 5 | 0 |  |
| public.ownership_audit_reports | 1 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 4 | 0 |  |
| public.permissions | ~30 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 4 | 0 |  |
| public.personalization_simulations | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 4 | 0 |  |
| public.pipeline_control | 1 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~190 | 0 |  |
| public.product_component_location_techniques | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 6 | 0 |  |
| public.product_group_members | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 5 | 0 |  |
| public.product_price_freshness_overrides | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 4 | 0 |  |
| public.quote_approval_tokens | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~590 | 0 |  |
| public.quote_versions | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 5 | 0 |  |
| public.saved_stock_views | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 4 | ~830 |  |
| public.schema_drift_allowlist | ~20 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 4 | 0 |  |
| public.security_settings | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 6 | 0 |  |
| public.spot_typecode_map | ~30 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 4 | 0 |  |
| public.step_up_audit_log | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 6 | 0 |  |
| public.system_settings | 2 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~71.7k | 0 |  |
| public.user_allowed_ips | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 4 | 0 |  |
| public.user_favorites | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 4 | 0 |  |
| public.user_ip_allowlist | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 5 | 0 |  |
| public.webhook_request_nonces | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~90 | 0 |  |
| supplier_stricker.stg_product_types | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| supplier_stricker.stg_products | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| supplier_stricker.stocks | 0 | 32.0 KB | 0 B | 32.0 KB | 0 | 0 | 0 |  |
| public.access_security_settings | 1 | 24.0 KB | 8.0 KB | 16.0 KB | 0 | ~7.6k | 0 |  |
| public.cart_templates | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 4 | 0 |  |
| public.collection_item_reactions | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 4 | 0 |  |
| public.company_email_patterns | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~10 | 0 |  |
| public.comparison_reactions | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 4 | 0 |  |
| public.connection_test_history | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 6 | 0 |  |
| public.cron_watchdog_log | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 6 | 0 |  |
| public.kit_collaborators | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 4 | 0 |  |
| public.kit_variants | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 4 | 0 |  |
| public.magic_up_campaigns | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~580 | 0 |  |
| public.mcp_key_auto_revocations | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 4 | 0 |  |
| public.optimization_queue_runs | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 4 | 0 |  |
| public.product_component_locations | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 6 | 0 |  |
| public.product_endomarketing | 0 | 24.0 KB | 0 B | 24.0 KB | 0 | 4 | 0 |  |
| public.product_group_components | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 5 | 0 |  |
| public.product_group_location_techniques | 0 | 24.0 KB | 0 B | 24.0 KB | 0 | 5 | 0 |  |
| public.product_group_locations | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 6 | 0 |  |
| public.quote_templates | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 4 | 0 |  |
| public.saved_trends_views | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~560 | 0 |  |
| public.scheduled_reports | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~760 | 0 |  |
| public.search_queries | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 5 | 0 |  |
| public.step_up_challenges | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~370 | 0 |  |
| public.user_notification_preferences | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 6 | 0 |  |
| public.user_search_history | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 9 | 0 |  |
| public.visual_search_feedback | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 5 | 0 |  |
| supplier_stricker.canceled_products | 0 | 24.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| supplier_stricker.category_mappings | 0 | 24.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| supplier_stricker.colors | 0 | 24.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| supplier_stricker.products | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| supplier_stricker.stg_colors | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| supplier_stricker.stg_customizations | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| supplier_stricker.stg_stock | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.ai_usage_events | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 6 | 0 |  |
| public.companies | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 6 | 0 |  |
| public.component_media | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 4 | 0 |  |
| public.conversation_audit_logs | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 4 | 0 |  |
| public.conversation_delivery_status | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 4 | 0 |  |
| public.conversation_event_history | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 5 | 0 |  |
| public.external_connections_sync_log | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 4 | 0 |  |
| public.hardening_health_snapshots | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 6 | 0 |  |
| public.magic_up_brand_kits | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 7 | 0 |  |
| public.magic_up_comments | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 5 | 0 |  |
| public.magic_up_public_shares | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 5 | 0 |  |
| public.magic_up_reactions | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 5 | 0 |  |
| public.mcp_full_grantors | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 8 | 0 |  |
| public.mockup_prompt_configs | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 4 | 0 |  |
| public.mockup_prompt_history | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 4 | 0 |  |
| public.notification_preferences | 0 | 16.0 KB | 0 B | 16.0 KB | 0 | 6 | 0 |  |
| public.notifications | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 7 | 0 |  |
| public.order_item_personalizations | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 4 | 0 |  |
| public.ownership_repair_logs | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 5 | 0 |  |
| public.product_components | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 5 | 0 |  |
| public.product_groups | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 5 | 0 |  |
| public.product_search_logs | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 5 | 0 |  |
| public.product_sync_logs | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 5 | 0 |  |
| public.public_token_failures | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~370 | 0 |  |
| public.push_subscriptions | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 4 | 0 |  |
| public.quote_drafts | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 7 | 0 |  |
| public.recently_viewed_products | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~110 | 0 |  |
| public.rls_denial_log | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 5 | 0 |  |
| public.role_migration_batches | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 4 | 0 |  |
| public.role_migration_items | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 4 | 0 |  |
| public.saved_filters | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~5.8k | 0 |  |
| public.simulator_wizard_drafts | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~530 | 0 |  |
| public.step_up_tokens | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~370 | 0 |  |
| public.supplier_products_raw_history_default | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~120 | 0 |  |
| public.supplier_products_raw_history_p2027_01 | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~120 | 0 |  |
| public.supplier_products_raw_history_p2027_02 | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~120 | 0 |  |
| public.supplier_products_raw_history_p2027_03 | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~120 | 0 |  |
| public.supplier_products_raw_history_p2027_04 | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~120 | 0 |  |
| public.supplier_products_raw_history_p2027_05 | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~120 | 0 |  |
| public.supplier_products_raw_history_p2027_06 | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~120 | 0 |  |
| public.supplier_products_raw_history_p2027_07 | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~120 | 0 |  |
| public.supplier_products_raw_history_p2027_08 | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~120 | 0 |  |
| public.supplier_products_raw_history_p2027_09 | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~120 | 0 |  |
| public.supplier_products_raw_history_p2027_10 | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~120 | 0 |  |
| public.supplier_products_raw_history_p2027_11 | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~120 | 0 |  |
| public.supplier_products_raw_history_p2027_12 | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~120 | 0 |  |
| public.user_filter_presets | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 4 | 0 |  |
| public.user_preferences | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 7 | 0 |  |
| public.video_variant_links | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 4 | 0 |  |
| public.webhook_delivery_metrics | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 6 | 0 |  |
| supplier_stricker.stg_images | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.magazine_public_view_events | 0 | 0 B | 0 B | 0 B | 0 | 0 | 0 |  |
| public.supplier_products_raw_history | ~892.4k | 0 B | 0 B | 0 B | 0 | 0 | 0 |  |


## Índices nunca usados (candidatos a remoção; ignore PK/UNIQUE)

| índice | tabela | tamanho |
|---|---|---|
| idx_ghost_queue_dispatch | cf_recon.cf_ghost_check_queue | 128.0 KB |
| idx_ghost_queue_status | cf_recon.cf_ghost_check_queue | 248.0 KB |
| idx_cf_recon_cfimg_last_seen | cf_recon.cf_image | 664.0 KB |
| idx_cf_recon_cfimg_uploaded | cf_recon.cf_image | 2.0 MB |
| idx_sug_gap | classification_audit.category_suggestions | 136.0 KB |
| idx_sug_product | classification_audit.category_suggestions | 264.0 KB |
| idx_sug_score | classification_audit.category_suggestions | 152.0 KB |
| idx_mv_product_leaf_category_leaf_id | internal.mv_product_leaf_category | 112.0 KB |
| idx_table_size_history_table_captured | ops.table_size_history | 464.0 KB |
| idx_catkw_name_trgm | prod_audit.category_keywords | 256.0 KB |
| idx_pf_current | prod_audit.product_features | 672.0 KB |
| idx_pf_materials | prod_audit.product_features | 328.0 KB |
| idx_pf_name_trgm | prod_audit.product_features | 4.8 MB |
| idx_pf_tokens | prod_audit.product_features | 656.0 KB |
| idx_ipt_packaging | public.included_packaging_techniques | 88.0 KB |
| idx_fk_kit_component_enrichment_raw_kit_component_id | public.kit_component_enrichment_raw | 184.0 KB |
| idx_fk_kit_component_enrichment_raw_kit_product_id | public.kit_component_enrichment_raw | 96.0 KB |
| idx_fk_kit_component_enrichment_raw_promoted_component_id | public.kit_component_enrichment_raw | 184.0 KB |
| idx_fk_kit_component_enrichment_raw_promoted_padronizacao_id | public.kit_component_enrichment_raw | 232.0 KB |
| idx_fk_kit_component_padronizacao_kit_product_id | public.kit_component_padronizacao | 168.0 KB |
| idx_fk_kit_component_padronizacao_raw_id | public.kit_component_padronizacao | 440.0 KB |
| idx_kit_component_padronizacao_component_type_code | public.kit_component_padronizacao | 112.0 KB |
| idx_kit_component_padronizacao_pkg_type_code | public.kit_component_padronizacao | 112.0 KB |
| idx_kit_component_padronizacao_reviewed_by | public.kit_component_padronizacao | 104.0 KB |
| idx_kit_padronizacao_material_id | public.kit_component_padronizacao | 112.0 KB |
| idx_kcpa_component | public.kit_component_print_areas | 224.0 KB |
| idx_kcvs_variant | public.kit_component_variant_skus | 96.0 KB |
| magazine_public_view_events_2026_11_magazine_id_idx | public.magazine_public_view_events_2026_11 | 80.0 KB |
| magazine_public_view_events_2026_11_token_hash_viewed_at_idx | public.magazine_public_view_events_2026_11 | 224.0 KB |
| magazine_public_view_events_2026_12_token_hash_viewed_at_idx | public.magazine_public_view_events_2026_12 | 128.0 KB |
| idx_magazines_published | public.magazines | 160.0 KB |
| idx_mv_stock_rupture_alert_supplier_id | public.mv_stock_rupture_alert | 592.0 KB |
| idx_fk_product_commemorative_dates_category_id | public.product_commemorative_dates | 256.0 KB |
| idx_fk_product_images_canonical_image_id | public.product_images | 984.0 KB |
| idx_pi_canonical | public.product_images | 896.0 KB |
| idx_pi_content_hash | public.product_images | 6.4 MB |
| idx_product_images_cf_verified_at | public.product_images | 504.0 KB |
| idx_product_images_color_id | public.product_images | 1.4 MB |
| idx_product_images_status_active | public.product_images | 512.0 KB |
| idx_fk_product_kit_components_padronizacao_id | public.product_kit_components | 232.0 KB |
| idx_product_novelties_expires_sweep | public.product_novelties | 96.0 KB |
| idx_product_seo_audit | public.product_seo | 344.0 KB |
| idx_variants_capacity_ml | public.product_variants | 504.0 KB |
| idx_variants_color_name_active | public.product_variants | 560.0 KB |
| idx_product_views_pid_created | public.product_views | 216.0 KB |
| idx_products_color_swatches_gin | public.products | 13.3 MB |
| idx_products_dimensions_source | public.products | 288.0 KB |
| idx_products_price_last_verified_at | public.products | 504.0 KB |
| idx_products_seo_listing | public.products | 856.0 KB |
| idx_produto_ramo_atividade_produto | public.produto_ramo_atividade | 1.3 MB |
| idx_pad_product | public.produtos_padronizacao | 496.0 KB |
| idx_padvar_color_id_2 | public.produtos_padronizacao_variantes | 80.0 KB |
| idx_padvar_raw_id | public.produtos_padronizacao_variantes | 1.1 MB |
| idx_fk_produtos_site_padronizacao_raw_id | public.produtos_site_padronizacao | 112.0 KB |
| idx_fk_stock_daily_summary_supplier_id | public.stock_daily_summary | 26.6 MB |
| idx_stock_snapshots_product_id | public.stock_snapshots | 2.4 MB |
| idx_stock_snapshots_supplier_branch_id | public.stock_snapshots | 1.9 MB |
| idx_stock_snapshots_supplier_id | public.stock_snapshots | 1.9 MB |
| idx_stock_snapshots_variant_supplier | public.stock_snapshots | 3.3 MB |
| idx_stock_snapshots_variant_supplier_source_id | public.stock_snapshots | 2.8 MB |
| idx_spr_variant_stock_synced | public.supplier_products_raw | 1.5 MB |
| idx_xbz_upload_mapping_request_id | public.xbz_upload_mapping | 1.4 MB |


## Storage

| bucket | objetos (~) | tamanho |
|---|---|---|
| art-files | 3 | 1.3 MB |
| mockup-assets | 4 | 305.3 KB |
| scripts | 1 | 3.5 KB |


## Auth (agregados)

| métrica | valor |
|---|---|
| usuários (~) | ~90 |
| confirmados (~) | ~90 |
| criados últimos 30d (~) | ~70 |

| provider | usuários (~) |
|---|---|
| email | ~90 |


## Consultas mais custosas (pg_stat_statements, desde o último reset)
| role | chamadas (~) | total ms (~) | média ms | query |
|---|---|---|---|---|
| authenticated | ~65.8k | ~23.2M | 353.28 | `WITH pgrst_source AS ( SELECT "public"."v_products_public"."id", "public"."v_products_public"."name", "public"."v_products_public"."sku", "public"."v_products_public"."sale_price", "public"."v_products_public"."primary_i` |
| authenticated | ~69.8k | ~15.2M | 217.14 | `WITH pgrst_source AS ( SELECT "public"."stock_daily_summary"."product_id", "public"."stock_daily_summary"."variant_id", "public"."stock_daily_summary"."summary_date", "public"."stock_daily_summary"."units_depleted", "pub` |
| authenticated | ~97.5k | ~12.4M | 126.75 | `WITH pgrst_source AS (SELECT "pgrst_call".* FROM "public"."fn_get_product_intelligence_all"() pgrst_call) SELECT $3::bigint AS total_result_set, pg_catalog.count(_postgrest_t) AS page_total, coalesce(json_agg(_postgrest_` |
| authenticated | ~6.1k | ~10.6M | 1755.04 | `WITH pgrst_source AS ( SELECT "public"."product_images"."id", "public"."product_images"."product_id", "public"."product_images"."variant_id", "public"."product_images"."supplier_code", "public"."product_images"."url_cdn"` |
| postgres | ~2.1k | ~9.9M | 4752.79 | `with extension_oids as ( select objid from pg_depend d WHERE d.refclassid = $1::regclass and d.classid = $2::regclass ), enums as ( SELECT t.oid as enum_oid, n.nspname as "schema", t.typname as name FROM pg_catalog.pg_ty` |
| authenticated | ~33.9k | ~8.3M | 243.61 | `WITH pgrst_source AS ( SELECT "public"."v_products_public"."id", "public"."v_products_public"."name", "public"."v_products_public"."sku", "public"."v_products_public"."supplier_reference", "public"."v_products_public"."s` |
| authenticated | ~6.1k | ~8.2M | 1348.67 | `WITH pgrst_source AS ( SELECT "public"."variant_supplier_sources"."id", "public"."variant_supplier_sources"."variant_id", "public"."variant_supplier_sources"."supplier_id", "public"."variant_supplier_sources"."supplier_s` |
| authenticated | ~39k | ~8M | 204.30 | `WITH pgrst_source AS (SELECT pgrst_call.pgrst_scalar FROM (SELECT "public"."fn_get_stock_notification_counts"() pgrst_scalar) pgrst_call) SELECT $3::bigint AS total_result_set, $4 AS page_total, coalesce(json_agg(_postgr` |
| postgres | ~5.4k | ~7.3M | 1357.89 | `SELECT public.fn_cron_safe_run($1::bigint, $2, $3, $4)` |
| service_role | ~4.2k | ~6.9M | 1646.22 | `WITH pgrst_source AS (INSERT INTO "public"."supplier_products_raw"("raw_data", "source_channel", "source_endpoint", "status", "supplier_id", "supplier_reference", "supplier_sku") SELECT "pgrst_body"."raw_data", "pgrst_bo` |
| authenticated | ~5.7k | ~6.9M | 1202.38 | `WITH pgrst_source AS ( SELECT "public"."tags".* FROM "public"."tags" LIMIT $1 OFFSET $2 ) SELECT $3::bigint AS total_result_set, pg_catalog.count(_postgrest_t) AS page_total, coalesce(json_agg(_postgrest_t), $4) AS body,` |
| authenticated | ~340 | ~5.9M | 17740.37 | `WITH pgrst_source AS ( SELECT "public"."login_attempts".* FROM "public"."login_attempts" LIMIT $1 OFFSET $2 ) SELECT $3::bigint AS total_result_set, pg_catalog.count(_postgrest_t) AS page_total, coalesce(json_agg(_postgr` |
| authenticated | ~39k | ~4.1M | 106.27 | `WITH pgrst_source AS (SELECT "pgrst_call".* FROM (SELECT $1 AS json_data) pgrst_payload, LATERAL (SELECT "p_limit" FROM json_to_record(pgrst_payload.json_data) AS _("p_limit" integer) LIMIT $4) pgrst_body , LATERAL "publ` |
| authenticated | ~39k | ~4M | 103.86 | `WITH pgrst_source AS (SELECT "pgrst_call".* FROM (SELECT $1 AS json_data) pgrst_payload, LATERAL (SELECT "p_limit" FROM json_to_record(pgrst_payload.json_data) AS _("p_limit" integer) LIMIT $4) pgrst_body , LATERAL "publ` |
| authenticated | ~13.6k | ~3.7M | 270.78 | `WITH pgrst_source AS ( SELECT "public"."v_catalog_stats"."total_variants", "public"."v_catalog_stats"."total_suppliers" FROM "public"."v_catalog_stats" LIMIT $1 OFFSET $2 ) SELECT $3::bigint AS total_result_set, pg_catal` |


## Conexões
| usuário | estado | n |
|---|---|---|
| authenticator | idle | 31 |
| pgbouncer | idle | 1 |
| postgres | active | 1 |
| postgres |  | 1 |
| supabase_admin | idle | 1 |
| supabase_admin |  | 1 |
