# Security Allowlists — Documentação Canônica

> **Fonte da verdade** dos allowlists de segurança versionados em `.security/`.
> Este arquivo é referenciado pelo gate `check-allowlist-memory-crosscheck` (CI).
> Toda entrada em allowlist DEVE ter contrapartida documentada aqui — caso contrário, o gate falha.

Última atualização: 2026-12-09

---

## Modelo de acesso

- Plataforma fechada (sem signup público). Todo acesso passa por autenticação Supabase + RBAC via `has_role()` / `is_admin()` / `is_dev()`.
- SECURITY DEFINER em `public` é usado para: (a) helpers RBAC canônicos, (b) agregados públicos anônimos, (c) settings admin com checagem interna, (d) endpoints public_intent via token.
- `anon` NUNCA deve ter EXECUTE em SECURITY DEFINER (gate `secdef-anon`). Exceções documentadas caso a caso.
- Toda função em `public` DEVE declarar `SET search_path = public` (gate `lint-0011`).

## Nunca deve acontecer

- SECURITY DEFINER em `public` executável por `anon` sem justificativa documentada aqui.
- Função em `public` sem `SET search_path` fixo (vetor de search-path injection).
- Nova função RBAC/helper adicionada sem entrada correspondente na allowlist 0029 + rationale aqui.

## Riscos aceitos

### Allowlist 0029 — SECURITY DEFINER exec por signed-in (`authenticated`)

O snapshot live contém funções intencionais e grants preexistentes ainda em
revisão individual. A allowlist é um ratchet: documenta o estado observado e
bloqueia grants novos; ela não transforma automaticamente todo item em risco
aceito. As famílias já classificadas são:

- **RBAC helpers** (`has_role`, `is_admin`, `is_admin_strict`, `is_dev`, `is_manager_or_admin`, `is_supervisor_or_above`, `is_seller_only`, `is_org_member`, `has_org_role`, `get_user_org_ids`, `can_approve_discount`, `can_grant_mcp_full`, `can_manage_connections`, `can_manage_quotes`, `can_view_all_sales`, `can_view_audit_logs`, `can_view_connections`, `can_view_telemetry`, `is_kit_owner`, `is_kit_collaborator`) — padrão canônico Supabase para RLS sem recursão.
- **Quota AI** (`check_ai_quota`) — SELECT FOR UPDATE em `ai_usage_quotas`, precisa de SECURITY DEFINER para evitar race.
- **Painel admin de saúde** (`check_hardening_status`, `check_telemetry_regression`, `get_app_health_summary`, `get_platform_failure_metrics`, `get_auto_test_job_status`, `lookup_request_id`) — leitura agregada com checagem interna de role.
- **Execução e persistência de smoke tests** (`fn_run_and_persist_smoke_tests`) — executa bateria de smoke tests e persiste cada resultado em `smoke_test_runs`; **não é read-only**. SECURITY DEFINER deliberado (PR #1825, 2026-09-03): guard interno com `is_admin_or_above` bloqueia anon e authenticated não-admin; DEFINER necessário porque `fn_run_smoke_tests` não tem EXECUTE para `authenticated`; EXECUTE de anon revogado (20260903092000).
- **Bootstrap de usuário** (`ensure_default_favorite_list`, `log_user_logout`, `restore_seller_cart`) — self-scope via `auth.uid()`.
- **Edição atômica de Magazine** (`magazine_add_items_atomic`, `magazine_remove_items_atomic`, `magazine_reorder_items_atomic`, `magazine_duplicate_atomic`, `magazine_update_metadata_atomic`, `magazine_publish_atomic`) — exigem `auth.uid()`, validam owner/admin internamente, mantêm `search_path` fixo e não concedem `EXECUTE` a `anon`/`PUBLIC`; os fluxos mutáveis usam lock e/ou CAS conforme a operação.
- **Edição Magazine v2** (`magazine_create_v2`, `magazine_update_metadata_v2`, `magazine_add_items_v2`, `magazine_remove_items_v2`, `magazine_reorder_items_v2`, `magazine_update_item_v2`, `magazine_duplicate_v2`, `magazine_publish_v2`, `magazine_unpublish_v2`, `magazine_archive_v2`, `magazine_reactivate_v2`, `magazine_soft_delete_v2`, `magazine_restore_v2`, `magazine_import_local_v2`) — exige `auth.uid()`, owner/admin, estado compatível e CAS monotônico por `edit_version`; criação/importação validam organização, payload e idempotência; `anon`/`PUBLIC` permanecem revogados.
- **Agregados públicos anônimos** (`get_collections_weekly_count`, `get_favorites_weekly_count`, `get_top_collected_products`, `get_top_compared_products`, `get_top_favorited_products`, `get_industry_benchmark_stats`, `get_industry_top_products`, `get_bundle_suggestions`, `get_client_seasonality`, `get_client_top_products`, `get_user_recent_comparisons`) — não expõem PII; agregados apenas.
- **Settings admin** (`get_connection_failure_window_minutes`, `get_connections_auto_test_interval`, `set_connection_failure_window_minutes`, `set_connections_auto_test_interval`) — checam `is_admin()` internamente.
- **Batch admin** (`execute_role_migration_batch`, `repair_ownership_orphans`) — checam `is_admin_strict()` internamente, com auditoria.
  - `admin_execute_role_migration_batch` (2026-11-12, migration `20261112120600`): wrapper SECURITY DEFINER da tela `/admin/seguranca/migracao-papeis`. Guarda `has_role(auth.uid(), 'dev')` + claim JWT `aal=aal2` (espelha `DevRoute` + `mfaAal2`) e repassa para `execute_role_migration_batch`, que continua só `service_role` (hardening SEC P1-2, `20260716000005`/`20260716131209`) e audita em `admin_audit_log` com o `auth.uid()` do chamador. Owner `postgres`; `anon`/`PUBLIC` revogados.
- **Admin de conexões** (`fn_admin_sync_external_connections`) — `public.fn_admin_sync_external_connections()` (2026-11-12, migration `20261112120700`): SECURITY DEFINER com `search_path=pg_catalog, pg_temp`; o corpo exige `is_dev(auth.uid())` ou `has_role(auth.uid(),'admin')` (a tela fica em `DevRoute`) e levanta 42501 para os demais. Único caminho do sync manual em `/admin/conexoes`; `sync_external_connections_from_credentials` segue só `service_role`.
- **Consumo de IA** (`fn_insights_cache_count`) — `public.fn_insights_cache_count(p_function_name text, p_since timestamp with time zone)` (2026-11-12, migration `20261112120400`): contagem agregada de `dashboard_insights_cache` para `/admin/consumo-ia`; levanta 42501 sem `can_view_telemetry()`; devolve só bigint. `anon`/`PUBLIC` revogados.
- **Fila de otimização** (`enqueue_optimization`, `claim_next_optimization`, `complete_optimization`) — 2026-11-12, migration `20261112120500`: SECURITY DEFINER; o corpo exige `is_dev(auth.uid())` e levanta 42501 para os demais (UI dev `/admin/telemetria`). `reset_optimization_queue` segue SECURITY INVOKER + RLS.
- **Smoke tests admin** (`fn_admin_smoke_tests_dashboard`, `fn_admin_run_smoke_tests`) — 2026-11-12, migration `20261112120100`: SECURITY DEFINER; exigem `is_admin_or_above(auth.uid())`; as views e `fn_run_and_persist_smoke_tests` seguem sem EXECUTE/SELECT para `authenticated`.
- **Saúde medallion** (`fn_dev_medallion_health`) — 2026-11-12, migration `20261112120300`: SECURITY DEFINER de leitura; exige `is_dev(auth.uid())`.
- **Confiabilidade de fornecedores** (`fn_get_supplier_reliability`) — 2026-11-12, migration `20261112120000`: SECURITY DEFINER sobre `mv_supplier_reliability` (fora da API); filtra por `is_supervisor_or_above(auth.uid())`, demais papéis recebem vazio.
- **Reset de senha** (`request_password_reset`) — 2026-11-12, migration `20261112120900`: também na allowlist `secdef-anon` (ver abaixo); só grava pedido pendente, com rate limit por IP/e-mail.
- **Telemetria/logs self** (`log_rls_denial`, `record_dev_route_telemetry`) — insert em tabelas de log com self-scope.
- **Rerank de busca** (`search_records_rerank`) — read-only.
- **`zapp_catalog_stats`** — EXECUTE concedido a `authenticated` sem necessidade (achado E07, migration de correção `20260915113458` nunca aplicada — divergência ledger/schema documentada em E12/`docs/db/POLITICA_DDL.md`). REVOKE preparado no Pacote de Aprovação #1 (`docs/PACOTE_APROVACAO_1_2026-09-16.md`), aguardando aprovação do PO — não é risco aceito permanente, é remediação pendente.

### Allowlist 0011 — Funções sem `SET search_path`

Snapshot atual: **9 entradas** (extensões PostgreSQL pgstattuple/pg_relpages — não são código de usuário; instaladas pelo Supabase como extensões do sistema). Qualquer nova função em `public` sem `SET search_path` faz o gate falhar. Adicionar aqui APENAS em casos legítimos (ex: função disparada por trigger que precisa herdar search_path do chamador) com `reason` explícito.

Entradas documentadas (E099 — 2026-10-21):

- `pg_relpages` — extensão do sistema (pgstattuple/pg_relpages); não é código de usuário e não pode receber `SET search_path` sem recompilar a extensão.
- `pgstatginindex` — extensão do sistema (pgstattuple); não é código de usuário.
- `pgstathashindex` — extensão do sistema (pgstattuple); não é código de usuário.
- `pgstatindex` — extensão do sistema (pgstattuple); não é código de usuário.
- `pgstattuple` — extensão do sistema (pgstattuple); não é código de usuário.
- `pgstattuple_approx` — extensão do sistema (pgstattuple); não é código de usuário.

### Allowlist secdef-anon — SECURITY DEFINER exec por `anon`

Snapshot canônico reconciliado em 2026-09-09: **11 entradas** (+1 em 2026-11-12: `request_password_reset`, migration `20261112120900`); hoje são **17 entradas** em `.security/secdef-anon-allowlist.json` (contado em 2027-01-03), todas listadas literalmente
Snapshot canônico reconciliado em 2026-09-09: **11 entradas** (+1 em 2026-11-12: `request_password_reset`, migration `20261112120900`); hoje são **17 entradas** em `.security/secdef-anon-allowlist.json` (contado em 2026-12-25), todas listadas literalmente
abaixo com o motivo de exposição. O conjunto cobre pré-autenticação, catálogo
público e respostas por token opaco; qualquer assinatura fora dessas 17 reprova o gate.

Adicionar entrada aqui exige justificativa forte (endpoint público via token com escopo mínimo) e documentação neste arquivo antes do merge.

## Snapshot literal reconciliado em 2026-08-29

As assinaturas abaixo são geradas a partir das allowlists versionadas e existem
aqui para revisão humana e para o cross-check automatizado. Alterar a allowlist
exige atualizar este inventário no mesmo PR.

### Allowlist 0029 — snapshot literal do `pg_catalog`

- `public.can_access_quote(_quote_id uuid)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.check_hardening_status()` — Painel admin (leitura de hardening)
- `public.check_login_rate_limit(_email text, _ip text)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.confirm_notifications_dispatched(p_ids uuid[])` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_anon_catalog_grant_audit_run()` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_approve_product_deactivation(p_request_id uuid, p_notes text)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_batch_update_cart_item_sort_order(p_updates jsonb)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_check_login_allowed(p_email text, p_ip_address text, p_city text, p_user_agent text)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_get_all_leaf_categories()` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_get_color_swatches_batch(p_product_ids uuid[])` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_get_conversion_funnel(p_user_id uuid, p_days integer)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_get_customization_price(p_area_id uuid, p_quantidade integer, p_num_cores integer, p_largura_cm numeric, p_altura_cm numeric, p_num_pontos integer)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_get_discontinued_products(p_supplier_code text, p_search text, p_status text, p_limit integer, p_offset integer)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_get_discontinued_stats()` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_get_low_stock_alerts(p_limit integer, p_since date)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_get_navigation_patterns(p_user_id uuid, p_days integer)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_get_novelty_alerts(p_limit integer, p_since date)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_get_product_ai_context(p_product_id uuid)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_get_product_customization_options(p_product_id uuid)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_get_product_intelligence_all()` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_get_recent_restocks(p_limit integer, p_since date)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_get_replenishment_stats()` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_get_reposicao_listing(p_supplier_id uuid, p_category_id uuid, p_sort_by text, p_limit integer, p_offset integer, p_days integer)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_get_reposicao_metrics()` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_get_reposicao_variants_summary(p_product_ids uuid[])` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_get_repressed_demand(p_user_id uuid, p_days integer, p_limit integer)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_get_rupture_alerts()` — SB-0003 (2026-11-12, migration 20261112011000): expõe mv_stock_rupture_alert só para supervisor+ via is_supervisor_or_above(auth.uid()) no WHERE; SECURITY DEFINER necessário porque o REVOKE de 20261013171045 retirou SELECT direto da view; search_path fixo; EXECUTE revogado de PUBLIC e anon, concedido só a authenticated.
- `public.fn_get_stock_notification_counts(p_since date)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_get_stockout_alerts(p_limit integer, p_since date)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_global_search(p_term text, p_limit integer, p_types text[])` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_list_deactivation_requests(p_status text, p_limit integer)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_log_search_analytics(p_search_term text, p_results_count integer, p_search_context text, p_debounce_seconds integer)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_notify_user(_target_user_id uuid, _title text, _message text, _type text, _category text, _action_url text, _metadata jsonb)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_product_active_for_rls(p_id uuid)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_products_quality_dashboard()` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_qa_check_image_coverage()` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_qa_scan_imageless_products()` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_reject_product_deactivation(p_request_id uuid, p_rejection_reason text)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_request_product_deactivation(p_product_id uuid, p_reason text, p_reason_code text, p_notes text)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_rpc_exists(_fname text)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_run_and_persist_smoke_tests()` — SECURITY DEFINER deliberado (2026-09-03, PR #1825): wrapper de smoke tests com guard interno de autorização (role do JWT + is_admin_or_above com coalesce; bloqueia anon e authenticated não-admin — validado em produção, not authorized). DEFINER é necessário porque a inner fn_run_smoke_tests não tem EXECUTE para authenticated; sem ele, admin passava no guard e quebrava na chamada interna. EXECUTE de anon revogado (20260903092000).
- `public.fn_rupture_by_level(p_nivel text, p_limit integer, p_offset integer, p_preferred boolean)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_rupture_quick_stats()` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_super_filtro_facets(p_search_term text, p_category_slug text, p_category_id uuid, p_brands text[], p_only_in_stock boolean, p_min_price numeric, p_max_price numeric, p_target_audiences text[], p_is_kit boolean, p_is_textil boolean, p_is_thermal boolean, p_has_gift_box boolean, p_material_groups text[], p_technique_groups text[], p_color_groups text[], p_date_slugs text[], p_endomarketing boolean)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_super_filtro_opcoes()` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_super_filtro_price_range(p_brands text[], p_category_slug text, p_target_audiences text[], p_is_textil boolean, p_is_thermal boolean, p_only_in_stock boolean)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_super_filtro_product_ids(_datas text[], _tags text[], _ramos text[], _segmentos text[], _publico text[], _endomarketing text[])` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_super_filtro(p_search_term text, p_category_slug text, p_category_id uuid, p_brands text[], p_only_in_stock boolean, p_min_price numeric, p_max_price numeric, p_target_audiences text[], p_is_kit boolean, p_is_textil boolean, p_is_thermal boolean, p_has_gift_box boolean, p_material_groups text[], p_technique_groups text[], p_color_groups text[], p_date_slugs text[], p_endomarketing boolean, p_limit integer, p_offset integer, p_sort text)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.fn_verify_anon_catalog_grants()` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.get_catalog_bestseller_page(p_sort text, p_limit integer, p_offset integer)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.get_collections_weekly_count(_weeks integer)` — Agregado público (contagem semanal)
- `public.get_favorite_list_counts(_user_id uuid)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.get_inventory_health()` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.get_profile_and_roles(_user_id uuid)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.get_promo_sales_90d_by_product()` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.get_promo_sales_ranking()` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.get_sitemap_public(p_limit integer, p_offset integer)` — Endpoint SEO público read-only confirmado no canônico em 2026-09-09: retorna somente revistas publicadas, não apagadas e com token público; projeção fixa, paginação limitada e `search_path` fixo.
- `public.get_supplier_reliability_history(_supplier_id uuid, _limit integer)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.get_top_collected_products(_days integer, _limit integer)` — Ranking público
- `public.is_admin_or_above(_user_id uuid)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.is_coord_or_above(_user_id uuid)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.is_dnd_active(p_user_id uuid)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.is_org_member(_user_id uuid, _org_id uuid)` — RBAC helper (organizações)
- `public.is_org_owner_or_admin(org_id uuid)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.magazine_add_items_atomic(p_magazine_id uuid, p_expected_updated_at timestamp with time zone, p_items jsonb)` — RPC transacional de Magazine confirmada no canônico em 2026-09-09: exige ator autenticado, owner/admin, revista em rascunho, lock, CAS e payload válido; `anon`/`PUBLIC` revogados.
- `public.magazine_add_items_v2(p_magazine_id uuid, p_expected_edit_version bigint, p_items jsonb)` — RPC v2 confirmada no canônico em 2026-09-09: exige ator autenticado, owner/admin, rascunho, lock, CAS monotônico e itens válidos/deduplicados; `anon`/`PUBLIC` revogados.
- `public.magazine_archive_v2(p_magazine_id uuid, p_expected_edit_version bigint)` — RPC v2 confirmada no canônico em 2026-09-09: exige ator autenticado, owner/admin, lock, CAS e transição de estado válida; `anon`/`PUBLIC` revogados.
- `public.magazine_create_v2(p_organization_id uuid, p_title text, p_template_id text)` — RPC v2 confirmada no canônico em 2026-09-09: exige ator autenticado, valida organização e cria rascunho pertencente ao ator; `anon`/`PUBLIC` revogados.
- `public.magazine_duplicate_atomic(p_source_magazine_id uuid, p_title text)` — RPC transacional de Magazine confirmada no canônico em 2026-09-09: exige ator autenticado e owner/admin; a cópia pertence ao ator, nasce como rascunho e remapeia referências internas; `anon`/`PUBLIC` revogados.
- `public.magazine_duplicate_v2(p_source_magazine_id uuid, p_expected_edit_version bigint, p_idempotency_key text, p_title text)` — RPC v2 confirmada no canônico em 2026-09-09: exige ator autenticado, owner/admin, CAS e idempotência vinculada a ator/payload; a cópia nasce como rascunho; `anon`/`PUBLIC` revogados.
- `public.magazine_import_local_v2(p_idempotency_key text, p_payload jsonb)` — Importação v2 confirmada no canônico em 2026-09-09: exige ator autenticado, valida limites/payload e garante idempotência por ator; `anon`/`PUBLIC` revogados.
- `public.magazine_publish_atomic(p_magazine_id uuid)` — RPC transacional de Magazine confirmada no canônico em 2026-09-09: exige ator autenticado e owner/admin, usa lock e valida conteúdo e token público na mesma transação; `anon`/`PUBLIC` revogados.
- `public.magazine_publish_v2(p_magazine_id uuid, p_expected_edit_version bigint)` — RPC v2 confirmada no canônico em 2026-09-09: exige ator autenticado, owner/admin, lock, CAS e validação atômica de conteúdo/páginas; `anon`/`PUBLIC` revogados.
- `public.magazine_reactivate_v2(p_magazine_id uuid, p_expected_edit_version bigint)` — RPC v2 confirmada no canônico em 2026-09-09: reativa somente estado permitido para rascunho, sob autorização, lock e CAS; `anon`/`PUBLIC` revogados.
- `public.magazine_remove_items_atomic(p_magazine_id uuid, p_expected_updated_at timestamp with time zone, p_item_ids uuid[])` — RPC transacional de Magazine confirmada no canônico em 2026-09-09: exige ator autenticado, owner/admin, rascunho, lock, CAS e escopo integral por revista; `anon`/`PUBLIC` revogados.
- `public.magazine_remove_items_v2(p_magazine_id uuid, p_expected_edit_version bigint, p_item_ids uuid[])` — RPC v2 confirmada no canônico em 2026-09-09: exige ator autenticado, owner/admin, rascunho, lock e CAS; restringe a remoção à revista; `anon`/`PUBLIC` revogados.
- `public.magazine_reorder_items_atomic(p_magazine_id uuid, p_expected_updated_at timestamp with time zone, p_ordered_item_ids uuid[])` — RPC transacional de Magazine confirmada no canônico em 2026-09-09: exige ator autenticado, owner/admin, rascunho, lock, CAS e permutação completa sem duplicatas; `anon`/`PUBLIC` revogados.
- `public.magazine_reorder_items_v2(p_magazine_id uuid, p_expected_edit_version bigint, p_ordered_item_ids uuid[])` — RPC v2 confirmada no canônico em 2026-09-09: exige ator autenticado, owner/admin, rascunho, lock e CAS; valida permutação completa sem IDs externos/duplicados; `anon`/`PUBLIC` revogados.
- `public.magazine_restore_v2(p_magazine_id uuid, p_expected_edit_version bigint)` — RPC v2 confirmada no canônico em 2026-09-09: restaura exclusão lógica para rascunho sob autorização, lock e CAS; `anon`/`PUBLIC` revogados.
- `public.magazine_soft_delete_v2(p_magazine_id uuid, p_expected_edit_version bigint)` — RPC v2 confirmada no canônico em 2026-09-09: realiza exclusão lógica, sem apagar dados, sob autorização, lock e CAS; `anon`/`PUBLIC` revogados.
- `public.magazine_unpublish_v2(p_magazine_id uuid, p_expected_edit_version bigint)` — RPC v2 confirmada no canônico em 2026-09-09: retira publicação atomicamente sob autorização, lock e CAS; `anon`/`PUBLIC` revogados.
- `public.magazine_update_item_v2(p_magazine_id uuid, p_expected_edit_version bigint, p_item_id uuid, p_patch jsonb)` — RPC v2 confirmada no canônico em 2026-09-09: exige ator autenticado, owner/admin, rascunho, lock, CAS, patch allowlisted e item da revista; `anon`/`PUBLIC` revogados.
- `public.magazine_update_metadata_atomic(p_magazine_id uuid, p_expected_updated_at timestamp with time zone, p_patch jsonb)` — RPC transacional de Magazine confirmada no canônico em 2026-09-09: exige ator autenticado, owner/admin, rascunho, lock, CAS e patch allowlisted/null-safe; `anon`/`PUBLIC` revogados.
- `public.magazine_update_metadata_v2(p_magazine_id uuid, p_expected_edit_version bigint, p_patch jsonb)` — RPC v2 confirmada no canônico em 2026-09-09: exige ator autenticado, owner/admin, rascunho, lock, CAS e patch allowlisted/null-safe; `anon`/`PUBLIC` revogados.
- `public.mcp_kv_get(p_secret text, p_key text)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.org_has_any_members(_org_id uuid)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.registrar_entrada_estoque(p_variant_sku character varying, p_quantity integer, p_unit_cost numeric, p_supplier_name character varying, p_document_number character varying, p_notes text, p_user_id uuid)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.registrar_saida_estoque(p_variant_sku character varying, p_quantity integer, p_movement_type character varying, p_document_number character varying, p_notes text, p_user_id uuid, p_allow_negative boolean)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.request_discount_approval_transactional(_quote_id uuid, _seller_notes text)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.respond_discount_approval_transactional(_request_id uuid, _approved boolean, _admin_notes text)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.restore_collection_item_from_trash(_item_id uuid)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.restore_seller_cart(_snapshot jsonb)` — Restauração do próprio carrinho (auth.uid())
- `public.user_is_org_member(org_id uuid)` — Baseline canônica 2026-08-29: grant EXECUTE preexistente confirmado via pg_catalog; requer revisão funcional individual e novos grants continuam bloqueados.
- `public.consume_step_up_token(_token text, _expected_action step_up_action, _expected_target text)` — 2026-12-09 (migration 20261209000001): step-up SECURITY DEFINER; auth.uid() obrigatório, re-checa is_dev e só consome token do próprio usuário.
- `public.request_step_up_challenge(_action step_up_action, _target_ref text, _ip inet, _user_agent text)` — 2026-12-09 (migration 20261209000001): step-up SECURITY DEFINER; exige sessão e papel dev, rate limit 5/h, desafio sempre do próprio auth.uid().
- `public.revoke_user_step_up(_user_id uuid)` — 2026-12-09 (migration 20261209000001): step-up SECURITY DEFINER; guarda is_supervisor_or_above(auth.uid()) no início.
- `public.step_up_token_revoke(_token_id uuid)` — 2026-12-09 (migration 20261209000001): step-up SECURITY DEFINER; só revoga token com user_id=auth.uid().
- `public.verify_step_up_otp(_challenge_id uuid, _otp text)` — 2026-12-09 (migration 20261209000001): step-up SECURITY DEFINER; desafio filtrado por auth.uid(), exige senha verificada e OTP em hash.
- `public.admin_active_sessions()` — E099 (2026-10-21): função admin para listar sessões ativas; SECURITY DEFINER para acesso a dados de autenticação via service_role; restrita a perfis admin por verificação interna.
- `public.admin_revoke_user_sessions(_user_id uuid)` — E099 (2026-10-21): função admin para revogar sessões de usuário; SECURITY DEFINER para manipular auth.sessions via service_role; parâmetro uuid previne injection; restrita a admins.
- `public.fn_backfill_queue_reap_stuck(p_stuck_minutes integer, p_max_attempts integer)` — E099 (2026-10-21): rotina de manutenção de fila (cron); SECURITY DEFINER para atualizar backfill_queue independente de RLS. GAP PENDENTE: qualquer `authenticated` pode chamar com parâmetros agressivos; migration de REVOKE pending (REGRA E056).
- `public.fn_detect_recurring_errors_last_hour(_min_occurrences integer)` — E099 (2026-10-21): monitoramento de erros recorrentes; SECURITY DEFINER para leitura de logs de sistema sem RLS. GAP PENDENTE: retorna telemetria cross-user a qualquer `authenticated` via grant PUBLIC; migration de REVOKE pending (REGRA E056).
- `public.log_access_denied(_blocked_path text, _required_role text, _user_role text, _reason text)` — E099 (2026-10-21): logger de acesso negado; SECURITY DEFINER para gravar em tabela de auditoria sem RLS do chamador.
- `public.record_dev_route_telemetry(_event_type text, _blocked_path text, _user_role text, _duration_ms integer)` — E099 (2026-10-21): telemetria de rota de desenvolvimento; SECURITY DEFINER para gravar métricas sem RLS; chamado por middleware, não por usuário final direto.
- `public.cleanup_expired_auth_sessions()` — E056 (2026-10-30): rotina de manutenção (cron) — SECURITY DEFINER necessário para deletar sessões expiradas em auth.sessions sem RLS; executado por cron/service_role sem parâmetros do chamador; sem exposição de PII a `authenticated`.
- `public.perf002_drop_unused_snapshot_indexes()` — E056 (2026-10-30): rotina de manutenção de performance (série perf) — SECURITY DEFINER necessário para dropar índices em tabelas de snapshot sem RLS; executado por cron/service_role, sem parâmetros do chamador.
- `public.fn_admin_ai_quota_summary(_search text, _limit integer)` — E099 (2026-11-29): RPC analitica/admin; SECURITY DEFINER necessario para ler as views de analytics sem conceder SELECT direto a authenticated.
- `public.fn_admin_anon_access_audit()` — E099 (2026-11-29): RPC analitica/admin; SECURITY DEFINER necessario para ler as views de analytics sem conceder SELECT direto a authenticated.
- `public.fn_admin_classification_apply(_dry_run boolean, _min_matches integer)` — E099 (2026-11-29): RPC analitica/admin; SECURITY DEFINER necessario para ler as views de analytics sem conceder SELECT direto a authenticated.
- `public.fn_admin_classification_suggestions(_search text, _somente_gaps boolean, _min_matches integer, _limit integer)` — E099 (2026-11-29): RPC analitica/admin; SECURITY DEFINER necessario para ler as views de analytics sem conceder SELECT direto a authenticated.
- `public.fn_admin_classification_summary()` — E099 (2026-11-29): RPC analitica/admin; SECURITY DEFINER necessario para ler as views de analytics sem conceder SELECT direto a authenticated.
- `public.fn_admin_link_crm_seller(_crm_seller_id bigint, _auth_user_id uuid, _email text)` — E099 (2026-11-29): RPC analitica/admin; SECURITY DEFINER necessario para ler as views de analytics sem conceder SELECT direto a authenticated.
- `public.fn_admin_list_crm_seller_links(_search text, _limit integer)` — E099 (2026-11-29): RPC analitica/admin; SECURITY DEFINER necessario para ler as views de analytics sem conceder SELECT direto a authenticated.
- `public.fn_admin_unlink_crm_seller(_auth_user_id uuid)` — E099 (2026-11-29): RPC analitica/admin; SECURITY DEFINER necessario para ler as views de analytics sem conceder SELECT direto a authenticated.
- `public.fn_dev_ops_infra_telemetry(_days integer, _top integer)` — E099 (2026-11-29): telemetria de infraestrutura para Dev Ops; SECURITY DEFINER para agregar logs/metricas sem SELECT direto.
- `public.fn_ema_coverage_stats()` — E099 (2026-11-29): RPC analitica/admin; SECURITY DEFINER necessario para ler as views de analytics sem conceder SELECT direto a authenticated.
- `public.fn_ema_kpi_by_level(p_preferred_only boolean)` — E099 (2026-11-29): RPC analitica/admin; SECURITY DEFINER necessario para ler as views de analytics sem conceder SELECT direto a authenticated.
- `public.fn_kit_quote_assert_server_price(_quote jsonb, _items jsonb)` — E099 (2026-11-29): valida no servidor o preco de cotacao de kit montado pelo cliente; SECURITY DEFINER para ler public.products (preço já público).
- `public.fn_products_by_technique(p_tecnicas text[])` — 2026-12-09 (gate 0029 vermelho na main): RPC de vitrine usada pelo filtro por tecnica (FilterPanel/useProductsByTechnique) para devolver os produtos ativos de uma lista de tecnicas em uma consulta.
- `public.fn_quote_assert_server_price(_items jsonb)` — E099/P0 #61 (2026-12-02): valida no servidor o unit_price dos itens de orcamento normal (nao-kit) contra products.sale_price.
- `public.fn_quote_assert_personalization_price(_items jsonb)` — 2026-12-09 (gate 0029 vermelho na main): valida no servidor o preco de personalizacao dos itens de orcamento contra spot_precos_gravacao/catalogo antes de gravar, espelhando fn_quote_assert_server_price.
- `public.fn_revoke_sessions_on_deactivate(_user_id uuid)` — P1 (2026-12-02): encerra as sessões de um usuário JÁ desativado no fluxo de desativação.
- `public.fn_ruptura_forecast_7_15_30()` — E099 (2026-11-29): RPC analitica/admin; SECURITY DEFINER necessario para ler as views de analytics sem conceder SELECT direto a authenticated.
- `public.fn_supplier_risk_breakdown(p_preferred_only boolean)` — E099 (2026-11-29): RPC analitica/admin; SECURITY DEFINER necessario para ler as views de analytics sem conceder SELECT direto a authenticated.
- `public.fn_variant_sparkline(p_variant_id uuid, p_days integer)` — E099 (2026-11-29): RPC analitica/admin; SECURITY DEFINER necessario para ler as views de analytics sem conceder SELECT direto a authenticated.
- `public.fn_variant_stock_freshness(p_variant_ids uuid[])` — 2026-12-05: SECURITY DEFINER necessaria para o badge de frescor de estoque (P0 #44) ler o bronze de fornecedor (supplier_products_raw) e o catalogo de variantes numa unica ida ao banco, sem expor linhas brutas ao cliente.
- `public.fn_whatif_scenario(p_delta_units_per_sku numeric, p_nivel_filter text, p_supplier_id uuid)` — E099 (2026-11-29): RPC analitica/admin; SECURITY DEFINER necessario para ler as views de analytics sem conceder SELECT direto a authenticated.

### Allowlist 0029 — entradas acrescentadas entre 2026-12-09 e 2026-12-10

Funções que outras sessões registraram em `.security/lint-0029-allowlist.json` sem
trazer o rationale para cá, deixando o gate `check:allowlist-memory-crosscheck`
vermelho. A razão abaixo é a registrada na própria allowlist, transcrita sem
alteração — nenhuma entrada nova foi criada aqui.

- `public.admin_health_check_gravacao()` — 2026-12-09: wrapper admin de fn_health_check_gravacao (que só tem EXECUTE para service_role); SECURITY DEFINER necessario para a original executar como dono. Guarda interna is_admin_or_above(auth.uid()) com RAISE 42501 e search_path fixo; EXECUTE revogado de PUBLIC e anon. Migration 20261209100000.
- `public.fn_admin_discover_packagings(p_min_fit_rating text, p_config_type text, p_only_missing boolean)` — 2026-12-09: wrapper admin da tela /admin/embalagens/ferramentas. SECURITY DEFINER necessaria porque product_packaging_compatibility so tem policy de SELECT e a funcao original (fn_auto_discover_all_compatible_packagings) e INVOKER: sem isso nem admin consegue gravar. Guarda is_admin_or_above(auth.uid()) dentro da funcao (42501 sem sessao ou sem papel), parametros validados (22023); owner postgres; EXECUTE so authenticated e service_role (revogado de PUBLIC/anon). Migration 20261209163000.
- `public.fn_admin_list_publication_holds(p_only_open boolean, p_limit integer)` — 2026-12-10 (migration 20261209070000): portão de publicação de produto novo — lista para o admin os produtos que ainda faltam imagem ou preço. SECURITY DEFINER com guarda is_admin_or_above e devolve só agregado (sem dado de cliente); search_path fixo (public, pg_temp); EXECUTE revogado de PUBLIC/anon, liberado a authenticated/service_role.
- `public.fn_admin_reapply_product_tags(p_limit integer, p_after_id uuid, p_only_empty boolean)` — 2026-12-09: tela /admin/tags-automaticas (botao Reaplicar tags): SECURITY DEFINER necessario porque fn_backfill_all_product_tags e fn_tag_product_complete sao exclusivas de service_role e gravam em product_tags sem policy de escrita para o front. Guarda interna is_admin_or_above(auth.uid()) com RAISE 42501, search_path fixo com pg_temp, lote limitado a 1000; so adiciona tags (ON CONFLICT DO NOTHING). EXECUTE revogado de PUBLIC e anon. Migration 20261209040001.
- `public.fn_admin_spot_customization_status()` — 2026-12-09: SECURITY DEFINER necessaria porque webhook_outbox e supplier_customization_raw nao tem SELECT/GRANT para authenticated; guarda is_admin_or_above(auth.uid()) DENTRO da funcao (RAISE 42501 sem admin), devolve so agregados/itens sem payload; EXECUTE revogado de PUBLIC/anon e concedido so a authenticated. Migration 20261209111500.
- `public.fn_admin_spot_removed_list(p_limit integer)` — Lista das variantes SPOT marcadas como removidas para /admin/descontinuados — 20261209060001: SECURITY DEFINER de leitura; exige is_admin_or_above(auth.uid()) e levanta 42501 para os demais; search_path fixo; EXECUTE revogado de PUBLIC e anon.
- `public.fn_admin_spot_removed_revert(p_source_ids uuid[])` — Reversão manual de variantes SPOT marcadas como removidas — 20261209060001: SECURITY DEFINER; exige is_admin_or_above(auth.uid()) e levanta 42501 para os demais; só altera linhas do fornecedor SPOT/Stricker hoje removidas; grava trilha em product_sync_logs; search_path fixo; EXECUTE revogado de PUBLIC e anon.
- `public.fn_admin_spot_removed_sweep(p_dry_run boolean, p_window_hours integer)` — Varredura de variantes SPOT removidas da API (tela /admin/descontinuados) — 20261209060001: SECURITY DEFINER; exige is_admin_or_above(auth.uid()) e levanta 42501 para os demais; delega a fn_mark_removed_from_spot (invoker, só service_role) que aborta com lista vazia ou cobertura < 80%; search_path fixo; EXECUTE revogado de PUBLIC e anon.
- `public.fn_admin_webhook_outbox_overview(_status text, _limit integer)` — 2026-12-09: SECURITY DEFINER necessaria porque webhook_outbox e supplier_customization_raw nao tem SELECT/GRANT para authenticated; guarda is_admin_or_above(auth.uid()) DENTRO da funcao (RAISE 42501 sem admin), devolve so agregados/itens sem payload; EXECUTE revogado de PUBLIC/anon e concedido so a authenticated. Migration 20261209111500.
- `public.fn_admin_webhook_outbox_requeue(_id uuid)` — 2026-12-09: SECURITY DEFINER necessaria porque webhook_outbox e supplier_customization_raw nao tem SELECT/GRANT para authenticated; guarda is_admin_or_above(auth.uid()) DENTRO da funcao (RAISE 42501 sem admin), devolve so agregados/itens sem payload; EXECUTE revogado de PUBLIC/anon e concedido so a authenticated. Migration 20261209111500.
- `public.fn_apply_kit_print_library(p_kit_component_id uuid)` — 2026-12-10 (migration 20261206185000): aplica a biblioteca de gravação de kit na peça — liga/desliga techniques de category_print_areas e category_area_techniques do próprio kit. SECURITY DEFINER necessário para escrever nas tabelas de técnica que o cliente só lê; search_path fixo (public, pg_temp); EXECUTE revogado de PUBLIC/anon.
- `public.fn_archive_deleted_product_row()` — 2026-12-10 (migration 20261209120000): gatilho AFTER DELETE por linha que copia o produto apagado para product_archive. RETURNS trigger, portanto não é chamável diretamente pelo PostgREST; search_path fixo (public, pg_temp); EXECUTE revogado de PUBLIC.
- `public.fn_bulk_request_deactivation(p_product_ids uuid[], p_reason text, p_reason_code text, p_notes text)` — 2026-12-09: pedido de desativação em massa da tela /admin/descontinuados. SECURITY DEFINER para ler products e gravar product_deactivation_requests em nome do solicitante; guarda dentro da função: exige auth.uid() e public.is_admin_or_above (mesmo papel de fn_approve_product_deactivation), teto de 500 ids, motivo obrigatório. Só cria pedido PENDENTE: nada é desativado sem aprovação humana. EXECUTE restrito a authenticated e service_role (revogado de PUBLIC/anon). Migration 20261209140001.
- `public.fn_category_print_template_category(p_category_id uuid)` — 2026-12-09 (migration 20261205190000, #4469): SECURITY DEFINER necessária porque é chamada por fn_apply_print_profiles (também DEFINER) e só lê categories, category_print_areas e category_area_techniques (SELECT já liberado a authenticated pelas policies cpa_select_auth/cat_select_auth); devolve apenas o id da categoria com modelo de gravação ativo (sobe até 10 níveis, sem dado sensível, sem escrita); search_path fixo (public, pg_temp); EXECUTE revogado de PUBLIC/anon.
- `public.fn_category_template_for_product(p_product_id uuid, p_model_category uuid)` — 2026-12-10 (migration 20261206233000): resolve o modelo de gravação da categoria para um produto (tabela de preço + locais) — LANGUAGE sql STABLE, apenas leitura. SECURITY DEFINER necessário porque é chamada por fn_apply_print_profiles (também DEFINER); search_path fixo (public, pg_temp); EXECUTE revogado de PUBLIC/anon.
- `public.fn_definir_categoria_produto(p_product_id uuid, p_category_id uuid)` — 2026-12-10 (migration 20261208220000): define a categoria de um produto a partir da tela de cadastro, com guarda de permissão interna. SECURITY DEFINER necessário porque a escrita passa por products/categories com policies restritas; search_path fixo (public, pg_temp); EXECUTE revogado de PUBLIC e liberado só a authenticated.
- `public.fn_dev_index_usage_report(_top integer, _only_review boolean)` — 20261209210001: relatório de uso de índices para /admin/infra-ops; SECURITY DEFINER só para encapsular fn_index_usage_report (leitura de catálogo estatístico). Guarda interna is_dev(auth.uid()) com 42501, search_path fixo; EXECUTE revogado de PUBLIC e anon. Somente leitura, nada é apagado.
- `public.fn_dev_ingestion_health()` — 20261209210001: saúde da esteira de ingestão para /admin/infra-ops; SECURITY DEFINER porque fn_ingestion_health segue só service_role (lê ingestion_run_log sem grant a authenticated). Guarda interna is_dev(auth.uid()) com 42501, search_path fixo; EXECUTE revogado de PUBLIC e anon. Somente leitura.
- `public.fn_dev_ops_connection_health(_minutes integer)` — 20261209050001: uso de conexões do banco (db_connection_snapshots) para /admin/infra-ops; SECURITY DEFINER de leitura com guarda interna is_dev(auth.uid()) e 42501 para os demais, search_path fixo; EXECUTE revogado de PUBLIC e anon.
- `public.fn_dev_supplier_pipeline_health()` — 20261209050002: saúde da raspagem XBZ/Só Marcas para /system/status; SECURITY DEFINER é necessário porque fn_site_pipeline_health e fn_sm_pipeline_health (esta lê vault.decrypted_secrets) são service_role-only; guarda interna is_dev(auth.uid()) com 42501 para os demais, search_path fixo; só devolve presença de segredo, nunca o valor; EXECUTE revogado de PUBLIC e anon.
- `public.fn_dev_pipeline_health_history(p_limit integer)` — Histórico do health check do pipeline (UI dev em /admin/status) — 20261209060000: SECURITY DEFINER de leitura; exige is_dev(auth.uid()) e levanta 42501 para os demais; search_path fixo; EXECUTE revogado de PUBLIC e anon; pipeline_health_log segue service_role-only.
- `public.fn_dev_pipeline_known_issues(p_status text)` — Bugs conhecidos do pipeline (UI dev em /admin/status) — 20261209060000: SECURITY DEFINER de leitura; exige is_dev(auth.uid()) e levanta 42501 para os demais; search_path fixo; EXECUTE revogado de PUBLIC e anon; pipeline_known_issues segue deny-all para authenticated.
- `public.fn_image_pipeline_freshness(p_days integer)` — 2026-12-10 (migration 20261209100000): devolve frescor do pipeline de imagens (última imagem nova, pendências, quarentena) para o watchdog/cron. SECURITY DEFINER para ler product_images e a fila sem depender de RLS de cliente; só agregado; search_path fixo (public, pg_temp); EXECUTE revogado de PUBLIC/anon.
- `public.fn_kit_component_library_techniques(p_kit_component_id uuid)` — 2026-12-10 (migration 20261206185000): lê as técnicas de gravação da biblioteca de uma peça de kit — LANGUAGE sql STABLE, apenas leitura de tabela_preco_gravacao_oficial e category_area_techniques; search_path fixo (public, pg_temp); EXECUTE revogado de PUBLIC/anon.
- `public.fn_product_body_material(p_product_id uuid)` — 2026-12-10 (migration 20261206233000): resolve o material do corpo do produto (type_slug/group_slug) — LANGUAGE sql STABLE, apenas leitura de products/materials; search_path fixo (public, pg_temp); EXECUTE revogado de PUBLIC/anon.
- `public.fn_product_print_attributes_sync(p_product_id uuid)` — 2026-12-10 (migration 20261206233500): sincroniza os atributos de gravação do produto (reaplica técnicas e marcas) e é chamada pelo gatilho trg_product_print_attributes_sync. SECURITY DEFINER necessário para manter as tabelas de técnica consistentes; search_path fixo (public, pg_temp); EXECUTE revogado de PUBLIC/anon.
- `public.fn_remove_orphan_color_links(p_product_id uuid, p_old_color_id uuid)` — 2026-12-10 (migration 20261209190000, F4a): remove vínculos cor-produto órfãos quando uma cor deixa de existir, devolvendo jsonb com o que foi limpo. SECURITY DEFINER para escrever em product_color_links sob as policies do cadastro; search_path fixo (public, pg_temp); EXECUTE revogado de PUBLIC/anon.
- `public.rpc_enrich_kit_component(p_kit_component_id uuid, p_source character varying, p_shape_type character varying, p_length_mm integer, p_width_mm integer, p_height_mm integer, p_diameter_mm integer, p_weight_g integer, p_pkg_ext_length_mm integer, p_pkg_ext_width_mm integer, p_pkg_ext_height_mm integer, p_pkg_int_length_mm integer, p_pkg_int_width_mm integer, p_pkg_int_height_mm integer, p_pkg_material character varying, p_pkg_color character varying, p_pkg_finish character varying, p_notes text)` — 2026-12-09: enriquecimento manual de componente de kit pela esteira bronze->prata->ouro, chamado pelo ComponentForm do cadastro de produto. SECURITY DEFINER necessário para gravar em kit_component_enrichment_raw, kit_component_padronizacao e product_kit_components; guarda dentro da função: auth.role()='service_role' ou public.is_admin_or_above(auth.uid()), senão 42501. EXECUTE restrito a authenticated e service_role (revogado de PUBLIC/anon). Migration 20261209140002.

### Allowlist 0029 — entradas acrescentadas em 11-12/12

Mesmo caso do bloco acima: registradas na allowlist por outras sessões sem o
rationale aqui. Razão transcrita da própria allowlist, sem alteração.

- `public.fn_rupture_confidence_audit()` — PR #4516 (2026-12-16, migration 20261216094516): auditoria admin da confiança do sinal de demanda da ruptura; SECURITY DEFINER necessário porque vw_rupture_confidence_audit lê mv_stock_rupture_alert, cujo SELECT foi revogado de authenticated de propósito. Guarda interna public.is_admin() com RAISE 42501 e search_path fixo; EXECUTE revogado de PUBLIC e anon, concedido só a authenticated.
- `public.fn_rupture_gap_purchase()` — PR #4516 (2026-12-16, migration 20261216094516): plano de compra da ruptura por fornecedor; SECURITY DEFINER necessário porque vw_rupture_gap_purchase lê mv_stock_rupture_alert, cujo SELECT foi revogado de authenticated de propósito. Guarda interna public.is_admin() com RAISE 42501 e search_path fixo; EXECUTE revogado de PUBLIC e anon, concedido só a authenticated.
- `public.start_step_up_challenge(_action text, _target_ref text)` — E18 (2026-09-17): RAISE EXCEPTION se auth.uid() IS NULL; challenge sempre criado com user_id=auth.uid().
- `public.verify_step_up_password(_challenge_id uuid, _password_attempt text)` — E18 (2026-09-17): UPDATE restrito a id=_challenge_id AND user_id=auth.uid() AND consumed=false AND expires_at>now() — só o dono do challenge, ainda válido, pode confirmá-lo.

### Allowlist `secdef-anon` — snapshot literal do `pg_catalog`

- `public.check_login_rate_limit(_email text, _ip text)` — Fluxo pré-autenticação: aplica rate limit antes da sessão existir. Grant canônico confirmado em pg_catalog em 2026-08-29.
- `public.fn_check_login_allowed(p_email text, p_ip_address text, p_city text, p_user_agent text)` — Fluxo pré-autenticação: valida bloqueios de login antes da sessão existir. Grant canônico confirmado em pg_catalog em 2026-08-29.
- `public.fn_global_search(p_term text, p_limit integer, p_types text[])` — Busca do catálogo público; retorna somente projeções expostas ao visitante. Grant canônico confirmado em pg_catalog em 2026-08-29.
- `public.fn_product_active_for_rls(p_id uuid)` — Helper de RLS do catálogo público usado para filtrar produtos ativos. Grant canônico confirmado em pg_catalog em 2026-08-29.
- `public.fn_super_filtro_facets(p_search_term text, p_category_slug text, p_category_id uuid, p_brands text[], p_only_in_stock boolean, p_min_price numeric, p_max_price numeric, p_target_audiences text[], p_is_kit boolean, p_is_textil boolean, p_is_thermal boolean, p_has_gift_box boolean, p_material_groups text[], p_technique_groups text[], p_color_groups text[], p_date_slugs text[], p_endomarketing boolean)` — Facetas do superfiltro público do catálogo. Grant canônico confirmado em pg_catalog em 2026-08-29.
- `public.fn_super_filtro_price_range(p_brands text[], p_category_slug text, p_target_audiences text[], p_is_textil boolean, p_is_thermal boolean, p_only_in_stock boolean)` — Faixa de preços do superfiltro público do catálogo. Grant canônico confirmado em pg_catalog em 2026-08-29.
- `public.fn_super_filtro(p_search_term text, p_category_slug text, p_category_id uuid, p_brands text[], p_only_in_stock boolean, p_min_price numeric, p_max_price numeric, p_target_audiences text[], p_is_kit boolean, p_is_textil boolean, p_is_thermal boolean, p_has_gift_box boolean, p_material_groups text[], p_technique_groups text[], p_color_groups text[], p_date_slugs text[], p_endomarketing boolean, p_limit integer, p_offset integer, p_sort text)` — Consulta paginada do superfiltro público do catálogo. Grant canônico confirmado em pg_catalog em 2026-08-29.
- `public.get_catalog_bestseller_page(p_sort text, p_limit integer, p_offset integer)` — Ranking paginado do catálogo público. Grant canônico confirmado em pg_catalog em 2026-08-29.
- `public.get_sitemap_public(p_limit integer, p_offset integer)` — Sitemap público read-only: projeção SEO fixa de revistas publicadas, não apagadas e com token; paginação limitada a 1.000, `search_path` fixo e views subjacentes sem `SELECT` para `anon`.
- `public.get_quote_public_portal(_token text)` — SECDEF necessario: devolve o cabecalho/itens do orcamento ao cliente que abre o link publico /aprovar/:token, lendo tabelas (quotes, quote_items, products) que anon nao pode consultar direto via RLS. anon precisa de EXECUTE: o portal e o link enviado ao cliente, sem sessao. search_path fixo em pg_catalog, unico parametro tipado (_token text) e toda a filtragem e por igualdade no token aleatorio de 32 bytes; nao devolve PII do vendedor. Introduzido junto com o portal em 2026-12-09 (migration 20261222130000).
- `public.sign_quote_response(_token text, _response text, _response_notes text, _signer_name text, _signer_document text, _signature_hash text)` — SECDEF necessario: grava a resposta/assinatura eletronica do cliente em quote_approval_tokens e espelha quotes.approved_at, tabelas que anon nao escreve. anon precisa de EXECUTE: o cliente aprova/recusa sem login. search_path vazio, parametros tipados, sem SQL dinamico; valida nome/documento/hash apenas em approved, so atua em token ativo e nao expirado (guard no WHERE) e retorna boolean. Ip/User-Agent vem de request.headers com EXCEPTION WHEN others. Introduzido em 2026-12-09 (migration 20261222130000).
- `public.mark_quote_token_viewed(_token text)` — SECDEF necessario: carimba quote_approval_tokens.viewed_at e quotes.view_count, colunas que anon nao pode atualizar via RLS. anon precisa de EXECUTE: e chamada quando o cliente abre o link publico de aprovacao. search_path vazio, unico parametro tipado (_token text), efeito idempotente (so grava na primeira abertura com viewed_at IS NULL) e nao devolve dados. Introduzido em 2026-12-09 (migration 20261222130000).
- `public.get_quote_token_public(_token text)` — Portal de aprovação de orçamento (SEC-009, 2026-09-04): substituto seguro de get_quote_token_by_value (revogado em 20260904111000). Campos retornados: id, quote_id, token, status, expires_at, client_name, viewed_at, responded_at, response, response_notes, created_at, signer_name, signed_at. Campos redactados (PII): client_email, signer_document, signer_ip, signer_user_agent, signature_hash, ip_address, user_agent, attempts, used_at, is_used, approved, seller_id. Grant anon intencional — portal acessado via link de token sem autenticação.
- `public.request_password_reset(p_email text)` — Pedido de reset de senha na tela de login (pré-autenticação, migration `20261112120900`): só grava pedido pendente, sem leitura nem retorno de PII; rate limit por IP e por e-mail (`trg_password_reset_rate_limit`, `trg_anon_rate_guard`).
- `public.submit_quote_response(_token text, _response text, _response_notes text)` — Resposta pública de orçamento protegida por token opaco e validação interna. Grant canônico confirmado em pg_catalog em 2026-08-29.
- `public.get_colecao_publica(p_token text)` — Link público `/colecao-publica/:token`: monta a coleção compartilhada a partir de `collections`, `collection_items` e `products`, tabelas que `anon` não lê direto (`collections` guarda cliente e dono). `search_path` fixo (`pg_catalog, pg_temp`), parâmetro único tipado, igualdade no token aleatório; retorna `NULL` para token curto/expirado/não público e projeta sem cliente, dono ou custo. Migration `20270102100000`.
- `public.get_kit_public_by_token(_token text)` — Link público `/kit/:token`: devolve o kit compartilhado a partir de `kit_share_tokens` e `custom_kits`, sem `SELECT` para `anon`. `search_path` fixo (`public, pg_temp`), parâmetro único tipado, só token ativo e não expirado; projeção fixa sem estoque nem dado do vendedor. Migration `20261227100000`.
- `public.mark_kit_viewed(_token text)` — Carimba `kit_share_tokens.viewed_at` na primeira abertura do link de kit, coluna que `anon` não atualiza por RLS. `search_path` fixo (`public, pg_temp`), parâmetro único tipado, efeito idempotente (só quando `viewed_at IS NULL`) e devolve apenas boolean. Migration `20261227100000`.
- `public.get_colecao_publica(p_token text)` — SECDEF necessario: monta a colecao compartilhada em /colecao-publica/:token a partir de collections, collection_items e products, que anon nao le direto (collections guarda cliente e dono). anon precisa de EXECUTE: o cliente abre o link sem login. search_path fixo (pg_catalog, pg_temp), parametro unico tipado, igualdade no token, NULL para token curto/expirado/nao publico, projecao fixa sem cliente, dono ou custo. Migration 20270102100000.
- `public.get_kit_public_by_token(_token text)` — SECDEF necessario: devolve o kit compartilhado em /kit/:token a partir de kit_share_tokens e custom_kits, sem SELECT para anon. anon precisa de EXECUTE: o cliente abre o link sem login. search_path fixo (public, pg_temp), parametro unico tipado, so token ativo e nao expirado, projecao fixa sem estoque nem dados do vendedor. Migration 20261227100000.
- `public.mark_kit_viewed(_token text)` — SECDEF necessario: carimba kit_share_tokens.viewed_at na primeira abertura do link, coluna que anon nao atualiza. search_path fixo (public, pg_temp), parametro unico tipado, efeito idempotente (so viewed_at IS NULL), devolve apenas boolean. Migration 20261227100000.

---

## Allowlist 0042 — Edge Functions com `verify_jwt = false`

> Fonte: `.security/edge-functions-verify-jwt-false-allowlist.json`
> Adicionado: 2026-10-19 (P200 validação — todas as funções inspecionadas e justificativas confirmadas)
> Cada função nesta lista tem JWT verification desabilitada por necessidade operacional documentada.

- `ai-recommendations` — recomendações públicas de catálogo sem sessão de usuário
- `asia-ingestion` — ingestão de dados externos, autenticação gerenciada pelo caller
- `backfill-image-dimensions` — job interno de backfill, protegido por secret de serviço
- `check-login` — pré-autenticação: valida bloqueios antes da sessão existir
- `cleanup-notifications` — job de limpeza interno, chamado por cron com service role
- `cleanup-novelties` — job de limpeza interno, chamado por cron com service role
- `collections-watcher` — watcher de coleções, protegido por secret interno
- `comparison-price-watcher` — watcher de preços, protegido por secret interno
- `connections-auto-test` — teste automático de conexões, sem contexto de usuário
- `connections-health-check` — health check de conexões externas, sem contexto de usuário
- `crm-callback-alerts` — callback do CRM externo, autenticação via HMAC do webhook
- `crm-callback-reprocess` — reprocessamento de callbacks do CRM, job interno
- `crm-db-bridge` — bridge para CRM externo, autenticação gerenciada pelo caller
- `e2e-cleanup` — limpeza de dados de testes E2E, ambiente de teste
- `external-db-inspect` — inspeção de BD externo, autenticação gerenciada pelo caller
- `favorites-watcher` — watcher de favoritos, protegido por secret interno
- `get-visitor-info` — informações de visitante público sem sessão
- `image-proxy` — proxy de imagens público, sem contexto de autenticação
- `log-login-attempt` — log de tentativas de login, pré-autenticação
- `magazine-import-local` — importação de revistas, job interno com service role
- `magazine-public-react` — renderização pública de revistas, acesso sem autenticação
- `magazine-public-view` — visualização pública de revistas, acesso sem autenticação
- `magazine-reader-state-read` — leitura de estado de leitor, token próprio de sessão de leitura
- `magazine-reader-state-write` — escrita de estado de leitor, token próprio de sessão de leitura
- `mcp-server` — servidor MCP interno, autenticação gerenciada pelo protocolo MCP
- `ownership-audit` — auditoria de propriedade, job interno com service role
- `process-queue` — processamento de fila interna, chamado por cron com service role
- `process-scheduled-reports` — processamento de relatórios agendados, job interno
- `quote-followup-reminders` — lembretes de orçamento, job cron com service role
- `receive-crm-callback` — recebimento de callbacks do CRM, autenticação via HMAC
- `send-digest` — envio de digest, job cron com service role
- `send-notification` — envio de notificações, chamado internamente com service role
- `send-scheduled-reports` — envio de relatórios agendados, job cron com service role
- `sync-external-db` — sincronização de BD externo, autenticação gerenciada pelo caller
- `webhook-dispatcher` — dispatcher de webhooks internos, protegido por secret
- `webhook-inbound` — recebimento de webhooks externos, autenticação via HMAC do payload
