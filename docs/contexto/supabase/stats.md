# Métricas (voláteis — mudam sem alteração de schema)

Valores aproximados de propósito, para não gerar commits a cada coleta. Fora de `snapshot.json`; o bruto está em `stats.json`.

## Banco

| métrica | valor |
|---|---|
| tamanho | 6.0 GB |
| schema public | 5.7 GB |
| schema archive | 38.4 MB |
| schema analytics | 29.2 MB |
| schema cf_recon | 28.7 MB |
| schema prod_audit | 12.8 MB |
| schema internal | 3.5 MB |
| schema classification_audit | 3.0 MB |
| schema ops | 2.3 MB |
| schema supplier_stricker | 592.0 KB |


## Tabelas (ordenadas por tamanho)

| tabela | linhas (~) | total | heap | índices | linhas mortas (~) | seq scans (~) | idx scans (~) | último autovacuum |
|---|---|---|---|---|---|---|---|---|
| public.stock_daily_summary | ~3.7M | 1.6 GB | 716.3 MB | 940.2 MB | ~35.8k | 6 | ~2M |  |
| public.stock_snapshots | ~181.1k | 790.3 MB | 657.4 MB | 132.7 MB | 0 | ~60 | ~166.3k | 2026-12-15 |
| public.supplier_products_raw_history_p2026_09 | ~495.7k | 704.6 MB | 676.1 MB | 25.4 MB | 0 | 0 | 2 |  |
| public.supplier_products_raw_history_p2026_10 | ~348.6k | 501.6 MB | 480.3 MB | 18.0 MB | ~130 | 0 | 2 |  |
| public.supplier_products_raw | ~21.4k | 376.6 MB | 257.0 MB | 26.7 MB | ~190 | 7 | ~2M | 2026-12-15 |
| public.products | ~9.3k | 221.7 MB | 51.2 MB | 48.2 MB | ~70 | ~18k | ~236.6M | 2026-12-15 |
| public.supplier_customization_options_raw | ~46.9k | 154.9 MB | 144.8 MB | 10.0 MB | 0 | 0 | 1 |  |
| public.product_images | ~73.1k | 145.4 MB | 81.9 MB | 63.4 MB | ~720 | ~19.4k | ~1.6M | 2026-12-13 |
| public.bot_detection_log | ~110.6k | 121.7 MB | 111.8 MB | 9.8 MB | ~570 | 0 | ~660 |  |
| public.frontend_telemetry | ~28.7k | 108.1 MB | 100.4 MB | 7.6 MB | ~1.8k | 5 | 0 | 2026-12-14 |
| public.variant_supplier_sources | ~21.4k | 81.5 MB | 56.1 MB | 25.2 MB | 0 | ~1.2k | ~2.9M | 2026-12-15 |
| public.image_backfill_queue | ~116.4k | 77.2 MB | 52.3 MB | 24.8 MB | ~8.5k | 0 | ~2.1k |  |
| public.login_attempts | ~69.4k | 71.7 MB | 41.8 MB | 29.8 MB | ~560 | ~530 | ~17.1k |  |
| public.supplier_products_raw_history_p2026_11 | ~41.5k | 67.1 MB | 62.7 MB | 2.1 MB | ~100 | 0 | 2 |  |
| public.product_relationships | ~154.8k | 55.8 MB | 28.3 MB | 27.5 MB | ~20 | 0 | ~500 |  |
| public.produtos_padronizacao_variantes | ~24.4k | 45.6 MB | 35.1 MB | 10.1 MB | ~70 | ~260 | ~329k | 2026-12-14 |
| public.product_variants | ~25.7k | 38.1 MB | 26.6 MB | 11.4 MB | ~70 | ~34.1k | ~6.7M | 2026-12-14 |
| public.produtos_padronizacao | ~8.5k | 37.7 MB | 33.6 MB | 3.7 MB | 0 | ~110 | ~644.6k | 2026-12-14 |
| archive.seo_audit_log | ~93.9k | 37.5 MB | 33.6 MB | 3.9 MB | 0 | 0 | 3 |  |
| public.supplier_products_raw_history_p2026_12 | ~22.5k | 36.5 MB | 34.1 MB | 1.1 MB | 1 | 0 | ~80 |  |
| public.product_customization_prices | ~33.1k | 32.5 MB | 25.3 MB | 7.1 MB | 0 | 5 | ~101.7k | 2026-12-14 |
| public.product_seo | ~8.5k | 25.9 MB | 23.9 MB | 1.6 MB | ~1.7k | 0 | ~2k |  |
| public.produto_ramo_atividade | ~54.4k | 24.2 MB | 9.4 MB | 14.8 MB | 0 | 0 | 0 |  |
| cf_recon.cf_image | ~65.5k | 22.2 MB | 14.2 MB | 7.9 MB | 0 | 0 | 0 |  |
| public.product_properties | ~34.2k | 19.6 MB | 13.3 MB | 5.9 MB | ~600 | ~10 | ~221.6k |  |
| public.categories | ~530 | 18.7 MB | 16.1 MB | 2.5 MB | ~70 | ~58.7k | ~684.2k | 2026-12-13 |
| public.admin_audit_log | ~21.2k | 15.4 MB | 13.4 MB | 2.0 MB | ~250 | 1 | ~20 |  |
| public.product_ai_history | ~8.2k | 13.1 MB | 12.2 MB | 768.0 KB | 4 | 0 | 0 |  |
| public.xbz_upload_mapping | ~41k | 13.0 MB | 9.5 MB | 3.5 MB | 0 | ~230 | ~27.7k | 2026-12-12 |
| public.print_area_techniques | ~30.3k | 12.7 MB | 7.1 MB | 5.6 MB | 0 | ~3.9k | ~3.3M |  |
| public.product_tags | ~53.9k | 11.5 MB | 4.4 MB | 7.1 MB | ~170 | 0 | ~39.9k |  |
| public.xbz_gallery_staging | ~18.6k | 11.5 MB | 7.7 MB | 3.8 MB | ~2.2k | ~1.5k | ~260 |  |
| prod_audit.product_features | ~6.1k | 11.4 MB | 4.5 MB | 6.9 MB | 0 | 2 | 0 |  |
| public.workspace_notifications | ~11.6k | 11.3 MB | 8.5 MB | 2.7 MB | ~2k | ~38.2k | ~281.4k | 2026-12-15 |
| public.product_ai_content | ~7.3k | 11.0 MB | 10.1 MB | 792.0 KB | 2 | 0 | ~10 |  |
| public.product_category_assignments | ~38.8k | 10.9 MB | 4.3 MB | 6.6 MB | ~920 | ~20 | ~211.8k |  |
| public.supplier_import_batches | ~1k | 9.3 MB | 7.4 MB | 1.9 MB | ~50 | 0 | ~4.4k |  |
| public.supplier_replenishment_events | ~25.2k | 9.2 MB | 4.7 MB | 4.5 MB | ~130 | ~90 | ~64.6k |  |
| public.product_data_archive | ~9.7k | 8.9 MB | 8.3 MB | 632.0 KB | 8 | 0 | 1 | 2026-12-15 |
| public.produtos_site_padronizacao | ~3.1k | 8.8 MB | 7.6 MB | 704.0 KB | 0 | ~120 | ~146k |  |
| public.product_edit_audit | ~32.4k | 8.3 MB | 3.7 MB | 4.6 MB | 0 | 1 | 0 | 2026-12-13 |
| public.db_connection_snapshots | ~10.1k | 8.1 MB | 7.1 MB | 968.0 KB | 0 | 0 | 0 |  |
| public.product_commemorative_dates | ~35.2k | 8.0 MB | 4.3 MB | 3.7 MB | 0 | 3 | ~10.3k |  |
| public.kit_component_enrichment_raw | ~6.8k | 7.7 MB | 6.3 MB | 1.4 MB | 0 | 0 | 0 |  |
| public._bkp_f24_backfill_prata_20261211 | ~23.8k | 6.9 MB | 4.4 MB | 2.4 MB | 0 | 2 | 0 | 2026-12-13 |
| public.magazine_items | ~2.4k | 6.7 MB | 6.1 MB | 552.0 KB | 0 | 2 | ~16.7k |  |
| cf_recon.cf_ghost_check_queue | ~17.8k | 5.7 MB | 4.1 MB | 1.6 MB | 0 | 0 | 0 |  |
| public.product_novelties | ~2.3k | 5.6 MB | 3.3 MB | 2.3 MB | ~20 | ~170 | ~189.7k |  |
| public.product_kit_components | ~3.6k | 5.4 MB | 3.4 MB | 2.0 MB | 0 | ~40 | ~7.9k |  |
| public.asia_upload_mapping | ~21.2k | 5.2 MB | 3.5 MB | 1.7 MB | ~50 | 0 | ~1.2k | 2026-12-15 |
| public.kit_component_padronizacao | ~6.8k | 5.0 MB | 2.7 MB | 2.2 MB | 0 | 0 | ~280 |  |
| public.request_rate_limits | ~120 | 5.0 MB | 2.0 MB | 2.9 MB | ~40 | ~60 | ~28.7k | 2026-12-15 |
| public.product_materials | ~13.5k | 4.9 MB | 2.1 MB | 2.8 MB | 1 | ~40 | ~501.4k |  |
| public.product_packaging_compatibility | ~10.2k | 4.6 MB | 2.8 MB | 1.7 MB | 2 | 0 | ~27k |  |
| public.supplier_customization_raw | ~330 | 4.3 MB | 4.1 MB | 136.0 KB | 0 | 8 | ~99.5k | 2026-12-14 |
| public.qa_image_coverage_log | ~2.7k | 4.2 MB | 4.1 MB | 112.0 KB | 0 | 0 | 0 |  |
| public._bkp_locked_fields_20261209 | ~7.8k | 4.0 MB | 3.7 MB | 312.0 KB | 1 | 0 | ~5.4k |  |
| public.product_attributes | ~15.6k | 4.0 MB | 2.3 MB | 1.6 MB | 0 | 0 | 0 |  |
| public._bkp_f4a_pca_20261209190000 | ~37.9k | 3.7 MB | 3.7 MB | 0 B | 0 | 0 |  |  |
| public.schema_signature_drift_log | ~380 | 3.6 MB | 1.1 MB | 96.0 KB | 0 | 0 | ~20 |  |
| public.pipeline_run_log | ~2k | 3.6 MB | 2.9 MB | 608.0 KB | ~50 | ~80 | ~540 | 2026-12-13 |
| public.schema_drift_log | ~420 | 3.5 MB | 856.0 KB | 104.0 KB | 0 | 0 | 0 |  |
| public.ai_enrichment_queue | ~8.1k | 3.3 MB | 1.8 MB | 1.5 MB | 0 | ~90 | ~4.2k | 2026-12-15 |
| public.kit_component_print_areas | ~8.5k | 3.3 MB | 1.5 MB | 1.8 MB | 0 | 6 | ~10 |  |
| public.b2b_collection_products | ~6.5k | 3.2 MB | 1.2 MB | 2.0 MB | ~330 | 0 | ~10.7k |  |
| public.magazines | ~3.5k | 3.2 MB | 2.0 MB | 1.1 MB | ~350 | ~60 | ~42.2k | 2026-12-12 |
| classification_audit.category_suggestions | ~6.7k | 3.0 MB | 1.4 MB | 1.5 MB | 0 | 0 | 0 |  |
| public.schema_signature_baseline | ~7.2k | 2.9 MB | 1.9 MB | 992.0 KB | 0 | ~30 | ~40 |  |
| public.tags | ~90 | 2.8 MB | 2.5 MB | 272.0 KB | ~20 | ~8k | ~20.9k | 2026-12-14 |
| public.audit_log_gravacao | ~1.1k | 2.7 MB | 1.1 MB | 80.0 KB | ~110 | 0 | 1 |  |
| public.product_physical | ~8.4k | 2.4 MB | 1.6 MB | 760.0 KB | ~500 | 1 | ~56.8k | 2026-12-14 |
| public._bkp_categoria_20261208 | ~4k | 2.4 MB | 2.3 MB | 0 B | 0 | 0 |  |  |
| public.product_similarity_group_members | ~7k | 2.2 MB | 936.0 KB | 1.3 MB | 0 | 0 | 0 |  |
| public.stock_snapshots_archive | ~8k | 2.1 MB | 1.4 MB | 608.0 KB | 0 | 2 | ~8k | 2026-12-15 |
| public.product_fiscal | ~8.5k | 2.0 MB | 1.2 MB | 856.0 KB | ~540 | 0 | ~6.5k | 2026-12-14 |
| public.product_supply | ~8.5k | 2.0 MB | 1.3 MB | 760.0 KB | ~1.4k | 0 | ~1.9k |  |
| ops.table_size_history | ~8.5k | 2.0 MB | 704.0 KB | 1.3 MB | 0 | 0 | 0 |  |
| public.product_print_positions | ~3.8k | 2.0 MB | 1.5 MB | 512.0 KB | 0 | 1 | ~860 |  |
| public.catalog_analytics | ~2.8k | 1.9 MB | 1.7 MB | 200.0 KB | 0 | 0 | 0 |  |
| public.generated_mockups | 1 | 1.9 MB | 8.0 KB | 112.0 KB | 2 | ~560 | 0 |  |
| public.kit_component_variant_skus | ~4.2k | 1.9 MB | 760.0 KB | 1.1 MB | 0 | ~10 | ~55.5k |  |
| public.product_videos | ~1.1k | 1.8 MB | 1.3 MB | 440.0 KB | 0 | 3 | ~3.6k |  |
| public._bkp_pvp_vss_20261213 | ~3.7k | 1.6 MB | 1.4 MB | 168.0 KB | 0 | 1 | ~3.7k | 2026-12-13 |
| public.asia_image_import_queue | ~360 | 1.6 MB | 136.0 KB | 1.4 MB | ~60 | ~140 | ~4.8k | 2026-12-15 |
| public._bkp_f4a_products_cat_20261209190000 | ~8.1k | 1.6 MB | 1.5 MB | 0 B | 0 | 0 |  |  |
| public.product_packaging | ~6.6k | 1.5 MB | 1.1 MB | 424.0 KB | 0 | 0 | 0 |  |
| public.video_import_queue | ~1k | 1.5 MB | 1.2 MB | 256.0 KB | 0 | ~340 | 1 |  |
| public.device_login_notifications | ~3.3k | 1.3 MB | 1.1 MB | 208.0 KB | 0 | ~6.9k | ~120 | 2026-12-13 |
| public.price_history | ~3.4k | 1.3 MB | 824.0 KB | 472.0 KB | 6 | 0 | 7 |  |
| public.product_deactivation_requests | ~1.9k | 1.2 MB | 744.0 KB | 456.0 KB | ~20 | ~10 | ~440 |  |
| public.product_views | ~3.4k | 1.2 MB | 576.0 KB | 592.0 KB | ~40 | ~570 | ~2.7k |  |
| public.included_packaging_print_areas | ~2.6k | 1.0 MB | 472.0 KB | 528.0 KB | 0 | 1 | 0 |  |
| public.product_included_packagings | ~1.2k | 1008.0 KB | 680.0 KB | 288.0 KB | 0 | 6 | ~30 |  |
| public.product_qa_image_alerts | ~360 | 944.0 KB | 600.0 KB | 304.0 KB | 2 | ~160 | ~23.7k |  |
| public.included_packaging_techniques | ~2.8k | 928.0 KB | 448.0 KB | 440.0 KB | 0 | 0 | 0 |  |
| public.video_validation_log | ~2.2k | 912.0 KB | 784.0 KB | 88.0 KB | 2 | 0 | 0 |  |
| public.magazine_public_view_events_2026_11 | ~1.4k | 848.0 KB | 448.0 KB | 368.0 KB | 0 | ~10 | 1 |  |
| public.sm_site_url_map | ~1.5k | 840.0 KB | 440.0 KB | 360.0 KB | 0 | ~610 | ~11.9k |  |
| public.magic_up_generations | 0 | 816.0 KB | 8.0 KB | 32.0 KB | 0 | ~100 | ~120 |  |
| public.magazine_public_view_events_2026_12 | ~1.3k | 800.0 KB | 408.0 KB | 360.0 KB | 0 | ~10 | ~90 |  |
| public.mcp_access_violations | ~1.2k | 752.0 KB | 632.0 KB | 88.0 KB | 0 | 0 | 0 |  |
| prod_audit.category_keywords | ~440 | 712.0 KB | 240.0 KB | 432.0 KB | 0 | 2 | 0 |  |
| public._bkp_f4a_pad_cat_20261209190000 | ~8.1k | 712.0 KB | 672.0 KB | 0 B | 0 | 0 |  |  |
| public.product_notebook_specs | ~780 | 584.0 KB | 256.0 KB | 288.0 KB | 0 | 6 | ~30 |  |
| public.product_group_members | ~1.8k | 576.0 KB | 208.0 KB | 328.0 KB | 0 | ~50 | ~140 | 2026-12-12 |
| public.product_packagings | ~1.4k | 560.0 KB | 224.0 KB | 296.0 KB | 0 | 0 | ~1k |  |
| public.product_notebook_features | ~1k | 544.0 KB | 200.0 KB | 304.0 KB | 0 | 3 | ~50 |  |
| public.tabela_preco_gravacao_oficial_faixa | ~950 | 536.0 KB | 128.0 KB | 376.0 KB | 0 | ~40 | ~140 |  |
| public._bkp_vss_stock_synced_at_20261213 | ~5.1k | 512.0 KB | 304.0 KB | 176.0 KB | 0 | 1 | ~5.1k | 2026-12-13 |
| public.color_variations | ~90 | 504.0 KB | 40.0 KB | 424.0 KB | 0 | ~49.1k | ~74k | 2026-12-13 |
| public.quotes | 8 | 472.0 KB | 16.0 KB | 416.0 KB | ~20 | ~14.6k | ~39.6k |  |
| public.seo_redirects | ~750 | 464.0 KB | 320.0 KB | 112.0 KB | 0 | 0 | 0 |  |
| cf_recon.remediation | ~340 | 440.0 KB | 352.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.seller_cart_items | ~40 | 432.0 KB | 208.0 KB | 184.0 KB | 0 | 6 | ~70 |  |
| public._bkp_kit_material_20261205 | ~3.8k | 416.0 KB | 376.0 KB | 0 B | 0 | 0 |  |  |
| prod_audit.category_suggestions | ~450 | 408.0 KB | 200.0 KB | 176.0 KB | 0 | 0 | 0 |  |
| public.supplier_colors | ~290 | 400.0 KB | 120.0 KB | 240.0 KB | 0 | 9 | ~7.7k | 2026-12-14 |
| public.tabela_preco_gravacao_oficial | ~90 | 384.0 KB | 160.0 KB | 112.0 KB | 1 | ~4.1k | ~8.7k |  |
| public._bkp_gravacao_squeeze_20261206 | ~2.5k | 360.0 KB | 320.0 KB | 0 B | 0 | 1 |  |  |
| public.color_equivalences | ~290 | 352.0 KB | 128.0 KB | 184.0 KB | ~20 | ~10 | ~4.1k |  |
| archive.category_relationships | ~270 | 344.0 KB | 136.0 KB | 168.0 KB | 0 | 0 | 3 |  |
| public.anon_catalog_grant_audit_log | ~310 | 320.0 KB | 256.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.query_telemetry | ~1000 | 320.0 KB | 232.0 KB | 56.0 KB | 0 | 0 | 0 |  |
| public.supplier_categories | ~560 | 312.0 KB | 120.0 KB | 152.0 KB | ~100 | 1 | ~4.1k |  |
| public.e2e_cleanup_audit | ~280 | 304.0 KB | 112.0 KB | 160.0 KB | 0 | 6 | 2 |  |
| cf_recon.action_log | ~480 | 296.0 KB | 232.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.collection_items | 0 | 296.0 KB | 8.0 KB | 264.0 KB | 0 | ~480 | 0 |  |
| public.medallion_coverage_snapshots | ~1.2k | 296.0 KB | 208.0 KB | 56.0 KB | 0 | 0 | 0 |  |
| public.search_analytics | ~360 | 296.0 KB | 48.0 KB | 208.0 KB | ~20 | 0 | ~2.7k |  |
| public.mockup_drafts | 3 | 280.0 KB | 216.0 KB | 32.0 KB | 1 | 0 | 6 |  |
| prod_audit.test_results | ~920 | 264.0 KB | 160.0 KB | 72.0 KB | 0 | 0 | 0 |  |
| public._bkp_asia_pp_20261208 | ~340 | 264.0 KB | 256.0 KB | 0 B | 0 | 0 |  |  |
| public._bkp_categoria_20261205 | ~310 | 264.0 KB | 256.0 KB | 0 B | 0 | 0 |  |  |
| public._bkp_sublimacao_20261206 | ~970 | 264.0 KB | 256.0 KB | 0 B | 0 | 0 |  |  |
| public.favorite_items | 2 | 264.0 KB | 8.0 KB | 216.0 KB | 1 | ~8.7k | ~8.7k |  |
| public.kit_component_ficha_staging | ~430 | 264.0 KB | 152.0 KB | 72.0 KB | 0 | 0 | ~1.1k |  |
| public.profiles | ~90 | 264.0 KB | 96.0 KB | 128.0 KB | 9 | ~4.9k | ~51.9k | 2026-12-12 |
| public.quote_items | ~10 | 264.0 KB | 16.0 KB | 208.0 KB | 1 | ~12.7k | ~50.4k |  |
| public.suppliers | 5 | 264.0 KB | 144.0 KB | 80.0 KB | ~20 | ~9.5k | ~5.1M |  |
| public.markup_configurations | 3 | 248.0 KB | 8.0 KB | 200.0 KB | 0 | ~251.8k | 0 |  |
| public._bkp_f4b_pad_tec_20261209200000 | ~2.6k | 240.0 KB | 200.0 KB | 0 B | 0 | 2 |  |  |
| public.ai_routing_decisions | ~20 | 240.0 KB | 144.0 KB | 64.0 KB | 0 | 0 | 0 |  |
| public.category_ancestors | ~1.1k | 240.0 KB | 80.0 KB | 128.0 KB | 0 | ~30 | 0 | 2026-12-15 |
| public.ai_usage_logs | ~60 | 232.0 KB | 96.0 KB | 96.0 KB | ~30 | 2 | ~590 |  |
| public.edge_rate_limits | 0 | 232.0 KB | 8.0 KB | 184.0 KB | ~50 | ~80 | ~8.9k | 2026-12-15 |
| public.material_equivalences | ~330 | 232.0 KB | 64.0 KB | 128.0 KB | ~20 | 0 | ~90 |  |
| public.custom_kits | ~20 | 224.0 KB | 128.0 KB | 40.0 KB | ~10 | ~700 | ~2k |  |
| public.supplier_category_mappings | ~560 | 224.0 KB | 72.0 KB | 128.0 KB | ~120 | ~1.1k | ~5.3k |  |
| public.ncm_codes | ~260 | 216.0 KB | 96.0 KB | 80.0 KB | 0 | 0 | ~61.6k |  |
| public.pipeline_health_log | ~40 | 216.0 KB | 144.0 KB | 32.0 KB | ~20 | ~20 | 1 |  |
| public.discount_approval_audit | 0 | 208.0 KB | 8.0 KB | 176.0 KB | ~10 | 0 | 0 |  |
| public.discount_approval_requests | 0 | 208.0 KB | 8.0 KB | 160.0 KB | ~20 | ~11.9k | 0 |  |
| public.video_sim_results | ~1k | 208.0 KB | 104.0 KB | 72.0 KB | 0 | 0 | 0 |  |
| public._bkp_kit_print_areas_20261206 | ~1.6k | 200.0 KB | 160.0 KB | 0 B | 0 | 0 |  |  |
| public.product_deactivation_tokens | ~390 | 200.0 KB | 64.0 KB | 104.0 KB | 0 | ~40 | 0 |  |
| public.product_group_location_techniques | ~480 | 192.0 KB | 56.0 KB | 112.0 KB | 0 | ~500 | 0 |  |
| public.user_roles | ~90 | 192.0 KB | 8.0 KB | 152.0 KB | ~60 | ~22.9M | ~32.7M |  |
| public.quote_history | ~10 | 184.0 KB | 16.0 KB | 128.0 KB | 3 | 2 | 0 |  |
| public.seller_discount_limits | ~80 | 184.0 KB | 24.0 KB | 120.0 KB | 7 | 5 | ~460 |  |
| public.supplier_materials | ~280 | 184.0 KB | 48.0 KB | 96.0 KB | 0 | ~30 | ~110 |  |
| public.category_copywriting_config | ~40 | 176.0 KB | 104.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.mockup_credit_transactions | 4 | 176.0 KB | 8.0 KB | 128.0 KB | 0 | 6 | 0 |  |
| public.ip_access_control | ~20 | 168.0 KB | 48.0 KB | 80.0 KB | 8 | 4 | ~29.7k |  |
| public.product_badge_definitions | ~30 | 168.0 KB | 32.0 KB | 96.0 KB | 0 | 0 | 0 |  |
| public.product_print_attributes | ~680 | 168.0 KB | 80.0 KB | 56.0 KB | 0 | 1 | 2 |  |
| ops.wraparound_monitor_log | ~350 | 160.0 KB | 80.0 KB | 48.0 KB | 0 | 0 | 4 |  |
| public.product_family_rules | ~380 | 160.0 KB | 32.0 KB | 96.0 KB | 0 | 4 | ~770 |  |
| public.seller_carts | ~90 | 160.0 KB | 40.0 KB | 80.0 KB | 0 | 0 | ~21.2k |  |
| public.spot_stock_collect_log | ~410 | 160.0 KB | 64.0 KB | 64.0 KB | ~70 | ~260 | ~720 |  |
| public.supplier_property_mappings | ~280 | 160.0 KB | 40.0 KB | 88.0 KB | 5 | 0 | 0 |  |
| public._bkp_pvp_products_20261213 | ~150 | 152.0 KB | 104.0 KB | 16.0 KB | 0 | 1 | ~150 |  |
| public.crm_callback_events | ~110 | 152.0 KB | 16.0 KB | 96.0 KB | 0 | ~20 | 8 |  |
| public.integration_credentials | ~20 | 152.0 KB | 16.0 KB | 96.0 KB | 2 | ~11.8k | ~1.8k |  |
| public.product_similarity_groups | ~270 | 152.0 KB | 80.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.quote_item_personalizations | 0 | 152.0 KB | 8.0 KB | 104.0 KB | 0 | ~40 | ~20 |  |
| public.webhook_dispatcher_log | 3 | 152.0 KB | 16.0 KB | 96.0 KB | 3 | 9 | ~1.2k |  |
| public.anon_insert_rate | 1 | 144.0 KB | 8.0 KB | 96.0 KB | ~50 | ~330 | ~560 | 2026-12-13 |
| public.ops_grant_audit | ~600 | 144.0 KB | 80.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.orders | 5 | 144.0 KB | 8.0 KB | 96.0 KB | 4 | ~15.8k | ~16.6k |  |
| public._bkp_pvp_pv_20261213 | ~850 | 136.0 KB | 64.0 KB | 48.0 KB | 0 | 1 | ~850 |  |
| public.kit_component_types | ~130 | 136.0 KB | 32.0 KB | 64.0 KB | 0 | 0 | ~30 |  |
| public.smoke_test_runs | ~310 | 136.0 KB | 48.0 KB | 56.0 KB | 0 | 0 | 0 |  |
| public.supplier_field_mappings | ~190 | 136.0 KB | 48.0 KB | 56.0 KB | 2 | ~6.1k | ~11.5k |  |
| public._bkp_products_padronizacao_id_20261209150000 | ~870 | 128.0 KB | 48.0 KB | 56.0 KB | 0 | 0 | 7 |  |
| public.consent_logs | 3 | 128.0 KB | 8.0 KB | 80.0 KB | ~30 | ~2.5k | ~280 | 2026-12-15 |
| public.sm_category_pages | ~50 | 128.0 KB | 40.0 KB | 48.0 KB | 0 | 0 | ~340 |  |
| public.variation_values | ~170 | 128.0 KB | 24.0 KB | 64.0 KB | 0 | 1 | 1 |  |
| public.kill_switch_hits | 0 | 120.0 KB | 8.0 KB | 88.0 KB | 0 | 1 | 1 |  |
| public.organization_members | ~90 | 120.0 KB | 24.0 KB | 64.0 KB | ~20 | 3 | ~50 |  |
| ops.pgss_history | ~200 | 112.0 KB | 24.0 KB | 56.0 KB | 0 | 0 | 0 |  |
| public.ai_function_routing | ~20 | 112.0 KB | 16.0 KB | 64.0 KB | 0 | ~30 | ~110 |  |
| public.color_groups | ~20 | 112.0 KB | 8.0 KB | 64.0 KB | 2 | ~36.2k | ~7.9k |  |
| public.favorite_lists | ~20 | 112.0 KB | 8.0 KB | 64.0 KB | 2 | ~8.3k | ~34.1k |  |
| public.magazine_reader_state | 0 | 112.0 KB | 8.0 KB | 80.0 KB | 0 | ~60 | 2 |  |
| public.material_types | ~100 | 112.0 KB | 24.0 KB | 48.0 KB | 7 | ~65k | ~36.9k |  |
| public.secd_execute_revoked | ~190 | 112.0 KB | 32.0 KB | 40.0 KB | 0 | 3 | ~380 | 2026-12-13 |
| public.supplier_value_mappings | ~100 | 112.0 KB | 32.0 KB | 48.0 KB | 0 | ~570 | ~6.8k |  |
| public.user_organizations | ~90 | 112.0 KB | 16.0 KB | 64.0 KB | ~20 | ~12.5M | ~969M |  |
| public.dashboard_insights_cache | 0 | 104.0 KB | 8.0 KB | 48.0 KB | ~50 | ~310 | 7 |  |
| public.navigation_analytics | ~70 | 104.0 KB | 16.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.product_category_assignments_arquivo | ~240 | 104.0 KB | 40.0 KB | 32.0 KB | 8 | 0 | ~10 |  |
| public.supplier_subtype_category_map | ~100 | 104.0 KB | 24.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public._bkp_desativacao_sem_pessoa_20261209 | ~400 | 96.0 KB | 64.0 KB | 0 B | 0 | 0 |  |  |
| public.admin_settings | 1 | 96.0 KB | 16.0 KB | 48.0 KB | 0 | ~235.1k | 0 |  |
| public.attribute_definitions | ~50 | 96.0 KB | 8.0 KB | 48.0 KB | 0 | 2 | 0 |  |
| public.category_area_techniques | ~70 | 96.0 KB | 16.0 KB | 48.0 KB | 0 | ~98.4k | 6 |  |
| public.color_synonym_map | ~10 | 96.0 KB | 16.0 KB | 48.0 KB | 0 | 5 | 0 |  |
| public.commemorative_dates | ~40 | 96.0 KB | 16.0 KB | 48.0 KB | 0 | ~22.4k | ~30 |  |
| public.enriched_contacts | ~50 | 96.0 KB | 24.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.import_pipeline_steps | ~50 | 96.0 KB | 24.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.material_groups | ~10 | 96.0 KB | 8.0 KB | 48.0 KB | 0 | ~12.3k | ~19.3k |  |
| public.material_variations | ~20 | 96.0 KB | 8.0 KB | 48.0 KB | 0 | 1 | 0 |  |
| public.pipeline_known_issues | 8 | 96.0 KB | 16.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.ramo_atividade_filho | ~110 | 96.0 KB | 16.0 KB | 48.0 KB | 0 | ~15k | 0 |  |
| public.role_permissions | ~120 | 96.0 KB | 16.0 KB | 48.0 KB | 0 | ~20.8k | 0 |  |
| public.supplier_attribute_definitions | ~10 | 96.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.supplier_branches | 7 | 96.0 KB | 8.0 KB | 48.0 KB | 0 | ~173.3k | 0 |  |
| public.category_attributes | ~100 | 88.0 KB | 24.0 KB | 32.0 KB | 0 | ~180 | 5 |  |
| public.collections | ~100 | 88.0 KB | 16.0 KB | 32.0 KB | ~70 | ~230 | ~21.1k |  |
| public.follow_up_reminders | ~150 | 88.0 KB | 40.0 KB | 16.0 KB | 0 | ~20 | 0 |  |
| archive.sm_worker_partitions | ~10 | 80.0 KB | 8.0 KB | 32.0 KB | 0 | 3 | 0 |  |
| public._bkp_ppv_cor_requeue_20261220 | 0 | 80.0 KB | 32.0 KB | 16.0 KB | 0 | 1 | ~20 |  |
| public.ai_providers | 5 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | ~60 | ~140 |  |
| public.audit_log | 0 | 80.0 KB | 0 B | 56.0 KB | 0 | 3 | 0 |  |
| public.b2b_collections | 9 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | ~190 | 0 |  |
| public.category_commemorative_dates | ~50 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | 0 | 0 |  |
| public.cf_recon_inflight | 0 | 80.0 KB | 8.0 KB | 56.0 KB | ~20 | ~11k | ~15.7k | 2026-12-12 |
| public.color_nuances | 7 | 80.0 KB | 8.0 KB | 32.0 KB | ~10 | ~3.7k | 0 |  |
| public.kit_component_print_library | ~80 | 80.0 KB | 16.0 KB | 32.0 KB | 0 | ~3.6k | ~80 |  |
| public.magazine_public_reactions | 0 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | 3 | 0 |  |
| public.organizations | 1 | 80.0 KB | 8.0 KB | 32.0 KB | 8 | ~74.8k | 0 |  |
| public.password_reset_requests | 0 | 80.0 KB | 8.0 KB | 64.0 KB | 1 | ~540 | 0 |  |
| public.property_definitions | ~100 | 80.0 KB | 16.0 KB | 32.0 KB | 2 | 6 | ~280 |  |
| public.recently_viewed_products | 6 | 80.0 KB | 8.0 KB | 32.0 KB | 9 | ~11.5k | ~170 | 2026-12-13 |
| public.supplier_settings | 5 | 80.0 KB | 8.0 KB | 32.0 KB | 0 | ~116.2k | ~510 |  |
| public.supplier_video_requirements | 4 | 80.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.user_known_devices | ~20 | 80.0 KB | 8.0 KB | 32.0 KB | ~30 | ~14k | 0 | 2026-12-14 |
| public.user_onboarding | 2 | 80.0 KB | 8.0 KB | 32.0 KB | 1 | ~21.4k | 0 |  |
| public.variation_types | ~20 | 80.0 KB | 8.0 KB | 32.0 KB | 0 | 2 | 0 |  |
| public._bkp_depara_xbz_asia_spot_20261208 | ~420 | 72.0 KB | 64.0 KB | 0 B | 0 | 0 |  |  |
| public._bkp_f4b_prod_mat_20261209200000 | ~90 | 72.0 KB | 16.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public._qa_pct_results | ~320 | 72.0 KB | 24.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.category_accessory_categories | 3 | 72.0 KB | 8.0 KB | 64.0 KB | 0 | 0 | 0 |  |
| public.category_variation_types | ~20 | 72.0 KB | 8.0 KB | 64.0 KB | 0 | 0 | 0 |  |
| public.collection_products | ~30 | 72.0 KB | 8.0 KB | 64.0 KB | 0 | 0 | 2 |  |
| public.content_articles | 0 | 72.0 KB | 8.0 KB | 56.0 KB | 0 | 0 | 0 |  |
| public.inbound_webhook_events | 0 | 72.0 KB | 0 B | 48.0 KB | 0 | 3 | 0 | 2026-12-13 |
| public.ingestion_run_log | ~100 | 72.0 KB | 16.0 KB | 16.0 KB | 1 | ~120 | 0 |  |
| public.mockup_credits | 4 | 72.0 KB | 8.0 KB | 32.0 KB | ~20 | 6 | 0 |  |
| public.mockup_generation_jobs | 0 | 72.0 KB | 8.0 KB | 56.0 KB | 0 | 4 | 0 |  |
| public.product_families | ~290 | 72.0 KB | 24.0 KB | 16.0 KB | 0 | 3 | ~960 |  |
| public.spot_health_log | ~100 | 72.0 KB | 24.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.system_documentation | ~40 | 72.0 KB | 24.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.user_comparisons | 0 | 72.0 KB | 8.0 KB | 56.0 KB | 2 | ~480 | 0 |  |
| supplier_stricker.customization_tables | 8 | 72.0 KB | 8.0 KB | 64.0 KB | 0 | 0 | 0 |  |
| supplier_stricker.optionals | 0 | 72.0 KB | 0 B | 64.0 KB | 0 | 0 | 0 |  |
| archive.supplier_field_priority | ~10 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 3 | 0 |  |
| archive.system_changelog | ~30 | 64.0 KB | 16.0 KB | 16.0 KB | 0 | 3 | 0 |  |
| internal.managed_schema_dictionary | ~70 | 64.0 KB | 16.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public._bkp_f4b_svm_mudancas_20261209200000 | ~60 | 64.0 KB | 16.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public._bkp_spr_cor_requeue_20261220 | 0 | 64.0 KB | 16.0 KB | 16.0 KB | 0 | 6 | ~50 |  |
| public.ai_models | ~20 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | ~80 | ~30 |  |
| public.auto_tag_rules | ~80 | 64.0 KB | 16.0 KB | 16.0 KB | 0 | ~810 | 0 |  |
| public.collection_items_trash | 0 | 64.0 KB | 0 B | 40.0 KB | 0 | 3 | 0 |  |
| public.edge_function_invocations | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.endomarketing_themes | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 1 | ~10 |  |
| public.favorite_items_trash | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | ~240 | 0 |  |
| public.inbound_webhook_endpoints | 2 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.kit_typical_dims | ~90 | 64.0 KB | 16.0 KB | 16.0 KB | 0 | 0 | 8 |  |
| public.magazine_public_view_events_2026_10 | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 9 | 1 |  |
| public.order_items | 9 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | ~21.6k | ~910 |  |
| public.packagings | ~10 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 1 | 0 |  |
| public.personalization_technique_mappings | ~10 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 2 | 0 |  |
| public.product_faqs | 6 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | ~24.5k | 0 |  |
| public.produtos_categoria_pendencias | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 8 | 0 | ~30 |  |
| public.ramo_atividade | ~20 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | ~15.1k | 6 |  |
| public.shipping_boxes | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 2 | ~760 |  |
| public.spot_catalog_collect_log | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 3 | ~30 |  |
| public.supplier_freshness_alert_log | 0 | 64.0 KB | 8.0 KB | 48.0 KB | ~20 | 0 | ~20 |  |
| public.target_audiences | ~40 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 1 | 0 |  |
| public.user_favorites | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 4 | 4 | 0 |  |
| public.user_token_revocations | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 2 | ~4.1k | 2 |  |
| public.voice_command_logs | ~50 | 64.0 KB | 16.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.webhook_delivery_locks | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 1 | ~80 | 1 |  |
| public._bkp_f4a_pca_criadas_20261209190000 | ~180 | 56.0 KB | 16.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.category_colors | ~30 | 56.0 KB | 8.0 KB | 48.0 KB | 0 | ~120 | 6 |  |
| public.category_target_audiences | ~10 | 56.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.commemorative_date_colors | ~30 | 56.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.kit_save_requests | 1 | 56.0 KB | 8.0 KB | 48.0 KB | 4 | ~50 | 0 |  |
| public.magazine_public_view_events_2026_07 | 0 | 56.0 KB | 8.0 KB | 40.0 KB | 0 | 9 | 1 |  |
| public.magazine_view_rollup_watermark | 1 | 56.0 KB | 8.0 KB | 16.0 KB | ~30 | ~170 | 0 | 2026-12-13 |
| public.mockup_approval_links | 0 | 56.0 KB | 8.0 KB | 40.0 KB | 0 | 0 | 0 |  |
| public.outbound_webhooks | 1 | 56.0 KB | 8.0 KB | 40.0 KB | 7 | ~480 | 0 |  |
| public.product_code_aliases | 0 | 56.0 KB | 0 B | 48.0 KB | 0 | 5 | 0 |  |
| public.product_target_audiences | 0 | 56.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.quote_comments | 0 | 56.0 KB | 0 B | 48.0 KB | 0 | 0 | 2 |  |
| public.secret_rotation_log | 0 | 56.0 KB | 8.0 KB | 40.0 KB | 0 | ~80 | 0 |  |
| public.supplier_packagings | ~10 | 56.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| archive.notification_templates | 7 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 3 | 0 |  |
| prod_audit.classification_rules | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.app_vitals | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 2 | 4 | 4 |  |
| public.attribute_groups | 8 | 48.0 KB | 8.0 KB | 32.0 KB | 1 | 2 | 0 |  |
| public.binding_types | 8 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~30 | 6 |  |
| public.business_calendar | ~30 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~170 | ~30 |  |
| public.category_print_areas | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | ~492k |  |
| public.city_whitelist | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.classify_functions_registry | ~20 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.cover_finishes | 9 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~20 | 0 |  |
| public.cover_materials | ~20 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~40 | 6 |  |
| public.cover_types | 3 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~30 | 9 |  |
| public.crm_seller_identity_links | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 1 | ~2k |  |
| public.expert_conversations | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~20.3k | 0 |  |
| public.freight_settings | 1 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~1.2k | 1 |  |
| public.image_types | ~20 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~850 | ~30 |  |
| public.ip_whitelist | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.kit_collaborators | 0 | 48.0 KB | 8.0 KB | 32.0 KB | ~10 | ~1.2k | 1 |  |
| public.kit_quote_requests | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 3 | 0 |  |
| public.kit_variants | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 8 | 4 | ~20 |  |
| public.magazine_recipient_links | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | 7 | 1 |  |
| public.notebook_features | ~20 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~50 | 0 |  |
| public.packaging_compatibility_config | ~20 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~110.2k | 0 |  |
| public.packaging_types | ~10 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.paper_colors | 4 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~20 | 6 |  |
| public.paper_formats | 6 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~40 | 6 |  |
| public.paper_rulings | 5 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~40 | ~20 |  |
| public.personalization_techniques | ~10 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~5.6k | ~10 |  |
| public.product_code_registry | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | 7 | 0 |  |
| public.product_group_components | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~80 | 0 |  |
| public.product_group_locations | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~540 | ~310 |  |
| public.product_publication_holds | ~40 | 48.0 KB | 8.0 KB | 32.0 KB | ~10 | 0 | ~1.2k |  |
| public.roles | 7 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.sales_goals | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | ~470 |  |
| public.schema_signature_drift_allowlist | 1 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~40 | 0 |  |
| public.stock_notes | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | 0 | 0 |  |
| public.supplier_sub_brands | 4 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~2.7k | 0 |  |
| public.system_kill_switches | 7 | 48.0 KB | 8.0 KB | 32.0 KB | 2 | ~1.2k | 9 |  |
| public.user_2fa_settings | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 1 | 0 |  |
| public.user_ip_allowlist | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | 6 | 0 |  |
| public.user_notification_preferences | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 4 | 2 | 0 |  |
| public.video_types | ~10 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.webhook_deliveries | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | ~220 | 2 |  |
| public.webhook_outbox | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 9 | ~1k | 0 |  |
| supplier_stricker.customization_options | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | 0 | 0 |  |
| public._bkp_depara_spot_subtipo_20261208 | ~300 | 40.0 KB | 32.0 KB | 0 B | 0 | 0 |  |  |
| public._bkp_kit_material_20261205b | ~210 | 40.0 KB | 32.0 KB | 0 B | 0 | 0 |  |  |
| public.ai_usage_quotas | 7 | 40.0 KB | 8.0 KB | 32.0 KB | 0 | ~240 | 0 |  |
| public.binding_colors | 4 | 40.0 KB | 8.0 KB | 32.0 KB | 0 | ~10 | 9 |  |
| public.commemorative_date_exclusions | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 0 | 0 |  |
| public.enrichment_log | 0 | 40.0 KB | 8.0 KB | 24.0 KB | 0 | 0 | 0 |  |
| public.external_connections | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | ~160 | 0 |  |
| public.file_scan_logs | 0 | 40.0 KB | 8.0 KB | 24.0 KB | 0 | 0 | 0 |  |
| public.kit_templates | 0 | 40.0 KB | 8.0 KB | 24.0 KB | 0 | ~1.9k | 0 |  |
| public.magazine_templates | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | ~210 | 0 |  |
| public.paper_weights | 9 | 40.0 KB | 8.0 KB | 32.0 KB | 0 | ~30 | 6 |  |
| public.supplier_unit_conversions | ~20 | 40.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.system_error_logs | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 5 | 1 |  |
| public.tecnicas_gravacao | ~20 | 40.0 KB | 8.0 KB | 32.0 KB | 0 | ~23.7k | ~1k |  |
| public.variant_commemorative_dates | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | ~40 | 0 |  |
| supplier_stricker.product_types | 0 | 40.0 KB | 0 B | 40.0 KB | 0 | 0 | 0 |  |
| supplier_stricker.stg_optionals | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 0 | 0 |  |
| supplier_stricker.sync_log | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 0 | 0 |  |
| archive._cleanup_manifest | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 1 | 0 |  |
| archive.attribute_equivalences | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 3 | 0 |  |
| archive.favorite_item_reactions | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 3 | 0 |  |
| archive.user_allowed_ips | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 3 | 0 |  |
| cf_recon.crawl_run | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| cf_recon.metric_snapshot | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public._bkp_f3c_locked_fields | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 3 | 0 |  |
| public._bkp_supplier_colors_cor_20261220 | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 2 | 1 |  |
| public.access_blocked_log | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.analytics_events | 3 | 32.0 KB | 8.0 KB | 16.0 KB | 1 | 0 | 0 |  |
| public.art_file_attachments | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 2 | 0 |  |
| public.ci_vitality_alerts | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 5 | 0 |  |
| public.cron_job_timeout_map | ~30 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.e2e_cleanup_rate_limit | 2 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.eco_material_config | 7 | 32.0 KB | 8.0 KB | 16.0 KB | 2 | ~20 | 0 |  |
| public.esteira_rpcs_protegidas | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~10 | ~70 |  |
| public.expert_messages | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.feminine_color_config | 2 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~7.5k | 0 |  |
| public.geo_allowed_countries | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.hardening_health_snapshots | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.kit_comments | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.kit_ficha_session_log | ~30 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.kit_share_tokens | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.magazine_duplicate_requests | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 1 | ~6.9k |  |
| public.magazine_public_view_events_2026_08 | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 9 | 1 |  |
| public.magazine_public_view_events_2026_09 | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 9 | 1 |  |
| public.magazine_public_view_events_2027_01 | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 9 | 2 |  |
| public.magazine_public_view_events_2027_02 | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 9 | 2 |  |
| public.magazine_public_view_events_2027_03 | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 9 | 2 |  |
| public.magazine_public_view_events_default | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~10 | 1 |  |
| public.magazine_recipient_opens | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 5 | 0 |  |
| public.magazine_templates_catalog | ~10 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~470 | 0 |  |
| public.mcp_api_keys | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.mcp_kv | 1 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.mcp_sessions | 1 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.mockup_templates | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.optimization_queue | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.ownership_audit_reports | 1 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 3 | 0 |  |
| public.permissions | ~30 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.personalization_simulations | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.pipeline_control | 1 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~160 | 0 |  |
| public.product_component_location_techniques | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.product_groups | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~1.9k | 0 |  |
| public.product_price_freshness_overrides | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~250 | 0 |  |
| public.product_sync_logs | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 2 | 2 | 0 |  |
| public.quote_approval_tokens | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~230 | 0 |  |
| public.quote_versions | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.saved_stock_views | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | ~480 |  |
| public.schema_drift_allowlist | ~20 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.security_settings | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 1 |  |
| public.spot_typecode_map | ~30 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.step_up_audit_log | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 1 | 0 |  |
| public.supplier_freshness_config | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 4 | ~80 |  |
| public.system_settings | 3 | 32.0 KB | 8.0 KB | 16.0 KB | 2 | ~37k | 3 |  |
| public.user_preferences | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 4 | ~10 | 0 |  |
| public.view_gate_backup | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 1 | 3 |  |
| public.webhook_request_nonces | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~80 | 0 |  |
| supplier_stricker.stg_product_types | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 2 | 0 |  |
| supplier_stricker.stg_products | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| supplier_stricker.stocks | 0 | 32.0 KB | 0 B | 32.0 KB | 0 | 0 | 0 |  |
| archive.collection_item_reactions | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 3 | 0 |  |
| archive.comparison_reactions | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 3 | 0 |  |
| archive.search_queries | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 3 | 0 |  |
| public._bkp_f4b_pm_criadas_20261209200000 | ~90 | 24.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public._bkp_material_incertos_20261206 | ~120 | 24.0 KB | 16.0 KB | 0 B | 0 | 0 |  |  |
| public._bkp_profiles_org_20261206 | ~70 | 24.0 KB | 8.0 KB | 16.0 KB | 0 | 1 | ~70 |  |
| public.access_security_settings | 1 | 24.0 KB | 8.0 KB | 16.0 KB | 0 | ~8.2k | 0 |  |
| public.ai_workflow_runs | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 2 | 0 |  |
| public.ai_workflows | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 3 | 0 |  |
| public.cart_templates | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 2 | 0 |  |
| public.ci_vitality_snapshots | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 4 | 0 |  |
| public.company_email_patterns | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.connection_test_history | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.cron_watchdog_log | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.issuer_companies | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 4 | 0 |  |
| public.magic_up_campaigns | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~210 | 0 |  |
| public.mcp_key_auto_revocations | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.optimization_queue_runs | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.product_code_correction_log | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 2 | 0 |  |
| public.product_component_locations | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.product_endomarketing | 0 | 24.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.quote_templates | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 1 | 0 |  |
| public.saved_trends_views | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~230 | 0 |  |
| public.scheduled_reports | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~400 | 0 |  |
| public.spot_catalog_absent_log | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 2 | 0 |  |
| public.step_up_challenges | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~320 | 0 |  |
| public.user_search_history | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.visual_search_feedback | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| supplier_stricker.canceled_products | 0 | 24.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| supplier_stricker.category_mappings | 0 | 24.0 KB | 0 B | 24.0 KB | 0 | 2 | 0 |  |
| supplier_stricker.colors | 0 | 24.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| supplier_stricker.products | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| supplier_stricker.stg_colors | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| supplier_stricker.stg_customizations | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| supplier_stricker.stg_stock | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| archive.conversation_delivery_status | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 3 | 0 |  |
| archive.magic_up_comments | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 3 | 0 |  |
| archive.magic_up_public_shares | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 3 | 0 |  |
| archive.order_item_personalizations | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 3 | 0 |  |
| archive.product_search_logs | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 3 | 0 |  |
| archive.push_subscriptions | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 3 | 0 |  |
| archive.user_filter_presets | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 3 | 0 |  |
| public._bkp_categoria_20261206 | 0 | 16.0 KB | 8.0 KB | 0 B | 0 | 0 |  |  |
| public._bkp_depara_somarcas_20261208 | 0 | 16.0 KB | 8.0 KB | 0 B | 0 | 0 |  |  |
| public._bkp_f4b_svm_20261209200000 | 0 | 16.0 KB | 8.0 KB | 0 B | 0 | 1 |  |  |
| public._bkp_material_auto2802_20261206 | ~70 | 16.0 KB | 8.0 KB | 0 B | 0 | 0 |  |  |
| public._bkp_material_boro_20261206 | 0 | 16.0 KB | 8.0 KB | 0 B | 0 | 0 |  |  |
| public.ai_usage_events | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.companies | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 2 | 0 |  |
| public.component_media | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.conversation_audit_logs | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.conversation_event_history | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.external_connections_sync_log | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.magazine_recipient_open_network | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 3 | 0 |  |
| public.magic_up_brand_kits | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.magic_up_reactions | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.mcp_full_grantors | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.mockup_prompt_configs | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 1 | 0 |  |
| public.mockup_prompt_history | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.notification_preferences | 0 | 16.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.notifications | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.ownership_repair_logs | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.product_code_counters | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 1 | 0 |  |
| public.product_components | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.public_token_failures | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~330 | 0 |  |
| public.quote_drafts | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.rls_denial_log | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 3 | 0 |  |
| public.role_migration_batches | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.role_migration_items | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.saved_filters | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~3.8k | 0 |  |
| public.simulator_wizard_drafts | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~220 | 0 |  |
| public.step_up_tokens | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~330 | 0 |  |
| public.supplier_products_raw_history_archive | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 1 | 0 |  |
| public.supplier_products_raw_history_default | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~90 | 0 |  |
| public.supplier_products_raw_history_p2027_01 | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~90 | 0 |  |
| public.supplier_products_raw_history_p2027_02 | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~90 | 0 |  |
| public.supplier_products_raw_history_p2027_03 | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~90 | 0 |  |
| public.supplier_products_raw_history_p2027_04 | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~90 | 0 |  |
| public.supplier_products_raw_history_p2027_05 | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~90 | 0 |  |
| public.supplier_products_raw_history_p2027_06 | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~90 | 0 |  |
| public.supplier_products_raw_history_p2027_07 | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~90 | 0 |  |
| public.supplier_products_raw_history_p2027_08 | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~90 | 0 |  |
| public.supplier_products_raw_history_p2027_09 | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~90 | 0 |  |
| public.supplier_products_raw_history_p2027_10 | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~90 | 0 |  |
| public.supplier_products_raw_history_p2027_11 | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~90 | 0 |  |
| public.supplier_products_raw_history_p2027_12 | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~90 | 0 |  |
| public.video_variant_links | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.webhook_delivery_metrics | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~20 | 0 |  |
| supplier_stricker.stg_images | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public._bkp_products_padronizacao_id_20261221 | 0 | 0 B | 0 B | 0 B | 0 | 0 |  |  |
| public.magazine_public_view_events | 0 | 0 B | 0 B | 0 B | 0 | 0 | 0 |  |
| public.supplier_products_raw_history | ~905.2k | 0 B | 0 B | 0 B | 0 | 0 | 0 |  |


## Índices nunca usados (candidatos a remoção; ignore PK/UNIQUE)

| índice | tabela | tamanho |
|---|---|---|
| idx_mv_stock_velocity_variant_id | analytics.mv_stock_velocity | 1.1 MB |
| idx_ghost_queue_dispatch | cf_recon.cf_ghost_check_queue | 128.0 KB |
| idx_ghost_queue_status | cf_recon.cf_ghost_check_queue | 248.0 KB |
| idx_cf_recon_cfimg_last_seen | cf_recon.cf_image | 664.0 KB |
| idx_cf_recon_cfimg_uploaded | cf_recon.cf_image | 2.0 MB |
| idx_sug_gap | classification_audit.category_suggestions | 136.0 KB |
| idx_sug_product | classification_audit.category_suggestions | 264.0 KB |
| idx_sug_score | classification_audit.category_suggestions | 152.0 KB |
| idx_mv_product_leaf_category_leaf_id | internal.mv_product_leaf_category | 128.0 KB |
| idx_table_size_history_table_captured | ops.table_size_history | 688.0 KB |
| idx_catkw_name_trgm | prod_audit.category_keywords | 256.0 KB |
| idx_pf_current | prod_audit.product_features | 672.0 KB |
| idx_pf_materials | prod_audit.product_features | 328.0 KB |
| idx_pf_name_trgm | prod_audit.product_features | 4.8 MB |
| idx_pf_tokens | prod_audit.product_features | 656.0 KB |
| idx_bkp_f24_backfill_ativos | public._bkp_f24_backfill_prata_20261211 | 1.9 MB |
| idx_categories_path_tpo | public.categories | 208.0 KB |
| idx_categories_updated_by | public.categories | 72.0 KB |
| idx_db_conn_snapshots_captured | public.db_connection_snapshots | 584.0 KB |
| idx_fk_frontend_telemetry_user_id | public.frontend_telemetry | 1.0 MB |
| idx_ippa_packaging | public.included_packaging_print_areas | 88.0 KB |
| idx_ipt_packaging | public.included_packaging_techniques | 88.0 KB |
| idx_fk_kit_component_enrichment_raw_kit_component_id | public.kit_component_enrichment_raw | 184.0 KB |
| idx_fk_kit_component_enrichment_raw_kit_product_id | public.kit_component_enrichment_raw | 96.0 KB |
| idx_fk_kit_component_enrichment_raw_promoted_component_id | public.kit_component_enrichment_raw | 184.0 KB |
| idx_fk_kit_component_enrichment_raw_promoted_padronizacao_id | public.kit_component_enrichment_raw | 232.0 KB |
| idx_fk_kit_component_padronizacao_kit_product_id | public.kit_component_padronizacao | 168.0 KB |
| idx_fk_kit_component_padronizacao_raw_id | public.kit_component_padronizacao | 440.0 KB |
| idx_kit_component_padronizacao_component_product_id | public.kit_component_padronizacao | 96.0 KB |
| idx_kit_component_padronizacao_component_type_code | public.kit_component_padronizacao | 112.0 KB |
| idx_kit_component_padronizacao_pkg_type_code | public.kit_component_padronizacao | 112.0 KB |
| idx_kit_component_padronizacao_reviewed_by | public.kit_component_padronizacao | 104.0 KB |
| idx_kit_padronizacao_material_id | public.kit_component_padronizacao | 112.0 KB |
| idx_kcpa_component | public.kit_component_print_areas | 232.0 KB |
| idx_kcpa_tabela | public.kit_component_print_areas | 120.0 KB |
| idx_kcvs_kit | public.kit_component_variant_skus | 80.0 KB |
| idx_kcvs_variant | public.kit_component_variant_skus | 96.0 KB |
| idx_login_attempts_email_ip_created | public.login_attempts | 8.8 MB |
| magazine_public_view_events_2026_11_token_hash_viewed_at_idx | public.magazine_public_view_events_2026_11 | 224.0 KB |
| magazine_public_view_events_2026_12_token_hash_viewed_at_idx | public.magazine_public_view_events_2026_12 | 208.0 KB |
| idx_magazines_published | public.magazines | 184.0 KB |
| idx_mv_pia_prioridade | public.mv_product_images_audit | 1.7 MB |
| idx_mv_stock_rupture_alert_nivel | public.mv_stock_rupture_alert | 560.0 KB |
| idx_mv_stock_rupture_alert_non_ok_prio_score | public.mv_stock_rupture_alert | 648.0 KB |
| idx_mv_stock_rupture_alert_pref_score | public.mv_stock_rupture_alert | 1.9 MB |
| idx_mv_stock_rupture_alert_supplier_id | public.mv_stock_rupture_alert | 592.0 KB |
| idx_mv_stock_rupture_alert_variant_id | public.mv_stock_rupture_alert | 1.1 MB |
| idx_price_history_variant_id | public.price_history | 128.0 KB |
| idx_product_ai_content_version | public.product_ai_content | 104.0 KB |
| idx_fk_product_commemorative_dates_category_id | public.product_commemorative_dates | 256.0 KB |
| product_data_archive_product_idx | public.product_data_archive | 304.0 KB |
| idx_product_edit_audit_created_at | public.product_edit_audit | 432.0 KB |
| idx_product_edit_audit_prod_campo | public.product_edit_audit | 2.8 MB |
| idx_fk_product_fiscal_ncm_id | public.product_fiscal | 104.0 KB |
| idx_fk_product_images_variant_id | public.product_images | 1.0 MB |
| idx_pi_canonical | public.product_images | 896.0 KB |
| idx_product_images_cf_verified_at | public.product_images | 520.0 KB |
| idx_product_images_color_id | public.product_images | 1.4 MB |
| idx_product_images_image_type_id | public.product_images | 1.8 MB |
| idx_fk_product_kit_components_padronizacao_id | public.product_kit_components | 232.0 KB |
| idx_fk_product_kit_components_secondary_material_type_id | public.product_kit_components | 80.0 KB |
| idx_product_novelties_expires_sweep | public.product_novelties | 96.0 KB |
| idx_product_seo_audit | public.product_seo | 344.0 KB |
| idx_product_seo_score | public.product_seo | 232.0 KB |
| idx_psgm_group | public.product_similarity_group_members | 96.0 KB |
| idx_psgm_product | public.product_similarity_group_members | 312.0 KB |
| idx_variants_capacity_ml | public.product_variants | 504.0 KB |
| idx_variants_color_name_active | public.product_variants | 568.0 KB |
| idx_product_views_pid_created | public.product_views | 232.0 KB |
| idx_fk_products_sub_brand_id | public.products | 360.0 KB |
| idx_products_active_created_desc | public.products | 456.0 KB |
| idx_products_active_price | public.products | 824.0 KB |
| idx_products_color_swatches_gin | public.products | 13.8 MB |
| idx_products_dimensions_source | public.products | 344.0 KB |
| idx_products_price_last_verified_at | public.products | 648.0 KB |
| idx_products_seo_listing | public.products | 912.0 KB |
| idx_fk_produto_ramo_atividade_ramo_atividade_filho_id | public.produto_ramo_atividade | 408.0 KB |
| idx_produto_ramo_atividade_produto | public.produto_ramo_atividade | 1.3 MB |
| idx_fk_produtos_padronizacao_sub_brand_id | public.produtos_padronizacao | 280.0 KB |
| idx_fk_produtos_padronizacao_variantes_color_id_2 | public.produtos_padronizacao_variantes | 408.0 KB |
| idx_padvar_color_id_2 | public.produtos_padronizacao_variantes | 88.0 KB |
| idx_padvar_variant_stock_synced | public.produtos_padronizacao_variantes | 856.0 KB |
| idx_fk_produtos_site_padronizacao_raw_id | public.produtos_site_padronizacao | 112.0 KB |
| idx_fk_stock_daily_summary_supplier_branch_id | public.stock_daily_summary | 27.6 MB |
| idx_stock_snapshots_product_id | public.stock_snapshots | 2.5 MB |
| idx_stock_snapshots_variant_id | public.stock_snapshots | 2.8 MB |
| idx_stock_snapshots_variant_supplier | public.stock_snapshots | 3.3 MB |
| idx_stock_snapshots_archive_variant_captured | public.stock_snapshots_archive | 416.0 KB |
| idx_fk_supplier_products_raw_import_batch_id | public.supplier_products_raw | 1.3 MB |
| idx_spr_variant_stock_synced | public.supplier_products_raw | 1.5 MB |
| idx_sre_pending | public.supplier_replenishment_events | 152.0 KB |
| idx_faixa_dimensional | public.tabela_preco_gravacao_oficial_faixa | 88.0 KB |
| idx_vss_variant_stock_synced | public.variant_supplier_sources | 1.4 MB |
| idx_workspace_notifications_search | public.workspace_notifications | 560.0 KB |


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
| criados últimos 30d (~) | 1 |

| provider | usuários (~) |
|---|---|
| email | ~90 |


## Consultas mais custosas (pg_stat_statements, desde o último reset)
| role | chamadas (~) | total ms (~) | média ms | query |
|---|---|---|---|---|
| authenticated | ~38k | ~10.6M | 278.43 | `WITH pgrst_source AS ( SELECT "public"."v_products_public"."id", "public"."v_products_public"."name", "public"."v_products_public"."sku", "public"."v_products_public"."sale_price", "public"."v_products_public"."primary_i` |
| postgres | ~7.4k | ~8.4M | 1143.36 | `SELECT public.fn_cron_safe_run($1::bigint, $2, $3, $4)` |
| service_role | ~4.1k | ~8.2M | 2014.65 | `WITH pgrst_source AS (INSERT INTO "public"."supplier_products_raw"("raw_data", "source_channel", "source_endpoint", "status", "supplier_id", "supplier_reference", "supplier_sku") SELECT "pgrst_body"."raw_data", "pgrst_bo` |
| authenticated | ~400 | ~6.8M | 17013.92 | `WITH pgrst_source AS ( SELECT "public"."login_attempts".* FROM "public"."login_attempts" LIMIT $1 OFFSET $2 ) SELECT $3::bigint AS total_result_set, pg_catalog.count(_postgrest_t) AS page_total, coalesce(json_agg(_postgr` |
| authenticated | ~44.7k | ~6.7M | 150.05 | `WITH pgrst_source AS ( SELECT "public"."stock_daily_summary"."product_id", "public"."stock_daily_summary"."variant_id", "public"."stock_daily_summary"."summary_date", "public"."stock_daily_summary"."units_depleted", "pub` |
| authenticated | ~65.5k | ~4.7M | 71.49 | `WITH pgrst_source AS (SELECT "pgrst_call".* FROM "public"."fn_get_product_intelligence_all"() pgrst_call) SELECT $3::bigint AS total_result_set, pg_catalog.count(_postgrest_t) AS page_total, coalesce(json_agg(_postgrest_` |
| authenticated | ~23.8k | ~3.8M | 159.98 | `WITH pgrst_source AS ( SELECT "public"."v_products_public"."id", "public"."v_products_public"."name", "public"."v_products_public"."sku", "public"."v_products_public"."supplier_reference", "public"."v_products_public"."s` |
| authenticated | ~20.6k | ~3.1M | 149.78 | `WITH pgrst_source AS (SELECT pgrst_call.pgrst_scalar FROM (SELECT "public"."fn_get_stock_notification_counts"() pgrst_scalar) pgrst_call) SELECT $3::bigint AS total_result_set, $4 AS page_total, coalesce(json_agg(_postgr` |
| authenticated | ~3.2k | ~1.9M | 575.79 | `WITH pgrst_source AS ( SELECT "public"."product_images"."id", "public"."product_images"."product_id", "public"."product_images"."variant_id", "public"."product_images"."supplier_code", "public"."product_images"."url_cdn"` |
| authenticated | ~2.2k | ~1.8M | 810.95 | `WITH pgrst_source AS ( SELECT "public"."v_super_filtro_options"."slug_ou_codigo", "public"."v_super_filtro_options"."ordem" FROM "public"."v_super_filtro_options" WHERE "public"."v_super_filtro_options"."filtro_tipo" = $` |
| authenticated | ~20.6k | ~1.7M | 83.75 | `WITH pgrst_source AS (SELECT "pgrst_call".* FROM (SELECT $1 AS json_data) pgrst_payload, LATERAL (SELECT "p_limit" FROM json_to_record(pgrst_payload.json_data) AS _("p_limit" integer) LIMIT $4) pgrst_body , LATERAL "publ` |
| authenticated | ~20.6k | ~1.7M | 80.76 | `WITH pgrst_source AS (SELECT "pgrst_call".* FROM (SELECT $1 AS json_data) pgrst_payload, LATERAL (SELECT "p_limit" FROM json_to_record(pgrst_payload.json_data) AS _("p_limit" integer) LIMIT $4) pgrst_body , LATERAL "publ` |
| authenticated | ~3.3k | ~1.5M | 463.91 | `WITH pgrst_source AS ( SELECT "public"."variant_supplier_sources"."id", "public"."variant_supplier_sources"."variant_id", "public"."variant_supplier_sources"."supplier_id", "public"."variant_supplier_sources"."supplier_s` |
| authenticated | ~3.8k | ~1.4M | 384.25 | `WITH pgrst_source AS ( SELECT "public"."tags".* FROM "public"."tags" LIMIT $1 OFFSET $2 ) SELECT $3::bigint AS total_result_set, pg_catalog.count(_postgrest_t) AS page_total, coalesce(json_agg(_postgrest_t), $4) AS body,` |
| authenticated | ~8.8k | ~1.4M | 161.81 | `WITH pgrst_source AS ( SELECT "public"."v_catalog_stats"."total_variants", "public"."v_catalog_stats"."total_suppliers" FROM "public"."v_catalog_stats" LIMIT $1 OFFSET $2 ) SELECT $3::bigint AS total_result_set, pg_catal` |


## Conexões
| usuário | estado | n |
|---|---|---|
| authenticator | idle | 26 |
| pgbouncer | idle | 1 |
| postgres | active | 1 |
| postgres |  | 1 |
| supabase_admin | active | 1 |
| supabase_admin | idle | 12 |
| supabase_admin |  | 1 |
| supabase_read_only_user | active | 1 |
