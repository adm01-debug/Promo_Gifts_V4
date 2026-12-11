# Lints de segurança e performance

Verificações objetivas feitas no catálogo. Um agente deve ler isto antes de propor mudanças em RLS, functions ou índices.

| severidade | código | objeto | detalhe |
|---|---|---|---|
| ALTA | view_security_definer | public.categories_tree_visual | View em public sem security_invoker: executa como owner e ignora RLS das tabelas base. |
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
| ALTA | view_security_definer | public.v_products_public | View em public sem security_invoker: executa como owner e ignora RLS das tabelas base. |
| ALTA | view_security_definer | public.v_suppliers_public | View em public sem security_invoker: executa como owner e ignora RLS das tabelas base. |
| ALTA | view_security_definer | public.v_system_health_dashboard | View em public sem security_invoker: executa como owner e ignora RLS das tabelas base. |
| ALTA | view_security_definer | public.v_tabela_preco_gravacao_oficial_public | View em public sem security_invoker: executa como owner e ignora RLS das tabelas base. |
| ALTA | view_security_definer | public.v_variant_sale_prices_public | View em public sem security_invoker: executa como owner e ignora RLS das tabelas base. |
| ALTA | view_security_definer | public.vw_system_health_quick | View em public sem security_invoker: executa como owner e ignora RLS das tabelas base. |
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
| MÉDIA | no_primary_key | public._bkp_sublimacao_20261206 | Sem chave primária: Realtime/replicação e updates por linha ficam frágeis. |
| MÉDIA | rls_no_policies | public._bkp_asia_pp_20261208 | RLS ligado sem policies: inacessível via API (só service_role). |
| MÉDIA | rls_no_policies | public._bkp_categoria_20261205 | RLS ligado sem policies: inacessível via API (só service_role). |
| MÉDIA | rls_no_policies | public._bkp_categoria_20261206 | RLS ligado sem policies: inacessível via API (só service_role). |
| MÉDIA | rls_no_policies | public._bkp_categoria_20261208 | RLS ligado sem policies: inacessível via API (só service_role). |
| MÉDIA | rls_no_policies | public._bkp_depara_somarcas_20261208 | RLS ligado sem policies: inacessível via API (só service_role). |
| MÉDIA | rls_no_policies | public._bkp_depara_spot_subtipo_20261208 | RLS ligado sem policies: inacessível via API (só service_role). |
| MÉDIA | rls_no_policies | public._bkp_depara_xbz_asia_spot_20261208 | RLS ligado sem policies: inacessível via API (só service_role). |
| MÉDIA | rls_no_policies | public._bkp_desativacao_sem_pessoa_20261209 | RLS ligado sem policies: inacessível via API (só service_role). |
| MÉDIA | rls_no_policies | public._bkp_f4a_pad_cat_20261209190000 | RLS ligado sem policies: inacessível via API (só service_role). |
| MÉDIA | rls_no_policies | public._bkp_f4a_pca_20261209190000 | RLS ligado sem policies: inacessível via API (só service_role). |
| MÉDIA | rls_no_policies | public._bkp_f4a_pca_criadas_20261209190000 | RLS ligado sem policies: inacessível via API (só service_role). |
| MÉDIA | rls_no_policies | public._bkp_f4a_products_cat_20261209190000 | RLS ligado sem policies: inacessível via API (só service_role). |
| MÉDIA | rls_no_policies | public._bkp_f4b_pad_tec_20261209200000 | RLS ligado sem policies: inacessível via API (só service_role). |
| MÉDIA | rls_no_policies | public._bkp_f4b_pm_criadas_20261209200000 | RLS ligado sem policies: inacessível via API (só service_role). |
| MÉDIA | rls_no_policies | public._bkp_f4b_prod_mat_20261209200000 | RLS ligado sem policies: inacessível via API (só service_role). |
| MÉDIA | rls_no_policies | public._bkp_f4b_svm_20261209200000 | RLS ligado sem policies: inacessível via API (só service_role). |
| MÉDIA | rls_no_policies | public._bkp_f4b_svm_mudancas_20261209200000 | RLS ligado sem policies: inacessível via API (só service_role). |
| MÉDIA | rls_no_policies | public._bkp_gravacao_squeeze_20261206 | RLS ligado sem policies: inacessível via API (só service_role). |
| MÉDIA | rls_no_policies | public._bkp_kit_material_20261205 | RLS ligado sem policies: inacessível via API (só service_role). |
| MÉDIA | rls_no_policies | public._bkp_kit_material_20261205b | RLS ligado sem policies: inacessível via API (só service_role). |
| MÉDIA | rls_no_policies | public._bkp_kit_print_areas_20261206 | RLS ligado sem policies: inacessível via API (só service_role). |
| MÉDIA | rls_no_policies | public._bkp_locked_fields_20261209 | RLS ligado sem policies: inacessível via API (só service_role). |
| MÉDIA | rls_no_policies | public._bkp_material_auto2802_20261206 | RLS ligado sem policies: inacessível via API (só service_role). |
| MÉDIA | rls_no_policies | public._bkp_material_boro_20261206 | RLS ligado sem policies: inacessível via API (só service_role). |
| MÉDIA | rls_no_policies | public._bkp_material_incertos_20261206 | RLS ligado sem policies: inacessível via API (só service_role). |
| MÉDIA | rls_no_policies | public._bkp_products_padronizacao_id_20261209150000 | RLS ligado sem policies: inacessível via API (só service_role). |
| MÉDIA | rls_no_policies | public._bkp_sublimacao_20261206 | RLS ligado sem policies: inacessível via API (só service_role). |
| MÉDIA | rls_no_policies | public.crm_seller_identity_links | RLS ligado sem policies: inacessível via API (só service_role). |
| BAIXA | extension_in_public | pg_repack | Extensão instalada no schema public (recomendado: schema extensions). |
| BAIXA | extension_in_public | pgstattuple | Extensão instalada no schema public (recomendado: schema extensions). |
| BAIXA | fk_without_index | public.kit_component_print_library.kit_component_print_library_tabela_preco_id_fkey | FK sem índice nas colunas ['tabela_preco_id']: joins e DELETE/UPDATE na tabela pai ficam lentos. |
| BAIXA | fk_without_index | public.produtos_categoria_pendencias.produtos_categoria_pendencias_categoria_atual_id_fkey | FK sem índice nas colunas ['categoria_atual_id']: joins e DELETE/UPDATE na tabela pai ficam lentos. |
| BAIXA | fk_without_index | public.produtos_categoria_pendencias.produtos_categoria_pendencias_categoria_sugerida_id_fkey | FK sem índice nas colunas ['categoria_sugerida_id']: joins e DELETE/UPDATE na tabela pai ficam lentos. |
| BAIXA | fk_without_index | public.produtos_padronizacao.produtos_padronizacao_categoria_id_fkey | FK sem índice nas colunas ['categoria_id']: joins e DELETE/UPDATE na tabela pai ficam lentos. |
| BAIXA | fk_without_index | public.produtos_padronizacao.produtos_padronizacao_tecnica_codigo_fkey | FK sem índice nas colunas ['tecnica_codigo']: joins e DELETE/UPDATE na tabela pai ficam lentos. |
| BAIXA | policy_auth_fn_not_wrapped | public.product_publication_holds.product_publication_holds_admin_read | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| INFO | realtime_replica_identity | public.custom_kits | Publicada no Realtime sem REPLICA IDENTITY FULL: eventos de UPDATE/DELETE não trazem `old` completo. |
| INFO | realtime_replica_identity | public.product_views | Publicada no Realtime sem REPLICA IDENTITY FULL: eventos de UPDATE/DELETE não trazem `old` completo. |
| INFO | realtime_replica_identity | public.search_analytics | Publicada no Realtime sem REPLICA IDENTITY FULL: eventos de UPDATE/DELETE não trazem `old` completo. |
| INFO | realtime_replica_identity | public.user_notification_preferences | Publicada no Realtime sem REPLICA IDENTITY FULL: eventos de UPDATE/DELETE não trazem `old` completo. |
| INFO | rpc_anon_executable | public.check_login_rate_limit(_email text, _ip text) | SECURITY DEFINER chamável via RPC por anon (sem login): roda com privilégios do owner. Confirme que é intencional (Supabase dá EXECUTE a anon por padrão; revogue se não for API pública). |
| INFO | rpc_anon_executable | public.fn_product_active_for_rls(p_id uuid) | SECURITY DEFINER chamável via RPC por anon (sem login): roda com privilégios do owner. Confirme que é intencional (Supabase dá EXECUTE a anon por padrão; revogue se não for API pública). |
| INFO | rpc_anon_executable | public.fn_super_filtro(p_search_term text, p_category_slug text, p_category_id uuid, p_brands text[], p_only_in_stock boolean, p_min_price numeric, p_max_price numeric, p_target_audiences text[], p_is_kit boolean, p_is_textil boolean, p_is_thermal boolean, p_has_gift_box boolean, p_material_groups text[], p_technique_groups text[], p_color_groups text[], p_date_slugs text[], p_endomarketing boolean, p_limit integer, p_offset integer, p_sort text) | SECURITY DEFINER chamável via RPC por anon (sem login): roda com privilégios do owner. Confirme que é intencional (Supabase dá EXECUTE a anon por padrão; revogue se não for API pública). |
| INFO | rpc_anon_executable | public.fn_super_filtro_facets(p_search_term text, p_category_slug text, p_category_id uuid, p_brands text[], p_only_in_stock boolean, p_min_price numeric, p_max_price numeric, p_target_audiences text[], p_is_kit boolean, p_is_textil boolean, p_is_thermal boolean, p_has_gift_box boolean, p_material_groups text[], p_technique_groups text[], p_color_groups text[], p_date_slugs text[], p_endomarketing boolean) | SECURITY DEFINER chamável via RPC por anon (sem login): roda com privilégios do owner. Confirme que é intencional (Supabase dá EXECUTE a anon por padrão; revogue se não for API pública). |
| INFO | rpc_anon_executable | public.fn_super_filtro_price_range(p_brands text[], p_category_slug text, p_target_audiences text[], p_is_textil boolean, p_is_thermal boolean, p_only_in_stock boolean) | SECURITY DEFINER chamável via RPC por anon (sem login): roda com privilégios do owner. Confirme que é intencional (Supabase dá EXECUTE a anon por padrão; revogue se não for API pública). |
| INFO | rpc_anon_executable | public.get_catalog_bestseller_page(p_sort text, p_limit integer, p_offset integer) | SECURITY DEFINER chamável via RPC por anon (sem login): roda com privilégios do owner. Confirme que é intencional (Supabase dá EXECUTE a anon por padrão; revogue se não for API pública). |
| INFO | rpc_anon_executable | public.get_sitemap_public(p_limit integer, p_offset integer) | SECURITY DEFINER chamável via RPC por anon (sem login): roda com privilégios do owner. Confirme que é intencional (Supabase dá EXECUTE a anon por padrão; revogue se não for API pública). |
| INFO | rpc_anon_executable | public.request_password_reset(p_email text) | SECURITY DEFINER chamável via RPC por anon (sem login): roda com privilégios do owner. Confirme que é intencional (Supabase dá EXECUTE a anon por padrão; revogue se não for API pública). |
