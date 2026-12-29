# Métricas (voláteis — mudam sem alteração de schema)

Valores aproximados de propósito, para não gerar commits a cada coleta. Fora de `snapshot.json`; o bruto está em `stats.json`.

## Banco

| métrica | valor |
|---|---|
| tamanho | 6.4 GB |
| schema public | 6.1 GB |
| schema archive | 41.3 MB |
| schema analytics | 29.6 MB |
| schema cf_recon | 28.7 MB |
| schema prod_audit | 12.8 MB |
| schema ops | 3.9 MB |
| schema internal | 3.5 MB |
| schema classification_audit | 3.0 MB |
| schema supplier_stricker | 592.0 KB |


## Tabelas (ordenadas por tamanho)

| tabela | linhas (~) | total | heap | índices | linhas mortas (~) | seq scans (~) | idx scans (~) | último autovacuum |
|---|---|---|---|---|---|---|---|---|
| public.stock_daily_summary | ~4M | 1.8 GB | 758.0 MB | 1.0 GB | 0 | 0 | ~30.7k |  |
| public.stock_snapshots | ~198.3k | 790.3 MB | 657.4 MB | 132.7 MB | 0 | 0 | 0 |  |
| public.supplier_products_raw_history_p2026_09 | ~495.9k | 704.6 MB | 676.1 MB | 25.4 MB | 0 | 0 | 0 |  |
| public.supplier_products_raw_history_p2026_10 | ~348.5k | 501.6 MB | 480.3 MB | 18.0 MB | 0 | 0 | 0 |  |
| public.supplier_products_raw | ~21.7k | 376.7 MB | 257.0 MB | 26.8 MB | 3 | 0 | 7 |  |
| public.products | ~8.6k | 223.3 MB | 51.2 MB | 50.0 MB | 0 | ~250 | ~1.6M |  |
| public.product_images | ~85.8k | 173.0 MB | 81.9 MB | 91.1 MB | 0 | ~250 | ~1k |  |
| public.supplier_customization_options_raw | ~46.9k | 155.6 MB | 145.6 MB | 10.0 MB | 0 | 0 | 0 |  |
| public.supplier_products_raw_history_p2026_12 | ~89.9k | 144.6 MB | 137.8 MB | 4.7 MB | 0 | 0 | 0 |  |
| public.bot_detection_log | ~110.6k | 123.3 MB | 113.2 MB | 10.0 MB | 0 | 0 | 0 |  |
| public.frontend_telemetry | ~37.6k | 108.1 MB | 100.4 MB | 7.6 MB | 0 | 0 | 0 |  |
| public.login_attempts | ~84.3k | 97.6 MB | 58.7 MB | 38.9 MB | 0 | 5 | ~40 |  |
| public.variant_supplier_sources | ~21.6k | 81.6 MB | 56.1 MB | 25.3 MB | 0 | 0 | 0 |  |
| public.image_backfill_queue | ~116.4k | 77.2 MB | 52.3 MB | 24.8 MB | 0 | 0 | 0 |  |
| public.supplier_products_raw_history_p2026_11 | ~41.5k | 67.1 MB | 62.7 MB | 2.1 MB | 0 | 0 | 0 |  |
| public.product_relationships | ~156.3k | 55.8 MB | 28.3 MB | 27.5 MB | 0 | 0 | 0 |  |
| public.produtos_padronizacao_variantes | ~21.6k | 46.0 MB | 35.1 MB | 10.4 MB | 0 | 0 | 0 |  |
| public.product_data_archive | ~41.3k | 38.2 MB | 35.7 MB | 2.5 MB | 0 | 0 | 0 |  |
| public.product_variants | ~21.6k | 38.2 MB | 26.6 MB | 11.6 MB | 0 | ~320 | ~5.2k |  |
| public.produtos_padronizacao | ~8.6k | 37.8 MB | 33.6 MB | 3.8 MB | 0 | 0 | 0 |  |
| archive.seo_audit_log | ~93.9k | 37.5 MB | 33.6 MB | 3.9 MB | 0 | 0 | 0 |  |
| public.product_customization_prices | ~33.1k | 32.6 MB | 25.5 MB | 7.1 MB | 0 | 0 | 0 |  |
| public.product_seo | ~8.6k | 27.3 MB | 25.2 MB | 1.8 MB | 0 | 0 | 0 |  |
| public.produto_ramo_atividade | ~54.4k | 24.2 MB | 9.4 MB | 14.8 MB | 0 | 0 | 0 |  |
| cf_recon.cf_image | ~65.5k | 22.2 MB | 14.2 MB | 7.9 MB | 0 | 0 | 0 |  |
| public.product_properties | ~39.8k | 20.2 MB | 13.3 MB | 6.4 MB | 0 | 0 | 0 |  |
| public.categories | ~530 | 18.7 MB | 16.1 MB | 2.5 MB | 0 | ~260 | ~720 |  |
| public.xbz_gallery_staging | ~24.6k | 17.2 MB | 10.8 MB | 6.3 MB | 0 | 0 | 0 |  |
| public.workspace_notifications | ~19.1k | 16.7 MB | 9.5 MB | 7.0 MB | ~80 | ~510 | ~2k |  |
| public.admin_audit_log | ~21.6k | 16.0 MB | 13.9 MB | 2.0 MB | 0 | 0 | 0 |  |
| public.xbz_upload_mapping | ~49k | 14.4 MB | 10.4 MB | 3.9 MB | 0 | 0 | 0 |  |
| public.produtos_site_padronizacao | ~6.9k | 13.5 MB | 11.5 MB | 1.4 MB | 0 | 0 | 0 |  |
| public.product_ai_history | ~8.2k | 13.1 MB | 12.2 MB | 768.0 KB | 0 | 0 | 0 |  |
| public.print_area_techniques | ~30.3k | 12.7 MB | 7.1 MB | 5.6 MB | 0 | ~10 | ~20 |  |
| public.product_tags | ~54.2k | 11.6 MB | 4.4 MB | 7.2 MB | 0 | 0 | ~60 |  |
| prod_audit.product_features | ~6.1k | 11.4 MB | 4.5 MB | 6.9 MB | 0 | 0 | 0 |  |
| public.product_ai_content | ~7.3k | 11.0 MB | 10.1 MB | 792.0 KB | 0 | 0 | 0 |  |
| public.product_category_assignments | ~39.2k | 10.9 MB | 4.3 MB | 6.6 MB | 0 | 0 | 0 |  |
| public.supplier_replenishment_events | ~31.9k | 10.4 MB | 5.3 MB | 5.1 MB | 0 | 1 | 1 |  |
| public.stock_snapshots_archive | ~39.7k | 10.1 MB | 7.1 MB | 3.0 MB | 0 | 0 | 0 |  |
| public.supplier_import_batches | ~1.1k | 9.3 MB | 7.4 MB | 1.9 MB | 0 | 0 | 0 |  |
| public.magazine_items | ~3.9k | 8.6 MB | 7.9 MB | 656.0 KB | 0 | 0 | ~660 |  |
| public.product_edit_audit | ~32.4k | 8.3 MB | 3.7 MB | 4.6 MB | 0 | 0 | 0 |  |
| public.db_connection_snapshots | ~10.1k | 8.1 MB | 7.1 MB | 968.0 KB | 0 | 0 | 0 |  |
| public.product_commemorative_dates | ~35.2k | 8.0 MB | 4.3 MB | 3.7 MB | 0 | 0 | ~40 |  |
| public.kit_component_enrichment_raw | ~6.8k | 7.7 MB | 6.3 MB | 1.4 MB | 0 | 0 | 0 |  |
| public._bkp_f24_backfill_prata_20261211 | ~23.8k | 6.9 MB | 4.4 MB | 2.4 MB | 0 | 0 | 0 |  |
| public.asia_upload_mapping | ~21.6k | 6.1 MB | 4.2 MB | 1.8 MB | 0 | 0 | 0 |  |
| cf_recon.cf_ghost_check_queue | ~17.8k | 5.7 MB | 4.1 MB | 1.6 MB | 0 | 0 | 0 |  |
| public.product_novelties | ~2.3k | 5.6 MB | 3.3 MB | 2.3 MB | 0 | 0 | ~1.6k |  |
| public.product_kit_components | ~3.6k | 5.4 MB | 3.4 MB | 2.0 MB | 0 | 0 | 0 |  |
| public.device_login_notifications | ~14.4k | 5.3 MB | 4.6 MB | 720.0 KB | 0 | ~10 | 0 |  |
| public.kit_component_padronizacao | ~6.8k | 5.0 MB | 2.7 MB | 2.2 MB | 0 | 0 | 0 |  |
| public.request_rate_limits | ~360 | 5.0 MB | 2.0 MB | 2.9 MB | ~20 | 1 | ~80 | 2026-12-29 |
| public.product_materials | ~14.7k | 5.0 MB | 2.1 MB | 2.8 MB | 0 | 0 | ~1.3k |  |
| public.product_packaging_compatibility | ~10.2k | 4.6 MB | 2.8 MB | 1.7 MB | 0 | 0 | 0 |  |
| public.schema_signature_drift_log | ~380 | 4.6 MB | 1.1 MB | 104.0 KB | 0 | 0 | 0 |  |
| public.qa_image_coverage_log | ~2.7k | 4.6 MB | 4.4 MB | 120.0 KB | 0 | 0 | 0 |  |
| public.schema_drift_log | ~420 | 4.5 MB | 912.0 KB | 104.0 KB | 0 | 0 | 0 |  |
| public.supplier_customization_raw | ~330 | 4.3 MB | 4.1 MB | 136.0 KB | 0 | 0 | 0 |  |
| public._bkp_locked_fields_20261209 | ~7.8k | 4.0 MB | 3.7 MB | 312.0 KB | 0 | 0 | 0 |  |
| public.product_attributes | ~15.6k | 4.0 MB | 2.3 MB | 1.6 MB | 0 | 0 | 0 |  |
| public.magazines | ~4.4k | 3.8 MB | 2.5 MB | 1.3 MB | ~40 | 0 | ~1.4k |  |
| public._bkp_f4a_pca_20261209190000 | ~37.9k | 3.7 MB | 3.7 MB | 0 B | 0 | 0 |  |  |
| public.pipeline_run_log | ~2.8k | 3.7 MB | 3.1 MB | 608.0 KB | 0 | 0 | 0 |  |
| ops.table_size_history | ~14.1k | 3.5 MB | 1.2 MB | 2.3 MB | 0 | 0 | 0 |  |
| public.ai_enrichment_queue | ~8.1k | 3.3 MB | 1.8 MB | 1.5 MB | 0 | 0 | 0 |  |
| public.kit_component_print_areas | ~8.5k | 3.3 MB | 1.5 MB | 1.8 MB | 0 | 0 | 0 |  |
| public.b2b_collection_products | ~8.5k | 3.3 MB | 1.2 MB | 2.0 MB | 0 | 0 | 0 |  |
| classification_audit.category_suggestions | ~6.7k | 3.0 MB | 1.4 MB | 1.5 MB | 0 | 0 | 0 |  |
| public.schema_signature_baseline | ~7.2k | 2.9 MB | 1.9 MB | 992.0 KB | 0 | 0 | 0 |  |
| public.tags | ~90 | 2.8 MB | 2.5 MB | 272.0 KB | 0 | ~10 | ~40 |  |
| public.audit_log_gravacao | ~1.1k | 2.7 MB | 1.1 MB | 80.0 KB | 0 | 0 | 0 |  |
| public.product_physical | ~8.5k | 2.4 MB | 1.6 MB | 760.0 KB | 0 | 0 | 0 |  |
| public._bkp_categoria_20261208 | ~4k | 2.4 MB | 2.3 MB | 0 B | 0 | 0 |  |  |
| public.product_similarity_group_members | ~7k | 2.2 MB | 936.0 KB | 1.3 MB | 0 | 0 | 0 |  |
| public.product_supply | ~8.6k | 2.2 MB | 1.4 MB | 792.0 KB | 0 | 0 | 0 |  |
| public.asia_image_import_queue | ~1.2k | 2.1 MB | 608.0 KB | 1.4 MB | 0 | 0 | 0 |  |
| public.product_fiscal | ~8.6k | 2.1 MB | 1.2 MB | 880.0 KB | 0 | 0 | 0 |  |
| public.product_print_positions | ~3.8k | 2.0 MB | 1.5 MB | 512.0 KB | 0 | 0 | 0 |  |
| public.catalog_analytics | ~2.8k | 1.9 MB | 1.7 MB | 200.0 KB | 0 | 0 | 0 |  |
| public.generated_mockups | 1 | 1.9 MB | 8.0 KB | 112.0 KB | 0 | ~10 | 0 |  |
| public.kit_component_variant_skus | ~4.2k | 1.9 MB | 760.0 KB | 1.1 MB | 0 | 0 | 0 |  |
| public.product_videos | ~1.5k | 1.8 MB | 1.3 MB | 472.0 KB | 0 | 0 | 0 |  |
| archive.foto_area_tamanho_20261216 | ~11.9k | 1.7 MB | 1.6 MB | 0 B | 0 | 0 |  |  |
| public.price_history | ~4.2k | 1.7 MB | 1.1 MB | 576.0 KB | 0 | 0 | 0 |  |
| public._bkp_pvp_vss_20261213 | ~3.7k | 1.6 MB | 1.4 MB | 168.0 KB | 0 | 0 | 0 |  |
| public._bkp_f4a_products_cat_20261209190000 | ~8.1k | 1.6 MB | 1.5 MB | 0 B | 0 | 0 |  |  |
| public.product_packaging | ~6.6k | 1.5 MB | 1.1 MB | 424.0 KB | 0 | 0 | 0 |  |
| public.video_import_queue | ~1k | 1.5 MB | 1.2 MB | 256.0 KB | 0 | 0 | 0 |  |
| public.product_deactivation_requests | ~1.9k | 1.2 MB | 744.0 KB | 456.0 KB | 0 | 0 | 0 |  |
| public.product_views | ~3.7k | 1.2 MB | 592.0 KB | 600.0 KB | 0 | 0 | ~70 |  |
| public.magazine_public_view_events_2026_12 | ~2.1k | 1.2 MB | 672.0 KB | 496.0 KB | 0 | 0 | 0 |  |
| public.included_packaging_print_areas | ~2.6k | 1.0 MB | 472.0 KB | 528.0 KB | 0 | 0 | 0 |  |
| public.product_included_packagings | ~1.2k | 1008.0 KB | 680.0 KB | 288.0 KB | 0 | 0 | 0 |  |
| public.product_qa_image_alerts | ~360 | 944.0 KB | 600.0 KB | 304.0 KB | 0 | 0 | 0 |  |
| public.included_packaging_techniques | ~2.8k | 928.0 KB | 448.0 KB | 440.0 KB | 0 | 0 | 0 |  |
| public.video_validation_log | ~2.2k | 912.0 KB | 784.0 KB | 88.0 KB | 0 | 0 | 0 |  |
| public.magazine_public_view_events_2026_11 | ~1.4k | 848.0 KB | 448.0 KB | 368.0 KB | 0 | 0 | 0 |  |
| public.sm_site_url_map | ~1.5k | 848.0 KB | 440.0 KB | 368.0 KB | 0 | 1 | 0 |  |
| public.magic_up_generations | 0 | 816.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 5 |  |
| public.mcp_access_violations | ~1.2k | 752.0 KB | 632.0 KB | 88.0 KB | 0 | 0 | 0 |  |
| archive.cores_unificadas_20261216 | ~6.6k | 712.0 KB | 672.0 KB | 0 B | 0 | 0 |  |  |
| prod_audit.category_keywords | ~440 | 712.0 KB | 240.0 KB | 432.0 KB | 0 | 0 | 0 |  |
| public._bkp_f4a_pad_cat_20261209190000 | ~8.1k | 712.0 KB | 672.0 KB | 0 B | 0 | 0 |  |  |
| public.product_notebook_specs | ~780 | 584.0 KB | 256.0 KB | 288.0 KB | 0 | 0 | 0 |  |
| public.product_group_members | ~1.8k | 576.0 KB | 208.0 KB | 328.0 KB | 0 | 0 | 0 |  |
| public.product_packagings | ~1.4k | 560.0 KB | 224.0 KB | 296.0 KB | 0 | 0 | 0 |  |
| public.product_notebook_features | ~1k | 544.0 KB | 200.0 KB | 304.0 KB | 0 | 0 | 0 |  |
| public.tabela_preco_gravacao_oficial_faixa | ~950 | 536.0 KB | 128.0 KB | 376.0 KB | 0 | 0 | 0 |  |
| public._bkp_vss_stock_synced_at_20261213 | ~5.1k | 512.0 KB | 304.0 KB | 176.0 KB | 0 | 0 | 0 |  |
| public.color_variations | ~90 | 504.0 KB | 40.0 KB | 424.0 KB | 0 | ~110 | ~50 |  |
| public.quotes | 8 | 488.0 KB | 16.0 KB | 432.0 KB | 0 | ~130 | ~490 |  |
| public.seo_redirects | ~750 | 464.0 KB | 320.0 KB | 112.0 KB | 0 | 0 | 0 |  |
| cf_recon.remediation | ~340 | 440.0 KB | 352.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.seller_cart_items | ~40 | 432.0 KB | 208.0 KB | 184.0 KB | 0 | 0 | 0 |  |
| public._bkp_kit_material_20261205 | ~3.8k | 416.0 KB | 376.0 KB | 0 B | 0 | 0 |  |  |
| prod_audit.category_suggestions | ~450 | 408.0 KB | 200.0 KB | 176.0 KB | 0 | 0 | 0 |  |
| public.supplier_colors | ~290 | 400.0 KB | 120.0 KB | 240.0 KB | 0 | 0 | 0 |  |
| public.tabela_preco_gravacao_oficial | ~90 | 384.0 KB | 160.0 KB | 112.0 KB | 0 | ~10 | ~20 |  |
| public.anon_catalog_grant_audit_log | ~310 | 368.0 KB | 304.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public._bkp_gravacao_squeeze_20261206 | ~2.5k | 360.0 KB | 320.0 KB | 0 B | 0 | 0 |  |  |
| public.color_equivalences | ~300 | 352.0 KB | 128.0 KB | 184.0 KB | 0 | 0 | 0 |  |
| archive.category_relationships | ~270 | 344.0 KB | 136.0 KB | 168.0 KB | 0 | 0 | 0 |  |
| public.medallion_coverage_snapshots | ~1.2k | 320.0 KB | 224.0 KB | 64.0 KB | 0 | 0 | 0 |  |
| public.query_telemetry | ~1000 | 320.0 KB | 232.0 KB | 56.0 KB | 0 | 0 | 0 |  |
| public.supplier_categories | ~560 | 312.0 KB | 120.0 KB | 152.0 KB | 0 | 0 | 0 |  |
| public.e2e_cleanup_audit | ~280 | 304.0 KB | 112.0 KB | 160.0 KB | 0 | 0 | 0 |  |
| cf_recon.action_log | ~480 | 296.0 KB | 232.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.collection_items | 0 | 296.0 KB | 8.0 KB | 264.0 KB | 0 | ~10 | 0 |  |
| public.search_analytics | ~360 | 296.0 KB | 48.0 KB | 208.0 KB | 0 | 0 | ~100 |  |
| public.mockup_drafts | 3 | 280.0 KB | 216.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.spot_stock_collect_log | ~1.1k | 280.0 KB | 144.0 KB | 104.0 KB | 0 | 0 | 0 |  |
| prod_audit.test_results | ~920 | 264.0 KB | 160.0 KB | 72.0 KB | 0 | 0 | 0 |  |
| public._bkp_asia_pp_20261208 | ~340 | 264.0 KB | 256.0 KB | 0 B | 0 | 0 |  |  |
| public._bkp_categoria_20261205 | ~310 | 264.0 KB | 256.0 KB | 0 B | 0 | 0 |  |  |
| public._bkp_sublimacao_20261206 | ~970 | 264.0 KB | 256.0 KB | 0 B | 0 | 0 |  |  |
| public.favorite_items | 2 | 264.0 KB | 8.0 KB | 216.0 KB | 0 | ~80 | ~80 |  |
| public.kit_component_ficha_staging | ~430 | 264.0 KB | 152.0 KB | 72.0 KB | 0 | 0 | 0 |  |
| public.profiles | ~90 | 264.0 KB | 96.0 KB | 128.0 KB | 0 | ~190 | ~560 |  |
| public.quote_items | ~10 | 264.0 KB | 16.0 KB | 208.0 KB | 0 | ~10 | ~360 |  |
| public.suppliers | 5 | 264.0 KB | 144.0 KB | 80.0 KB | 0 | ~40 | ~43.7k |  |
| public.ai_routing_decisions | ~20 | 256.0 KB | 160.0 KB | 64.0 KB | 0 | 0 | 0 |  |
| ops.wraparound_monitor_log | ~650 | 248.0 KB | 144.0 KB | 72.0 KB | 0 | 0 | 0 |  |
| public.markup_configurations | 3 | 248.0 KB | 8.0 KB | 200.0 KB | 0 | 0 | 0 |  |
| public._bkp_f4b_pad_tec_20261209200000 | ~2.6k | 240.0 KB | 200.0 KB | 0 B | 0 | 0 |  |  |
| public.category_ancestors | ~1.1k | 240.0 KB | 80.0 KB | 128.0 KB | 0 | 0 | 0 |  |
| public.ai_usage_logs | ~210 | 232.0 KB | 96.0 KB | 96.0 KB | 0 | 0 | 5 |  |
| public.custom_kits | ~20 | 232.0 KB | 136.0 KB | 40.0 KB | 0 | 0 | ~10 |  |
| public.edge_rate_limits | 1 | 232.0 KB | 8.0 KB | 184.0 KB | 0 | 0 | ~20 |  |
| public.material_equivalences | ~330 | 232.0 KB | 64.0 KB | 128.0 KB | 0 | 0 | 0 |  |
| public.pipeline_health_log | ~40 | 224.0 KB | 152.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.supplier_category_mappings | ~560 | 224.0 KB | 72.0 KB | 128.0 KB | 0 | 0 | 0 |  |
| public.ncm_codes | ~260 | 216.0 KB | 96.0 KB | 80.0 KB | 0 | 0 | 0 |  |
| public.discount_approval_audit | 0 | 208.0 KB | 8.0 KB | 176.0 KB | 0 | 0 | 0 |  |
| public.discount_approval_requests | 0 | 208.0 KB | 8.0 KB | 160.0 KB | 0 | ~430 | 0 |  |
| public.video_sim_results | ~1k | 208.0 KB | 104.0 KB | 72.0 KB | 0 | 0 | 0 |  |
| public._bkp_kit_print_areas_20261206 | ~1.6k | 200.0 KB | 160.0 KB | 0 B | 0 | 0 |  |  |
| public.product_deactivation_tokens | ~390 | 200.0 KB | 64.0 KB | 104.0 KB | 0 | 0 | 0 |  |
| public.product_group_location_techniques | ~480 | 192.0 KB | 56.0 KB | 112.0 KB | 0 | 0 | 0 |  |
| public.user_roles | ~90 | 192.0 KB | 8.0 KB | 152.0 KB | 0 | ~416.2k | ~24.3k |  |
| public.quote_history | ~10 | 184.0 KB | 16.0 KB | 128.0 KB | 0 | 0 | 0 |  |
| public.seller_discount_limits | ~80 | 184.0 KB | 24.0 KB | 120.0 KB | 0 | 0 | 5 |  |
| public.supplier_materials | ~280 | 184.0 KB | 48.0 KB | 96.0 KB | 0 | 0 | 0 |  |
| archive.foto_area_cor_20261216 | ~1.4k | 176.0 KB | 144.0 KB | 0 B | 0 | 0 |  |  |
| public.category_copywriting_config | ~40 | 176.0 KB | 104.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.mockup_credit_transactions | 4 | 176.0 KB | 8.0 KB | 128.0 KB | 0 | 0 | 0 |  |
| public.ip_access_control | ~20 | 168.0 KB | 48.0 KB | 80.0 KB | 0 | 0 | ~90 |  |
| public.product_badge_definitions | ~30 | 168.0 KB | 32.0 KB | 96.0 KB | 0 | 0 | 0 |  |
| public.product_print_attributes | ~680 | 168.0 KB | 80.0 KB | 56.0 KB | 0 | 0 | 0 |  |
| public.product_family_rules | ~380 | 160.0 KB | 32.0 KB | 96.0 KB | 0 | 0 | 0 |  |
| public.seller_carts | ~90 | 160.0 KB | 40.0 KB | 80.0 KB | 0 | 0 | ~230 |  |
| public.spot_catalog_collect_log | ~330 | 160.0 KB | 56.0 KB | 72.0 KB | 0 | 0 | 0 |  |
| public.supplier_property_mappings | ~280 | 160.0 KB | 40.0 KB | 88.0 KB | 0 | 0 | 0 |  |
| public._bkp_pvp_products_20261213 | ~150 | 152.0 KB | 104.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.crm_callback_events | ~110 | 152.0 KB | 16.0 KB | 96.0 KB | 0 | 6 | 0 |  |
| public.integration_credentials | ~20 | 152.0 KB | 16.0 KB | 96.0 KB | 0 | ~20 | ~90 |  |
| public.product_similarity_groups | ~270 | 152.0 KB | 80.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.quote_item_personalizations | 0 | 152.0 KB | 8.0 KB | 104.0 KB | 0 | 0 | 0 |  |
| public.webhook_dispatcher_log | 3 | 152.0 KB | 16.0 KB | 96.0 KB | 0 | 0 | 3 |  |
| archive.sm_site_402_20261216 | ~1.2k | 144.0 KB | 104.0 KB | 0 B | 0 | 0 |  |  |
| ops.pgss_history | ~280 | 144.0 KB | 40.0 KB | 72.0 KB | 0 | 0 | 0 |  |
| public.anon_insert_rate | ~20 | 144.0 KB | 8.0 KB | 96.0 KB | 0 | 0 | 0 |  |
| public.consent_logs | 4 | 144.0 KB | 24.0 KB | 80.0 KB | ~10 | 0 | 6 |  |
| public.ops_grant_audit | ~600 | 144.0 KB | 80.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.orders | 5 | 144.0 KB | 8.0 KB | 96.0 KB | 0 | ~160 | ~180 |  |
| archive.cores_regra_20261216 | ~680 | 136.0 KB | 128.0 KB | 0 B | 0 | 0 |  |  |
| archive.pesos_medidas_20261216 | ~600 | 136.0 KB | 128.0 KB | 0 B | 0 | 0 |  |  |
| public._bkp_pvp_pv_20261213 | ~850 | 136.0 KB | 64.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.crm_deals | 0 | 136.0 KB | 8.0 KB | 120.0 KB | 0 | 0 | 0 |  |
| public.kit_component_types | ~130 | 136.0 KB | 32.0 KB | 64.0 KB | 0 | 0 | 0 |  |
| public.smoke_test_runs | ~310 | 136.0 KB | 48.0 KB | 56.0 KB | 0 | 0 | 0 |  |
| public.supplier_field_mappings | ~190 | 136.0 KB | 48.0 KB | 56.0 KB | 0 | 0 | 0 |  |
| public._bkp_products_padronizacao_id_20261209150000 | ~870 | 128.0 KB | 48.0 KB | 56.0 KB | 0 | 0 | 0 |  |
| public.sm_category_pages | ~50 | 128.0 KB | 40.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.variation_values | ~170 | 128.0 KB | 24.0 KB | 64.0 KB | 0 | 0 | 0 |  |
| public.kill_switch_hits | 0 | 120.0 KB | 8.0 KB | 88.0 KB | 0 | 0 | 0 |  |
| public.organization_members | ~90 | 120.0 KB | 24.0 KB | 64.0 KB | 0 | 0 | 0 |  |
| public.ai_function_routing | ~20 | 112.0 KB | 16.0 KB | 64.0 KB | 0 | 0 | 0 |  |
| public.color_groups | ~20 | 112.0 KB | 8.0 KB | 64.0 KB | 0 | ~370 | ~20 |  |
| public.favorite_lists | ~20 | 112.0 KB | 8.0 KB | 64.0 KB | 0 | ~80 | ~310 |  |
| public.magazine_reader_state | 0 | 112.0 KB | 8.0 KB | 80.0 KB | 0 | 8 | 0 |  |
| public.material_types | ~100 | 112.0 KB | 24.0 KB | 48.0 KB | 0 | ~10 | ~40 |  |
| public.secd_execute_revoked | ~190 | 112.0 KB | 32.0 KB | 40.0 KB | 0 | 0 | 0 |  |
| public.supplier_value_mappings | ~100 | 112.0 KB | 32.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.user_organizations | ~90 | 112.0 KB | 16.0 KB | 64.0 KB | 0 | ~200 | ~15.8k |  |
| public.acesso_usuario | 0 | 104.0 KB | 0 B | 96.0 KB | 0 | 0 | 0 |  |
| public.dashboard_insights_cache | 0 | 104.0 KB | 8.0 KB | 48.0 KB | 0 | 5 | 0 |  |
| public.navigation_analytics | ~70 | 104.0 KB | 16.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.product_category_assignments_arquivo | ~240 | 104.0 KB | 40.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.supplier_subtype_category_map | ~100 | 104.0 KB | 24.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public._bkp_desativacao_sem_pessoa_20261209 | ~400 | 96.0 KB | 64.0 KB | 0 B | 0 | 0 |  |  |
| public.admin_settings | 1 | 96.0 KB | 16.0 KB | 48.0 KB | 0 | ~70 | 0 |  |
| public.attribute_definitions | ~50 | 96.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.category_area_techniques | ~70 | 96.0 KB | 16.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.color_synonym_map | ~10 | 96.0 KB | 16.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.commemorative_dates | ~40 | 96.0 KB | 16.0 KB | 48.0 KB | 0 | ~20 | 0 |  |
| public.enriched_contacts | ~50 | 96.0 KB | 24.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.follow_up_reminders | ~150 | 96.0 KB | 48.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.import_pipeline_steps | ~50 | 96.0 KB | 24.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.material_groups | ~10 | 96.0 KB | 8.0 KB | 48.0 KB | 0 | ~40 | ~50 |  |
| public.material_variations | ~20 | 96.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.pipeline_known_issues | 8 | 96.0 KB | 16.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.ramo_atividade_filho | ~110 | 96.0 KB | 16.0 KB | 48.0 KB | 0 | ~50 | 0 |  |
| public.role_permissions | ~120 | 96.0 KB | 16.0 KB | 48.0 KB | 0 | ~230 | 0 |  |
| public.supplier_attribute_definitions | ~10 | 96.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.supplier_branches | 7 | 96.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.category_attributes | ~100 | 88.0 KB | 24.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.collections | ~100 | 88.0 KB | 16.0 KB | 32.0 KB | 0 | 6 | ~230 |  |
| public.esteira_rpcs_protegidas | ~140 | 88.0 KB | 24.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.product_publication_holds | ~100 | 88.0 KB | 16.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.user_known_devices | ~30 | 88.0 KB | 16.0 KB | 32.0 KB | ~10 | ~30 | 0 |  |
| archive.sm_worker_partitions | ~10 | 80.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public._bkp_ppv_cor_requeue_20261220 | 0 | 80.0 KB | 32.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.ai_providers | 5 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | 0 | 0 |  |
| public.audit_log | 0 | 80.0 KB | 0 B | 56.0 KB | 0 | 0 | 0 |  |
| public.b2b_collections | 9 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | 0 | 0 |  |
| public.category_commemorative_dates | ~50 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | 0 | 0 |  |
| public.cf_recon_inflight | ~30 | 80.0 KB | 8.0 KB | 56.0 KB | 0 | ~20 | ~20 |  |
| public.color_nuances | 7 | 80.0 KB | 8.0 KB | 32.0 KB | 0 | ~10 | 0 |  |
| public.kit_component_print_library | ~80 | 80.0 KB | 16.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.magazine_public_reactions | 0 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | 0 | 0 |  |
| public.organizations | 1 | 80.0 KB | 8.0 KB | 32.0 KB | 0 | ~360 | 0 |  |
| public.password_reset_requests | 0 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | 5 | 0 |  |
| public.property_definitions | ~100 | 80.0 KB | 16.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.recently_viewed_products | ~30 | 80.0 KB | 8.0 KB | 32.0 KB | 0 | ~90 | 0 |  |
| public.spot_health_log | ~100 | 80.0 KB | 32.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.supplier_settings | 5 | 80.0 KB | 8.0 KB | 32.0 KB | 0 | 1 | 0 |  |
| public.supplier_video_requirements | 4 | 80.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.user_onboarding | 2 | 80.0 KB | 8.0 KB | 32.0 KB | 0 | ~240 | 0 |  |
| public.variation_types | ~20 | 80.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public._bkp_depara_xbz_asia_spot_20261208 | ~420 | 72.0 KB | 64.0 KB | 0 B | 0 | 0 |  |  |
| public._bkp_f4b_prod_mat_20261209200000 | ~90 | 72.0 KB | 16.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public._qa_pct_results | ~320 | 72.0 KB | 24.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.category_accessory_categories | 3 | 72.0 KB | 8.0 KB | 64.0 KB | 0 | 0 | 0 |  |
| public.category_variation_types | ~20 | 72.0 KB | 8.0 KB | 64.0 KB | 0 | 0 | 0 |  |
| public.collection_products | ~30 | 72.0 KB | 8.0 KB | 64.0 KB | 0 | 0 | 0 |  |
| public.content_articles | 0 | 72.0 KB | 8.0 KB | 56.0 KB | 0 | 0 | 0 |  |
| public.inbound_webhook_events | 0 | 72.0 KB | 0 B | 48.0 KB | 0 | 0 | 0 |  |
| public.ingestion_run_log | ~110 | 72.0 KB | 16.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.mockup_credits | 4 | 72.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.mockup_generation_jobs | 0 | 72.0 KB | 8.0 KB | 56.0 KB | 0 | 0 | 0 |  |
| public.product_families | ~290 | 72.0 KB | 24.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.product_sync_logs | 0 | 72.0 KB | 24.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.system_documentation | ~40 | 72.0 KB | 24.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.tarefas | 0 | 72.0 KB | 0 B | 64.0 KB | 0 | 0 | 0 |  |
| public.user_comparisons | 0 | 72.0 KB | 8.0 KB | 56.0 KB | 0 | ~10 | 0 |  |
| supplier_stricker.customization_tables | 8 | 72.0 KB | 8.0 KB | 64.0 KB | 0 | 0 | 0 |  |
| supplier_stricker.optionals | 0 | 72.0 KB | 0 B | 64.0 KB | 0 | 0 | 0 |  |
| archive.supplier_field_priority | ~10 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| archive.system_changelog | ~30 | 64.0 KB | 16.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| internal.managed_schema_dictionary | ~70 | 64.0 KB | 16.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public._bkp_f4b_svm_mudancas_20261209200000 | ~60 | 64.0 KB | 16.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public._bkp_spr_cor_requeue_20261220 | 0 | 64.0 KB | 16.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.ai_models | ~20 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.auto_tag_rules | ~80 | 64.0 KB | 16.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.collection_items_trash | 0 | 64.0 KB | 0 B | 40.0 KB | 0 | 0 | 0 |  |
| public.crm_deal_items | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.edge_function_invocations | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.endomarketing_themes | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.favorite_items_trash | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 6 | 0 |  |
| public.inbound_webhook_endpoints | 2 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.kit_typical_dims | ~90 | 64.0 KB | 16.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.magazine_public_view_events_2026_10 | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.order_items | 9 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | ~90 | ~20 |  |
| public.packagings | ~10 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.personalization_technique_mappings | ~10 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.product_faqs | 6 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.produtos_categoria_pendencias | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.ramo_atividade | ~20 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | ~50 | 0 |  |
| public.shipping_boxes | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.supplier_freshness_alert_log | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.tarefa_motivos_cancelamento | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.target_audiences | ~40 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.user_favorites | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.user_token_revocations | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | ~20 | 0 |  |
| public.voice_command_logs | ~50 | 64.0 KB | 16.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.webhook_delivery_locks | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public._bkp_f4a_pca_criadas_20261209190000 | ~180 | 56.0 KB | 16.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.category_colors | ~30 | 56.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.category_target_audiences | ~10 | 56.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.commemorative_date_colors | ~30 | 56.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.kit_save_requests | 1 | 56.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.magazine_public_view_events_2026_07 | 0 | 56.0 KB | 8.0 KB | 40.0 KB | 0 | 0 | 0 |  |
| public.magazine_view_rollup_watermark | 1 | 56.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.mockup_approval_links | 0 | 56.0 KB | 8.0 KB | 40.0 KB | 0 | 0 | 0 |  |
| public.outbound_webhooks | 1 | 56.0 KB | 8.0 KB | 40.0 KB | 0 | 2 | 0 |  |
| public.product_code_aliases | 0 | 56.0 KB | 0 B | 48.0 KB | 0 | 0 | 0 |  |
| public.product_target_audiences | 0 | 56.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.quote_comments | 0 | 56.0 KB | 0 B | 48.0 KB | 0 | 0 | 0 |  |
| public.regras_tarefa | 0 | 56.0 KB | 0 B | 48.0 KB | 0 | 0 | 0 |  |
| public.secret_rotation_log | 0 | 56.0 KB | 8.0 KB | 40.0 KB | 0 | 1 | 0 |  |
| public.supplier_packagings | ~10 | 56.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.tarefa_robo_execucoes | 0 | 56.0 KB | 0 B | 48.0 KB | 0 | 0 | 6 |  |
| public.tarefa_robos | 0 | 56.0 KB | 0 B | 48.0 KB | 0 | 0 | 6 |  |
| prod_audit.classification_rules | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.app_vitals | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.attribute_groups | 8 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.binding_types | 8 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.business_calendar | ~30 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.category_print_areas | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.city_whitelist | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.classify_functions_registry | ~20 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.cover_finishes | 9 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.cover_materials | ~20 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.cover_types | 3 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.crm_seller_identity_links | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | ~40 |  |
| public.expert_conversations | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~230 | 0 |  |
| public.freight_settings | 1 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 5 | 0 |  |
| public.image_types | ~20 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.ip_whitelist | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.kit_collaborators | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 1 |  |
| public.kit_quote_requests | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.kit_variants | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.magazine_recipient_links | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | 0 | 0 |  |
| public.notebook_features | ~20 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.notification_templates | 7 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.packaging_compatibility_config | ~20 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.packaging_types | ~10 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.paper_colors | 4 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.paper_formats | 6 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.paper_rulings | 5 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.personalization_techniques | ~10 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~40 | 0 |  |
| public.product_code_registry | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | 0 | 0 |  |
| public.product_group_components | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.product_group_locations | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.roles | 7 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.sales_goals | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | ~10 |  |
| public.schema_signature_drift_allowlist | 1 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.stock_notes | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | 0 | 0 |  |
| public.supplier_sub_brands | 4 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.system_kill_switches | 7 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~10 | 0 |  |
| public.user_2fa_settings | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.user_ip_allowlist | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | 0 | 0 |  |
| public.user_notification_preferences | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.video_types | ~10 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.webhook_deliveries | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | 0 | 0 |  |
| public.webhook_outbox | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 3 | 0 |  |
| supplier_stricker.customization_options | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | 0 | 0 |  |
| public._bkp_depara_spot_subtipo_20261208 | ~300 | 40.0 KB | 32.0 KB | 0 B | 0 | 0 |  |  |
| public._bkp_kit_material_20261205b | ~210 | 40.0 KB | 32.0 KB | 0 B | 0 | 0 |  |  |
| public.acesso_papeis | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 0 | 0 |  |
| public.ai_usage_quotas | 7 | 40.0 KB | 8.0 KB | 32.0 KB | 0 | 5 | 0 |  |
| public.binding_colors | 4 | 40.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.commemorative_date_exclusions | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 0 | 0 |  |
| public.enrichment_log | 0 | 40.0 KB | 8.0 KB | 24.0 KB | 0 | 0 | 0 |  |
| public.external_connections | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 2 | 0 |  |
| public.file_scan_logs | 0 | 40.0 KB | 8.0 KB | 24.0 KB | 0 | 0 | 0 |  |
| public.kit_templates | 0 | 40.0 KB | 8.0 KB | 24.0 KB | 0 | 5 | 0 |  |
| public.magazine_templates | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 5 | 0 |  |
| public.outbox_entregas | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 0 | ~10 |  |
| public.paper_weights | 9 | 40.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.supplier_unit_conversions | ~20 | 40.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.system_error_logs | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 0 | 0 |  |
| public.tarefa_feriados | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 0 | 0 |  |
| public.tecnicas_gravacao | ~20 | 40.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.variant_commemorative_dates | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 0 | 0 |  |
| supplier_stricker.product_types | 0 | 40.0 KB | 0 B | 40.0 KB | 0 | 0 | 0 |  |
| supplier_stricker.stg_optionals | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 0 | 0 |  |
| supplier_stricker.sync_log | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 0 | 0 |  |
| archive._cleanup_manifest | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| archive.attribute_equivalences | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| archive.favorite_item_reactions | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| archive.user_allowed_ips | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| cf_recon.crawl_run | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| cf_recon.metric_snapshot | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public._bkp_f3c_locked_fields | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public._bkp_supplier_colors_cor_20261220 | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.access_blocked_log | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.acesso_auditoria | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.analytics_events | 3 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.art_file_attachments | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.chave_mestra_registro | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.ci_vitality_alerts | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.cron_job_timeout_map | ~30 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.e2e_cleanup_rate_limit | 2 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.eco_material_config | 7 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.evento_destinos | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.evento_publicacao_falha | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.expert_messages | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.feminine_color_config | 2 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.geo_allowed_countries | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.hardening_health_snapshots | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.kit_comments | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.kit_ficha_session_log | ~30 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.kit_share_tokens | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.magazine_duplicate_requests | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.magazine_public_view_events_2026_08 | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.magazine_public_view_events_2026_09 | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.magazine_public_view_events_2027_01 | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.magazine_public_view_events_2027_02 | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.magazine_public_view_events_2027_03 | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.magazine_public_view_events_default | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.magazine_recipient_opens | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.magazine_templates_catalog | ~10 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~20 | 0 |  |
| public.mcp_api_keys | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.mcp_kv | 1 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.mcp_sessions | 1 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.mfa_exemptions | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.mockup_templates | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.optimization_queue | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.outbox | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.ownership_audit_reports | 1 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.permissions | ~30 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.personalization_simulations | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.pipeline_control | 1 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.product_component_location_techniques | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.product_groups | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.product_price_freshness_overrides | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.quote_approval_tokens | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 5 | 0 |  |
| public.quote_client_sends | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.quote_versions | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.saved_stock_views | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.schema_drift_allowlist | ~20 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.security_settings | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.spot_typecode_map | ~30 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.step_up_audit_log | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.supplier_freshness_config | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.system_settings | 3 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~540 | 0 |  |
| public.tarefa_config | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.tarefa_quadros | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.user_preferences | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.view_gate_backup | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.webhook_request_nonces | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| supplier_stricker.stg_product_types | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| supplier_stricker.stg_products | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| supplier_stricker.stocks | 0 | 32.0 KB | 0 B | 32.0 KB | 0 | 0 | 0 |  |
| archive.collection_item_reactions | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| archive.comparison_reactions | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| archive.search_queries | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public._bkp_f4b_pm_criadas_20261209200000 | ~90 | 24.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public._bkp_material_incertos_20261206 | ~120 | 24.0 KB | 16.0 KB | 0 B | 0 | 0 |  |  |
| public._bkp_profiles_org_20261206 | ~70 | 24.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.access_security_settings | 1 | 24.0 KB | 8.0 KB | 16.0 KB | 0 | ~10 | 0 |  |
| public.acesso_delegacao | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.ai_workflow_runs | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.ai_workflows | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.cart_templates | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.chave_mestra_alvo | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.ci_vitality_snapshots | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.company_email_patterns | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.connection_test_history | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.cron_watchdog_log | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.evento_inbox | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.evento_inbox_erros | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.issuer_companies | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.magic_up_campaigns | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 5 | 0 |  |
| public.mcp_key_auto_revocations | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.optimization_queue_runs | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.product_code_correction_log | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.product_component_locations | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.product_endomarketing | 0 | 24.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.quote_templates | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.saved_trends_views | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 6 | 0 |  |
| public.scheduled_reports | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 6 | 0 |  |
| public.spot_catalog_absent_log | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.step_up_challenges | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 1 | 0 |  |
| public.tarefa_anexos | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.tarefa_checklist | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.tarefa_colunas | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.tarefa_comentarios | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.tarefa_eventos | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.tarefa_papeis_vagos | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.tarefa_robo_passos | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.user_search_history | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.visual_search_feedback | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| supplier_stricker.canceled_products | 0 | 24.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| supplier_stricker.category_mappings | 0 | 24.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| supplier_stricker.colors | 0 | 24.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| supplier_stricker.products | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| supplier_stricker.stg_colors | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| supplier_stricker.stg_customizations | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| supplier_stricker.stg_stock | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| archive.conversation_delivery_status | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| archive.magic_up_comments | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| archive.magic_up_public_shares | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| archive.order_item_personalizations | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| archive.product_search_logs | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| archive.push_subscriptions | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| archive.user_filter_presets | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public._bkp_categoria_20261206 | 0 | 16.0 KB | 8.0 KB | 0 B | 0 | 0 |  |  |
| public._bkp_depara_somarcas_20261208 | 0 | 16.0 KB | 8.0 KB | 0 B | 0 | 0 |  |  |
| public._bkp_f4b_svm_20261209200000 | 0 | 16.0 KB | 8.0 KB | 0 B | 0 | 0 |  |  |
| public._bkp_material_auto2802_20261206 | ~70 | 16.0 KB | 8.0 KB | 0 B | 0 | 0 |  |  |
| public._bkp_material_boro_20261206 | 0 | 16.0 KB | 8.0 KB | 0 B | 0 | 0 |  |  |
| public.ai_usage_events | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.companies | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.component_media | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.contratos_produzidos | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.conversation_audit_logs | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.conversation_event_history | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.external_connections_sync_log | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.magazine_recipient_open_network | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.magic_up_brand_kits | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.magic_up_reactions | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.mcp_full_grantors | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.mockup_prompt_configs | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.mockup_prompt_history | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.notification_preferences | 0 | 16.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.notifications | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.ownership_repair_logs | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.product_code_counters | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.product_components | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.public_token_failures | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.quote_drafts | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.rls_denial_log | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.role_migration_batches | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.role_migration_items | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.saved_filters | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~10 | 0 |  |
| public.simulator_wizard_drafts | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 4 | 0 |  |
| public.step_up_tokens | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 1 | 0 |  |
| public.supplier_products_raw_history_archive | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.supplier_products_raw_history_default | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.supplier_products_raw_history_p2027_01 | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.supplier_products_raw_history_p2027_02 | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.supplier_products_raw_history_p2027_03 | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.supplier_products_raw_history_p2027_04 | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.supplier_products_raw_history_p2027_05 | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.supplier_products_raw_history_p2027_06 | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.supplier_products_raw_history_p2027_07 | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.supplier_products_raw_history_p2027_08 | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.supplier_products_raw_history_p2027_09 | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.supplier_products_raw_history_p2027_10 | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.supplier_products_raw_history_p2027_11 | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.supplier_products_raw_history_p2027_12 | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.tarefa_carteira | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.tarefa_inbox | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.tarefa_modelos_aviso | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.tarefa_robo_versoes | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.tarefa_rodizio_posicao | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.tarefa_times_dp | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.video_variant_links | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.webhook_delivery_metrics | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| supplier_stricker.stg_images | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public._bkp_products_padronizacao_id_20261221 | 0 | 0 B | 0 B | 0 B | 0 | 0 |  |  |
| public.magazine_public_view_events | 0 | 0 B | 0 B | 0 B | 0 | 0 | 0 |  |
| public.supplier_products_raw_history | ~975.9k | 0 B | 0 B | 0 B | 0 | 0 | 0 |  |


## Índices nunca usados (candidatos a remoção; ignore PK/UNIQUE)

| índice | tabela | tamanho |
|---|---|---|
| idx_mv_product_intelligence_abc | analytics.mv_product_intelligence | 328.0 KB |
| idx_analytics_mv_stock_velocity_supplier_id | analytics.mv_stock_velocity | 568.0 KB |
| idx_mv_stock_velocity_variant_id | analytics.mv_stock_velocity | 1.1 MB |
| idx_ghost_queue_dispatch | cf_recon.cf_ghost_check_queue | 128.0 KB |
| idx_ghost_queue_status | cf_recon.cf_ghost_check_queue | 248.0 KB |
| idx_cf_recon_cfimg_last_seen | cf_recon.cf_image | 664.0 KB |
| idx_cf_recon_cfimg_uploaded | cf_recon.cf_image | 2.0 MB |
| idx_sug_gap | classification_audit.category_suggestions | 136.0 KB |
| idx_sug_product | classification_audit.category_suggestions | 264.0 KB |
| idx_sug_score | classification_audit.category_suggestions | 152.0 KB |
| idx_mv_product_leaf_category_leaf_id | internal.mv_product_leaf_category | 128.0 KB |
| idx_table_size_history_table_captured | ops.table_size_history | 1.2 MB |
| idx_catkw_name_trgm | prod_audit.category_keywords | 256.0 KB |
| idx_pf_current | prod_audit.product_features | 672.0 KB |
| idx_pf_materials | prod_audit.product_features | 328.0 KB |
| idx_pf_name_trgm | prod_audit.product_features | 4.8 MB |
| idx_pf_tokens | prod_audit.product_features | 656.0 KB |
| idx_bkp_f24_backfill_ativos | public._bkp_f24_backfill_prata_20261211 | 1.9 MB |
| idx_admin_audit_log_action | public.admin_audit_log | 264.0 KB |
| idx_admin_audit_log_created_at | public.admin_audit_log | 832.0 KB |
| idx_ai_queue_status | public.ai_enrichment_queue | 320.0 KB |
| idx_asia_img_queue_product | public.asia_image_import_queue | 88.0 KB |
| idx_asia_img_queue_status | public.asia_image_import_queue | 96.0 KB |
| idx_asia_upload_mapping_request_id | public.asia_upload_mapping | 696.0 KB |
| idx_asia_upload_mapping_status | public.asia_upload_mapping | 288.0 KB |
| idx_collection_products_product_id | public.b2b_collection_products | 472.0 KB |
| idx_bot_detection_log_created_at | public.bot_detection_log | 5.1 MB |
| idx_categories_level | public.categories | 96.0 KB |
| idx_categories_level_display_order | public.categories | 96.0 KB |
| idx_categories_org_id | public.categories | 80.0 KB |
| idx_categories_parent_id | public.categories | 88.0 KB |
| idx_categories_path_tpo | public.categories | 208.0 KB |
| idx_categories_updated_by | public.categories | 72.0 KB |
| idx_fk_categories_parent_id | public.categories | 96.0 KB |
| idx_db_conn_snapshots_captured | public.db_connection_snapshots | 584.0 KB |
| idx_device_login_notifications_user_id | public.device_login_notifications | 152.0 KB |
| idx_fk_frontend_telemetry_user_id | public.frontend_telemetry | 1.0 MB |
| idx_backfill_dispatch_v2 | public.image_backfill_queue | 1.8 MB |
| idx_backfill_queue_by_task | public.image_backfill_queue | 3.7 MB |
| idx_ippa_packaging | public.included_packaging_print_areas | 88.0 KB |
| idx_ipt_packaging | public.included_packaging_techniques | 88.0 KB |
| idx_fk_kit_component_enrichment_raw_kit_component_id | public.kit_component_enrichment_raw | 184.0 KB |
| idx_fk_kit_component_enrichment_raw_kit_product_id | public.kit_component_enrichment_raw | 96.0 KB |
| idx_fk_kit_component_enrichment_raw_promoted_component_id | public.kit_component_enrichment_raw | 184.0 KB |
| idx_fk_kit_component_enrichment_raw_promoted_padronizacao_id | public.kit_component_enrichment_raw | 232.0 KB |
| idx_fk_kit_component_padronizacao_kit_product_id | public.kit_component_padronizacao | 168.0 KB |
| idx_fk_kit_component_padronizacao_raw_id | public.kit_component_padronizacao | 440.0 KB |
| idx_kcp_material_type_id | public.kit_component_padronizacao | 120.0 KB |
| idx_kcpad_component | public.kit_component_padronizacao | 296.0 KB |
| idx_kcpad_status | public.kit_component_padronizacao | 160.0 KB |
| idx_kit_component_padronizacao_component_product_id | public.kit_component_padronizacao | 96.0 KB |
| idx_kit_component_padronizacao_component_type_code | public.kit_component_padronizacao | 112.0 KB |
| idx_kit_component_padronizacao_pkg_type_code | public.kit_component_padronizacao | 112.0 KB |
| idx_kit_component_padronizacao_reviewed_by | public.kit_component_padronizacao | 104.0 KB |
| idx_kit_padronizacao_material_id | public.kit_component_padronizacao | 112.0 KB |
| idx_kcpa_active | public.kit_component_print_areas | 296.0 KB |
| idx_kcpa_component | public.kit_component_print_areas | 232.0 KB |
| idx_kcpa_tabela | public.kit_component_print_areas | 120.0 KB |
| idx_kcvs_component | public.kit_component_variant_skus | 168.0 KB |
| idx_kcvs_kit | public.kit_component_variant_skus | 80.0 KB |
| idx_kcvs_variant | public.kit_component_variant_skus | 96.0 KB |
| idx_login_attempts_ip | public.login_attempts | 6.0 MB |
| idx_login_attempts_lower_email_ip_created | public.login_attempts | 11.3 MB |
| idx_login_attempts_user_id | public.login_attempts | 6.3 MB |
| magazine_public_view_events_2026_11_magazine_id_idx | public.magazine_public_view_events_2026_11 | 80.0 KB |
| magazine_public_view_events_2026_11_token_hash_viewed_at_idx | public.magazine_public_view_events_2026_11 | 224.0 KB |
| magazine_public_view_events_2026_12_magazine_id_idx | public.magazine_public_view_events_2026_12 | 88.0 KB |
| magazine_public_view_events_2026_12_token_hash_viewed_at_idx | public.magazine_public_view_events_2026_12 | 320.0 KB |
| idx_magazines_published | public.magazines | 208.0 KB |
| idx_magazines_template_id | public.magazines | 72.0 KB |
| idx_mv_pia_prioridade | public.mv_product_images_audit | 1.7 MB |
| idx_mv_stock_rupture_alert_nivel | public.mv_stock_rupture_alert | 648.0 KB |
| idx_mv_stock_rupture_alert_non_ok_prio_score | public.mv_stock_rupture_alert | 1008.0 KB |
| idx_mv_stock_rupture_alert_pref_score | public.mv_stock_rupture_alert | 2.2 MB |
| idx_mv_stock_rupture_alert_supplier_id | public.mv_stock_rupture_alert | 592.0 KB |
| idx_mv_stock_rupture_alert_variant_id | public.mv_stock_rupture_alert | 1.1 MB |
| ix_pipeline_run_log_started | public.pipeline_run_log | 328.0 KB |
| idx_fk_price_history_variant_id | public.price_history | 160.0 KB |
| idx_price_history_variant_id | public.price_history | 160.0 KB |
| idx_fk_print_area_techniques_tabela_preco_id | public.print_area_techniques | 392.0 KB |
| idx_pat_product_location_active | public.print_area_techniques | 1016.0 KB |
| idx_product_ai_content_version | public.product_ai_content | 104.0 KB |
| idx_pca_product_id_noncovering | public.product_category_assignments | 920.0 KB |
| product_category_assignments_category_id_idx | public.product_category_assignments | 488.0 KB |
| idx_fk_product_commemorative_dates_category_id | public.product_commemorative_dates | 256.0 KB |
| idx_product_commemorative_dates_commemorative_date_id | public.product_commemorative_dates | 280.0 KB |
| idx_pcp_product | public.product_customization_prices | 632.0 KB |
| product_data_archive_product_idx | public.product_data_archive | 1.3 MB |
| product_data_archive_tabela_idx | public.product_data_archive | 320.0 KB |
| idx_pdr_product_id | public.product_deactivation_requests | 88.0 KB |
| idx_product_edit_audit_created_at | public.product_edit_audit | 432.0 KB |
| idx_product_edit_audit_prod_campo | public.product_edit_audit | 2.8 MB |
| idx_fk_product_fiscal_ncm_id | public.product_fiscal | 128.0 KB |
| idx_product_group_members_product_id | public.product_group_members | 168.0 KB |
| idx_fk_product_images_canonical_image_id | public.product_images | 1.4 MB |
| idx_fk_product_images_color_id | public.product_images | 928.0 KB |
| idx_fk_product_images_variant_id | public.product_images | 1.9 MB |
| idx_pi_canonical | public.product_images | 912.0 KB |
| idx_pi_content_hash | public.product_images | 10.2 MB |
| idx_pi_keyset_cover | public.product_images | 27.2 MB |
| idx_product_images_blurhash_null | public.product_images | 5.2 MB |
| idx_product_images_cf_verified_at | public.product_images | 792.0 KB |
| idx_product_images_color_id | public.product_images | 1.4 MB |
| idx_product_images_image_type_id | public.product_images | 1.8 MB |
| idx_product_images_organization_id | public.product_images | 880.0 KB |
| idx_product_images_primary | public.product_images | 592.0 KB |
| idx_product_images_seo | public.product_images | 1.6 MB |
| idx_product_images_status_active | public.product_images | 872.0 KB |
| idx_product_images_supplier | public.product_images | 1.7 MB |
| idx_product_images_variant_id | public.product_images | 1.4 MB |
| product_images_display_idx | public.product_images | 4.5 MB |
| idx_incl_pkg_product | public.product_included_packagings | 88.0 KB |
| idx_fk_product_kit_components_padronizacao_id | public.product_kit_components | 232.0 KB |
| idx_fk_product_kit_components_secondary_material_type_id | public.product_kit_components | 80.0 KB |
| idx_kit_components_kit | public.product_kit_components | 160.0 KB |
| idx_pkc_component_type | public.product_kit_components | 104.0 KB |
| idx_pkc_enrichment_status | public.product_kit_components | 192.0 KB |
| idx_pkc_material | public.product_kit_components | 168.0 KB |
| idx_product_materials_product | public.product_materials | 584.0 KB |
| idx_pn_expires | public.product_novelties | 128.0 KB |
| idx_pn_source | public.product_novelties | 224.0 KB |
| idx_product_novelties_expires_sweep | public.product_novelties | 96.0 KB |
| idx_pkg_compat_packaging | public.product_packaging_compatibility | 184.0 KB |
| idx_pkg_compat_product | public.product_packaging_compatibility | 256.0 KB |
| idx_product_packagings_product | public.product_packagings | 88.0 KB |
| idx_ppp_product | public.product_print_positions | 96.0 KB |
| idx_fk_product_properties_property_definition_id | public.product_properties | 368.0 KB |
| idx_product_properties_source | public.product_properties | 528.0 KB |
| idx_product_relationships_related_product_id | public.product_relationships | 2.1 MB |
| idx_product_seo_audit | public.product_seo | 344.0 KB |
| idx_product_seo_score | public.product_seo | 304.0 KB |
| idx_psgm_group | public.product_similarity_group_members | 96.0 KB |
| idx_psgm_product | public.product_similarity_group_members | 312.0 KB |
| idx_product_variants_keyset_active | public.product_variants | 1.3 MB |
| idx_product_variants_size_id | public.product_variants | 448.0 KB |
| idx_pv_next_date_1 | public.product_variants | 72.0 KB |
| idx_pv_next_entry_date_nonnull | public.product_variants | 72.0 KB |
| idx_pv_supplier_sku | public.product_variants | 1.2 MB |
| idx_variants_capacity_ml | public.product_variants | 504.0 KB |
| idx_variants_color_name_active | public.product_variants | 568.0 KB |
| idx_variants_stock_active | public.product_variants | 616.0 KB |
| product_variants_active_idx | public.product_variants | 792.0 KB |
| idx_product_views_pid_created | public.product_views | 232.0 KB |
| idx_fk_products_ncm_id | public.products | 352.0 KB |
| idx_fk_products_padronizacao_id | public.products | 512.0 KB |
| idx_fk_products_sub_brand_id | public.products | 360.0 KB |
| idx_products_active_category | public.products | 288.0 KB |
| idx_products_active_created_at_desc | public.products | 728.0 KB |
| idx_products_active_created_desc | public.products | 496.0 KB |
| idx_products_active_price | public.products | 832.0 KB |
| idx_products_active_supplier | public.products | 400.0 KB |
| idx_products_color_swatches_gin | public.products | 14.5 MB |
| idx_products_dimensions_source | public.products | 344.0 KB |
| idx_products_featured_expires | public.products | 128.0 KB |
| idx_products_is_active_name | public.products | 688.0 KB |
| idx_products_is_featured | public.products | 320.0 KB |
| idx_products_is_stockout | public.products | 320.0 KB |
| idx_products_keyset_name_id | public.products | 1.1 MB |
| idx_products_main_cat_active | public.products | 392.0 KB |
| idx_products_name_trgm | public.products | 7.0 MB |
| idx_products_new_active_sort | public.products | 1.1 MB |
| idx_products_not_deleted_active | public.products | 232.0 KB |
| idx_products_org | public.products | 224.0 KB |
| idx_products_price_last_verified_at | public.products | 1.0 MB |
| idx_products_search_vector | public.products | 7.5 MB |
| idx_products_seo_audit_pending | public.products | 392.0 KB |
| idx_products_seo_listing | public.products | 1.2 MB |
| idx_products_slug_active_lookup | public.products | 840.0 KB |
| idx_products_supplier | public.products | 496.0 KB |
| idx_products_surface_finish_gin | public.products | 584.0 KB |
| products_main_category_id_idx | public.products | 368.0 KB |
| idx_fk_produto_ramo_atividade_ramo_atividade_filho_id | public.produto_ramo_atividade | 408.0 KB |
| idx_produto_ramo_atividade_produto | public.produto_ramo_atividade | 1.3 MB |
| idx_fk_produtos_padronizacao_product_id | public.produtos_padronizacao | 536.0 KB |
| idx_fk_produtos_padronizacao_sub_brand_id | public.produtos_padronizacao | 280.0 KB |
| idx_pad_product | public.produtos_padronizacao | 544.0 KB |
| idx_pad_promovidos | public.produtos_padronizacao | 448.0 KB |
| idx_pad_raw | public.produtos_padronizacao | 504.0 KB |
| idx_pad_to_promote | public.produtos_padronizacao | 112.0 KB |
| idx_fk_produtos_padronizacao_variantes_color_id_2 | public.produtos_padronizacao_variantes | 416.0 KB |
| idx_fk_produtos_padronizacao_variantes_pad_id | public.produtos_padronizacao_variantes | 744.0 KB |
| idx_fk_produtos_padronizacao_variantes_raw_id | public.produtos_padronizacao_variantes | 1.3 MB |
| idx_padvar_color_id_2 | public.produtos_padronizacao_variantes | 88.0 KB |
| idx_padvar_parent | public.produtos_padronizacao_variantes | 1.2 MB |
| idx_padvar_raw_id | public.produtos_padronizacao_variantes | 1.1 MB |
| idx_padvar_variant_stock_synced | public.produtos_padronizacao_variantes | 1.1 MB |
| idx_produtos_padronizacao_variantes_variant_id | public.produtos_padronizacao_variantes | 1.1 MB |
| idx_fk_produtos_site_padronizacao_raw_id | public.produtos_site_padronizacao | 256.0 KB |
| ix_site_pad_product | public.produtos_site_padronizacao | 264.0 KB |
| ix_site_pad_status | public.produtos_site_padronizacao | 112.0 KB |
| idx_sm_url_map_no_site_id | public.sm_site_url_map | 72.0 KB |
| idx_daily_product_date | public.stock_daily_summary | 115.5 MB |
| idx_fk_stock_daily_summary_supplier_branch_id | public.stock_daily_summary | 30.0 MB |
| idx_fk_stock_daily_summary_supplier_id | public.stock_daily_summary | 29.8 MB |
| idx_sds_cenario_a | public.stock_daily_summary | 13.3 MB |
| idx_sds_summary_date | public.stock_daily_summary | 28.4 MB |
| idx_sds_zero_to_positive | public.stock_daily_summary | 1.4 MB |
| idx_stock_snapshots_product_id | public.stock_snapshots | 2.5 MB |
| idx_stock_snapshots_supplier_id | public.stock_snapshots | 2.4 MB |
| idx_stock_snapshots_variant_id | public.stock_snapshots | 2.8 MB |
| idx_stock_snapshots_variant_supplier | public.stock_snapshots | 3.3 MB |
| idx_stock_snapshots_variant_supplier_source_id | public.stock_snapshots | 2.8 MB |
| idx_stock_snapshots_archive_variant_captured | public.stock_snapshots_archive | 2.2 MB |
| idx_fk_supplier_products_raw_import_batch_id | public.supplier_products_raw | 1.3 MB |
| idx_fk_supplier_products_raw_product_id | public.supplier_products_raw | 1.2 MB |
| idx_fk_supplier_products_raw_variant_id | public.supplier_products_raw | 1.5 MB |
| idx_spr_images_status_pending | public.supplier_products_raw | 320.0 KB |
| idx_spr_site_status_failed | public.supplier_products_raw | 1.3 MB |
| idx_spr_site_status_pending | public.supplier_products_raw | 312.0 KB |
| idx_spr_status_pending | public.supplier_products_raw | 1.0 MB |
| idx_spr_stock_pending | public.supplier_products_raw | 304.0 KB |
| idx_spr_stock_status_pending | public.supplier_products_raw | 376.0 KB |
| idx_spr_supplier_source_channel | public.supplier_products_raw | 2.7 MB |
| idx_spr_unprocessed | public.supplier_products_raw | 1.7 MB |
| idx_spr_variant_stock_synced | public.supplier_products_raw | 1.5 MB |
| idx_spr_xbz_site_status | public.supplier_products_raw | 760.0 KB |
| idx_supplier_products_raw_import_batch_id | public.supplier_products_raw | 1.1 MB |
| idx_supplier_products_raw_product | public.supplier_products_raw | 1.6 MB |
| idx_sre_arrival_snapshot | public.supplier_replenishment_events | 128.0 KB |
| idx_sre_pending | public.supplier_replenishment_events | 184.0 KB |
| idx_faixa_dimensional | public.tabela_preco_gravacao_oficial_faixa | 88.0 KB |
| idx_fk_variant_supplier_sources_supplier_branch_id | public.variant_supplier_sources | 864.0 KB |
| idx_variant_supplier_sources_keyset_active | public.variant_supplier_sources | 1.3 MB |
| idx_variant_supplier_sources_supplier_id | public.variant_supplier_sources | 1.4 MB |
| idx_vss_cost | public.variant_supplier_sources | 2.9 MB |
| idx_vss_keyset_cover_active | public.variant_supplier_sources | 10.4 MB |
| idx_vss_preferred | public.variant_supplier_sources | 1.0 MB |
| idx_vss_supplier_sku | public.variant_supplier_sources | 1.3 MB |
| idx_vss_variant_stock_synced | public.variant_supplier_sources | 1.4 MB |
| idx_viq_youtube_id | public.video_import_queue | 80.0 KB |
| idx_workspace_notifications_category | public.workspace_notifications | 264.0 KB |
| idx_workspace_notifications_search | public.workspace_notifications | 1.2 MB |
| idx_workspace_notifications_unread | public.workspace_notifications | 1.1 MB |
| idx_xbz_upload_mapping_created_at | public.xbz_upload_mapping | 592.0 KB |
| idx_xbz_upload_mapping_request_id | public.xbz_upload_mapping | 1.5 MB |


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
| criados últimos 30d (~) | 0 |

| provider | usuários (~) |
|---|---|
| email | ~90 |


## Consultas mais custosas (pg_stat_statements, desde o último reset)
| role | chamadas (~) | total ms (~) | média ms | query |
|---|---|---|---|---|
| postgres | ~20 | ~77.8k | 3384.49 | `with extension_oids as ( select objid from pg_depend d WHERE d.refclassid = $1::regclass and d.classid = $2::regclass ), enums as ( SELECT t.oid as enum_oid, n.nspname as "schema", t.typname as name FROM pg_catalog.pg_ty` |
| postgres | 1 | ~62.9k | 62925.65 | `SELECT table_schema AS schema, table_name AS "table", column_name AS "column", grantee, string_agg(privilege_type, $1 ORDER BY privilege_type) AS privileges FROM information_schema.column_privileges cp WHERE grantee NOT ` |
| authenticated | ~230 | ~42.8k | 186.91 | `WITH pgrst_source AS (SELECT pgrst_call.pgrst_scalar FROM (SELECT "public"."fn_get_stock_notification_counts"() pgrst_scalar) pgrst_call) SELECT $3::bigint AS total_result_set, $4 AS page_total, coalesce(json_agg(_postgr` |
| authenticated | ~290 | ~39.1k | 135.65 | `WITH pgrst_source AS ( SELECT "public"."workspace_notifications".* FROM "public"."workspace_notifications" WHERE "public"."workspace_notifications"."user_id" = $1 ORDER BY "public"."workspace_notifications"."created_at" ` |
| authenticated | ~90 | ~29.4k | 326.96 | `WITH pgrst_source AS ( SELECT "public"."v_products_public"."id", "public"."v_products_public"."name", "public"."v_products_public"."sku", "public"."v_products_public"."supplier_reference", "public"."v_products_public"."s` |
| authenticated | ~600 | ~28k | 46.68 | `WITH pgrst_source AS (SELECT "pgrst_call".* FROM "public"."fn_get_product_intelligence_all"() pgrst_call) SELECT $3::bigint AS total_result_set, pg_catalog.count(_postgrest_t) AS page_total, coalesce(json_agg(_postgrest_` |
| authenticated | ~230 | ~26.6k | 116.74 | `WITH pgrst_source AS (SELECT "pgrst_call".* FROM (SELECT $1 AS json_data) pgrst_payload, LATERAL (SELECT "p_limit" FROM json_to_record(pgrst_payload.json_data) AS _("p_limit" integer) LIMIT $4) pgrst_body , LATERAL "publ` |
| authenticated | ~220 | ~21.2k | 94.20 | `WITH pgrst_source AS (SELECT "pgrst_call".* FROM (SELECT $1 AS json_data) pgrst_payload, LATERAL (SELECT "p_limit" FROM json_to_record(pgrst_payload.json_data) AS _("p_limit" integer) LIMIT $4) pgrst_body , LATERAL "publ` |
| authenticated | ~230 | ~19.9k | 87.36 | `WITH pgrst_source AS (SELECT "pgrst_call".* FROM (SELECT $1 AS json_data) pgrst_payload, LATERAL (SELECT "p_limit" FROM json_to_record(pgrst_payload.json_data) AS _("p_limit" integer) LIMIT $4) pgrst_body , LATERAL "publ` |
| authenticated | ~100 | ~19.7k | 194.63 | `WITH pgrst_source AS ( SELECT "public"."magazines".* FROM "public"."magazines" WHERE "public"."magazines"."owner_id" = $1 AND "public"."magazines"."deleted_at" IS NULL ORDER BY "public"."magazines"."id" ASC LIMIT $2 OFFS` |
| authenticated | ~80 | ~14.1k | 183.33 | `WITH pgrst_source AS ( SELECT "public"."v_catalog_stats"."total_variants", "public"."v_catalog_stats"."total_suppliers" FROM "public"."v_catalog_stats" LIMIT $1 OFFSET $2 ) SELECT $3::bigint AS total_result_set, pg_catal` |
| postgres | ~20 | ~13.3k | 578.90 | `with extension_oids as ( select objid from pg_depend d WHERE d.refclassid = $1::regclass and d.classid = $2::regclass ), pg_proc_pre as ( select pp.*, pp.oid as p_oid -- 10_AND_EARLIER pp.oid as p_oid, case when pp.prois` |
| authenticated | ~10 | ~11.2k | 930.31 | `WITH pgrst_source AS ( SELECT "public"."v_super_filtro_options"."slug_ou_codigo", "public"."v_super_filtro_options"."ordem" FROM "public"."v_super_filtro_options" WHERE "public"."v_super_filtro_options"."filtro_tipo" = $` |
| authenticated | ~230 | ~10.8k | 46.88 | `WITH pgrst_source AS (SELECT "pgrst_call".* FROM (SELECT $1 AS json_data) pgrst_payload, LATERAL (SELECT "p_limit" FROM json_to_record(pgrst_payload.json_data) AS _("p_limit" integer) LIMIT $4) pgrst_body , LATERAL "publ` |
| authenticated | ~650 | ~10.1k | 15.51 | `WITH pgrst_source AS ( SELECT "public"."stock_daily_summary"."product_id", "public"."stock_daily_summary"."variant_id", "public"."stock_daily_summary"."summary_date", "public"."stock_daily_summary"."units_depleted", "pub` |


## Conexões
| usuário | estado | n |
|---|---|---|
| authenticator | idle | 31 |
| pgbouncer | idle | 1 |
| postgres | active | 1 |
| postgres | idle | 3 |
| postgres |  | 1 |
| supabase_admin | active | 1 |
| supabase_admin | idle | 12 |
| supabase_admin |  | 1 |
| supabase_auth_admin | idle | 2 |
