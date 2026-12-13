# Anexo C — Mudanças de status desde 2026-11-28 (com evidência)

Cada linha: item, status antigo → novo e a evidência usada.

## auth-rbac-seguranca (`dominios/auth-rbac-seguranca.md`)

- **linha 1** integration_credentials.secret_value legível por authenticated: `nao_iniciado` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 4** Buckets art-files e component-media com leitura pública/anônima: `nao_iniciado` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 6** service_role vazada no histórico sem rotação confirmada: `nao_iniciado` → `parcial`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 9** Kit Maker: testes RLS/concorrência com dois usuários: `nao_iniciado` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 11** Traces/relatórios com senha E2E em artefatos públicos: `nao_iniciado` → `parcial`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 12** Alterar Role contorna auditoria (user_roles sem trigger): `parcial` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 15** PR #4213 gate Q05 RLS sensível: `parcial` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 26** 13 endurecimentos REVOKE EXECUTE anon/authenticated: `nao_iniciado` → `parcial`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 29** Conferir/corrigir RLS (quotes, mockups, magic_up): `nao_iniciado` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 32** Decidir ON DELETE das 19 FKs NO ACTION para auth.users: `nao_iniciado` → `parcial`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 33** Desativar usuário não bane nem revoga sessões: `nao_iniciado` → `implementado_errado`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 40** Revogar EXECUTE de PUBLIC em fn_super_filtro: `nao_iniciado` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 42** Policy recibos_authenticated_read: `nao_iniciado` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 49** Trigger de guarda de aprovação do mockup: `nao_iniciado` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 50** Trigger impedindo usuário de alterar próprio role/organization_id: `nao_iniciado` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 53** tests/p0/auth-recovery.test.ts: 7 it.todo: `nao_iniciado` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 56** 20261008230000 restringir anon mockup_approval_links: `parcial` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 70** Policies de recibos-entrega sem checar dono: `parcial` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 71** REVOKE de zapp_catalog_stats nunca rodou: `parcial` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 75** SIMULATION_BYPASS_KEY contorna auth em cnpj-lookup: `parcial` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 81** user_known_devices com 0 linhas: `parcial` → `implementado_errado`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 83** security_settings: front seleciona coluna id inexistente: `parcial` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 84** step-up-verify: OTP por e-mail nunca chega: `parcial` → `implementado_errado`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 86** Auto-revogação de chaves MCP FULL ao perder role: `orfao` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 88** submit_quote_response/get_quote_token_by_value: `abandonado` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 99** Decidir ON DELETE das 19 FKs (exclusão LGPD): `nao_iniciado` → `parcial`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 100** Decidir acesso anon a fn_check_item_fits: `nao_iniciado` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 114** Revogar EXECUTE de authenticated nas funções de gatilho: `nao_iniciado` → `parcial`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 117** Substituir condição true disfarçada de mockup-assets: `nao_iniciado` → `implementado_errado`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 119** Tirar profiles.role da policy de webhook_dispatcher_log: `nao_iniciado` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 128** CredentialsChangedBanner escuta integration_credentials não publicada: `parcial` → `implementado_errado`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

## banco-migrations-rls (`dominios/banco-migrations-rls.md`)

- **linha 1** Aplicar migration restritiva RPC-only apos autorizacao (Magazine): `Não iniciado` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 2** Pacotes #1/#2: REVOKE de zapp_catalog_stats() para authenticated nunca aplicado: `Não iniciado` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 5** Auditar contratos e seguranca do banco do modulo (testes RLS negativos com duas contas): `Parcial` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 6** fn_cron_safe_run reportando sucesso quando a query falha: `Parcial` → `resolvido`. 20261130015015_fn_cron_safe_run_surface_failures no ledger; SQL pg_proc.prosrc ILIKE '%RAISE EXCEPTION%' = true
- **linha 8** Permissoes legadas deixam caminho de escrita fora do CAS (Magazine): `Parcial` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 9** tests/p0/rls-data-integrity.test.ts: 5 casos P0 pendentes (2 skip + 3 todo): `Parcial` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 14** Colisao de versao 20261128160000 entre #4213 e #4215: `Não iniciado` → `resolvido`. ls supabase/migrations | grep -c 20261128160000 = 0; 20261128220000_kit_quote_server_authoritative_price no ledger
- **linha 15** Corrigir policies tautologicas de attribute_definitions: `Não iniciado` → `implementado_errado`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 16** Corrigir policies tautologicas de attribute_groups: `Não iniciado` → `implementado_errado`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 18** Corrigir policies tautologicas de material_variations: `Não iniciado` → `implementado_errado`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 22** ENG E6 PO decide Pacote #1 + #2: `Não iniciado` → `parcial`. Aprovação registrada nos itens aplicados (20261201050004:26 e 20261201060003:33 'approved-by: adm01-debug'); mas 20260917060000/070000/080000/090000/100000/110000 do Pacote #2 seguem fora do ledger sem decisão (comm repo x ledger)
- **linha 27** Migration 20261111222500: touch_seller_cart_on_item_change SECURITY DEFINER: `Não iniciado` → `implementado_errado`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 30** Policy storage recibos_authenticated_read (C5): `Não iniciado` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 31** RLS e concorrencia com 2 usuarios (KMF-006): `Não iniciado` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 32** RLS e concorrencia com dois usuarios (KMM-093): `Não iniciado` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 33** Realtime: 6 tabelas assinadas fora da publication: `Não iniciado` → `parcial`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 35** Revogar privilegios PUBLIC nas tabelas net: `Não iniciado` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 39** fn_cron_safe_run mascara falhas: `Não iniciado` → `resolvido`. pg_proc.prosrc de fn_cron_safe_run contém RAISE EXCEPTION = true (20261130015015 no ledger); cron.job_run_details passa a registrar failed (README 2026-12-04 #31)
- **linha 45** Remoção de permissão de zapp_catalog_stats sem efeito: `Parcial` → `resolvido`. has_function_privilege('authenticated', zapp_catalog_stats) = false; 20261201050004 no ledger
- **linha 50** Controlar gravacoes concorrentes (Magazine RPC-only): `Parcial` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 52** Auditoria nas tabelas sensíveis (user_roles, quote_items): `Parcial` → `resolvido`. SQL pg_trigger: user_roles tem trg_user_roles_audit; quote_items tem trg_audit_quote_items (20261202160700_audit_trigger_quote_items no ledger)
- **linha 58** Dono aplica propostas 1–2 (20261008230000): `Parcial` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 64** Pacotes #1/#2 (mcp_kv_get, zapp_catalog_stats, fix_004): `Parcial` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 67** Remover acesso anon a mockup_approval_links: `Parcial` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 68** Revisar tabelas/views expostas a anon (REVOKE em massa): `Parcial` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 71** Travar o Catálogo Digital (Magazine) só via função oficial: `Parcial` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 73** migration-dry-run: lock_timeout efetivo: `Parcial` → `resolvido`. .github/workflows/migration-dry-run.yml:37 PGOPTIONS '-c lock_timeout=5s -c statement_timeout=60s' no nível do job
- **linha 74** Auditar contratos e seguranca do banco do modulo (KMX-009): `Não verificável` → `parcial`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 75** Propriedade e isolamento (KMC-020): `Não verificável` → `parcial`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

## banco-migrations-rls-parte-2 (`dominios/banco-migrations-rls-parte-2.md`)

- **linha 255** Mockups: falta lixeira (exclusão reversível) e índice de busca por cliente: `Parcial` → `resolvido`. supabase/migrations/20261201060004_generated_mockups_approval_guard.sql (ADD COLUMN deleted_at + CREATE INDEX idx_generated_mockups_client_created (client_id, created_at DESC)); versão no ledger de produção (delta-prod-migrations.txt); SQL ao vivo: information_schema.columns generated_mockups.deleted_at = true e pg_indexes idx_generated_mockups_client_created = true. Commit b346ca4b (#4330).
- **linha 256** Multi-tenancy via organization_id com isolamento completo: `Parcial` → `implementado_errado`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 263** P50 #048 Comparar replay, referência e canônico: `Parcial` → `resolvido`. gh api runs de db-schema-drift-check.yml: 2026-12-02, 12-03 e 12-04 = success (era failure em 2026-11-28); job 'Migrations x Canonical schema' com passos 'Schema drift check (baseline + replay x remote)', 'Ledger parity', 'Event trigger drift check (E036)' e 'Cron job drift check (E037)' todos success; o passo sai com exit 1 se houver resíduo fora da allowlist (.github/workflows/db-schema-drift-check.yml:~339-358).
- **linha 273** RLS em prod_audit.product_features: `Parcial` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 274** RLS em prod_audit.test_results: `Parcial` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 298** Tratar alertas de inventario/estado/banco.json: `Parcial` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 316** A verificação automática de segurança do banco (linter) está desligada há semanas: `Abandonado` → `implementado_errado`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 450** P18 wrapper RLS: `Parcial` → `superado`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

## bi-inteligencia-relatorios (`dominios/bi-inteligencia-relatorios.md`)

- **linha 2** D.2.5 tabela app_vitals removida; RPC get_app_health_summary e painel AppHealth quebrados: `Parcial` → `implementado_errado`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 3** Painel de cobertura de testes mostra dados fictícios e nem está no menu: `Parcial` → `implementado_errado`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 4** Telemetria de regeneracao manual (ai_usage_events manual_regenerate) e painel /admin/consumo-ia: `Parcial` → `implementado_errado`. supabase/functions/market-intelligence-insights/index.ts:431 event_type: body.forceRefresh ? "regenerate" : "generate"; src/pages/admin/ai-usage/MarketIntelInsightsUsagePanel.tsx:62 filtra e.event_type === 'manual_regenerate'. Painel existe e é usado, mas contagem de regenerações é sempre 0 (e taxa de cache sempre 100%). SQL prod: count(ai_usage_events)=0.
- **linha 5** Capturar ocorrencia real e confirmar causa-raiz (H1-H5) do crash em /inteligencia-comercial: `Não verificável` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 10** Selo 'tempo real' de Tendências não recebe nenhum dado (tabelas não publicadas): `Não iniciado` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

## catalogo-produtos-medallion (`dominios/catalogo-produtos-medallion.md`)

- **linha 1** Trilha de auditoria de preço (price_history) continua morta em produção: `Parcial` → `resolvido`. SQL prod 2026-12-05: pg_get_functiondef(fn_log_price_change) contém INSERT INTO; triggers trg_log_price_change_products:O e trg_log_price_change:O; price_history=520 linhas, max(changed_at)=2026-12-04 08:06. A 20261128140000 saiu do repo e foi substituída pela 20261201000849_price_history_trigger_and_read_access (no ledger de produção). Bate com a revalidação de 04/12 (P0 #36).
- **linha 14** Histórico de preço do produto: gráfico nunca é exibido ao cliente: `Parcial` → `resolvido`. src/pages/products/ProductDetail.tsx:62,427 renderiza ProductPriceHistorySection; src/pages/products/product-detail/ProductPriceHistorySection.tsx:6-7,30 carrega e renderiza PriceHistoryChart; o trigger grava (ver linha 1). Bate com a revalidação de P1 de 02/12.
- **linha 4** Filtro preço/kit só na página carregada: `Não iniciado` → `implementado_errado`. src/components/admin/products/useProductsManager.ts:344-353 displayedProducts aplica .filter() de price_min/price_max/is_kit sobre o array já paginado; fetchProducts não envia esses filtros. O filtro existe e é usado, mas devolve resultado e contagem errados.
- **linha 6** Tecnicas de personalizacao gravam na tabela errada: `Não iniciado` → `implementado_errado`. src/hooks/tecnicas/useTecnicaMutations.ts:22,41,59,78 gravam em 'personalization_techniques'; src/hooks/tecnicas/useTecnicasList.ts:77,152,171 leem 'tecnica_gravacao' (mapeada para tabela_preco_gravacao_oficial). Cadastrar, editar ou excluir mostra sucesso, mas nada muda na lista.
- **linha 10** Busca Avançada de Preço corta catálogo em 3.000: `Parcial` → `implementado_errado`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 12** Favoritar pelo card do catálogo grava só no navegador (B-4): `Parcial` → `implementado_errado`. src/components/products/ProductCard.tsx:356,407 useFavoritesStore.addFavorite; src/stores/useFavoritesStore.ts:41,64 só usa localStorage (nenhuma chamada a supabase ou dbInvoke). O botão é usado mas contraria o plano de listas no servidor: o favorito não sincroniza entre aparelhos.
- **linha 20** price=0 na lista enriquecida quando sale_price nulo (B-3): `Parcial` → `implementado_errado`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

## ci-workflows-gates (`dominios/ci-workflows-gates.md`)

- **linha 2** Deploy na Vercel ainda não é condicionado ao Gate Final verde: `nao_iniciado` → `implementado_errado`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 12** Gate E40 vermelho herdado da main bloqueia todas as PRs de schema (#4217 pendente): `parcial` → `resolvido`. db-schema-drift-check.yml: 4 últimos runs agendados (01/12, 02/12, 03/12, 04/12 18:15Z) com conclusion=success (API actions/workflows/.../runs). Confirma a revalidação de 02/12 (PR #4217 fechada, drift não acusa mais).
- **linha 13** Gitleaks Full History Audit vermelho (P40): `parcial` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 14** Relatórios de teste E2E (Playwright) sobem traces que podem conter dados de autenticação: `parcial` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 17** Workflow de deploy sem (...) protegido nem politica de exclusao dev/test: `parcial` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 35** E2E rodando nos PRs (#3525/#3612): `nao_iniciado` → `parcial`. PR #4245 (20f7583e) criou e2e-critical-flows.yml (active) com gatilho pull_request (:37) para 4 specs (catalog, kit-builder, login, mockup-generate); runs reais em pull_request (05/12, action_required em PR de bot) e push main 04/12 22:30Z success. Bateria completa (e2e.yml) segue disabled_manually e sem staging.
- **linha 78** Workflow de E2E do Kit Maker (com skipped documentado) nunca foi criado: `nao_iniciado` → `parcial`. e2e/kit-builder.spec.ts agora roda no workflow ativo e2e-critical-flows.yml (:9, :28, :40) em PR e push; não existe workflow dedicado kit-maker-e2e.yml nem skipped documentado.
- **linha 80** Workflow noturno completo (nightly-full) está desligado e não roda: `nao_iniciado` → `parcial`. API list_workflows (05/12): nightly-full.yml 'active'; runs schedule em 01/12, 02/12, 03/12 e 04/12 — todos conclusion=failure. Roda, mas vermelho todo dia e só 7 specs (nightly-full.yml:142-150), timeout 20 (:104).
- **linha 106** Deploy Gates bloquearem o deploy: `parcial` → `implementado_errado`. Mesmo mecanismo do item 2: ignoreCommand em vercel.json:22 (PR #4441) está ligado mas todo deploy de produção da main desde 5cb72cfd termina em failure (deployments GitHub 8299099354, 8300519532, 8301759102, 8302120734), e o deploy roda antes do Gate Final terminar, sem nova tentativa depois.
- **linha 189** Zerar divida de CVE high/critical pre-existente: `nao_verificavel` → `resolvido`. npm audit --json em 1664dbee (2026-12-05): high=0, critical=0, moderate=4. PRs #4324 (cross-spawn crítico), #4388 (minimatch) e #4451 (exceção revisada glob/rimraf, dev-only, até 2026-12-27).

## ci-workflows-gates-parte-2 (`dominios/ci-workflows-gates-parte-2.md`)

- **linha 326** Metricas de CI W48 nao publicadas na main: `Parcial` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 336** PR automatico do inventario-estado-semanal: `Parcial` → `resolvido`. git log 110dc341f..HEAD -- inventario/estado -> 46a73116 2026-12-03 github-actions[bot] 'chore: inventário do estado real 2026-W49 (#4275)'; inventario/estado/edges.json e rotas.json gerado_em 2026-11-30T12:48Z (antes 2026-11-02/11-13). GraphQL: PR #4275 MERGED 2026-12-03T12:27:41Z.

## clientes-crm-integracoes (`dominios/clientes-crm-integracoes.md`)

- **linha 1** tests/p0/webhooks-resilience.test.ts: 9 testes P0 de webhooks (6 skip + 3 todo): `nao_iniciado` → `parcial`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 2** Envio de orçamento para o Promo Champions nunca funcionou ponta a ponta (destino inexistente): `nao_iniciado` → `nao_verificavel`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 6** crm-callback-reprocess continua atualizando quotes sem validar a transição de estado: `nao_iniciado` → `implementado_errado`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 7** receive-crm-callback continua descartando reenvio do CRM após falha da RPC: `nao_iniciado` → `resolvido`. Commit 5fb71fef (#4283). supabase/functions/receive-crm-callback/index.ts:255 trata 23505 consultando o evento existente; :274 log 'crm_callback_retry_after_error' reaplica quando result='error'; :271 duplicate_ignored so para os demais casos.
- **linha 12** inbound_webhook_events: filtro .lt(received_at) em coluna inexistente (contagem da confirmacao destrutiva sai 0): `parcial` → `implementado_errado`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 22** Destino de CredentialsChangedBanner (integration_credentials nao publicada): `nao_iniciado` → `implementado_errado`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 24** Gaps do bitrix-sync (paginacao, deals, id 0, validacao): `nao_iniciado` → `parcial`. Commit 2bebb8f6 (#4389): bitrix-sync/index.ts:24 BitrixRequestError, :228 e :242 recusam deal/id ausente com 400 (:275-278). Paginacao segue ausente (:187 start:0 unico, :212/:220 limit(100)) e get_company aceita numField('id',0) (:122).
- **linha 26** Retry com backoff exponencial no bitrix-sync (429): `nao_iniciado` → `parcial`. Commit 1a3a5fb3 (#4430): supabase/functions/_shared/external-fetch.ts:133-155 retry exponencial com jitter (3 tentativas) usado por todas as chamadas fetchWithBreaker do bitrix-sync; porem so repete 5xx/timeout — 4xx (inclui 429) explicitamente nao e repetido (comentario :138-139; grep 429 = 0). Retry-After so e lido no caminho de 5xx.
- **linha 31** bitrix-sync aceita qualquer entrada sem validar (sem erro 400 para dados inválidos): `nao_iniciado` → `parcial`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

## docs-governanca-processo (`dominios/docs-governanca-processo.md`)

- **linha 194** Release 1.25.0 (release-please) pendente: `Não iniciado` → `resolvido`. git log --grep='release gifts-store 1.25.0' -> 53a23a5d 2026-11-29 'chore(main): release gifts-store 1.25.0 (#4187)' já está na main; CHANGELOG.md:75 '## [1.25.0] (2026-11-29)'; depois veio e01d363d release 1.26.0 (CHANGELOG.md:8; .release-please-manifest.json = 1.26.0).
- **linha 30** Reconciliar os degraus 15/30% do manual com o modelo teto + alçada: `Não iniciado` → `parcial`. Código passou a aplicar o modelo teto + alçada por vendedor: commit 1b32f408 (P0 #56) — useSellerDiscountLimits expõe myApprovalThreshold/myBlockingThreshold, handleSaveQuote recusa desconto acima da alçada máxima, SellerDiscountLimitsAdminPage ganha campo '% máx.'. Mas docs/contexto/regras/manual/regras.md:102-106 ainda fixa 15% / 15-30% gerente / >30% PO (último commit no arquivo ddd8488f 2026-11-25) e não há decisão escrita do dono: doc e código seguem divergentes.

## docs-governanca-processo-parte-2 (`dominios/docs-governanca-processo-parte-2.md`)

- **linha 363** tests/p0/README.md: mapeamento Vitest↔Playwright incompleto: `Parcial` → `abandonado`. O commit 2fecaeb5 (#4433, 'docs(test): atualiza o estado real da suite P0') apagou a seção '## Mapeamento P0 → Arquivo'. Essa seção tinha a tabela Cenário/Vitest/Playwright, que em 110dc341f ia da linha 24 à 37. O README novo (tests/p0/README.md:9-20) traz só o estado do Vitest ('56 passed / 7 skipped / 10 todo') e uma 'Convenção' genérica. grep -nE '0[6-9]-|critical-audit' tests/p0/README.md -> 0, enquanto e2e/flows/p0/ tem os arquivos 06 a 09 e critical-audit-validation.spec.ts. O mapeamento planejado foi removido em vez de completado. Só os testes da ponte foram declarados fora de escopo, na seção 'Pendentes e por quê'.

## edge-functions (`dominios/edge-functions.md`)

- **linha 1** Sem proteção contra SSRF (validateExternalUrl) nos fetches externos das edges: `nao_iniciado` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 2** mcp-server: contexto da chave em variável global com awaits no meio: `nao_iniciado` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 10** Testes de edge functions desativados (it.skip/it.todo) sem serem escritos: `nao_iniciado` → `parcial`. 86b1be22 (#4431, 2026-12-04): tests/p0/edge-functions-failing.test.ts:109,140,150,162,178 agora têm 5 it() ativos (full-op-diagnostics handler real). Restam 4 it.skip (:189,:202,:211,:225 crm-db-bridge x2, external-db-bridge, connections-auto-test), 3 it.todo (:228,:231,:234) e 2 it.todo em tests/edge-functions/catalog-integration.test.ts:8-9.
- **linha 13** Fix de ROLE_RANK (admin) no webhook-dispatcher não deployado: `parcial` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 17** materials-api com auth decorativa: `parcial` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 18** verify_jwt não revisado por categoria (service/supervisor) nas edges: `parcial` → `resolvido`. .security/edge-functions-verify-jwt-false-allowlist.json (functions com category + justificativa) + gate scripts/check-edge-verify-jwt-allowlist.mjs; supabase/config.toml tem 36 verify_jwt=false todas na allowlist. A lacuna restante (teste de enforcement por categoria) é a mesma do #14, que segue parcial.
- **linha 21** 62 edges em drift desde 04/10 não foram republicadas pelo workflow oficial: `nao_verificavel` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

## estoque-fornecedores-frete (`dominios/estoque-fornecedores-frete.md`)

- **linha 6** Dropbox: UI nunca pede próxima página: `parcial` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 8** Gráfico de estoque mostra números e nomes de fornecedor fabricados quando não há histórico real: `parcial` → `resolvido`. src/components/products/StockHistoryChart.tsx:129 badge 'dados simulados (sem histórico)' e :424 '(demo)'; o que fazia dele P1 (usuário não avisado) acabou. Resíduo P2: src/lib/stock-chart-utils.ts:93-99 MOCK_SUPPLIER_NAMES ainda inclui 'Asia Import' e 'Spot Promo', que lembram fornecedores reais.

## infra-deploy-observabilidade (`dominios/infra-deploy-observabilidade.md`)

- **linha 2** Deploys Vercel falhando de forma recorrente (issue-balde #1867): `Não iniciado (marcado Resolvido na revalidação de 2026-12-04)` → `implementado_errado`. Issue #1867 está closed (closed_at 2026-12-04T11:17:45Z), mas os deploys de produção voltaram a falhar logo depois. GitHub deployments (gh api .../deployments + /statuses), Production: 8297389851 (0fba7b12) success, 8298290919 (0883c6c1) success; a partir de 5cb72cfd (#4441, que pôs ignoreCommand no vercel.json:22 -> scripts/check-vercel-promotion-gate.mjs) TODOS falham: 8299099354 (5cb72cfd), 8300510454 (b589911a), 8300519532 (01542342), 8301759102 (3d7b8260), 8302120734 (1664dbee, HEAD) = 'failure Deployment has failed'. No HEAD 1664dbee o status Vercel falhou em 2026-12-05T01:54:50Z e o 'Gate Final - Deploy Ready' só ficou success às 02:05:00Z. Nenhuma issue nova foi aberta: deployment-failure-alert.yml está disabled_manually (list_workflows) e não há issue aberta com label deploy-failure.
- **linha 12** Causa 3 das quedas: compute Small + CI contra o banco de produção: `Não verificável` → `nao_iniciado`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 14** Não há como confirmar se o Sentry/GlitchTip está ativo no site em produção: `Não verificável` → `parcial`. O bundle de produção https://www.promogifts.com.br/assets/app-shell-BZdey_HF.js traz o DSN https://<key>@erros.atomicabr.com.br/4 e tracesSampleRate:.1 (curl de 2026-12-05), então VITE_SUPABASE_DSN está configurada na Vercel. Continua faltando o aviso: src/lib/sentry.ts:161-162 faz 'if (!dsn) return false' em silêncio, e o warn de DSN inválido (:164-171) só roda com import.meta.env.DEV.
- **linha 48** Alertas de cron jobs com falha: `Parcial` → `implementado_errado`. Entrou .github/workflows/cron-failure-report.yml + scripts/cron-failure-check.mjs (3d44b91f, active). Mas o run de 2026-12-05T01:56 (run 47464513362) registra '[cron-failure] inconclusive: resposta inesperada da consulta (esperado array de linhas)' com exit 2; os passos 'Reportar issue' e 'Fechar issue' ficaram skipped. Ao mesmo tempo, no banco, o job 265 spot-stock-fast-sync teve 24 falhas nas últimas 24h (última em 2026-12-05 01:40) e nenhuma issue foi aberta.
- **linha 95** Scripts do inventario rodam com credenciais atuais: `Não verificável` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 98** Sitemap dinamico /api/sitemap respondia 503 'degraded' e o sitemap estatico foi removido: `Não verificável` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 100** fn_cron_safe_run engole erros: ~57 jobs reportam 'succeeded' mesmo falhando: `Não verificável` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 184** Dominio configurado: `Não verificável` → `resolvido`. curl -D em https://www.promogifts.com.br/ em 2026-12-05: HTTP 200 com server: Vercel e x-vercel-id iad1::..., e a revalidação de 2026-12-04 registrou promogifts.com.br -> 307 para o www. O domínio está apontado e servido pela Vercel.
- **linha 194** SSL/HTTPS: `Não verificável` → `resolvido`. https://www.promogifts.com.br/ respondeu 200 por TLS sem erro de certificado (curl com a CA do sistema), com o header strict-transport-security: max-age=31536000; includeSubDomains; preload.

## kit-maker (`dominios/kit-maker.md`)

- **linha 1** 119 Confirmar configuração sem falso sucesso: `parcial` → `resolvido`. Commit 0c771563 (#4368): src/hooks/kit-builder/personalization-review.ts invalida a revisão quando técnica/área/cores/medidas mudam; useKitBuilder.ts:438-440 só avança e chama markReviewed() se currentStep==='personalization' && kitState.isValid; validate-composition.ts:103-116 gera erro bloqueante personalization_incomplete.
- **linha 2** 146 Implementar validações impeditivas e observações: `parcial` → `resolvido`. Commit 8f7fb1a8 (#4369) + 920ade3e (#4436): validate-composition.ts emite category cadastral/fisica/personalizacao/financeira (:32-141); KitValidationChecklist.tsx:17,29-34 agrupa por category (não por texto) e expõe botão 'Corrigir' via onFixIssue; teste kit-summary/__tests__/KitValidationChecklist.test.tsx.
- **linha 3** Arredondamento monetário do kit usa float, sem política de centavos nem paridade com o banco: `parcial` → `resolvido`. Commits 6af3771e (#4370) e cb7a59f1 (#4434): src/lib/kit-builder/money.ts (toCents/fromCents/roundMoney com paridade ao round(numeric,2)); price-calculator.ts:7,14-16 arredonda por linha; useKitBuilderQuote.ts:19,257,291 usa roundMoney; testes money-cents.test.ts e useKitBuilderQuote.centavos.test.tsx.
- **linha 6** Preço do kit cai para o preço base quando falta preço promocional: `parcial` → `resolvido`. Commit cf3cbd3c (#4322): useKitBuilderTransformers.ts:24-29 resolveProductPrice usa só product.sale_price (sem preço = null, produto não entra); grep base_price em src/{hooks,components,lib,pages}/kit-builder = só comentário em useKitBuilderQueries.ts:31; servidor fn_kit_quote_assert_server_price lê products.sale_price e rejeita divergência (pg_get_functiondef em produção 2026-12-05).
- **linha 7** RPC de orçamento do kit não revalida preço nem quantidade mínima no servidor: `parcial` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 9** Exercitar upload, mockup, IA e orcamento com JWT real: `nao_iniciado` → `parcial`. Commit 65912775 (#4371) adicionou e2e/flows/06b-kit-quote-end-to-end.spec.ts (opt-in, só o fluxo de orçamento). Mas SQL 2026-12-05: kit_quote_requests=0 (a RPC grava nela), generated_mockups criados após 28/11=0 — nenhuma execução real registrada; upload/mockup/IA sem spec.
- **linha 28** Arredondamento monetário (centavos em todas as linhas): `parcial` → `resolvido`. useKitBuilderQuote.ts:257 subtotal: roundMoney(boxRef.price * boxQty) e :291 subtotal: roundMoney(item.price * itemQty) (antes multiplicação crua); money.ts novo (6af3771e/cb7a59f1).
- **linha 37** Fonte autoritativa de preço: `parcial` → `resolvido`. useKitBuilderTransformers.ts:24-29 contrato único sale_price (comentário cita migration 20261128220000); servidor impõe o mesmo contrato via fn_kit_quote_assert_server_price (SQL produção).
- **linha 44** Persistir arquivos e vínculos com segurança: `parcial` → `implementado_errado`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 61** Painel de colaboração entre vendedores (KitCollaborationPanel) nunca montado em nenhuma tela: `orfao` → `resolvido`. src/components/kit-builder/KitCollaborationDialog.tsx importa KitCollaborationPanel e KitVariantsManager; KitBuilderHeader.tsx:32 importa e :454 renderiza <KitCollaborationDialog> (commit b2cede3d #4214, que é ancestral do commit auditado 110dc341f — a auditoria já estava errada). Tabelas kit_collaborators/kit_comments seguem com 0 linhas (uso, não tela).
- **linha 72** Migration 20260604000005 nao aplicada/registrada: `nao_iniciado` → `implementado_errado`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 115** Atualização em tempo real entre abas do kit (custom_kits) não funciona: `parcial` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 142** Confirmar personalização sem falso sucesso: `parcial` → `resolvido`. Mesmo fix da linha 1 (0c771563): personalization-review.ts invalida revisão por mudança de escopo; useKitBuilder.ts:438-440 só confirma a etapa com kitState.isValid; testes em tests/hooks/useKitBuilder-flow.test.tsx.
- **linha 242** Colaboração: `orfao` → `resolvido`. KitCollaborationPanel montado via KitCollaborationDialog.tsx, renderizado em KitBuilderHeader.tsx:454 (grep -rlw KitCollaborationPanel src -> KitCollaborationDialog.tsx).
- **linha 245** Componente de variantes de kit (KitVariantsManager) nunca montado em nenhuma tela: `orfao` → `resolvido`. grep -rlw KitVariantsManager src -> src/components/kit-builder/KitCollaborationDialog.tsx (importa e monta), renderizado por KitBuilderHeader.tsx:454.
- **linha 247** Kit Builder avancado sem UI (colaboracao/variantes): `orfao` → `resolvido`. KitCollaborationDialog.tsx monta KitCollaborationPanel + KitVariantsManager e é aberto pelo cabeçalho do Kit Builder (KitBuilderHeader.tsx:32,454); commit b2cede3d (#4214).

- **linha 60** /admin/kit-templates e /admin/kit-templates/metricas sem link para supervisor: `orfao` → `resolvido`. Verificação desta sessão (2026-12-12): src/components/layout/SidebarReorganized.tsx:368-381 tem os dois itens de menu ('Templates de Kits' → /admin/kit-templates e 'Métricas de Kits' → /admin/kit-templates/metricas, ambos adminOnly: true), logo após 'Datas comemorativas'; não há mais indício de órfão. Evidência da auditoria (28/11) estava defasada.

## kit-maker-parte-2 (`dominios/kit-maker-parte-2.md`)

- **linha 331** KitVariantsManager e KitCollaborationPanel nunca montados no Kit Builder: `Órfão` → `resolvido`. Falso positivo da auditoria. O commit b2cede3d (#4214, 2026-11-28 15:14) entrou ANTES da base auditada (git merge-base --is-ancestor b2cede3d 110dc341f = verdadeiro). src/components/kit-builder/KitCollaborationDialog.tsx:8-9 importa os dois componentes e os renderiza (KitCollaborationPanel kitId; KitVariantsManager kitMasterId/currentState/currentQuantity). O diálogo é montado em KitBuilderHeader.tsx:32,454-460, com botão em :354-361 (setCollaborationOpen(true)). Quem passa currentKitId é KitBuilderPage.tsx:442. A busca da auditoria (rg -lw) não percebeu porque o importador é o diálogo intermediário.
- **linha 334** Tabela kit_save_requests sem uso no codigo: `Órfão` → `resolvido`. Falso positivo: a tabela é o registro de idempotência do salvamento atômico do kit (migration 20260911130357_kit_maker_optimistic_persistence.sql). SQL em produção: pg_proc.prosrc ILIKE '%kit_save_requests%' devolve apenas save_custom_kit_atomic. Essa função é chamada pelo app em src/lib/kit-builder/persistence.ts:199 (supabase.rpc('save_custom_kit_atomic', {p_request_id,...})). Há 12 linhas, de 2026-11-07 a 2026-12-03 (gravação viva), e o cron purge-kit-save-requests ('17 3 * * 0', ativo) limpa o que passa de 30 dias. O app usa a tabela de forma indireta, por desenho; não há o que ligar nem arquivar.

## magazine-revista (`dominios/magazine-revista.md`)

- **linha 1** Banco ainda permite alterar revistas direto por SQL, driblando as regras do app (contrato RPC-only não aplicado): `orfao` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

## mockup-magicup-ia (`dominios/mockup-magicup-ia.md`)

- **linha 3** Exclusão de mockup é delete físico, sem soft delete: `nao_iniciado` → `parcial`. Migration 20261201060004_generated_mockups_approval_guard.sql (commit b346ca4b, aplicada: version 20261201060004 em schema_migrations) criou generated_mockups.deleted_at (SQL information_schema: deleted_at existe); src/hooks/mockup/useClientMockups.ts:58-59,124 já filtra a lixeira. Mas a escrita segue física: mockupGenerationService.ts:488 supabase.from('generated_mockups').delete().eq('id', id).
- **linha 9** Assistente de IA do mockup (Matheus) nunca foi ligado à edge real: `parcial` → `implementado_errado`. Componente montado em produção (src/pages/mockups/MockupGenerator.tsx:71-72,556) mas sem efeito real: AIMockupAssistant.tsx:94 freeTextEnabled=import.meta.env.DEV, :113 setTimeout, :120 ASSISTANT_UNAVAILABLE_MSG; grep invoke/fetch( no arquivo -> 0; SQL ai_usage_logs function_name ilike '%mockup%' = 0.
- **linha 10** Botão WhatsApp do Magic Up não envia imagem: `parcial` → `implementado_errado`. Botão ativo (useMagicUpGeneration.ts:482 chama prepareMagicUpShare) mas magicUpShare.ts:50-52 só usa imageUrl como guarda e devolve https://wa.me/?text=<texto> sem a imagem nem link dela: o compartilhamento do criativo não leva o criativo.
- **linha 17** Workflows de IA (/admin/workflows) sem persistência nem execução real: `parcial` → `implementado_errado`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 28** Listagens filtram deleted_at IS NULL: `nao_iniciado` → `parcial`. Coluna deleted_at passou a existir (migration 20261201060004 aplicada); useClientMockups.ts:124 filtra !isMockupTrashed (no cliente), mas MockupHistoryPage.tsx e mockupGenerationService.ts não têm nenhuma ocorrência de deleted_at (grep -> 0).
- **linha 38** AIMockupAssistant com resposta real: `parcial` → `implementado_errado`. Mesmo item da linha 9: montado em MockupGenerator.tsx:556, devolve só dicas estáticas e mensagem de indisponível em produção (AIMockupAssistant.tsx:94,113,120); 0 chamadas à edge mockup-assistant.
- **linha 52** Migration 20261008230000 (remove policy pública de mockup_approval_links) não aplicada em produção: `parcial` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 62** Tela admin de prompts de IA (MockupPromptManager) e tabelas mockup_prompt_configs/history sem efeito real: `parcial` → `implementado_errado`. Tela montada (AdminPromptsIAPage.tsx:32) e grava em mockup_prompt_configs, mas nenhuma edge lê a tabela: grep mockup_prompt_configs/mockup_prompt_history em supabase/functions -> 0 (só src/components/admin/MockupPromptManager.tsx); SQL count mockup_prompt_configs = 0.
- **linha 65** Workflows de IA sem persistência/execução: `parcial` → `implementado_errado`. Duplicata da linha 17: rota /admin/workflows exposta (admin-routes.tsx:137, SidebarReorganized.tsx:355) e WorkflowCanvas.tsx:54 só useState; 0 tabelas workflow no banco.

## notificacoes-comunicacao (`dominios/notificacoes-comunicacao.md`)

- **linha 4** Chave do provedor de e-mail (Resend) está vazia e não documentada: `parcial` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 13** Colunas de controle de disparo de notificação nunca foram criadas no banco: `nao_iniciado` → `implementado_errado`. supabase/migrations/20260604000006 e 20260604000008 existem no repo e NÃO estão em schema_migrations (SQL 2026-12-05). information_schema: workspace_notifications sem dispatched_at/dispatch_claim_expires_at. Mas o fluxo está ligado: cron.job 217 'process-queue' (4,14,24,... * * * *, active=true, 288 execuções em 2 dias) chama supabase/functions/process-queue/index.ts:26 process_notifications_queue (SELECT is_read=false) e :57 confirm_notifications_dispatched, cujo corpo em produção é 'UPDATE workspace_notifications SET is_read = true'. Resultado: SELECT workspace_notifications total=4234, unread=0.
- **linha 26** Tela de segurança ainda lê a tabela antiga de notificações (vazia): `parcial` → `implementado_errado`. src/components/security/useSecurityData.ts:114 .from('notifications') (sem mudança no delta: git log 110dc341f..HEAD vazio para o arquivo). SQL 2026-12-05: notifications=0 linhas, workspace_notifications=4234. A tela está ligada e lê uma tabela sempre vazia, então o bloco nunca mostra nada.
- **linha 28** elevenlabs-scribe-token sem chave verificavel: `parcial` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 29** elevenlabs-tts sem chave verificavel: `parcial` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 44** Tela de preferências espera atualização em tempo real que nunca chega: `nao_iniciado` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 48** Migration 20260601152818 nao aplicada/registrada: `parcial` → `implementado_errado`. O arquivo supabase/migrations/20260601152818_92f1b6c8-885c-48aa-a3c7-3e696a0530f5.sql está no repo. SQL 2026-12-05: a versão 20260601152818 não está em schema_migrations e pg_indexes idx_workspace_notifications_search = 0. Ou seja, o repo tem uma migration sem efeito em produção.
- **linha 58** Secrets RESEND_API_KEY / TWILIO_* configurados: `nao_verificavel` → `parcial`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

## orcamentos-quotes (`dominios/orcamentos-quotes.md`)

- **linha 1** Alçada de aprovação de desconto (approval_required_above) nunca ligada ao app: `nao_iniciado` → `parcial`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 2** CHECK de order_items ainda diverge do trigger de subtotal: `nao_iniciado` → `resolvido`. SQL ao vivo: pg_get_constraintdef(order_items_subtotal_match) = CHECK (subtotal = round(quantity*unit_price + COALESCE(personalization_cost,0) - COALESCE(discount_amount,0), 2)); migrations 20261130020002 e 20261201043221 no ledger (delta-prod-migrations.txt).
- **linha 3** Orçamento de kit nunca executado ponta a ponta com usuário real: `nao_iniciado` → `parcial`. e2e/flows/06b-kit-quote-end-to-end.spec.ts criado em 65912775 (2026-12-01, #4371) chama create_kit_quote_transactional de verdade, mas é opt-in (E2E_ALLOW_PROD_KIT_QUOTE=1, linhas 12-17) e nunca rodou: SQL SELECT count(*) FROM kit_quote_requests = 0.
- **linha 4** Sem trigger BEFORE DELETE protegendo orçamento aprovado/convertido: `nao_iniciado` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 5** Trigger de banco que valide transições de status de orçamento: `nao_iniciado` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 6** Preço de orçamento regular sem validação servidor contra catálogo: `parcial` → `resolvido`. SQL: create_quote_transactional e update_quote_transactional chamam fn_quote_assert_server_price (prosrc); as variantes *_with_discount_approval_transactional delegam a elas; migrations 20261130013904 e 20261202134500 no ledger; app usa essas RPCs (src/services/quoteService.ts:229-233,330-334).
- **linha 7** Preço/lote/estoque do orçamento de kit validados só no cliente: `parcial` → `resolvido`. SQL: create_kit_quote_transactional chama fn_kit_quote_assert_server_price (prosrc); 20261128220000, 20261201060002 e 20261202033000 no ledger; app chama a RPC em src/pages/kit-builder/useKitBuilderQuote.ts:449.
- **linha 22** QuotesKanbanPage não trata erro de carregamento: `nao_iniciado` → `resolvido`. src/pages/quotes/QuotesKanbanPage.tsx:27 lê error/fetchQuotes de useQuotes e :186-191 renderiza EmptyState variant='error' (data-testid quotes-kanban-error); teste src/pages/quotes/__tests__/QuotesKanbanPage.error.test.tsx (commit 3d44b91f).
- **linha 26** Tabela de transições de status de quotes + teste SQL não estão no CI: `nao_iniciado` → `implementado_errado`. Commit 8d92c2b0 trouxe supabase/migrations/20261203190000_quotes_status_transitions_guard.sql + tests/db/quote-status-transitions-guard.test.ts (coletado pelo vitest, include tests/**). Mas a migration NÃO está no ledger de produção (SQL schema_migrations sem 20261203190000; MIGRATIONS_SYNC_LOG.md:3257 'pendente') e o teste compara o TS com esse arquivo não aplicado, não com fn_quotes_enforce_immutability, que é quem vale em produção. tests/sql/quote-status-transitions segue fora de qualquer workflow (grep em .github/workflows = 0).
- **linha 28** Trocar getPublicUrl do PDF da proposta por createSignedUrl: `nao_iniciado` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 30** Arredondamento monetário do orçamento de kit em float: `parcial` → `resolvido`. src/lib/money.ts (toCents/roundMoney/sumMoney) criado em cb7a59f1 (#4434) com paridade a round(numeric,2) e 16 testes em src/lib/__tests__/money.test.ts; src/lib/kit-builder/money.ts vira fachada; grep Math.round em src/lib/kit-builder/price-calculator.ts = 0.
- **linha 37** Técnicas: lista lê uma tabela e mutações escrevem em outra (F11): `parcial` → `implementado_errado`. src/hooks/tecnicas/useTecnicasList.ts:77,152,171 table:'tecnica_gravacao' contra src/hooks/tecnicas/useTecnicaMutations.ts:22,41,59,78 table:'personalization_techniques' — tela usada, edição dá toast de sucesso e não aparece na lista nem muda o preço (sem efeito real).
- **linha 38** Workflow e2e-quotes.yml desativado / com teste duplicado: `parcial` → `resolvido`. .github/workflows/e2e-quotes.yml:80-146 matriz sem nenhum spec 04c*/04ck (grep '04c' = 0); estado 'active' via gh api registrado na revalidação de 02/12 (_p1-revalidado-2026-12-02.md, item 38).
- **linha 50** Rastreio 'visualizado' do orçamento e tabela quote_approval_tokens nunca alimentada: `orfao` → `implementado_errado`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 58** Deduplicar round2 (8 definições em produção): `nao_iniciado` → `parcial`. cb7a59f1 criou src/lib/money.ts (roundMoney) e trocou o round2 local de QuoteItemsTable.tsx; git grep de definições round2 em src agora = 7 (LogoSizeControls.tsx:40, currency-input.tsx:22, quoteHelpers.ts:17, format.ts:44, freight/units.ts:69, logic/quotes/calculations.ts:15, orderService.ts:51); sem regra ESLint.
- **linha 60** Dinheiro em centavos/decimal no front (ou ADR): `nao_iniciado` → `parcial`. src/lib/money.ts (cb7a59f1) trabalha em centavos inteiros e é usado por QuoteItemsTable.tsx e QuoteTotalsSummary.tsx; demais caminhos (quoteHelpers, calculations) seguem em float+round2 e não há ADR em docs/adr.

- **linha 42** /admin/limites-desconto sem link: `orfao` → `resolvido`. Fix nesta sessão (2026-12-12, PR #4989): src/components/layout/SidebarReorganized.tsx ganhou o item de menu 'Limites de desconto' → /admin/limites-desconto (adminOnly: true), logo após 'Datas comemorativas'. Antes só havia acesso indireto via /admin/aprovacoes-desconto.
- **linha 44** Cartão de prazo de produção (ProductionLeadTimeCard + useProductionLeadTime) nunca montado no orçamento: `orfao` → `resolvido`. Verificação desta sessão (2026-12-12): o card já está montado em src/pages/quotes/QuoteBuilderPage.tsx:587 via QuoteProductionLeadTimeSection.tsx. Evidência da auditoria (20/11) estava defasada.
- **linha 48** DiscountApprovalQueue órfão (351 linhas) escreve status de orçamento sem o caminho único: `orfao` → `parcial`. Verificação desta sessão (2026-12-12): o componente DEIXOU de ser órfão — src/pages/admin/DiscountApprovalsPage.tsx (nova rota /admin/aprovacoes-desconto, acessível via badge no header) importa e monta <DiscountApprovalQueue /> (linhas 12, 34; comentário próprio do arquivo confirma: "estava pronta no repositório e nunca era montada"). MAS o bug técnico citado pela auditoria segue real e não corrigido: src/components/admin/DiscountApprovalQueue.tsx:144-163 ainda faz dois .update() diretos (discount_approval_requests e quotes) sem guarda de concorrência no banco (sem .eq('status','pending'), sem lock), enquanto a RPC pronta e já em produção respond_discount_approval_transactional (supabase/baseline, FOR UPDATE + optimistic locking + idempotência) resolveria isso. Não corrigido nesta sessão por ser fluxo financeiro sensível sem possibilidade de teste E2E autenticado nesta sessão — fica como achado documentado para decisão do dono, não como remoção (a peça deixou de ser código morto).

## outro (`dominios/outro.md`)

- **linha 2** Editor de Workflows de IA (/admin/workflows) sem persistência: `parcial` → `implementado_errado`. src/components/workflows/WorkflowCanvas.tsx:53-60 continua com useState + crypto.randomUUID como única fonte de estado. grep supabase|invoke|localStorage|useMutation|useQuery|from( em src/components/workflows/*.tsx e AdminWorkflowsPage.tsx: 0 ocorrências. A rota continua ativa em src/routes/admin-routes.tsx:137 e o menu em SidebarReorganized.tsx:355. SQL em produção: information_schema.tables ILIKE '%workflow%' = null. git log 110dc341f..HEAD nesses caminhos: 0 commits. A tela está no ar, mostra 'Ativo' e não grava nem executa nada.
- **linha 6** Deduplicar round2 e módulos de formatação: `nao_iniciado` → `parcial`. O commit cb7a59f1 (#4434) criou src/lib/money.ts como utilitário monetário único (toCents/fromCents), já importado por QuoteItemsTable.tsx e QuoteTotalsSummary.tsx. QuoteItemsTable.tsx deixou de definir round2. Ainda restam 7 definições de round2: currency-input.tsx:22, LogoSizeControls.tsx:40, quoteHelpers.ts:17, orderService.ts:51, freight/units.ts:69, lib/format.ts:44 e logic/quotes/calculations.ts:15. format.ts e format-utils.ts continuam coexistindo.
- **linha 41** Remover os 5 componentes mortos: `parcial` → `resolvido`. Os 2 arquivos restantes agora têm consumidor real. KitVariantsManager é importado e renderizado em src/components/kit-builder/KitCollaborationDialog.tsx:9,38, que KitBuilderHeader.tsx monta (commit b2cede3d, #4214). PriceHistoryChart é carregado por lazy import em src/pages/products/product-detail/ProductPriceHistorySection.tsx:6-7,30, que ProductDetail.tsx monta (commit 04af1322, #4209). A evidência da auditoria estava defasada.
- **linha 49** Uso de realtime subscriptions no front: `parcial` → `implementado_errado`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

- **linha 53** Componente admin sem consumidor: SellerDiscountLimitsPanel.tsx: `orfao` → `resolvido (removido)`. Confirmado nesta sessão (2026-12-12): nenhum importador em src (só o próprio arquivo). Comparação funcional byte-a-byte contra src/pages/admin/SellerDiscountLimitsAdminPage.tsx (a tela real, linkada no menu desde a mesma PR que resolveu a linha 42 acima): mesma query (user_roles role='vendedor' + profiles + seller_discount_limits) e mesmo upsert, mas a página ativa é estrito superset — também cobre approval_required_above, notes, métricas de impacto e fila de solicitações excedidas, e já invalida a queryKey antiga ('seller-discount-limits') ao salvar. Arquivo removido por ser 100% superado, não parcial.
- **linha 57** Componente admin órfão DiscountApprovalQueue e seu filtro: `orfao` → `parcial`. Mesma verificação da linha 48 (orcamentos-quotes.md) acima: o componente e seu DiscountApprovalFilterBar.tsx deixaram de ser órfãos (montados em DiscountApprovalsPage.tsx), mas não foram "removidos ou plugados" no sentido simples da recomendação original — foram plugados, e o bug de guarda de status seguiu pendente.

## testes-qa-e2e (`dominios/testes-qa-e2e.md`)

- **linha 1** 15 fluxos E2E P0 bloqueados por tela de degradação inexistente: `nao_iniciado` → `parcial`. f90629c4 (2026-12-04, #4428) ativou testes: e2e/flows/p0/01-auth-recovery.spec.ts hoje 4 test() ativos/1 skip (:24,:37,:50,:56, usam Sel.app.toast e /produtos); 03-quote-blocked.spec.ts 1 ativo (:18 crm-db-bridge 503)/2 skip. 02=3 skip/0, 04=3 skip/0 (+2 expect(true)), 05=4 skip/0. data-testid app-error-banner: 0 ocorrências em src/. Nenhum workflow ativo roda e2e/flows/p0.
- **linha 2** CONS E25+E26 — RLS usuário B não abre kit de A + duas abas/autosave: `nao_iniciado` → `parcial`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 5** E2E autenticado completo do Kit Maker até o orçamento (dois percursos): `nao_iniciado` → `parcial`. 65912775 (#4371, 2026-12-01) criou e2e/flows/06b-kit-quote-end-to-end.spec.ts (itens+caixa → orçamento, confere ledger/itens/total via PostgREST), mas só Fluxo 1 e travado em test.skip(!E2E_ALLOW_PROD_KIT_QUOTE) (:38,:132-134); git grep E2E_ALLOW_PROD_KIT_QUOTE .github = vazio; nenhum spec fluxo 2.
- **linha 7** Percurso completo do Kit Maker (itens e caixa) não testado ponta a ponta: `nao_iniciado` → `parcial`. Mesmo 06b (#4371): Fluxo 1 escrito, nunca executado; SQL prod: select count(*) from kit_quote_requests = 0; git ls-files e2e | grep -iE 'fluxo|06c' = vazio.
- **linha 8** RLS: usuário B não abre kit de A por id direto: `nao_iniciado` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 10** Spec E2E real do Fluxo 1 do Kit Maker: `nao_iniciado` → `orfao`. e2e/flows/06b-kit-quote-end-to-end.spec.ts existe (itens → caixa :172-174 → personalização nenhuma → resumo → orçamento) mas só roda com E2E_ALLOW_PROD_KIT_QUOTE=1 (:38,:132); nenhum workflow define a variável (git grep .github = vazio); e2e-critical-flows/nightly-full não listam o arquivo.
- **linha 14** Testes P0 críticos (webhooks, RLS, edge, integrações, recuperação de login) seguem esqueletos: `nao_iniciado` → `parcial`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 16** Testes reais de banco do Kit Maker não existem: `nao_iniciado` → `parcial`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 30** Fechar a suite verde e travar: `nao_verificavel` → `nao_iniciado`. Verificável que não está travada: ci.yml disabled_manually (wf.txt); workflows ativos só rodam lista fixa (deploy-gates.yml:544 test:ci-core ~70 arquivos; nightly-full.yml:73 test:ci-core:coverage 3 arquivos; static-checks.yml:160 4 arquivos). Nenhum recibo de 'vitest run' completo com exit 0.
- **linha 87** Teste da alçada intermediária de desconto: `nao_iniciado` → `resolvido`. 1b32f408 (#4427, 2026-12-04): src/hooks/__tests__/useQuoteBuilderState.discountBlocking.test.tsx:91-167 (7 casos: acima da alçada marca isDiscountBeyondApproval, entre aprovação e máxima não bloqueia, boundary, handleSaveQuote recusa) e src/pages/admin/__tests__/SellerDiscountLimitsAdminPage.approvalAbove.test.tsx:79-109; approval_required_above lido em useSellerDiscountLimits.ts e discount-approval-guard.ts.
- **linha 88** Teste de acessibilidade (axe) e navegação por Tab do Kit Maker: `nao_iniciado` → `parcial`. 68ea0e20 (#4279) criou tests/a11y/kit-onboarding-tour-a11y.test.tsx (axe :12-27, 2 casos) — só o tour de onboarding; sem teste de Tab nem axe nas telas de itens/caixa/personalização/revisão.
- **linha 247** E27 Um dono para specs de carrinho: `abandonado` → `parcial`. e2e-cart.yml hoje active (wf.txt, 2026-11-29) e roda em push main; gh run list: 2026-12-04 push failure, 2026-12-03 failure x2, 2026-11-29 dispatch failure — reativado mas vermelho em todos os runs.

## testes-qa-e2e-parte-2 (`dominios/testes-qa-e2e-parte-2.md`)

- **linha 253** Toda a familia E2E/visual esta desligada ou dormente: `Abandonado` → `parcial`. Consulta list_workflows de hoje: e2e-cart.yml, e2e-freight.yml, e2e-quotes.yml, e2e-stock.yml e nightly-full.yml voltaram para state=active (updated 2026-11-29T06:52), e o novo e2e-critical-flows.yml (commit 20f7583e, #4245) está active. Continuam disabled_manually: e2e.yml, e2e-focused.yml, visual-tests.yml, pdf-visual-regression.yml, update-snapshots.yml, optimized-image-e2e.yml e mais 15 e2e-*.yml.
- **linha 255** Workflow de E2E do carrinho (e2e-cart.yml) desativado: `Abandonado` → `implementado_errado`. e2e-cart.yml active desde 2026-11-29 (list_workflows), mas as 3 últimas execuções em push na main falharam: 47424945008 (12-04, cart-handoff=failure, cart-delete-popover=cancelled), 47218735345 (12-03) e 47103312153 (12-03). O workflow foi religado sem corrigir os specs (o 'o que falta' pedia corrigir antes).
- **linha 256** e2e-cart.yml: um dono para os specs de carrinho: `Abandonado` → `parcial`. e2e-cart.yml:8-14 dispara em push na main e o workflow está active (list_workflows 2026-11-29). Segue sem pull_request e vermelho (run 47424945008 failure).
- **linha 259** e2e-quotes.yml (matriz) substitui 14 workflows de orçamento: `Abandonado` → `parcial`. e2e-quotes.yml está active (updated 2026-11-29), mas e2e-quotes.yml:12-14 só tem workflow_dispatch. A única execução depois de religar (46249550931, 2026-11-29) terminou em failure em 25 s. Orçamento continua sem E2E em PR ou em push.
- **linha 260** e2e-stock.yml e freight.yml: estoque e frete consolidados: `Abandonado` → `parcial`. e2e-freight.yml active, push na main com success (47424945102, 2026-12-04). e2e-stock.yml active, cron diário, mas falha todo dia: 5/5 runs entre 11-30 e 12-04 com failure. No run 47348628990: filter=success, dashboard=failure, rupture-horizon=failure, future-stock=cancelled. freight.yml continua inexistente.
- **linha 261** e2e.yml: regressão shardada não roda em lugar nenhum: `Abandonado` → `parcial`. nightly-full.yml active (cron 02:43). Roda Playwright sharded 2x (nightly-full.yml:142-152), porém as 5 execuções de 11-30 a 12-04 deram failure (run 47346612851: shard 2 com '21 failed' em replenishment-grid-visual, shard 1 em product-card-badges-visual). e2e.yml segue disabled_manually e a fusão não foi feita.
- **linha 271** E2E Stock filter (admin-stock-search-button) — #3454/#3523: `Não verificável` → `resolvido`. e2e-stock.yml:78-82, suite filter = e2e/admin/stock-search-button.spec.ts + stock-search-race-and-keyboard + stock-filter-switching. O job 'E2E Stock · filter' (145099420686, run 47348628990 de 2026-12-04, schedule na main) terminou em success.
- **linha 273** Falhas E2E pre-existentes em catalog.spec.ts e kit-builder.spec.ts: `Não verificável` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 278** Testes automáticos dos três fluxos de negócio (kit, revista, orçamento) não rodam — faltam workflows a: `Não verificável` → `parcial`. Kit: e2e-critical-flows.yml roda kit-builder.spec.ts com E2E_USER_EMAIL/PASSWORD (linhas 91-96) e está verde na main (47438697646, 19 passed). Orçamento: e2e-quotes.yml só tem dispatch e o último run falhou; e2e/flows/06b-kit-quote-end-to-end.spec.ts (#4371) é opt-in. Revista: e2e-magazine-header.yml segue disabled_manually.
- **linha 304** Migration 20260621212000 nao aplicada/registrada: `Não iniciado` → `implementado_errado`. O arquivo supabase/migrations/20260621212000_fn_qa_orcamento_regression.sql existe no repo. SQL em produção hoje: schema_migrations version='20260621212000' = 0 e pg_proc fn_qa_orcamento_regression = 0. grep -c no MIGRATIONS_SYNC_LOG.md = 0. É migration versionada sem efeito em produção.

## ui-design-a11y-mobile (`dominios/ui-design-a11y-mobile.md`)

- **linha 13** Foco preso e Escape em KitOnboardingTour: `nao_iniciado` → `resolvido`. commit 8ce5b92c (#4260): src/components/kit-builder/KitOnboardingTour.tsx:9 importa FocusTrap, :73-77 listener Escape->finish(), :87-88 role=dialog aria-modal, :92 <FocusTrap active autoFocus returnFocus>; montado em src/pages/kit-builder/KitBuilderPage.tsx:22. A recursão infinita do FocusTrap foi corrigida em 052e528a/212b4d1e (#4312/#4313).
- **linha 16** Kit Maker: botões pequenos demais (<44px) e tabela da Revisão sem legenda: `nao_iniciado` → `implementado_errado`. commit 079c7e33 (#4259): <caption className=sr-only> em KitCompositionCard.tsx:106-108 (ok). Mas o premissa de 20x20 estava errada: button.tsx:40 (já em 110dc341f) size=icon tem min-h-[44px] min-w-[44px], que twMerge mantém junto de h-5 w-5 -> botões já tinham 44px. O fix acrescentou before:absolute before:inset-[-12px] (SelectedItemsBadges.tsx:142,155,166) em botões separados por gap-0.5 (:138), criando áreas de toque sobrepostas de ~10px entre '−', '+' e 'remover'.
- **linha 18** Kit Maker: componentes novos nunca passaram por teste de acessibilidade (axe): `nao_iniciado` → `parcial`. commit 68ea0e20 (#4279): tests/a11y/kit-onboarding-tour-a11y.test.tsx (axe em 2 passos do tour). Único componente do Kit Maker com axe; ItemSelector, BoxSelector, KitSummary, PersonalizationConfig etc. seguem sem axe.
- **linha 33** Armadilha de foco em VoiceSearchOverlay (Escape parando captura): `parcial` → `resolvido`. commit 42b1f26b (#4261): src/components/search/VoiceSearchOverlay.tsx:19 importa FocusTrap, :88-89 Escape->onClose(), :220-221 role=dialog aria-modal, :245 <FocusTrap active={isOpen} autoFocus returnFocus>.
- **linha 40** Kit Maker: confete dispara a cada recálculo, não só quando o kit fica pronto: `parcial` → `resolvido`. commit ed8199fe (#4277): src/hooks/kit-builder/useKitBuilderPageState.ts:288-293 kitBecameValidRef; isNewlyValid = isValid && !ref.current; retorna se não for transição, se itens=0 ou prefers-reduced-motion; confetti só em :294.
- **linha 147** Confete a cada recálculo: `parcial` → `resolvido`. Mesmo fix da linha 40: useKitBuilderPageState.ts:288-300 (guarda de transição + reduced-motion); teste tests/hooks/useKitBuilderPageState.quantity.test.tsx alterado no commit ed8199fe.
- **linha 76** Sidebar: 4 arquivos de teste com describe.skip/it.skip: `abandonado` → `parcial`. commit 23dcd58e (#4280) reabilitou SidebarFocusVisible.test.ts (comentário :9 'REABILITADO 2026-11-30'). Seguem skip: SidebarNavGroup.harmony.test.tsx:112,150,187; SidebarNavGroup.collapse.test.tsx:168,218,248; SidebarNoShadow.test.ts:43.

## Reconferência dos 204 itens dados como resolvidos

- **linha 56** Orçamentos: alçada de aprovação de desconto (approval_required_above) ligada ao app: `resolvido` → `implementado_errado`. SQL prod: SELECT proname FROM pg_proc WHERE prosrc ILIKE '%approval_required_above%' devolve [] (nenhuma função do banco lê a coluna). fn_quotes_validate_discount (trigger trg_quotes_validate_discount) compara só com max_discount_percent e aceita qualquer pedido aprovado em discount_approval_requests. A PR #4427 (1b32f4088) só mexeu no front: src/hooks/quotes/useSellerDiscountLimits.ts:59-81, useQuoteBuilderState (isDiscountBeyondApproval), SellerDiscountLimitsAdminPage.tsx:84-193.
- **linha 61** Orçamentos: preço do orçamento normal validado no servidor contra o catálogo: `resolvido` → `implementado_errado`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 62** Orçamentos/Kit: preço/lote do kit validado no servidor (fn_kit_quote_assert_server_price): `resolvido` → `implementado_errado`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 41** tests/p0/webhooks-resilience.test.ts: 9 testes P0 de webhooks: `resolvido` → `parcial`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

## Regras de negócio × código × banco

- **linha 0** Auditoria código×schema (11-GLOSSARIO): 42 lacunas de RLS em ~30 tabelas (collections, user_onboarding, seller_carts, expert_*, mockup_drafts, supplier_settings etc.): `NÃO VERIFICADO (inconsistência)` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 0** Auditoria: 56 funções SECURITY DEFINER sem search_path: `NÃO VERIFICADO` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 0** Auditoria: 30 RPCs 'não definidas' (fn_get_rupture_alerts, admin_active_sessions, fn_revoke_sessions_on_deactivate, send_digest_notification etc.): `NÃO VERIFICADO` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 0** Auditoria: 164 colunas 'inexistentes' (quotes.parent_quote_id/version/freight_plan, quote_items.personalization_config, discount_approval_requests.*, collections.share_token etc.): `NÃO VERIFICADO` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 0** Lacuna: quotes.status sem CHECK: `NÃO VERIFICADO` → `resolvido`. SQL: CHECK valid_quote_status com 10 valores, mais o trigger trg_quotes_immutability (matriz de transição) igual a QUOTE_VALID_TRANSITIONS em src/lib/quote-status-config.ts:120-131.
- **linha 0** Regra manual §4/§6: partições 2027 de supplier_products_raw_history (E016): `ALERTA CRÍTICO / pendente` → `resolvido`. SQL pg_inherits: 12 partições p2027_01..p2027_12; o cron supplier-history-partition-maintenance (fn_ensure_history_partitions(3)) está ativo.
- **linha 0** Regra manual §9: schemas sem migration e migration 20260716000055 fora do ledger (E046): `dúvida em aberto` → `resolvido`. A migration 20260716000055 está em schema_migrations (count=1). Os 5 schemas são criados em supabase/migrations/20260512000000_bootstrap_missing_application_schemas.sql.
- **linha 0** quote_comments: tabela, RLS, trigger e RESTRICT (decisão do PO de 20/11): `tabela não existe (auditoria)` → `resolvido`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

## Docs novos catalogados depois de 28/11

- **linha 0** Descobrir quem mudou a política de Actions para local_only em 01/12 (audit log do GitHub): `novo` → `nao_verificavel`. POSTMORTEM_2026-12-02_ACTIONS_LOCAL_ONLY.md, passo 2; _ordem.md 'Esperando você' item 4. A API de /actions/permissions devolve 403 por este proxy e o audit log não tem API. Só o dono consegue ver. (P2)
- **linha 0** Vazamento de leitura entre organizações: SELECT auto-referente em attribute_definitions, attribute_groups e material_variations (20261130011644 + preencher user_organizations): `novo` → `parcial`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.
- **linha 0** Decidir se a divergência approved/converted→expired fica no banco ou no front (fn_quotes_enforce_immutability × QUOTE_VALID_TRANSITIONS): `novo` → `nao_iniciado`. _achados-2026-12-02.md, seção 'Divergência que decidi NÃO mexer'. src/lib/quote-status-config.ts:126-127 tem approved:['converted'] e converted:[]. O prosrc vivo de fn_quotes_enforce_immutability aceita 'expired'. Ninguém registrou decisão do dono. (P3, decisão)
- **linha 0** Nightly Full CI e E2E Stock voltaram a rodar e falham todo dia: `novo` → `implementado_errado`. METRICAS_SEMANAIS.md (11-30): 100% de falha. gh run list hoje: nightly-full.yml falhou em 11-30, 12-01, 12-02, 12-03 e 12-04; e2e-stock.yml falhou nas mesmas datas. A auditoria os dava como disabled_manually (testes-qa-e2e-parte-2.md:18-19), mas eles rodam e falham sem ninguém olhar. (P2)
- **linha 0** tests/p0/README.md diz que crm-db-bridge foi descomissionada, mas ela está ativa: `novo` → `implementado_errado`. tests/p0/README.md (delta) diz 'crm-db-bridge / external-db-bridge, removidas do sistema'. Só external-db-bridge/index.ts:2 é DECOMMISSIONED 410. crm-db-bridge/index.ts está ativa (breaker, credentials, AAL) e src/lib/crm-db.ts a usa (o próprio commit f90629c4 a chama de 'ponte viva'). Com isso tests/p0/edge-functions-failing.test.ts:189 e :202 (crm-db-bridge) ficam em it.skip com motivo falso. (P3)

## Issues abertas, TODO/skip novos, crons e lints

- **linha 0** Suíte nightly-full religada em 29/11 e vermelha todos os dias, sem issue de alerta: `novo` → `implementado_errado`. GitHub API: workflows/nightly-full.yml state=active desde 2026-11-29T09:52; nenhum sucesso nas últimas 30 execuções; falhou em 12-01, 12-02, 12-03 e 12-04 (run 47346612851). Logs dos jobs: 'A snapshot doesn't exist ... e2e/catalog/product-card-badges-visual.spec.ts-snapshots/product-card-{mobile,tablet,desktop}-chromium-authed-linux.png' e '...replenishment-grid-visual.spec.ts-snapshots/loading-state-mobile-360-chromium-authed-linux.png' (baseline linux nunca commitado); replenishment-grid-visual.spec.ts:52 'element(s) not found'; 3º job 'expect(received).toBeLessThanOrEqual'. Nenhuma issue aberta sobre o nightly-full. P2
- **linha 0** Drill trimestral de recuperação de desastre (Q4/2026) não executado (issue #2584): `novo` → `nao_iniciado`. docs/DISASTER_RECOVERY.md:76 exige 'Teste de restore pelo menos 1×/trimestre'; issue #2584 aberta pelo dr-drill-reminder em 2026-10-26, sem comentário e sem registro de execução; o doc foi atualizado pela última vez em 2026-10-02 (linha 3). A auditoria só tem itens vizinhos (PITR não verificável, RTO, rollback não cronometrado), não o drill do trimestre. P2
- **linha 0** 2 RPCs do pipeline de fornecedores acima do SLO de 500 ms (issue #4274): `novo` → `nao_iniciado`. pg_stat_statements hoje: fn_spot_direct_prices_gold com 256 chamadas, média de 10.573 ms (dp 1.650); fn_process_raw_v2 com 10 chamadas, média de 15.754 ms. Chamadas via PostgREST, sem chamador em src/ nem em supabase/functions (grep vazio) e sem cron.job (SELECT vazio), ou seja, vêm de fora (n8n). A auditoria só tem a linha 471 ('rodar pgss-slo-check'), não a correção. P3
- **linha 0** Gerador de lints (branch contexto) marca como ALTA uma view que já tem security_invoker: `novo` → `implementado_errado`. Evidência técnica omitida (repositório público); versão completa entregue ao dono em privado.

## Revalidacao 2026-12-13 (deploys de edge e provas ao vivo em producao)

- **linha 33** Desativar usuario nao derruba sessoes: `implementado_errado` -> `resolvido`. A edge `manage-users` revoga via `fn_revoke_sessions_on_deactivate` e agora devolve `sessions_revoked`; a UI passou a avisar quando a revogacao falha (antes mostrava "atualizado com sucesso"). Prova ao vivo em producao com `BEGIN ... ROLLBACK`: caller admin, alvo com 18 sessoes -> `{"revoked": true, "sessions_found": 18}` e 18 refresh tokens `revoked`; ROLLBACK restaurou tudo. `manage-users` v285 deployada em 2026-12-13 01:14 UTC.
- **linha 24** S14 dois editores salvam a mesma revisao (Kit Maker): `implementado`. `save_custom_kit_atomic` trava por `revision` e deduplica por `request_id`. Prova ao vivo com `BEGIN ... ROLLBACK`: editor A salva rev 0 -> rev 1; editor B salva com rev 0 antiga -> erro `Kit was changed or is no longer accessible` (40001) e o kit segue em rev 1; mesmo `request_id` reenviado devolve o mesmo kit (1 linha em `custom_kits`, 1 em `kit_save_requests`).
- **anexo B linha 7 / 143 / 301 / 304 / 307** Edges mergeadas e nao publicadas: `resolvido`. 18 edges desatualizadas deployadas em 2026-12-13 01:13-01:15 UTC (sync-quote-bitrix v295 com o dedupe de deal do Bitrix, manage-users v285, step-up-verify v290, bitrix-sync v282, webhook-dispatcher v318, process-queue v314, kit-ai-builder v305, entre outras).
- **anexo B linha 65** `get_app_health_summary` lendo `app_vitals` inexistente: `resolvido`. A tabela existe em producao e a RPC responde `jsonb` com claims de admin.

## Revalidacao 2026-12-13 (favoritar fora do catalogo)

- **anexo B linha 93** Favoritar pelo card ignora as listas do servidor: `implementado_errado` -> `resolvido`. Alem do `onFavoriteAdd` do catalogo, `useEntitySelectionMode`/`useFiltersSelectionMode` (favoritar selecionados) e `ProductQuickActionsFAB` (cards leves de novidades/reposicao e QuickView) gravavam apenas no localStorage. Agora usam `useFavoriteBulkAdd`, que grava em `favorite_items` na lista padrao (`ensure_default_favorite_list`) com `onConflict: list_id,product_id,variant_id` e mantem o store local como estado visual; a UI avisa quando a nuvem falha. Prova em producao com `BEGIN ... ROLLBACK` sob `SET LOCAL ROLE authenticated` e claims de usuario real: a RPC devolveu a lista padrao e o INSERT passou pela RLS `fi_insert_own` (1 linha; ROLLBACK).

## Revalidacao 2026-12-13 (testes dos hooks de dinheiro e MOQ do orcamento)

- **anexo A linha 18** Docs de QA dos hooks sem teste: `nao_iniciado` -> `implementado`. `docs/qa/hooks-sem-teste.md` inventaria os arquivos de `src/hooks/quotes` e a cobertura; entraram `__tests__/stalePriceGuard.test.ts`, `__tests__/discountApprovalGuard.test.ts` e `__tests__/useQuoteBuilderCalcs.test.tsx` (17 casos). `npx vitest run src/hooks/quotes` -> 34 arquivos, 327 testes verdes; `tsc` e `eslint` limpos.
- **anexo A linha 0 (MOQ no orcamento comum)** `parcial` -> `implementado`. Cliente bloqueia no envio nao-rascunho (`findItemsBelowMinQuantity`, `src/lib/validations/quoteSchema.ts:138`, com teste) e o servidor tem `trg_quote_items_assert_moq` (migration `20261210003000`). Prova ao vivo em producao com `BEGIN ... ROLLBACK`: qty 10 (minimo 10) inseriu; qty 1 falhou com `23514` e a mensagem `Quantidade 1 abaixo da quantidade minima de venda (10)`. Residual: o trigger e BEFORE INSERT only, entao UPDATE de item existente nao e revalidado no servidor (a edicao passa pelo mesmo `handleSave`, que valida no cliente).

## Revalidacao 2026-12-13 (duplicar kit no Kit Maker)

- **anexo A linha 60** Kit Maker: duplicar kit direto na tabela: `parcial/codigo` -> `parcial/decisao`. O payload
  herda os valores da linha `custom_kits` lida (RLS do dono), nao de input do usuario; o "preco vindo do navegador"
  do catalogo original nao se aplica a este fluxo. O que falta e RPC de duplicacao (nao existe em producao:
  `pg_proc` so tem `magazine_duplicate_atomic` e `magazine_duplicate_v2`), item de migration.

## Revalidacao 2026-12-13 (anexo B: transformers, toque de 44px, painel de seguranca)

- **anexo B Linhas 15/50/84** transformer lendo `products.allowed_variant_ids`: `implementado_errado` -> `resolvido`
  (`product_kit_components.allowed_variant_ids` via `allowed-variants.ts`).
- **anexo B linha 16 (ui)** toque de 44px sobreposto no Kit Maker: `implementado_errado` -> `resolvido` (PR #4908).
- **anexo B (notificacoes)** painel de seguranca lendo `notifications`: `implementado_errado` -> `resolvido` (PR #4984).

## Revalidacao 2026-12-13 (alcada no banco, cron de notificacao, bucket de mockup)

- **anexo A linha 34** Reforco da alcada no banco: `nao_iniciado` -> `resolvido` no percentual. Producao tem
  `fn_quotes_validate_discount_amount` e `quote_discount_approval_threshold` lendo `approval_required_above`
  (migration `20261206030000_alcada_maxima_desconto_no_servidor.sql` aplicada). O recorte por valor em reais
  continua pendente e depende de `20261221100000_alcada_desconto_por_valor.sql`, ainda retida.
- **process-queue forcando todas as notificacoes como lidas**: `implementado_errado` -> `resolvido` (PR #4562,
  `f19092a947`). O handler atual confirma entrega via `confirm_notifications_dispatched`
  (`supabase/functions/process-queue/index.ts:54-62`) e nunca escreve `is_read`; o "lido" agora e do usuario no
  sino.
- **anexo A linha 29 / storage** mockup gravando em bucket publico `mockup-assets`: `implementado_errado` ->
  `resolvido`. `storage.buckets` em producao tem `mockup-assets` com `public = false`, e
  `src/lib/mockup-storage.ts:13` centraliza o bucket com URLs assinadas (`createSignedUrls`, linha 58);
  `QuoteItemMockups.tsx:4` documenta que o item guarda o caminho, nao a URL crua.

## Correcao de escopo 2026-12-13 (cotacao de frete)

- **anexo A linhas 406 e 230** "Botao cotar frete no QuoteBuilder" e "lado Loggi do POST /freight-quote":
  confirmados `nao_iniciado`. Nao existe edge `freight-quote` em `supabase/functions` e nenhuma ocorrencia de
  "cotar frete" em `src`; o que existe hoje e `src/components/freight-plan/*` (plano, mix e prazo de producao),
  que nao cota preco. Depende de credencial de transportadora, entao fica para o dono escolher o provedor.

## Revalidacao 2026-12-13 (suites P0, CSP e timeout de webhook)

- **anexo A linha 190** `tests/p0/webhooks-resilience.test.ts` (9 testes P0 em skip/todo): `parcial` -> `resolvido`.
  Hoje sao 25 casos ativos + 1 todo e rodam verdes (`npx vitest run tests/p0/webhooks-resilience.test.ts` ->
  25 passed, 1 todo), incluindo idempotencia, HMAC e o handler real de `sync-quote-bitrix`.
- **anexo A linha 205** `tests/p0/external-integrations.test.ts` (8 testes P0): `nao_iniciado` -> `resolvido`.
  O arquivo hoje e `tests/p0/external-integrations.test.tsx`, com 12 casos ativos (external-db-bridge, cnpj-lookup,
  elevenlabs-tts, PriceFreshnessBadge, GalleryVideoPlayer) e roda verde.
- **anexo A linha 228** CSP liberando `cdn.gpteng.co`: `nao_iniciado` -> `parcial`. `vercel.json` nao cita mais o
  CDN, entao a CSP nao libera; ainda existem 5 pastas `supabase/functions/test-*` no repositorio.
- **anexo A linha 229** fetches externos sem timeout: `nao_iniciado` -> `resolvido`. As duas entregas de
  `webhook-dispatcher` agora usam `AbortSignal.timeout(WEBHOOK_FETCH_TIMEOUT_MS)` de 10s
  (`supabase/functions/webhook-dispatcher/index.ts:39,196,374`), com guarda em
  `tests/p0/webhook-dispatcher-timeout.test.ts`; as edges com interface ja usavam `fetchWithBreaker`.

## Revalidacao 2026-12-13 (alertas, rollback de edge, bitrix e XBZ images)

- **anexo A linhas 358/359** alertas de uptime/CI para o dono: `nao_iniciado` -> `parcial`. Existe Slack na falha do
  `prod-health` (`.github/workflows/prod-health.yml:161-173`) e crons de saude de dados (`pipeline-health-check-4h`,
  `spot-health-check-daily`, `color-health-daily`), mas nao ha monitor de uptime nem canal WhatsApp/e-mail ao dono.
- **anexo A linha 232** rollback de edge function: confirmado `nao_iniciado` — nenhum workflow de rollback existe.
- **anexo B (P3)** `bitrix-sync` `get_sync_logs`: confirmado, e pior que o relatado — `sync_logs`, `bitrix_sync_logs`,
  `bitrix_clients` e `bitrix_deals` nao existem em producao (42P01). Fica bloqueado na decisao do CRM oficial.
- **anexo B (P3)** `xbz-image-uploader`: `implementado_errado` -> `obsoleto`. Esqueleto `not_implemented`, tabela
  inexistente, sem cron chamando; o pipeline real e o cron 327 `xbz-image-cycle` -> `fn_xbz_run_image_cycle(50, 0)`.

## Revalidacao 2026-12-13 (storage, Magic Up e midia XBZ)

- **anexo A linha 339** midia XBZ: `parcial` -> `resolvido`. `xbz_gallery_staging` tem 18.624 linhas, 18.594 com
  `cloudflare_image_id`; cron 327 `xbz-image-cycle` roda `fn_xbz_run_image_cycle(50, 0)` a cada 15min.
- **anexo A linha 349** Magic Up em base64: `resolvido` — nenhuma coluna `%base64%` no banco, nenhuma tabela
  `magic_up_creatives`.
- **anexo A linhas 350/372/380** buckets: `resolvido` — 11 buckets em producao, todos `public = false`
  (`mockup-assets`, `mockup-art-files`, `art-files`); URLs assinadas em `src/lib/mockup-storage.ts:58`.

## Revalidacao 2026-12-13 (inventario de autorizacao das edges)

- **anexo A linha 221** gate de autorizacao: `parcial` -> `resolvido` no inventario. Novo teste
  `tests/security/edge-authz-inventory.test.ts` (2 casos) cobre as 116 pastas de `supabase/functions`: toda categoria
  diferente de `public` precisa de primitiva de auth reconhecida no `index.ts`, e toda edge precisa estar no manifesto.
  Rodado: 2/2 verde; `tsc -p tsconfig.app.json` 0 erros; eslint 0 problemas.

## Revalidacao 2026-12-13 (relatorio agendado e artefatos da raiz)

- **anexo A linha 363** relatorio agendado: `parcial` -> `resolvido`. `send-scheduled-reports` passou a lancar erro
  quando o provider nao esta configurado, em vez de marcar `last_sent_at`/`sent`. Teste novo
  `tests/p0/scheduled-reports-nao-falso-enviado.test.ts` (2 casos verdes).
- **anexo A linha 410** artefatos mortos: `resolvido` — scripts removidos na PR #5003 (`d2c7b80d2c`) e
  `src/pages/products/ProductMatchPage.tsx` sem mock/`import.meta.env.DEV`.

## Revalidacao 2026-12-13 (webhooks de orcamento)

- **anexo A linha 192** webhooks de orcamento: `parcial`. A funcao `dispatch_quote_webhook_event()` ja existia completa
  em producao, mas sem trigger em `quotes` (so em `kit_share_tokens`). Migration nova
  `20261223140000_webhook_quote_event_trigger.sql`, validada em Postgres 15 descartavel (created/sent, sem enfileirar
  em update sem mudanca de status). Aguarda aplicacao em producao (DDL).

## Revalidacao 2026-12-13 (fila de webhooks de saida e Web Push)

- **anexo A linha 361** envio/reenvio de webhooks de saida: `nao_iniciado` -> `parcial (codigo + migration)`. Medido em
  producao que `fn_process_webhook_outbox_batch(int)` existe e o segredo `WEBHOOK_DISPATCHER_SECRET` esta no vault
  (44 chars), mas nenhum dos 7 `cron.job` de webhook a executa. Migration nova
  `20261223140100_webhook_outbox_cron.sql` agenda `webhook-outbox-processor` a cada 2 min por `fn_cron_safe_run`.
  Validada em Postgres 15 descartavel: aplica limpa e e idempotente. Aguarda aplicacao em producao (DDL).
- **anexo A linha 362** Web Push/VAPID: `parcial` -> `decisao (credencial)`. Zero tabelas `%push%`/`%subscription%` no
  schema public e zero segredos VAPID no vault: nem a base do recurso existe. Depende de decisao do dono.
- **anexo A linha 364** fila `webhook_outbox` desligada: `decisao` -> `parcial (codigo + migration)`, mesma causa da
  linha 361; com a trigger da `20261223140000` o caminho evento -> outbox -> dispatcher fica fechado apos aplicar.

## Revalidacao 2026-12-13 (reprocessamento de callback do CRM)

- **anexo A linha 29** `crm-callback-reprocess` com logica duplicada: `nao_iniciado` -> `resolvido`. A copia local
  `buildQuoteUpdates` divergia da RPC `fn_apply_crm_callback` (em `sent_to_client` sobrescrevia `sent_at`, que o banco
  preserva). A edge agora chama a RPC, igual a `receive-crm-callback`. Guarda em
  `tests/security/crm-callback-mapeamento-unico.test.ts` (3 casos verdes).

## Revalidacao 2026-12-13 (observabilidade de edge e skips de E2E)

- **anexo A linha 10 (infra)** erros de edge no Sentry: `parcial` -> `decisao (credencial)`. 0 ocorrencias de
  `captureException`/`reportEdgeError` nas edges; `createEdge.ts:134` so faz `console.error`; nenhum
  `SENTRY_DSN`/`GLITCHTIP_DSN` no vault (17 segredos) nem no repo.
- **anexo A linha 21 e 23 (testes)** skips de E2E: `parcial` -> `decisao (ambiente)`. Recontados 23 `test.skip(` em
  `e2e/`, sendo 21 condicionais de ambiente e so 2 incondicionais legítimos (`smoke.spec.ts:29` sem credencial e
  `visual/preview-button.spec.ts:112` harness sem `quote-timeline`).

- **anexo A linha 9 (orcamentos)** botao "cotar frete" no QuoteBuilder: `nao_iniciado` -> `decisao (integracao)`. Nenhuma
  integracao de transportadora no repositorio (0 ocorrencias em `src/` e `supabase/functions`); existe so o calculo
  interno de volumes/peso (`useFreightPlan`, `shippingBoxService`, `freight_settings`).

## Revalidacao 2026-12-13 (fotos do catalogo e fila XBZ)

- **anexo A linha 19** fila de upload XBZ: `parcial` -> `resolvido`. 18.624 linhas, 18.594 `uploaded` (99,84%); cron
  `xbz-image-cycle` com as 5 ultimas execucoes `succeeded`. Os 27 `pending` sao de produtos inativos (filtro
  `p.is_active=true` do `fn_xbz_dispatch_image_batch`) e os 3 `error` tem `source_url` em 404 na origem.
- **anexo A linha 11** cobertura de imagem: permanece `pendente`, agora classificado como `dados`. 844 de 8.098 produtos
  ativos sem foto (era 841 em 28/11); `product_images` com 73.104 linhas. Recuperar exige coleta na origem.

## Revalidacao 2026-12-13 (fila de fotos XBZ)

- **anexo A linha 19** (dominio catalogo): `parcial` -> `resolvido`. 18.624 linhas em `xbz_gallery_staging`,
  18.594 `uploaded` (99,84%); cron `xbz-image-cycle` (`/15 * * * *`) com as 5 ultimas execucoes `succeeded`.
  Os 27 `pending` sao de produtos inativos (filtro `p.is_active=true` do `fn_xbz_dispatch_image_batch`), nao ha
  item preso em `uploading`, e os 3 `error` tem `source_url` em 404 na origem.

## Revalidacao 2026-12-13 (auth: auditoria, 2FA, reset em massa, teste de papel)

- **anexo A linha 79** `audit_log` 0 linhas: `parcial` -> `resolvido`. O sumidouro real e `admin_audit_log` (21.240
  linhas, alimentado por `log_audit` e `fn_audit_row_change`); `audit_log` nao tem nenhuma referencia no codigo.
- **anexo A linha 80** `user_2fa_settings` 0 linhas: `parcial` -> `resolvido`. 2FA roda no MFA nativo do GoTrue
  (AdminRoute/DevRoute com enrolamento e desafio; `mfaRequired` quando supervisor+ e AAL diferente de aal2).
- **anexo A linha 82** `bulk-random-passwords`: `parcial` -> `resolvido`. Exige `requireAal2` e audita apply e dry_run.
- **anexo A linha 85** teste de papel admin: `parcial` -> `resolvido`. `it.skip` removido, mock no contrato atual.

## Kit Maker — P0 do custo de personalização e paridade tela/PDF (2026-12-13)

- **Anexo A, kit-maker linha 4 (P0)**: `parcial` → `implementado`. O total do kit não fecha
  silenciosamente em R$ 0: `price-calculator.ts:47-52,164` sinaliza, `useKitBuilderQuote.ts:175`
  bloqueia a criação do orçamento, a tela mostra "Preço pendente" e o PDF omite o total. Coberto por
  `subtotal-personalization.test.ts:80-107` e `kitPdfGenerator.test.ts:200`.
- **Anexo A, kit-maker linha 49**: `parcial` → `implementado`. Novo teste
  `kitParidadeTelaPdf.test.tsx` prova que o total do resumo comercial e o do PDF são o mesmo número.
  O rótulo de parcelas em si depende de decisão comercial (não há regra de parcelamento no orçamento).

## Kit Maker — revalidação das linhas 33, 35 e 56 (2026-12-13)

- **Linha 33** `parcial · codigo` → `parcial · dados`: a técnica por componente já é consultada
  (`PersonalizationConfig.tsx:277` → `print_area_techniques`) com 5 testes; o que falta é a dimensão
  por variante, que não existe no cadastro (`print_area_techniques` = 31.734 linhas / 4.400 produtos,
  sem coluna de variante).
- **Linha 35** `parcial`: paginação e estoque agregado já têm 3 testes; a lacuna real é a queda de
  estoque durante a revisão, que o cache de 60s (`useKitStockValidation.ts:314`) e a ausência de
  `refetchOnWindowFocus` (`query-config.ts:275`) escondem.
- **Linha 56** `parcial`: o servidor revalida preço em `fn_kit_quote_assert_server_price`, mas não há
  teste de paridade TS↔SQL nem versão da regra gravada no orçamento.

- **Correção da linha 35 (2026-12-13)**: a reclassificação anterior dizia que a queda de estoque
  durante a revisão ficava escondida pelo cache de 60s. Não fica: `useKitBuilderQuote.ts:381-391`
  refaz a checagem ao vivo no clique de criar orçamento e aborta em `unavailable`/`unknown`. O item
  passa a `implementado`; o cache só afeta o painel de resumo.

## Revista e orçamentos — linhas 4 e 16 (2026-12-13)

- **magazine-revista linha 4** `parcial · codigo` → `implementado`: publicar (8 contratos), despublicar e
  arquivar (máquina de estados + RPC forward-only) e duplicar (3 casos) têm teste automatizado. A ressalva
  que sobra é externa ao código: nenhum teste roda no GitHub Actions porque o repositório está com 0
  runners.
- **orcamentos-quotes linha 16** `nao_iniciado · codigo` → `resolvido · dados`: levantamento feito em
  produção — 3 itens com personalização, 0 sem custo, 8 orçamentos, exposição de R$ 0.

## Catálogo — Busca Avançada de Preço (2026-12-13)

- **catalogo-produtos-medallion linha 10** `parcial · codigo` — `implementado`: a faixa de preço passou a ir no
  filtro do servidor junto com o termo de busca, então o corte de 3.000 itens acontece depois do filtro (antes
  acontecia antes, e uma faixa estreita podia devolver zero itens porque os baratos ficam no fim da ordenação por
  nome). Medido em produção: 8.098 produtos ativos, 1.940 com `sale_price <= 15`. O limite virou
  `PRICE_SEARCH_LIMIT` e a página avisa quando o recorte ainda bate no teto.


## Kit Maker — orçamento com harness de banco (2026-12-13)

- **kit-maker linha 33** `parcial · codigo` → `implementado · codigo`: cada componente do kit já tem seu card de
  personalização consultando a RPC por `productId` do item (`PersonalizationConfig.tsx:266`, targets em
  `:1340-1355`, card em `:1533`), então as técnicas vêm por produto e por componente. Por variante não existe
  no modelo: `print_area_techniques` é indexada por produto + área e nenhuma tabela do catálogo publica técnica
  por variante — conferido nas colunas da tabela em produção em 2026-12-13. Depende de dado do fornecedor.
- **kit-maker linha 36** segue `parcial · codigo`, mas a parte de lote/estoque/encaixe deixou de ser
  "não testada": novo harness `tests/sql/kit-quote` (16 casos, 4/4 verificações PASS) roda a
  `create_kit_quote_transactional` real extraída da migration. O que falta e não depende de código é a cotação de
  frete por CEP — não há integração de frete no projeto.
- **kit-maker linha 56** segue `parcial · codigo` com a paridade TS↔SQL agora testada (md5 de `prosrc` contra o
  recorte da migration + marcadores do contrato); falta apenas gravar a versão da regra no orçamento.
- Harness: `tests/sql/kit-quote/run-tests.py`, casos em `fixture.sql` e `assert.sql`; script
  `npm run test:kit-quote:postgres`.
## Kit Maker — concorrência real no orçamento (2026-12-13)

- **testes-qa-e2e linha 12** `nao_iniciado · codigo` → `resolvido · codigo`: o harness
  `tests/sql/kit-quote` passou a abrir **duas conexões simultâneas** na mesma `request_id`. O segundo cliente
  fica bloqueado no `pg_advisory_xact_lock` da função até o primeiro commitar (espera medida ≥1s), depois
  recebe **o mesmo** orçamento. Contagem antes/depois: +1 em `quotes`, +1 em `kit_quote_requests` — duplo clique
  em "Criar Orçamento" não cria dois pedidos.
- **testes-qa-e2e linha 16** `parcial · codigo` → `resolvido · codigo`: os casos de repetição, rollback e
  concorrência que faltavam agora existem e rodam em PostgreSQL descartável.
- O runner também falha se o corpo aplicado divergir do recorte da migration (md5 de `prosrc`) ou se algum dos
  seis marcadores do contrato de revalidação desaparecer, então a suíte trava a paridade TS↔SQL junto.

## Rotas admin e técnicas — guarda de papel (2026-12-13)

- **testes-qa-e2e linha 13** `nao_iniciado · codigo` -> `resolvido · codigo`: novo
  `src/routes/admin-routes.guard-contract.test.ts` (7 casos, 7/7 PASS) faz o inventário do roteador a partir do
  próprio arquivo-fonte e exige que toda `<Route path="/admin...">` esteja dentro de `<AdminRoute />` ou
  `<DevRoute />`, que `<DevRoute />` só contenha caminhos `devOnly` da SSOT `src/lib/navigation/restricted-routes.ts`
  e que `<AdminRoute />` não contenha nenhum. Também fixa o mínimo de papel de cada guarda: `AdminRoute` exige
  `canManage` e segundo fator (`hasMFA` + `currentAAL === 'aal2'`), `DevRoute` exige `isDev` e segundo fator.
- **Divergência encontrada e corrigida**: dez telas já montadas sob `<DevRoute />` não constavam em
  `DEV_ONLY_ROUTE_PREFIXES` (`/admin/badges-inteligencia`, `/admin/ema-health`, `/admin/v4-callbacks`,
  `/admin/design-tokens`, `/admin/client-performance`, `/admin/external-db`, `/admin/consumo-ia`,
  `/admin/storage-test`, `/admin/cloudflare-images`, `/external-db-test`). O sidebar e o breadcrumb as tratavam
  como admin comum, então o gestor via o link e caía em `DevAccessDeniedPage`. A lista passou a refletir o
  roteador — defesa em profundidade coerente com a autorização real.
- **Verificação negativa**: removendo um prefixo da lista, o teste falha (comprovado), então a regressão não
  volta silenciosamente. `/tendencias` fica registrada como a única tela pública fora de guarda, de propósito.

## Hooks de dinheiro do orçamento e do kit (2026-12-13)

- **testes-qa-e2e linha 18** `nao_iniciado · codigo` -> `resolvido · codigo`: `docs/qa/hooks-sem-teste.md`
  catalogou os 39 arquivos de `src/hooks/quotes/` contra os testes; os que faltavam de dinheiro ganharam teste
  direto. Fechamento desta rodada: `useQuoteBuilderState.helpers.ts` (único helper grande exercitado só de forma
  indireta) agora tem `src/hooks/quotes/__tests__/useQuoteBuilderStateHelpers.money.test.ts` — 17 casos,
  17/17 PASS, cobrindo preço unitário, mínimo do fornecedor, área em cm² da personalização, os três pre-fills
  (carrinho, coleção, URL) e a restauração de desconto/frete/prazo ao abrir um orçamento salvo.
- **Bug de dinheiro encontrado pelo teste e corrigido**: `buildUrlParamQuoteItem` e `parseUrlItemsParam` faziam
  `Math.max(1, parseInt(...))` sem validar o número. Com `min_quantity=abc` na URL ou `quantity: "tres"` no JSON
  do link, `quantity` virava `NaN` e contaminava o total do orçamento. Agora quantidade não numérica cai para 1
  (`Number.isFinite`). Verificação negativa: revertendo o fix, os 2 casos falham (reproduzido).
- **Hooks de kit e markup**: `useKitPriceValidation`, `useKitCatalogPriceRefresh`, `useKitMinQuantityValidation`
  e `quoteMarkup` já tinham teste (`tests/hooks/`, `src/hooks/quotes/__tests__/`); nada pendente ali.
## Fórmulas das RPCs de orçamento e relatório de total divergente (2026-12-13)

- **orcamentos-quotes linha 23** `nao_iniciado · codigo` -> `resolvido · docs`: `docs/quotes/rpcs-transacionais-formulas.md`
  registra, a partir de `pg_proc.prosrc` em produção (não do texto das migrations), a fórmula canônica do total
  (`quoteHelpers.ts:62-120`), as regras que a acompanham (desconto percentual tem prioridade, frete só em `fob_pre`,
  markup acima de 50 recusado, `NaN` levanta erro), tabela de todos os triggers que recalculam valores em `quotes` e a
  responsabilidade de cada RPC transacional: `update_quote_transactional` **não recalcula** (grava o número do
  navegador, com CAS por `_expected_version`), `update_quote_with_discount_approval_transactional` delega e pede
  aprovação, `respond_discount_approval_transactional` exige `_expected_version` e é idempotente em retry,
  `create_kit_quote_transactional` é o único que recalcula o total no servidor e `convert_quote_to_order` herda o
  que o cliente aprovou.
- **orcamentos-quotes linha 24** `nao_iniciado · codigo` -> `resolvido · dados`: `scripts/audit-quote-totals.sql`
  (somente leitura, 6 relatórios) mede no banco real quantos orçamentos têm total divergente —
  `docs/quotes/relatorio-total-divergente.md`. Resultado de 2026-12-13: 8 orçamentos / 15 itens, **4 com `subtotal`
  fora da regra atual**, **2 com `total` divergente** (−R$ 0,25 e −R$ 0,12), **0 enviados ao cliente** (nenhum em
  `sent_to_client`/`approved`/`converted`, `sent_at`/`viewed_at` nulos, `view_count` 0), exposição **R$ 0,37**.
  Personalização e desconto derivado: 0 divergências.
- **Duas causas distintas, nenhuma de dados legados apenas**: (a) o trigger `trg_quotes_recalc_from_items`
  (`fn_quotes_recalc_subtotal_from_items`) recalcula `subtotal` pelo caminho **agregado** e sobrescreve o valor
  linha a linha do builder — é regra viva, volta a divergir em qualquer orçamento com markup e linha fracionada;
  (b) em `5c90b223` e `fc8abad5` (janeiro/2026) o `subtotal` ficou no custo real enquanto o `total` recebeu markup —
  o total está certo, a identidade `total = subtotal − desconto + frete` não.
- **Pendência aberta, fora deste PR**: alinhar `fn_quotes_recalc_subtotal_from_items` à regra linha a linha. É
  migration em banco de produção (regra 8), então vai em PR própria para decisão do dono.

## Allowlist de destino do webhook e guarda SSRF (2026-12-13)

- **edge-functions (SSRF / `validateExternalUrl`)** `resolvido · codigo` ganhou prova: até 13/12 não existia
  **nenhum** teste de `supabase/functions/_shared/url-allowlist.ts` — grep por `validateExternalUrl` em `tests/` e
  `src/` voltava vazio —, então a guarda podia ser afrouxada sem ninguém ver. O novo
  `tests/p0/webhook-dispatcher-allowlist.test.ts` (10 casos, 10/10 PASS) roda a função real, que é TS puro e
  importável pelo vitest, e fixa: host fora da lista recusado, `127.0.0.1`/`localhost` recusados,
  `169.254.169.254` (metadata cloud) recusado, protocolo fora de http/https recusado, URL vazia/malformada
  recusada, host exato e sufixo `supabase.co` aceitos, e `evil-supabase.co` / `supabase.co.evil.com` recusados
  (o sufixo casa em `host === suffix` ou `host.endsWith('.' + suffix)`, não em `endsWith(suffix)`).
- O mesmo arquivo trava o **contrato do handler** `supabase/functions/webhook-dispatcher/index.ts`: a checagem
  `validateExternalUrl(hook.url)` acontece antes do `fetch(hook.url` (comparação de índice no fonte, sem
  comentários) e o ramo `if (!_allowlistCheck.ok)` grava `allowlist_blocked` em `webhook_deliveries` e sai com
  `break`, sem passar por `attempt + 1` — destino bloqueado não entra em retry.
- Nenhuma mudança de código de produção: a allowlist já estava em enforce desde 2026-11-28; o que faltava era a
  guarda de regressão.

## Kit Maker — percurso caixa-primeiro (2026-12-13)

- **testes-qa-e2e linha 11** `nao_iniciado · codigo` · `parcial · codigo`: o percurso "Começar pela
  caixa" (`KitMakerLanding.tsx:331-356`) passou a ter cobertura em duas camadas. **Vitest (roda sempre):**
  `src/hooks/kit-builder/__tests__/wizard-navigation.test.ts` (10 casos) prova que `getWizardSteps('box-first')`
  começa em `box` e `getWizardSteps('items-first')` troca só os dois primeiros passos (nenhum passo some), e que
  `canGoToStep`/`canAdvanceFromStep` respeitam a ordem invertida; `src/components/kit-builder/__tests__
  /WizardSteps.flow.test.tsx` (5 casos) prova a trilha visual — ordem por fluxo, exatamente um `aria-current="step"`
  e só passo concluído/atual clicável. Total **15/15 PASS** e lint limpo. Verificação negativa: removendo a
  inversão de `WizardSteps.tsx:52` o teste de `items-first` falha. **E2E:** novo
  `e2e/flows/06c-kit-box-first-quote.spec.ts` faz o percurso pela caixa (caixa · itens · personalização · resumo ?
  "Criar Orçamento") e valida ledger, linhas e total via PostgREST com o JWT do vendedor; a leitura comum saiu para
  `e2e/helpers/kit-quote-rest.ts`, reaproveitável pelo 06b.
- **testes-qa-e2e linhas 5 e 7** seguem `parcial · dono`: o spec E2E do percurso caixa-primeiro existe e está
  listado, mas a execução real continua opt-in (`E2E_ALLOW_PROD_KIT_QUOTE=1`) porque não há credencial de usuário
  E2E nem staging — nenhum spec autenticado pode rodar hoje. `não verificado`: o teste E2E **não foi executado**.

## Cotação de frete com a transportadora — lado Loggi (2026-12-13)

- **edge-functions linha 6** `nao_iniciado — codigo` → `parcial — codigo`: o contrato estava escrito
  (`docs/frete/contrato-cotacao-loggi.md`, `src/lib/freight/quoteContract.ts`) e o ranking também
  (`src/lib/freight/rankQuotes.ts`), mas nada os chamava — `buildQuoteRequest` e `rankQuotes` só apareciam em
  testes. Agora o caminho existe ponta a ponta:
  - `supabase/functions/_shared/freightQuoteContract.ts` valida a resposta da transportadora (opção, preço
    positivo, prazo inteiro, data que existe no calendário) e traduz falha dela para o erro do contrato
    (timeout -> 504, 429 -> 429, resto -> 502);
  - `supabase/functions/freight-quote/index.ts` é a edge: exige JWT, aplica rate limit de 60/min por usuário,
    manda a `x-service-key` **só** do ambiente para o servidor da transportadora e devolve 200/400/429/502/504
    do contrato com `X-Request-Id`. Sem as variáveis `LOGGI_FREIGHT_QUOTE_URL`/`LOGGI_SERVICE_KEY` responde 502
    `carrier_error` (a tela continua funcionando com frete digitado à mão, sem vazar segredo);
  - `src/services/freightQuoteService.ts` chama a edge com `zodValidator(quoteResponseSchema)` e traduz o status
    em motivo (`invalid_request`, `unauthorized`, `rate_limited`, `carrier_error`, `carrier_timeout`, `network`);
  - `src/hooks/freight/useFreightQuote.ts` monta o pedido pelos volumes do plano, cota e ranqueia com os
    feriados de `business_calendar` (feriado que não carrega não impede — cota com lista vazia);
  - `src/components/freight-plan/FreightQuotePanel.tsx` é o painel em `/simulador-frete` (CEPs, valor
    declarado, data de prontidão, data pedida; tabela com recomendada/mais barata/mais rápida e chegada).
- Testes: `tests/edge-functions/freight-quote-contrato.test.ts` (14), `tests/services/freightQuoteService.test.ts`
  (9), `tests/hooks/freight/useFreightQuote.test.tsx` (8) — **31/31 PASS**, eslint e `tsc --noEmit` limpos.
- Ainda falta (dono): credencial da Loggi e deploy da edge. `não verificado`: o handler em si nunca rodou em
  Deno com a transportadora real; `deno check` não roda neste checkout (resolução de `npm:@supabase/supabase-js`
  no `node_modules` compartilhado), então a edge está coberta por teste do contrato + leitura do fonte.
## Geração paga do Magic Up — idempotência e cancelamento (2026-12-14)

Item 348 do `anexo-a` (mockup linha 5) sai de `nao_iniciado` para `implementado`.

- **Causa**: `invokeEdge` repete a requisição em falha de rede/timeout (`maxRetries` 2). Em `generate-ad-image`
  não havia idempotência, então uma imagem já gerada e cobrada podia ser gerada de novo pelo retry do mesmo
  clique; e não existia forma de cancelar uma geração em andamento.
- **Edge** `supabase/functions/generate-ad-image/index.ts` + `idempotency.ts` (novo): reserva por
  `(usuário, Idempotency-Key)` com TTL de 5 min e teto de 32 chaves; segunda requisição durante a geração
  recebe `409 generation_in_progress`; retry depois do sucesso recebe o mesmo corpo com
  `Idempotency-Replayed: true`; falha do provedor libera a chave.
- **Hook** `src/hooks/intelligence/useMagicUpGeneration.ts`: `idempotencyKey` + `signal`, `cancelGeneration`,
  trava de clique duplo; cancelamento devolve `{ ok: false, canceled: true }` sem toast de erro; a fila do lote
  (`useMagicUpState`) interrompe nas variações seguintes.
- **Guard** `src/lib/auth/safeAuthCall.ts`: `if (signal?.aborted) break;` — cancelar não pode ser retentado.
- **UI**: `MagicUpConfigPanel` ganhou "Cancelar geração" (`data-testid="magic-up-cancel"`).
- **Verificado**: 23 testes novos PASS + 63 na suíte vizinha (logo, score-timeout, safeAuthCall), eslint limpo,
  `tsc --noEmit` 0 erros.
- **Residual**: a guarda vive na memória do isolate — duas instâncias simultâneas da edge ainda podem gerar a
  mesma key. Dedupe durável exige tabela e trigger (DDL ⇒ PR aberta para aval do dono).
- **NÃO VERIFICADO**: deploy da edge e comportamento com o provedor real (sem runner de CI e sem token da Vercel).
## Revalidação de 3 itens de banco contra o estado vivo (2026-12-14)

Medição direta no Postgres de produção (`pg_proc`, `pg_trigger`, `storage.buckets`) — os três itens já
estavam resolvidos no banco e só o catálogo estava desatualizado:

- **linha 36** `touch_seller_cart_on_item_change`: `prosecdef = true`, `proconfig = search_path=pg_catalog,
  public, pg_temp`, ligada a `trg_touch_seller_cart_on_item_change` (3 eventos em `seller_cart_items`).
  → `implementado`.
- **linha 38** MOQ em `quote_items`: `trg_quote_items_assert_moq` + `fn_quote_items_assert_moq()` (migration
  `20261210003000`) comparam `quantity` com `vw_products_min_quantity.effective_min_quantity`, ERRCODE 23514,
  pulando kit e item sem produto. → `implementado` (lacuna consciente: só INSERT, por contrato de teste).
- **linha 37** buckets privados: `storage.buckets.public = false` nos 11 buckets; o helper
  `is_coordinator_or_above` não existe (policies comparam papel inline). → `parcial`: falta só o refactor
  de centralização, que é DDL e não muda segurança.

## Revalidação de 5 itens (1 gate + 4 telas) contra o código vivo (2026-12-14)

Leitura do código atual (não de relatório): os cinco itens já estavam resolvidos por merges
anteriores e o catálogo continuava apontando-os como pendentes.

- **anexo A linha 91** gate de `_backup_` em migration destrutiva — `scripts/preflight-migration-apply.mjs:369`
  (`detectDestructiveWithoutBackup()`) exige `_backup_<tabela>_<data>` no mesmo arquivo, com opt-out explícito
  (`-- destructive: no-backup-needed` + `-- justification:`). → `implementado`.
- **anexo B** `process-queue` marcava tudo como lido — PR #4562 (`f19092a947`); o invariante está documentado
  em `supabase/functions/process-queue/index.ts:54`. → `resolvido`.
- **anexo B** tela de técnicas salvava numa tabela e listava outra — PR #5149 (`f1460da623`);
  `src/hooks/tecnicas/useTecnicaMutations.ts:26` escreve em `tecnica_gravacao` via `toTecnicaPriceTablePatch`. → `resolvido`.
- **anexo B** caixa do Kit Maker sem preço virava zero — `src/pages/kit-builder/useKitBuilderQuote.ts:231-249`
  lança erro quando `box.estimatedPrice` não é finito ≥ 0. → `resolvido`.
- **anexo B** validade 7 vs 30 dias — não era bug: `src/lib/quotes/validity.ts:10` fixa a validade da proposta
  em 7 dias (RN-05, PR #4537 `a2e582d3cb`); os 30 dias de `regras.md:125` são a expiração do orçamento
  **enviado sem resposta**, outra regra de produto. → `resolvido (reclassificado)`.

Anexo A linha 12 (views com privilégio elevado): medição em produção baixou de 15 para **7** views sem
`security_invoker` — `v_compras_precos_variante`, `v_site_price_bands`, `v_site_product_techniques`,
`v_system_health_dashboard`, `vw_ai_enrichment_status`, `vw_products_min_quantity`, `vw_system_health_quick`;
a primeira é deliberada (`20261122180000_restore_definer_views_p06_e_compras.sql:62`), as outras 6 seguem pendentes.

## Suíte de testes fechada em verde (2026-12-14)
- **Depois**: `Test Files 2121 passed | 131 skipped (2252)`, `Tests 36417 passed | 1 expected fail | 1172 skipped | 8 todo (37598)`, **0 falhas, 0 erros, exit 0** (suíte completa, `--maxWorkers=6`, 725s). Commit mergeado: PR #5277 (`dfc964d888`).
- **Causas corrigidas (todas herdadas da `main`, nenhuma regressão introduzida):**
  1. `src/components/freight-plan/FreightQuotePanel.tsx:22` tipava `plan: FreightPlan`, mas `useFreightPlan`
     devolve `FreightPlan | null` — `plan.status` estourava com plano nulo (regressão do PR #5272,
     3 testes de `FreightSimulatorPage`). Agora aceita `null` e explica o bloqueio ("Adicione produtos com medidas...").
  2. `tests/scripts/quotes-contract-gates.test.mjs` e `check-edge-live-coverage.test.mjs`: a edge `freight-quote`
     não estava no registro `CONTRACTS` nem tinha teste LIVE. Contrato `FreightQuoteSchemaV1` +
     descritor LIVE adicionados (sem happy-path: chama a Loggi de verdade).
  3. `tests/edge-functions/integration/crm-callback-reprocess-and-alerts.test.ts` exigia `case "<event_type>"`
     na edge; o mapeamento migrou para a RPC `fn_apply_crm_callback` (SSOT). O teste passou a exigir o repasse
     (`p_event_type: row.event_type`) e a **ausência** de `case` local — e a tabela de severidade, que estava
     declarada mas sem nenhuma asserção (9 expectativas comentadas, 6 erradas), agora valida os 10 casos.
  4. `src/components/cart/__tests__/CartLimitExhaustive.test.tsx` lia `supabase/functions/test-cart-limit/index.ts`
     (inexistente): a função real é `cart-limit/index.ts:14`; o fuzz de 200 montagens ganhou timeout explícito.
  5. `src/components/quotes/QuoteVersionCompare.tsx:166` chamava `setLoading(false)` **depois do unmount**
     (`loadDetails` é assíncrono e o efeito roda a cada troca de versão). No navegador é warning descartado;
     em teste virava unhandled rejection e o vitest saía com código 1 mesmo com todos os testes verdes.
     Guarda `mountedRef` protege os três setters e os dois `toast`.
  6. `scripts/check-actions-policy.mjs` executava o gate no **import**: `main()` rodava no topo do módulo, então
     `tests/scripts/check-actions-policy.test.mjs` disparava o gate real e chamava `process.exit(2)` no meio do
     vitest. Adicionada guarda `invokedAsCli` (comparação `process.argv[1]` × `import.meta.url`); CLI inalterado.
  7. Corridas de teste: prefetch de `QuotesConfigurableList.tsx:50-51` (`void import()` no hover) rejeitava com
     o ambiente já destruído — as páginas são mockadas no teste de seleção; e a rota lazy
     `/orcamentos/templates` (`lazy-pages.ts:68`) estourava o timeout do `findBy*` em cache frio — resolvido com
     pré-import em `beforeAll` (60s).
- **Armadilha registrada**: constante declarada **depois** de `export const DESCRIPTORS` que a referencia
  (`FREIGHT_VOLUME_BASE`) gera TDZ (`ReferenceError: Cannot access ... before initialization`) na importação e
  derruba **todas** as 115 suítes LIVE de uma vez. Constantes auxiliares sempre **antes** do objeto que as usa.
- **Gates de cobertura**: `check-contract-coverage.mjs` e `check-edge-live-coverage.mjs` (115/115) passaram a sair
  com exit 0 — estavam vermelhos na `main` antes desta rodada.
- **Observação**: os workflows ativos continuam rodando subconjuntos fixos (`deploy-gates.yml:544` ~70 arquivos,
  `nightly-full.yml:73` 3 arquivos, `static-checks.yml:160` 4 arquivos) e `ci.yml` segue `disabled_manually`, então
  nenhum check do GitHub executa a suíte completa — a verificação foi feita localmente em worktree limpo a partir
  de `origin/main`. Travar isso na CI continua pendente (`.github/workflows`, regra 8).

Suíte completa medida antes/depois em worktree isolado (`2251` arquivos, `37581` testes):

- **Antes**: `Test Files 5 failed | 2116 passed`, `Tests 7 failed | 36405 passed`.
- **Depois**: nenhuma falha — ver a PR desta rodada para o resultado final impresso.
- **Causas corrigidas (todas herdadas da `main`, nenhuma regressão introduzida):**
  1. `src/components/freight-plan/FreightQuotePanel.tsx:22` tipava `plan: FreightPlan`, mas `useFreightPlan`
     devolve `FreightPlan | null` — `plan.status` estourava com plano nulo (regressão do PR #5272,
     3 testes de `FreightSimulatorPage`). Agora aceita `null` e explica o bloqueio ("Adicione produtos com medidas...").
  2. `tests/scripts/quotes-contract-gates.test.mjs` e `check-edge-live-coverage.test.mjs`: a edge `freight-quote`
     não estava no registro `CONTRACTS` nem tinha teste LIVE. Contrato `FreightQuoteSchemaV1` +
     descritor LIVE adicionados (sem happy-path: chama a Loggi de verdade).
  3. `tests/edge-functions/integration/crm-callback-reprocess-and-alerts.test.ts` exigia `case "<event_type>"`
     na edge; o mapeamento migrou para a RPC `fn_apply_crm_callback` (SSOT). O teste passou a exigir o repasse
     (`p_event_type: row.event_type`) e a **ausência** de `case` local — e a tabela de severidade, que estava
     declarada mas sem nenhuma asserção (9 expectativas comentadas, 6 erradas), agora valida os 10 casos.
  4. `src/components/cart/__tests__/CartLimitExhaustive.test.tsx` lia `supabase/functions/test-cart-limit/index.ts`
     (inexistente): a função real é `cart-limit/index.ts:14`; o fuzz de 200 montagens ganhou timeout explícito.

## Descriptors das edges publicas da revista + revalidacao de 4 itens no banco vivo (2026-12-14)

- **anexo-a · revista · linha 4** `nao_iniciado → codigo` → `parcial → codigo`. As quatro edges
  publicas da revista digital (`verify_jwt = false`) tinham teste LIVE, mas todas caíam no descritor
  padrao `{ fn }`: nenhuma mandava o `validBody` que o `bodySchema` real exige, então a fronteira de auth
  provava "handler alcançado" com body vazio — o mesmo resultado de um endpoint quebrado. Agora
  `tests/edge-functions/live/descriptors.ts` traz a constante `MAGAZINE_TOKEN_HEX` (hex de 32 chars,
  sintaticamente valido e inexistente → `401 invalid_or_expired`, nunca 5xx), `validBody` por função
  e inputs invalidos tirados do schema de cada uma: `token` curto e nao-hexadecimal em
  `magazine-public-view`, `kind` fora do enum e `pageIndex` negativo em `magazine-public-react`,
  `fingerprint` curto (E090) em `magazine-reader-state-read`, `lastPageIndex` negativo em
  `magazine-reader-state-write`. **Verificado:** `npx vitest run tests/edge-functions/live` → 2 arquivos /
  14 testes PASS e 958 skip (LIVE depende de env, como antes), `node scripts/check-edge-live-coverage.mjs`
  → 115/115, `check-contract-coverage` OK, `tsc --noEmit` 0 erros, eslint limpo no arquivo.
  **Pendente (dono):** revogar o token vazado — acao de seguranca fora do repositorio.

- **anexo-a linhas 19 e 20** (`supplier_attribute_definitions`, `supplier_materials`) `nao_iniciado → codigo`
  → `implementado → codigo`: medido direto no Postgres de producao (`pg_class.relrowsecurity`, `pg_policy`).
  As duas tabelas tem RLS ligada e as 8 policies filtram por organizacao (`is_org_owner_or_admin`,
  `supplier_id IN (select id from suppliers ...)`, `profiles.organization_id`) — nao sobrou `qual` nem
  `with check` tautologico. Era catalogo desatualizado, nao divida de codigo.

- **anexo-a · kit-maker · linha 11** `nao_iniciado → codigo` → `parcial → codigo`: o spec E2E do
  percurso caixa-primeiro existe (`e2e/flows/06c-kit-box-first-quote.spec.ts` + `e2e/helpers/kit-quote-rest.ts`)
  e a camada que roda sempre soma 15 casos verdes (`wizard-navigation.test.ts` 10,
  `WizardSteps.flow.test.tsx` 5). Continua `parcial` porque a execucao autenticada e opt-in e nunca rodou.

## Alçada de desconto: server-side confirmado no banco vivo (2026-12-13)

- **anexo-a — orcamentos-quotes — linha 1**: `parcial → codigo` → `resolvido → codigo`.
- **anexo-a — Reconferência dos 204 itens — P0 linha 56**: `implementado_errado → codigo` →
  `resolvido → codigo`.
- **anexo-a — Efeito real dos commits mergeados — P1 linha 0**: `implementado_errado → codigo` →
  `resolvido → codigo`.

Causa da dúvida: o catálogo olhava o `front` (`DiscountApprovalQueue`, aviso de alçada na tela) e o arquivo
de migration, não o efeito no banco. Medido agora em produção, só com `SELECT`:

- `pg_get_functiondef` de `fn_quotes_validate_discount`, `request_discount_approval_transactional` e
  `assert_quote_discount_integrity` → as três chamam `quote_discount_approval_threshold(_seller_id)`.
- `quote_discount_approval_threshold` devolve `approval_required_above` apenas quando ele é **estritamente maior**
  que `max_discount_percent` (evita criar exigência nova onde o teto da coluna já governa).
- `fn_quotes_validate_discount_amount()` lê `approval_required_above_amount` e levanta exceção quando o
  desconto em reais passa da alçada sem `discount_approval_requests` aprovada para o `quote_id`.
- `pg_trigger` → `trg_quotes_validate_discount_amount` em `public.quotes` com `tgenabled='O'` (ativo).
- `information_schema.columns` de `seller_discount_limits` → `approval_required_above` e
  `approval_required_above_amount` presentes.

**O que continua aberto (dono):** nada em código. A tela que grava a alçada em reais já está no repositório (`src/pages/admin/SellerDiscountLimitsAdminPage.tsx` e `SellerDiscountLimitRow.tsx`, com `SellerDiscountLimitsAdminPage.approvalAbove.test.tsx`) e a coluna já existe em produção; falta só confirmar que o deploy da Vercel publicou essa versão — depende de token do projeto Vercel, que não tenho.

## Preço do orçamento validado no servidor (2026-12-13)

- **anexo-a — Reconferência dos 204 itens — P0 linha 61**: `implementado_errado → codigo` →
  `resolvido → codigo`.
- **anexo-a — Reconferência dos 204 itens — P0 linha 62**: idem, para orçamento de kit.

Causa da dúvida: o item dizia que o preço não era conferido "de forma completa" — e de fato a leitura de um
só arquivo de migration não mostra a cadeia inteira. A cadeia medida no banco vivo, só com `SELECT`:

1. `create_quote_transactional` / `update_quote_transactional` → `fn_quote_assert_server_price(_items)` +
   `fn_quote_assert_personalization_price(_items)` (quando existe `auth.uid()`).
2. `fn_quote_assert_server_price` recusa produto inexistente/inativo/sem preço e exige `unit_price` igual a
   `products.sale_price`, comparado em centavos (`round(x*100)`), ERRCODE 23514.
3. `create_quote_with_discount_approval_transactional` e `update_quote_with_discount_approval_transactional`
   apenas delegam para (1) — o caminho de aprovação não abre exceção.
4. `create_kit_quote_transactional` → `fn_kit_quote_assert_server_price(_quote,_items)`: preço, subtotal da
   linha (`sale_price*quantity`), personalização não-negativa e total de personalização recalculados.
5. `trg_quotes_recalc_from_items` (ativo) → `fn_quotes_recalc_subtotal_from_items()` reescreve `subtotal`,
   `discount_amount` e `total` a partir dos itens — o total enviado pelo navegador não sobrevive.

Consequência de negócio: não há caminho de UI (nem de chamada direta à RPC) para gravar orçamento com preço
abaixo do catálogo ou com total maquiado; a única flexibilidade legítima é markup de negociação e desconto
dentro da alçada.

**Execução real (não só leitura):** `python3 tests/sql/kit-quote/run-tests.py` nesta sessão, em container
`postgres:17.6` descartável com `--network none` → **7/7 verificações PASS**, incluindo `assert.sql` com
**16 casos** (preço divergente, pedido mínimo, encaixe, volume, sobrepeso, total do servidor, idempotência,
request id reutilizado, permissões) e as 3 de concorrência.

**O que continua aberto (dívida de teste, não de código):** o harness acima cobre o **kit**. Para o
orçamento **normal** não existe suíte SQL equivalente (`tests/sql` tem alçada e invariantes de desconto,
mas nada que exercite `fn_quote_assert_server_price`); a prova desse caminho é leitura de `pg_proc` —
NÃO VERIFICADO por execução.

## Filtros de pre\u00e7o e kit do admin consultam o cat\u00e1logo inteiro (2026-12-13)

Item encerrado: **`P1 \u00b7 linha 4`** (anexo A) \u2014 "filtro pre\u00e7o/kit s\u00f3 na p\u00e1gina carregada".

O que estava errado: `src/components/admin/products/useProductsManager.ts` carregava 50 produtos por p\u00e1gina
e aplicava `price_min`, `price_max` e `is_kit` em `displayedProducts` (`useMemo`, client-side). A grade e o
`totalCount` refletiam apenas aquela p\u00e1gina.

O que passou a acontecer: os tr\u00eas filtros entram em `serverFilters`, enviados a `fetchPromobrindProducts`
e resolvidos em `v_products_public`:

- `sale_price: { op: 'between', value: [piso, teto] }` \u2014 o operador `between` foi adicionado a
  `applyFilters` em `src/lib/external-db/rest-native.ts`, porque o motor aceita **um operador por coluna** e
  piso/teto s\u00e3o a mesma coluna. Limite ausente (`null`) n\u00e3o vira predicado daquele lado.
- `is_kit: true` quando a caixa "somente kits" est\u00e1 marcada.

O filtro local foi mantido como rede de seguran\u00e7a (payload divergente do fornecedor), sem alterar o resultado.

Efeito medido no banco de produ\u00e7\u00e3o (`doufsxqlfjyuvxuezpln`):

| Recorte | Produtos |
| --- | --- |
| Cat\u00e1logo (\(v\_products\_public\)) | 8.098 |
| Faixa R$ 10\u2013R$ 50 | 3.222 |
| Faixa R$ 10\u2013R$ 50 + kit | 199 |
| Somente kit | 978 |

Antes, o m\u00e1ximo vis\u00edvel era 50 linhas por p\u00e1gina \u2014 a contagem e a grade nunca representaram esses n\u00fameros.

Valida\u00e7\u00e3o executada: `vitest` \u2014 `useProductsManager.serverFilters.test.tsx` (3 casos: faixa+kit,
s\u00f3 teto, campos vazios), `useProductsManager.deactivation.test.tsx` (5, sem regress\u00e3o) e
`rest-native.test.ts` (24, +2 do operador `between`) \u2014 **32 PASS**; `tsc --noEmit` **0 erros**.

Efeito colateral declarado: 23 dos 8.098 produtos n\u00e3o t\u00eam `sale_price` (pre\u00e7o nulo). Antes apareciam
quando s\u00f3 havia teto (pre\u00e7o 0 \u2264 teto); com o filtro no servidor deixam de aparecer em qualquer recorte de
pre\u00e7o. S\u00e3o registros sem pre\u00e7o \u2014 mantidos no cat\u00e1logo e vis\u00edveis sem filtro de pre\u00e7o.

## Busca Avan\u00e7ada: faixa de pre\u00e7o no servidor (2026-12-13)

Item encerrado: **`P1 \u00b7 linha 10`** (anexo A) \u2014 "Busca Avan\u00e7ada de Pre\u00e7o corta cat\u00e1logo em 3.000".

O que estava errado: a p\u00e1gina carregava no m\u00e1ximo `PRICE_SEARCH_LIMIT` (3.000) produtos por padr\u00e3o
alfab\u00e9tico e s\u00f3 depois cortava a faixa no navegador. O teto subia para o servidor, mas o **piso n\u00e3o** quando o
pre\u00e7o considerava personaliza\u00e7\u00e3o \u2014 nesse caso o resultado era "o que caiu nas 3.000 primeiras linhas",
n\u00e3o "o que existe no cat\u00e1logo".

O que passou a acontecer:

1. `useAdvancedPriceSearch` monta `serverFilters: { sale_price: { op: 'between', value: [piso, teto] } }`
   junto de `search` e `limit`.
2. `ProductFilters` ganhou o campo opcional `serverFilters` (formato do motor external-db).
3. `productService.fetchProducts` faz `Object.assign(externalFilters, filters.serverFilters)` \u2014 convive com
   `inStock`/`categoryId` que j\u00e1 existiam.
4. `executeRestNativeSelect` aplica os filtros **antes** de `range`, ent\u00e3o o recorte vale para o cat\u00e1logo
   inteiro; o `limit` s\u00f3 pagina o que passou.

`maxPrice`/`minPrice` continuam no objeto de filtros e no corte local \u2014 s\u00e3o o pre\u00e7o **com personaliza\u00e7\u00e3o**,
que s\u00f3 existe no navegador. Na p\u00e1gina carregada os dois recortes coincidem com o do servidor, ent\u00e3o nada muda
para quem j\u00e1 estava funcionando.

Efeito medido no banco de produ\u00e7\u00e3o (`doufsxqlfjyuvxuezpln`, `v_products_public`):

| Recorte | Produtos |
| --- | --- |
| Cat\u00e1logo | 8.098 |
| At\u00e9 R$ 100 (teto padr\u00e3o da tela) | 6.322 |
| Faixa R$ 5\u2013R$ 50 | 3.886 |

A faixa R$ 5\u2013R$ 50 tem mais produtos que o limite antigo de 3.000: antes, parte dela era invis\u00edvel.

Valida\u00e7\u00e3o executada: `vitest` \u2014 `useAdvancedPriceSearch.serverPriceFilter.test.tsx` (7 casos, atualizados para o
novo contrato: teto padr\u00e3o, piso+teto no modo sem personaliza\u00e7\u00e3o, s\u00f3 teto no modo com personaliza\u00e7\u00e3o, faixa
zero, estabilidade enquanto digita, aviso de truncamento) e `productService.test.ts` (+2: repasse de `serverFilters`
e conviv\u00eancia com `inStock`) \u2014 **13 PASS**; `tsc --noEmit` **0 erros**; gate de lint do reposit\u00f3rio **0 erros**.

D\u00edvida declarada: o recorte do servidor usa `sale_price` (pre\u00e7o base de venda). O teto continua seguro \u2014
personaliza\u00e7\u00e3o s\u00f3 soma \u2014, mas em faixa fechada o piso do servidor \u00e9 **permissivo**: traz tamb\u00e9m itens cujo pre\u00e7o
personalizado cai abaixo do piso, e o corte local os remove na p\u00e1gina. Nunca esconde item v\u00e1lido; pode mostrar
"carregando mais do que exibe" quando a faixa \u00e9 estreita e o cat\u00e1logo grande.

## Autenticação e dispositivo: três itens revalidados (2026-12-13)

Anexo A, linhas 73 (`P1 · 81`), 75 (`P1 · 84`) e 77 (`P1 · 87`) estavam como `implementado_errado`/`orfao`
com a evidência técnica omitida. Reconstruí a causa lendo o código e medindo o banco de produção.

**`P1 · 81` → resolvido.** O rastreio de dispositivo existia desde o SSO e o login por senha não o chamava;
`c32937ae82` (11/12) ligou `trackDevice` em `postLoginGuards.ts`. Produção confirma escrita depois do fix:
2.436 notificações em 12/12–13/12 e 9 dispositivos conhecidos. `tests/p0/detect-new-device.test.ts`: 5/5.

**`P1 · 84` → resolvido.** O step-up mandava o payload antigo para `send-transactional-email` (recusado com 400)
e o `{ error }` do `invoke` não era conferido, o que gravava `email_dispatched: true` sem e-mail. Corrigido antes de
02/12: contrato v2, `accept-version: 2`, verificação do erro e 503 quando o envio falha; template `step_up_otp`
presente. `tests/contracts/step-up-otp-email.contract.test.ts`: 11/11.

**`P1 · 87` → parcial, em PR.** O convite de colaborador já grava, mas as policies só reconheciam o dono. A
correção (migration de 395 linhas + rollback + testes SQL de RLS) está na PR #5282, aberta por regra 8 até o
aval do dono.

Validação desta rodada: `node node_modules/vitest/vitest.mjs run tests/p0/detect-new-device.test.ts
tests/contracts/step-up-otp-email.contract.test.ts` → **2 arquivos, 16 testes verdes**.

## Revalidação 13/12 — trava de transição de orçamento e publicação de edges

**`P1 · 6` → `resolvido`.** A trava `fn_quotes_assert_status_transition` está viva em produção:
trigger `trg_quotes_assert_status_transition` (BEFORE UPDATE OF status ON `public.quotes`, `tgenabled='O'`).
Prova comportamental em transação com `ROLLBACK`: `expired -> approved` recusado com sqlstate 23514,
`expired -> draft` aceito, distribuição de status intacta depois (5 `expired`, 2 `draft`, 1 `pending`).
Consequência prática: o reprocessamento do CRM não consegue mais devolver um orçamento aprovado
para rascunho/pendente; a linha falha e fica registrada com `status: "failed"` e a mensagem do trigger.

**`P1 · 26` → `resolvido`.** A migration `20261203190000_quotes_status_transitions_guard.sql` está
aplicada — a matriz no banco confere com o arquivo (inclusive `approved -> converted`).

**`P1 · 0` → `nao_verificavel`.** Publicação das edges alteradas desde 2026-12-01 14:53Z segue
sem prova: Management API e CLI respondem 403 com o token disponível, e o dispatch do workflow de deploy
(run 49109100410) ficou `pending` sem job — a fila de Actions não aloca runner. 34 diretórios de
`supabase/functions/**` estão à espera de publicação.

Validação desta rodada: nenhuma alteração de código — só medição em produção
(consultas ao catálogo `pg_proc`/`pg_trigger` e transação revertida).

## Revalidação 13/12 — workflows de IA e alçada de desconto por valor

**Workflows de IA (`/admin/workflows`) → `resolvido`.** A tela deixou de ser maquete: `useWorkflows`
grava em `ai_workflows`, executa pela edge `run-workflow` (autorização `supervisor`, chamada real de LLM)
e mostra histórico de `ai_workflow_runs`. As duas tabelas existem em produção com RLS. Zero workflows
salvos até agora — nada foi perdido, o recurso apenas ainda não foi usado.

**Alçada de desconto por valor → `parcial · configuração`.** O enforcement é do banco
(`fn_quotes_validate_discount_amount`), não do front. O bloqueio real é de dado: os 86 vendedores estão
com `approval_required_above_amount` NULL e, com threshold nulo, a função libera qualquer desconto.
Definir o valor por vendedor é decisão de negócio do dono (a tela de configuração já existe).

## Revalidação 13/12 — buckets públicos (linhas 24 e 94 do anexo A)

**`mockup-assets` e `avatars` — `resolvido · banco`.** Medi `storage.buckets` em produção: os 11 buckets
têm `public = false`. O que faltava era provar que a *policy* também não abre caminho, e ela não abre:

- `mockup-assets`: SELECT por pasta do dono ou admin (`mockup_assets_owner_select`); INSERT/UPDATE/DELETE
  com `with_check`/`qual` comparando `storage.foldername(name)[1]` a `auth.uid()`;
- `avatars`: SELECT por dono ou admin; INSERT/UPDATE/DELETE por `owner`;
- a policy `Users can upload their own mockup assets` está declarada para o papel `public`, mas o
  `with_check` exige `auth.uid()` — sem JWT o `auth.uid()` é nulo, então `anon` não grava.

O código já usa URL assinada (`src/lib/mockup-storage.ts:58`, `createSignedUrls`) e o capture offscreen
carrega a trava comentada (`src/components/mockup/approval/OffscreenLayoutCapture.tsx:135`). Nada a
implementar: era item de medição, e a medição fecha.

## Revalidação 13/12 — redação de PII no logger de edge (anexo A linha 52)

`createStructuredLogger` passou a mascarar tudo o que emite. Antes, `emit()` copiava `base` e `fields`
crus e `serializeError()` devolvia `message` intacta — qualquer edge que logasse `{ err }` com um
e-mail na mensagem gravava o e-mail no Logflare.

Regras aplicadas na borda do log (`_shared/log-safety.ts`):

- chave sensível (`token`, `authorization`, `apikey`, `secret`, `password`...) → `[redacted]`;
- e-mail → `[masked:email]`; CPF → `[masked:cpf]`; telefone BR → `[masked:phone]`;
- JWT, `Bearer`, segredo em query string e ref do Supabase → `[masked]`/`[masked-ref]`;
- objeto aninhado desce até 3 níveis (além disso vira `[objeto:profundo]`, nunca cru);
- `err` mantém `name`/`code`/`status` e mascara `message`/`stack`.

Guardas: `_shared/structured-logger.test.ts` (10 testes) e suíte `_shared` inteira 147/147.
Gap remanescente medido: 110 chamadas de `console.*` direto em 68 edges, que não usam o logger.

## Revalidação 13/12 — suite 2x2 de isolamento (anexo A linha 47)

`tests/sql/isolamento-2x2.sql` é a primeira prova executável de isolamento do projeto. Antes existiam
documentos afirmando que o RLS separava usuários; nenhum teste exercitava duas identidades ao mesmo tempo.

Como funciona: a suíte abre `BEGIN`, cria 2 usuários (`auth.users`) e 3 organizações sintéticas, semeia
favoritos/preferências/notificações/vínculos de cada usuário, assume `role authenticated` com o
`request.jwt.claims` de cada um e mede o que cada identidade vê e consegue alterar. Resultado (13/12,
produção, transação revertida): **15/15 cenários OK**.

Cobertura por cenário: leitura do próprio registro, invisibilidade do registro alheio, `UPDATE` e `DELETE`
da linha alheia afetando 0 linhas, e vínculo de organização de terceiro invisível.

Guarda: `tests/db/isolamento-2x2-guard.test.ts` (5 testes) impede que a suíte perca tabela do escopo, o
`raise` de falha, os dois usuários distintos ou o `ROLLBACK` final.

Achado de negócio que a suíte revelou: o trigger `on_auth_user_created` matricula automaticamente todo
usuário novo na organização padrão — logo os dados com escopo de organização são visíveis para toda a
equipe, e o isolamento entre empresas só existe se houver mais de uma organização em uso.

---

## 2026-12-13 — Modelo de roles canônico nas edges (anexo A linha 67, P1)

`app_role` no banco tem 7 valores; o front (`src/contexts/AuthContext.tsx:39`) já os declarava, mas os dois helpers de
autorização de edge (`_shared/authorize.ts:13`, `_shared/dispatcher-auth.ts:25`) tinham unions de **5** valores e dois
`ROLE_RANK` independentes. `manager` e `coordenador` não existiam em nenhum dos dois.

O efeito não era só omissão de tipo: `dispatcher-auth.ts:198` filtrava `.filter((r) => r in ROLE_RANK)`. Papel fora do
mapa era **descartado em silêncio**; usuário cujo único papel fosse `manager` resultava em `highestRole = null`,
rank 0 e 403 `insufficient_role` — exatamente a classe do ACH-022 já corrigida para `vendedor`/`admin`.

Feito: `_shared/roles.ts` passa a ser o SSOT (`APP_ROLES`, `AppRole`, `ROLE_RANK`, `roleRank()`). Os dois helpers re-exportam
dele, então nenhum consumidor precisou mudar, e o filtro passou a usar `APP_ROLES.includes`.

Ranks escolhidos espelhando o que o banco já decide em RLS (não inventei hierarquia): `manager` = 2, porque
`is_supervisor_or_above()` = `role IN ('dev','supervisor','admin','manager')`; `coordenador` = tier-base, porque
`is_coord_or_above()` apenas delega para `is_supervisor_or_above()`, que não o inclui — dar tier 2 na edge deixaria passar
quem o RLS rejeitaria.

Medido em produção: 86 linhas em `user_roles` — 2 `dev`, 4 `admin`, 80 `vendedor`, **zero `manager`, zero
`coordenador`**. O defeito era latente; nenhuma conta estava quebrada. Ele apareceria no primeiro usuário promovido a
`manager` ou `coordenador`.

Guarda: `_shared/role-rank-parity.test.ts` ampliado para 6 testes (`deno test` 6/6) — os dois helpers re-exportam o SSOT,
cobre os 7 valores, checa os ranks contra as funções de RLS e exige rank 0 para papel desconhecido/nulo. `deno check`
limpo nos 3 arquivos; `dispatcher-auth.test.ts` 13/13; `tests/security/edge-authz-bypass.test.ts` 2 passed.

Achado colateral (não corrigido aqui, anotado para análise separada): `is_supervisor_or_above()` não inclui
`coordenador` enquanto `is_coord_or_above()` existe com nome que sugere o contrário — ou o nome da função está errado
ou falta `coordenador` no conjunto. É decisão de negócio sobre alçada, não bug de código.

## Schema `net` (pg_net) e schemas internos: exposicao medida e travada (13/12/2026)

Item P1 "Schema net.* acessivel a anon/PUBLIC" (anexo A linha 47). Medido contra producao:

- `has_schema_privilege('anon','net','USAGE')` = true, idem `authenticated`;
- `net._http_response` e `net.http_request_queue` com ACL `supabase_admin=arwdDxtm | =arwdDxtm` — PUBLIC com tudo;
- owner do schema = `supabase_admin`; `postgres` e membro de `anon` **e** de `authenticated`, e nao tem grant option
  sobre o ACL: `REVOKE ... FROM PUBLIC` roda, emite "no privileges could be revoked" e a ACL fica identica.

**Nao ha exposicao real hoje.** Request com a chave publica do projeto e `Accept-Profile: net` devolve `PGRST106` com a
lista fechada de schemas expostos pelo PostgREST: `public, graphql_public, graphql, cron, pgmq, supabase_functions, api`.
Os demais candidatos internos tambem estao barrados: `cron` responde 401 "permission denied for schema cron" (anon sem
USAGE apesar de `has_table_privilege` dizer sim) e `supabase_functions.http_request` e trigger function com `RETURNS
trigger`, portanto nao chamavel por RPC apesar de `anon_exec=true`.

Correcao definitiva (fechar o grant) exige o papel `supabase_admin`. O que o repositorio passa a garantir e a trava
contra regressao: `tests/security/internal-schema-exposure.test.ts` varre todas as migrations e falha se alguma conceder
schema ou objeto de `net`, `cron`, `vault`, `pgbouncer`, `repack` ou `pgsodium` para anon/authenticated/PUBLIC — os
grants legitimas (ex.: `GRANT USAGE ON SCHEMA vault TO postgres, service_role`) continuam permitidos.

## Barril do motor de frete completado: typecheck volta a zero erro (13/12/2026)

Trabalho parcial herdado: `quoteContract.ts` e `rankQuotes.ts` definiam `QuoteRequest`, `QuoteResponse`,
`QuoteRequestParams`, `RankQuotesResult`, `RankedQuote`, `QuoteOption`, `QuoteVolume`, `QuoteError`,
`RankQuotesParams`, `BuildQuoteRequestResult`, mas o barril `src/lib/freight/index.ts` reexportava apenas as
funcoes. Quatro importacoes de tipo (`src/hooks/freight/useFreightQuote.ts:23-24`,
`src/services/freightQuoteService.ts:18-19`) ficavam sem export e o tipo de `state.ranking.ranked` degradava
para `any`, gerando mais 3 erros de `implicit any` em `src/components/freight-plan/FreightQuotePanel.tsx:216`.

Medido em `main` antes: **7 erros** `tsc -p tsconfig.app.json`. Depois de completar o barril: **0 erros**. Os
1206 testes de frete (`src/lib/freight/__tests__` + `tests/unit/freight-quest`) continuam passando.

## Auditoria de buckets de Storage concluida (13/12/2026)

Medicao em producao dos 11 buckets, da RLS de `storage.objects` e das 34 policies. Resultado: **nenhum bucket
publico** e nenhuma escrita aberta a `anon`; os predicados das policies com `roles = {public}` dependem de
`auth.uid()` e por isso nao autorizam visitante deslogado.

Achado novo, nao listado antes: `supplier-logos` e `product-videos` sao usados com `getPublicUrl()`, mas o
Storage recusa a rota publica em bucket privado (`http=400 / NoSuchBucket`, provado com a chave publica do
projeto). O helper `src/lib/storage/signed-url.ts` (`parseStorageUrl`) foi escrito exatamente para assinar esse
tipo de URL, tem teste (`src/lib/storage/__tests__/signed-url.test.tsx`) e **nao e importado por nenhum
consumidor** — trabalho parcial de outro agente que ainda precisa ser ligado. Fica aguardando decisao do dono
entre tornar os dois buckets publicos (migration) ou assinar as URLs na leitura (codigo).

## URLs de bucket privado passam a ser assinadas antes de renderizar (13/12/2026)

O helper `useStorageImageUrl` (`src/lib/storage/signed-url.ts`) existia desde antes com cache de 6h,
deduplicacao de requisicoes em voo e fallback para a URL original, mas **nenhum componente o importava** —
trabalho parcial de outro agente parado no papel.

Ligado agora em:

- `src/components/storage/StorageImage.tsx` (novo) — `<img>` que assina antes de renderizar; usado no logo do
  fornecedor (`SupplierTable.tsx`, `SupplierBasicTab.tsx`) e na miniatura do video (`VideoGrid.tsx`);
- `src/components/ui/OptimizedImage.tsx` — a `src` de bucket do Storage passa pelo mesmo hook, o que cobre as
  galerias de produto e o catalogo de uma vez.

Motivo: o Storage recusa `/object/public/<bucket>/...` quando a flag do bucket e privada
(`http=400 NoSuchBucket`, medido com a chave publica em 13/12), e `supplier-logos` e `product-videos` sao
privados. URL externa (fornecedor, YouTube, `data:`) atravessa intacta porque `parseStorageUrl` devolve `null`.

Verificacao: `tsc -p tsconfig.app.json` 0 erros; `OptimizedImage` 15 testes + `signed-url` 6 testes + novo
`StorageImage` 3 testes + `videoValidation` 5 testes, todos passando.

## Auditoria de `search_path` das funcoes `SECURITY DEFINER` (2026-12-13)

Anexo A linha 59 (auditoria das funcoes/views `SECURITY DEFINER`, `parcial - codigo`) fechado por medicao,
nao por reescrita: `select count(*) from pg_proc ... where prosecdef` no schema `public` devolveu **707**
funcoes `SECURITY DEFINER` e **0** sem `search_path` em `pg_proc.proconfig`. A divida nao existe no banco.

O que faltava era a trava no repositorio, para a divida nao voltar: o historico tem 17 funcoes cujo
`create function` nao declara `set search_path` no cabecalho (elas funcionam por `ALTER FUNCTION`
posterior — o loop `ALTER FUNCTION ... SET search_path = public` de 20260527/20260529, aplicado em
producao em 2026-12-12, e a restauracao de `20261223130000_restaura_search_path_achatado_12_12.sql`).
Por isso a trava le a **versao final** de cada funcao (redefinicao e `alter function` contam como
correcao) e trata as 17 medidas como lista fechada com o `proconfig` real; nome novo sem `search_path`
quebra o teste.

`tests/security/secd-search-path.test.ts`: 5 testes (leitor sintetico, correcao por `alter function`,
>100 funcoes cobertas, nenhuma violacao fora da lista, lista sem entrada morta). Verificado: vitest 5/5 e
`tsc -p tsconfig.app.json` 0 erros.

## Alerta de preco de gravacao passa a olhar o gold, nao so o bronze (2026-12-13)

`isSpotCustomizationStale` (`src/hooks/admin/useSpotCustomizationStatus.ts`) media so `raw_age_days`, que vem
de `max(updated_at)` em `supplier_customization_raw` - o **bronze**. Com o coletor rodando, o bronze fica
fresco todos os dias **mesmo quando a promocao para `product_customization_prices` (o gold) falha**, e o card
`SpotCustomizationStatusCard` aparecia verde com o preco de gravacao congelado. Foi exatamente o estado de
junho a dezembro/2026: 327 linhas de bronze coletadas, `prices_last_updated_at` em 2026-06-13 e o card sem
nenhum aviso.

Agora `isSpotCustomizationStale` soma duas condicoes: bronze parado (`isSpotBronzeStale`, regra antiga
preservada) **ou** gold parado (`idadeEmDias(prices_last_updated_at) > SPOT_CUSTOMIZATION_STALE_DAYS`).
`prices_last_updated_at` e opcional no tipo para nao quebrar chamadas parciais - ausente = semantica antiga.
A mensagem do card ramifica: "Ultimo lote ha N dias" (bronze) vs "Bronze em dia, mas os precos por produto
(gold) estao parados ha N dias - a promocao nao esta rodando".

Nao toca no `updated_at` do bronze: e o campo que alimenta o proprio alerta de bronze parado.

Verificacao: `OrfaosOrcamentosPaineis.test.tsx` + `useWebhookOutbox.test.tsx` 18/18, `eslint` exit 0,
`tsc -p tsconfig.app.json` 0 erros.

## 2026-12-13 — barra de "vistos recentemente" montada na pagina de produto

Achado desta sessao (nao constava no catalogo): `src/components/products/RecentlyViewedBar.tsx`
(149 linhas) nunca era importado por nenhuma pagina. O estado e a sincronizacao com o servidor
existiam — `useRecentlyViewedStore` + `useRecentlyViewedSync`, alimentados por
`ProductDetail.tsx:215` (`addToRecentlyViewed`) — e o unico consumidor visual do store era
`RecentlyViewedPopover`, montado em `CatalogHeader.tsx:188` e `FiltersPage.tsx:344`.

Efeito: quem abria um produto gravava o item, mas nao tinha nenhum atalho na propria pagina para
voltar ao que viu antes. A barra e agora montada em `ProductDetail.tsx` logo acima da secao de
produtos semelhantes, com guarda em `src/tests/orphan-mounts.test.ts`.

## 2026-12-13 — painel de prompts de IA declarado como legado (anexo B linha 62)

Medicao: `mockup_prompt_configs` tem 0 linhas em producao e **nenhuma** edge function nem hook do front
a consultam (grep em `supabase/functions` e `src`: as unicas referencias sao
`src/components/admin/MockupPromptManager.tsx` e `src/integrations/supabase/types.ts`). A razao e
estrutural: `supabase/functions/generate-mockup/index.ts:22-26` declara a funcao como *deterministic canvas
compositor* — a rota de IA ("nano-banana") foi removida — e o texto de gravacao exibido vem de
`src/hooks/mockup/techniquePrompts.ts`, hardcoded no front. Ou seja: a tabela nao tem consumidor por
desenho, nao por bug.

Decisao: nao apagar o painel (trabalho de outro agente, com historico de versoes em
`mockup_prompt_history`) e nao fingir que ele controla a geracao. O painel passou a declarar o estado
real: `Alert` no topo de `MockupPromptManager.tsx` (`data-testid="mockup-prompts-legado-aviso"`), titulo
"Prompts do Gerador de Mockups (legado)" e descricao da pagina admin reescrita
(`AdminPromptsIAPage.tsx:28`).

Trava: `tests/admin/mockup-prompt-manager-legado.test.ts` (4 casos) — aviso presente, pagina sem a
promessa antiga, nenhuma edge lendo `mockup_prompt_configs`, e o comentario do compositor
deterministico intacto. Se algum agente religar a config na geracao, o teste acusa e obriga a revisar o
aviso. Verificado: vitest 4/4, eslint limpo.

## 2026-12-13 — reconciliacao do anexo B: assistente do mockup e /admin/workflows

Duas entradas do anexo B estavam desatualizadas e foram fechadas **sem mudanca de codigo**, porque a medicao
provou que outro agente ja tinha concluido:

1. **Assistente de IA do mockup (Matheus)** — PR #4788 (`db835ce8d0`). `AIMockupAssistant.tsx:105-140` chama a
   edge `mockup-assistant` com `history` (ultimas 10 mensagens) e `context` (produto/tecnica/logo). Nao existe
   mais `freeTextEnabled`, `setTimeout` nem resposta fixa. Producao: a edge responde
   `401 UNAUTHORIZED_NO_AUTH_HEADER` sem token (publicada) e `ai_usage_logs` tem 0 linhas `mockup-assistant`
   — ainda sem uso real, o que e adocao e nao fiaacao.
2. **`/admin/workflows`** — a pagina (`AdminWorkflowsPage.tsx:28`) monta `WorkflowCanvas` e a persistencia vive
   em `src/hooks/admin/useWorkflows.ts` (grava em `ai_workflows` linhas 93/116/131/160, lista execucoes em
   `ai_workflow_runs` linha 179, executa pela edge `run-workflow` linha 254). Producao: `ai_workflows` e
   `ai_workflow_runs` existem, ambas com 0 linhas — nenhum workflow criado ainda.

## `anon` lia a composicao de produto de todos os tenants (2026-12-13)

Anexo A linhas 41/51 (`Views SECURITY DEFINER`) pediam "converter ou justificar" as views que ignoram
a RLS. Medido em producao em 2026-12-13: das 201 views de `public`, **23** rodam como dono (o resto ja
esta `security_invoker = on`). A maioria tem justificativa: as `*_public` existem para o catalogo
anonimo e foram desenhadas sem coluna sensivel; `mv_stock_velocity` alimenta "esgotado" na vitrine
(`ProductGrid`, `VirtualizedProductGrid`); `v_compras_catalogo` **ja** e `security_invoker = on`.

O caso sem justificativa era `public.mv_product_compositions` (wrapper DEFINER sobre
`analytics.mv_product_compositions`) com `SELECT` para `anon`. Testado com a sessao `anon` (so a anon
key, que vai no bundle): **8537 linhas** com `organization_id`, `product_name`, `total_materials` e
`materials_detail` de todas as organizacoes. Nenhuma rota publica consome essa view — o catalogo usa
`v_product_compositions_public`, que nao expoe `organization_id`.

`20261223200000_revoke_anon_composicoes_produto.sql` revoga o `SELECT` de `anon` e reafirma
`authenticated`/`service_role`. O wrapper continua DEFINER de proposito: o incidente de 2026-07-17
(403 em massa no PostgREST, registrado em `src/lib/db-retry.ts`) veio exatamente de converter wrapper
de `analytics` para `security_invoker = true`; aqui o controle e o `GRANT`.

Verificado em producao (`BEGIN ... ROLLBACK`): `anon` -> *permission denied*; `authenticated` ->
8537 linhas (sem regressao); rollback devolve `anon=r`. Guarda: `tests/rls/anon-sem-composicoes.test.ts`
(5 casos, inclui varredura de migrations posteriores que tentem devolver o grant). `eslint` exit 0;
`check-migration-filename-contract` e `check-migration-path-references` exit 0.

Tambem medido e **nao** alterado: `v_compras_precos_variante` devolve 0 linha para `authenticated`
porque a base `vw_variant_sale_prices` e `security_invoker = on` e a RLS filtra tudo — a view tem
28814 linhas como superusuario e nao tem consumidor no `src/` (so `v_compras_catalogo` e usada, por
`useCostPriceFreshness`). Fica registrado como codigo morto, nao como bug.
## Colaborador do kit passa a abrir e editar o kit (KMC-020, 2026-12-13)

Anexo A linha 75 (`Propriedade e isolamento (KMC-020)`) apontava como falta "testar o colaborador do kit".
Testado contra producao com dois vendedores reais: **o colaborador nao conseguia abrir o kit**.

Kit do vendedor A, colaborador B com `permission = 'edit'` em `kit_collaborators`. Sessao de B
(`role authenticated` + claims):
`SELECT custom_kits` = **0 linhas**, `UPDATE` = **0 linhas**, `DELETE` = **0 linhas**, mas
`SELECT kit_collaborators` = 1 linha. Ou seja B via a lista de convidados, podia comentar
(`kit_comments` aceita `is_kit_collaborator`), e nao abria o kit: o convite nao entregava nada.

Causa: a RLS de `custom_kits` so conhece dono e coordenador+ (`ck_select_own_or_coord`,
`ck_update_own_or_coord`) e as policies de `kit_variants` so conhecem o dono do kit.
`is_kit_collaborator` existia desde sempre, mas era usada **apenas** em `kit_comments` (2 policies).

`20261223190000_kit_colaborador_ve_e_edita.sql`: cria `is_kit_viewer` e `is_kit_editor`
(`SECURITY DEFINER` + `set search_path = public` para nao reentrar na RLS de `custom_kits`, que agora
consulta `kit_collaborators`, e `kit_collaborators` consulta `custom_kits` via `is_kit_owner` - recursao
infinita de policy). Colaborador le em qualquer permissao; grava so com `permission = 'edit'`;
`DELETE` do kit continua em `ck_delete_own_or_coord` (colaborador nao apaga kit alheio) e
`Owner can delete variants` nao foi tocada.

Matriz medida na mesma transacao (producao, `BEGIN ... ROLLBACK`): A dono le/escreve; B `edit` le kit e
variante e grava nos dois (DELETE 0); C `view` le kit e variante e nao grava (UPDATE 0 nos dois);
D vendedor sem convite nao ve o kit (0). Rollback reaplicado devolve exatamente os nomes antigos
(`ck_select_own_or_coord`, `ck_update_own_or_coord`, `Owner can view/insert/update variants`) e remove
os helpers.

Guarda: `tests/rls/kit-colaborador-access.test.ts` (7 casos). Verificado: `tests/rls` verde, `eslint`
exit 0, `tsc -p tsconfig.app.json` 0 erros.

## Kit Maker — P0 do custo de personalização e paridade tela/PDF (2026-12-24)

- **Anexo A, kit-maker linha 4 (P0)**: `parcial` → `implementado`. O total do kit não fecha
  silenciosamente em R$ 0: `price-calculator.ts:47-52,164` sinaliza, `useKitBuilderQuote.ts:175`
  bloqueia a criação do orçamento, a tela mostra "Preço pendente" e o PDF omite o total. Coberto por
  `subtotal-personalization.test.ts:80-107` e `kitPdfGenerator.test.ts:200`.
- **Anexo A, kit-maker linha 49**: `parcial` → `implementado`. Novo teste
  `kitParidadeTelaPdf.test.tsx` prova que o total do resumo comercial e o do PDF são o mesmo número.
  O rótulo de parcelas em si depende de decisão comercial (não há regra de parcelamento no orçamento).


## Kit Maker — revalidação das linhas 33, 35 e 56 (2026-12-24)

- **Linha 33** `parcial · codigo` → `parcial · dados`: a técnica por componente já é consultada
  (`PersonalizationConfig.tsx:277` → `print_area_techniques`) com 5 testes; o que falta é a dimensão
  por variante, que não existe no cadastro (`print_area_techniques` = 31.734 linhas / 4.400 produtos,
  sem coluna de variante).
- **Linha 35** `parcial`: paginação e estoque agregado já têm 3 testes; a lacuna real é a queda de
  estoque durante a revisão, que o cache de 60s (`useKitStockValidation.ts:314`) e a ausência de
  `refetchOnWindowFocus` (`query-config.ts:275`) escondem.
- **Linha 56** `parcial`: o servidor revalida preço em `fn_kit_quote_assert_server_price`, mas não há
  teste de paridade TS↔SQL nem versão da regra gravada no orçamento.

- **Correção da linha 35 (2026-12-24)**: a reclassificação anterior dizia que a queda de estoque
  durante a revisão ficava escondida pelo cache de 60s. Não fica: `useKitBuilderQuote.ts:381-391`
  refaz a checagem ao vivo no clique de criar orçamento e aborta em `unavailable`/`unknown`. O item
  passa a `implementado`; o cache só afeta o painel de resumo.


## Revista e orçamentos — linhas 4 e 16 (2026-12-24)

- **magazine-revista linha 4** `parcial · codigo` → `implementado`: publicar (8 contratos), despublicar e
  arquivar (máquina de estados + RPC forward-only) e duplicar (3 casos) têm teste automatizado. A ressalva
  que sobra é externa ao código: nenhum teste roda no GitHub Actions porque o repositório está com 0
  runners.
- **orcamentos-quotes linha 16** `nao_iniciado · codigo` → `resolvido · dados`: levantamento feito em
  produção — 3 itens com personalização, 0 sem custo, 8 orçamentos, exposição de R$ 0.


## Kit Maker — paridade TS×SQL da regra de encaixe (2026-12-13)

**Item:** `anexo-a` · kit-maker · linha 56 (aparece em duas seções; ambas atualizadas).
**Status:** `parcial · codigo` → `parcial · codigo`, com a pendência de teste de paridade fechada.

**Divergência real encontrada (não era só falta de teste).** O editor
(`src/lib/kit-builder/volume-calculator.ts`) valida com `PACKING_EFFICIENCY = 0.75` e exige que o item
caiba nas dimensões internas em alguma orientação (`canFitInSpace`, dims ordenadas);
`fn_check_item_fits` comparava com o **volume cheio** e ignorava orientação. Resultado: um item
30×2×2 cm numa caixa 20×20×20 era recusado no editor e **aprovado** pelo servidor.

**Correção.** `supabase/migrations/20261213130000_kit_fit_parity_packing_efficiency.sql`
(rollback em `supabase/rollbacks/20261213130000_rollback.sql`) reescreve `fn_check_item_fits` com a regra
canônica: `fits`, `available_volume` e `percentage_used` sobre a capacidade útil (volume interno
× 0,75), `packaging_volume` devolve a capacidade útil — é o campo que
`create_kit_quote_transactional` e `useKitFitsValidation` usam como limite, então os três
consumidores passam a concordar sem tocar no front — e caixa/produto sem dimensões devolve
`fits = NULL` em vez de um bloqueio inventado (mesma semântica de `confidence: 'unknown'` no TS).

**Prova.** `tests/sql/kit-fit-parity/` (fixture + assert + `run-tests.py`, container `postgres:17.6`
descartável, `--network none`): 7 asserções **PASS** em 2026-12-13, incluindo o caso da
orientação e o de volume cheio que passa de 0,75. Os mesmos 7 cenários em
`src/lib/kit-builder/__tests__/volume-calculator.parity.test.ts` (7/7 verde) fecham o lado TS. Regressão
do bloco Kit: 49 arquivos / 325 testes verdes.

**Pendente.** A migration é DDL em produção → regra 8: vai em PR aberta, aguardando o dono.
O orçamento ainda não grava qual versão da regra o aprovou.

## Alerta de falha do CRM: edge existia, cron nunca agendado (2026-12-13)

Item `P1 · 13` de `clientes-crm-integracoes.md` (`orfao`). A edge `crm-callback-alerts` foi escrita em 05/12 e o SQL
manual de agendamento (`docs/sql/crm_callback_alerts_cron.sql`) nunca foi aplicado: em 13/12 não havia job em
`cron.job` nem chave de limiar em `system_settings`. No período, `crm_callback_events` acumulou 111 eventos, **62 de
erro (56%)**, sem nenhum alerta ao time.

Dois ajustes, no mesmo PR (aberto por conter migration — regra 8):

1. `supabase/functions/crm-callback-alerts/index.ts` passou a autenticar também por `x-cron-secret` = vault
   `CRON_SECRET` (o padrão dos 14 jobs que já usam esse segredo). O motivo: o SQL original pedia a service role no
   Bearer, mas `SUPABASE_SERVICE_ROLE_KEY` **não existe no vault** do projeto, logo o cron jamais conseguiria
   autenticar. O Bearer service_role continua aceito para chamada manual, e sem nenhum dos dois a edge segue 401.
2. `supabase/migrations/20261224120000_cron_crm_callback_alerts.sql`: cria a chave `crm_callback_alerts` com os
   limiares padrão e agenda o job `crm_callback_alerts` de minuto em minuto via `net.http_post` +
   `get_edge_functions_base_url()`. É fail-loud: falta de pg_cron, pg_net, base URL ou segredo levanta exceção —
   aviso silencioso foi exatamente o que manteve o alerta órfão.

Validação: migration rodada em `BEGIN … ROLLBACK` no banco canônico (job e chave criados, 0 resíduo);
`deno test supabase/functions/tests/crm-callback-alerts-cron_test.ts` → 5/5 verdes.

## 2026-12-13 — SECURITY DEFINER: EXECUTE de `authenticated` fechado em 192 rotinas internas (anexo A linha 72, P1)

No Postgres, função nova nasce com `EXECUTE` para `PUBLIC`; `anon` e `authenticated` herdam. Os quatro gates do repo
cobriam `search_path`, hardening de migration nova, drift de `anon` e auditoria live de `proconfig` — **nenhum olhava
para `authenticated`**.

Medição em produção (`doufsxqlfjyuvxuezpln`, 13/12): 707 funções SECURITY DEFINER em `public`; 691 executáveis por
`authenticated`; 5 por `anon` (todos intencionais: `fn_super_filtro*`, `check_login_rate_limit`, `submit_quote_response`
por token); 0 sem `search_path`. Cruzando com o código: 329 escrevem sem checar `auth.uid()`/papel, 298 não têm
nenhum `.rpc()` no repo, 276 também não aparecem em `src/` nem em `supabase/functions/` (ignorando `types.ts` gerado).
Das 276, 83 são chamadas por função SECURITY INVOKER ou por view e ficaram de fora — revogar quebraria trigger/leitura.

`20261213160000_revoga_execute_secd_internal_authenticated.sql` revoga `EXECUTE` de `PUBLIC`, `anon` e `authenticated` nas
**192 restantes (193 funções — uma tem duas assinaturas)** e re-concede a `service_role`. Cada nome fica registrado em
`public.secd_execute_revoked` (RLS on, sem policy, `service_role` lê) para auditoria e rollback.

Garantias verificadas antes de revogar: **0** das 192 aparece em `pg_policies` (policy roda como o usuário atual); as 68
usadas por `pg_cron` rodam como `postgres`; as 119 chamadas por outras SECURITY DEFINER rodam como o owner.

Prova (produção, transação revertida): funções executáveis por `authenticated` 691 → **498**; 0 ainda em `anon`;
0 sem `service_role`; `fn_super_filtro` e as RPCs do app (`check_edge_rate_limit`, `fn_apply_crm_callback`,
`fn_check_login_allowed`) mantêm `EXECUTE`; rollback re-concede 193 funções e remove a tabela. Guarda:
`tests/db/secd-revoke-guard.test.ts` (6 testes).

Aplicação em produção pendente (regra 8).



## 2026-12-13 — Credenciais de fornecedores saem do texto puro e vão para o Vault (anexo A linha 30, P1)

`public.suppliers.api_credentials` carregava senha e token de integração em texto puro. Medido em produção:
5 fornecedores, 3 com credencial preenchida — XBZ Brindes (`auth_method`, `client_code`, `sync_config`,
`clientes_rate_limit`), Asia Import e Só Marcas (`password`, `username`, `token_base64`, `default_state`).

A migration `20261107180000` só revogou o `SELECT` da coluna para `anon`/`authenticated`; o valor continuava
legível por `postgres`/`service_role`, entrava em dump e backup, e qualquer `UPDATE` de `authenticated` podia
gravar um segredo novo ali.

`20261213140500_supplier_credentials_para_vault.sql` faz três coisas: copia cada JSON para `vault.secrets`
como `supplier_credentials_<slug>_<id8>` (criptografado em repouso), troca o valor da coluna por
`{"vault_ref": ..., "migrated_at": ...}` e instala `suppliers_api_credentials_guard_trg`, que recusa
`password`, `token`, `secret`, `api_key`, `credential` e correlatos em qualquer nível do JSON.

Prova executada em produção dentro de transação revertida: 3/3 valores do Vault idênticos ao original
(`decrypted_secret::jsonb = api_credentials`), guarda bloqueia `{"password":"x"}` com `ERRCODE 23514` e
aceita `{"vault_ref": ...}`; rollback devolve 5/5 linhas idênticas ao original, apaga os 3 segredos e a
guarda (é preciso removê-la antes de restaurar, senão ela barra o próprio rollback — corrigido).

Nenhum consumidor de código lê `api_credentials`: o front usa `v_suppliers_public` (sem a coluna) e as
integrações leem do Vault. Nenhuma função SQL e nenhuma view usam a coluna (medido em `pg_proc` e
`information_schema.view_column_usage`) — por isso a troca por referência não quebra nada.

Fora do escopo (registrado): `integration_credentials.secret_value` (21 linhas, todas com `secret_name`
também) ainda tem valor literal em 12 linhas e é lido de verdade por `_shared/credentials.ts:444` e
`webhook-inbound/index.ts:240` — migrar essa tabela exige trocar o resolvedor de credenciais das edges.



## Revalidaçãõo 13/12 — monitor de vitalidade da CI (anexo A linha 476)

**Monitor de vitalidade da CI — `implementado {{dot}} codigo` (migration aguarda aval).** O monitor que faltava existe agora: cron `ci-vitality-monitor` de hora em hora chama uma edge fora do Actions, que lé a API pública do GitHub sem token, classifica o veredito e grava snapshot + alerta. O ponto central é que ele continua funcionando quando o Actions não funciona — é a única coisa no sistema que olha a CI de fora.

**Modo de falha real é outro.** O desenho do postmortem de 02/12 previa "todos os runs em `startup_failure`". Medido em 13/12 12:40Z: 800 runs concluídos com 198 success / 68 failure / 518 cancelled / 16 action_required, e nos 100 mais recentes 11 pending + 57 queued. Ou seja: existe runner e o que trava é fila por concorréncia/cancelamento. Por isso o monitor tem `fila_travada` e `sem_sucesso` além de `startup_failure` — um alerta que só olhasse `startup_failure` ficaria verde com a CI travada.

**Validaçãõõ desta rodada:** `deno test` 8/8 em `_shared/ci-vitality.test.ts`; `deno check` exit 0 na edge; `check-edge-authorization` 117/117 com a entrada `service`/`custom`; `cors-snapshot.json` regenerado; migration aplicada em transação revertida (veredito inválido barrado pelo CHECK, anon barrado com 42501, alerta duplicado barrado pelo índice único parcial, dois cron jobs agendados, secret criado no Vault, zero resíduo depois do ROLLBACK). Nada foi aplicado em produçãõo.



## Matriz RBAC_ROUTES com gate de CI (13/12/2026)

A matriz de rotas de `/admin/rbac-routes` existia só como documentação: nenhum script, teste ou workflow a
comparava com o roteador real. Na primeira medição o roteador tinha 79 rotas que a matriz não citava — todas
essas apareciam como "não mapeadas" na tela de governança de acesso.

O que passou a existir:

- `scripts/check-rbac-route-matrix.mjs` — lê os 6 arquivos de `src/routes/`, herda o guard de cada bloco
  (`<AdminRoute />`, `<DevRoute />`, `<ProtectedRoute />`) e exige entrada correspondente na matriz. O leitor de
  JSX foi escrito à mão porque o `>` de `element={<AdminRoute />}` quebrava a regex e fazia toda rota de admin
  parecer protegida por `ProtectedRoute` (94 divergências falsas). Ignora o harness (`/__visual`, `/__test`,
  `/debug`) e o catch-all `*`, mas não a raiz `/`.
- `tests/security/rbac-route-matrix.test.ts` — 10 testes: as 5 regras do gate, o leitor (guard com `>` dentro de
  chaves, path com aspas simples, normalização de barra) e um teste que roda contra o código real.
- `.github/workflows/deploy-gates.yml` — "Gate 1.12.1", no mesmo passo bloqueante dos gates de contrato.

Correções que o gate forçou na matriz: `/approve/:token` → `/aprovar/:token` (nome real), `/status` →
`/admin/status` com guard `DevRoute`/papel `dev`/MFA AAL2, e saída de `/proposta/:token`, `/kit/:token` e
`/dossie/:token`, removidas de propósito pela decisão 010/011 em 07/05/2026 (portais públicos por link sem login
deixaram de existir). 79 rotas foram classificadas com rótulo PT-BR, papel e exigência de MFA conforme o guard.

Resultado: 181 inconsistências → 0, com `rotas no roteador: 158 | entradas na matriz: 148`.










## Estoque/Fornecedores — SPOT: coleta semanal do feed de personalizacao (2026-12-13)

Item reclassificado: **`estoque-fornecedores-frete` linha 9 · parcial · codigo -> implementado (PR aberta)**.

Evidencia coletada antes da implementacao:

- `supplier_customization_raw`: 327 linhas, `max(updated_at)` = `2026-06-23 07:03:24`.
- Nenhum `cron.job` de customizacao SPOT (os ativos sao stock/alerta/imagens).
- `upsert_supplier_customization_raw` em producao nao lista `content_hash` no INSERT, mas a coluna
  e `NOT NULL` sem default -> `23502` em qualquer linha nova; nas existentes o `ON CONFLICT`
  compara um hash que nunca e atualizado, reabrindo o item sempre.
- API validada ao vivo: `AuthenticateClient` (200 + `Token`) e `customizationtables?lang=PT`
  (200, `Count=299`).

Entregue em `20261213140000_spot_customization_weekly_sync.sql` (+ rollback): upsert corrigido,
`fn_spot_customization_ingest`, `fn_spot_customization_sync_tick`, cron `spot-cust-weekly-sync`
via `fn_cron_safe_run(311213, ...)`. Harness `tests/sql/spot-customization-ingest` (16 assercoes,
`PASS`) e doc `medallion/fornecedores/SPOT/COLETA_CUSTOMIZATION_TABLES.md`.

## Registro de consentimento LGPD — tabela `consent_logs` (2026-12-14)

`docs/LGPD.md` já declarava `consent_logs` como fonte dos consentimentos e dizia que `anonymize-user` a
expurgava, mas a tabela nunca existiu (`SELECT to_regclass('public.consent_logs')` -> `null`, 0 ocorrências
no código). Implementado ponta a ponta em PR aberta (DDL exige aval do dono):

- **Migration** `supabase/migrations/20261214120000_create_consent_logs.sql`: tabela append-only (revogação
  é linha nova com `granted = false`), `GRANT SELECT` para `authenticated` + CRUD limitado para `service_role`,
  RLS ligada, policies `consent_logs_select_own` (`user_id = auth.uid()`) e `consent_logs_select_admin`
  (`public.is_admin()`), trigger `trg_consent_logs_append_only` (UPDATE sempre 23514; DELETE só por
  `postgres`/`service_role`/`supabase_admin`) e RPC `record_consent(kind, version, granted, source)`
  `SECURITY DEFINER` com `search_path = public`, que tira o `user_id` de `auth.uid()` (42501 sem sessão).
  Rollback em `supabase/rollbacks/20261214120000_rollback.sql`.
- **App** `src/services/consentService.ts`: único caminho de escrita (`TERMS_VERSION = '2026-12-14'`),
  `recordTermsConsent()` chamado no login (`src/pages/auth/postLoginGuards.ts`, fire-and-forget dentro de
  `ensureIPAllowed`) e `listMyConsents()` para o histórico.
- **LGPD no expurgo**: `supabase/functions/anonymize-user/index.ts` apaga `consent_logs` do usuário no bloco 2b
  e devolve `wiped.consents` na resposta — o documento deixa de estar à frente do código.
- **Verificado**: `tests/contracts/consent-logs-migration.test.ts` (9) + `src/services/__tests__/consentService.test.ts` (8)
  = **17/17 PASS**; eslint limpo; `tsc --noEmit` 0 erros; gates de migration offline passaram
  (`check:migration-filename-contract`, `check:migration-receipts`, `check:migration-refs`, `ssot:schema:check`,
  `preflight-migration-apply --version=20261214120000`); recibo `pendente` gravado em `supabase/MIGRATIONS_SYNC_LOG.md`.
- **Residual**: não há UI de revogação de marketing/cookies ainda — `listMyConsents` está pronto para alimentar a tela.
- **NÃO VERIFICADO**: migration não aplicada em produção; `src/integrations/supabase/types.ts` só passa a
  conhecer `consent_logs`/`record_consent` depois da aplicação + `types:generate:supabase`.

## Colaborador do Kit Maker: leitura, escrita e posse (2026-12-24)

- **anexo-a — kit-maker — linha 75** `parcial → codigo` → `implementado → codigo`. Causa medida no banco
  vivo (`pg_policies` de `public.custom_kits`): existiam só `ck_select/update/delete_own_or_coord` e
  `ck_insert_self`, todas por dono ou coordenação. `kit_collaborators` e `kit_comments` já usavam
  `is_kit_owner OR is_kit_collaborator`, mas `custom_kits` nunca aplicou o mesmo padrão — por isso o colaborador
  `edit` não abria o kit compartilhado. A migration `20261224100000_kit_collaborator_access.sql` cria
  `is_kit_editor`, as duas policies de colaborador, `set_custom_kit_favorite`, torna `is_kit_collaborator`
  `SECURITY DEFINER` (o INVOKER recursava RLS: `custom_kits → kit_collaborators → is_kit_owner → custom_kits`),
  ajusta `save_custom_kit_atomic` e `set_custom_kit_pinned` para aceitar o colaborador sempre em nome do dono
  (o pin sweep continua escopado ao dono) e instala `trg_custom_kits_guard_owner`, que barra a troca de `user_id`
  pelo colaborador (sem ele a policy de UPDATE deixava o colaborador virar dono do kit).

- **anexo-a — kit-maker — linha 74** `parcial → codigo` → `parcial → codigo` (mais perto). A função
  oficial de favoritar kit agora existe e a tela passou a usá-la (`KitLibraryPage.tsx:183`); o que falta é
  só ligar a suíte SQL a um job de CI.

**Verificado nesta sessão:** `python3 tests/sql/custom-kits-rls/run-tests.py` → **79/79 PASS** (Docker
`postgres:17.6`, `--network none`, produção intocada; a suíte aplica a migration real depois da fixture);
rollback testado em cluster descartável — aborta com `kit_collaborators` preenchido
(`kit_collaborators has rows`), aplica limpo quando vazio e devolve as 4 policies originais com
`is_kit_collaborator` de volta a INVOKER; migration idempotente (aplicada duas vezes, sem erro);
`npx tsc --noEmit` → exit 0 / 0 erros; eslint limpo nos arquivos tocados; `vitest run` nos dois testes de
favorito → 9 PASS; `check-edge-live-coverage` 115/115 e `check-contract-coverage` OK.
**Pendente (regra 8 / dono):** PR aberta, migration não aplicada em produção.

## Varredura de descontinuados da SPOT agendada (2026-12-13)

- **Item**: anexo A, bloco de estoque/fornecedores — “Produtos descontinuados na SPOT continuam ativos no catálogo”
  (`P1 · linha 13` de `estoque-fornecedores-frete.md`).
- **Status**: `orfao` → `parcial · codigo + migration`.
- **Causa medida**: `fn_admin_spot_removed_sweep` e `fn_mark_removed_from_spot` existem, têm janela de 72h sobre
  `last_synced_at` e cobertura mínima de 80%, mas **nenhum cron as chama** e o `dry_run` padrão é `true`
  — a varredura só acontece se um admin clicar em “aplicar” em `AdminDescontinuadosPage`.
- **Números de 2026-12-13**: 3.665 SKUs ativos, 0 marcados como removidos, último stock sync 03:25 UTC,
  dry-run com janela de 72h = 197 SKUs a remover, cobertura 94,6%.
- **Implementado**: `20261224130000_cron_spot_removed_sweep.sql` — nova função
  `fn_spot_removed_sweep_scheduled(p_dry_run default false, p_window_hours default 72)` (SECURITY DEFINER,
  `REVOKE` de `anon`/`authenticated`, `GRANT` para `service_role`) + job `spot-removed-sweep` diário às 04:45,
  com `RAISE EXCEPTION` quando falta pg_cron, a função de marcação ou o fornecedor.
- **Validação**: transação `BEGIN`/`ROLLBACK` contra produção — job criado, execução real marcou 197,
  log em `product_sync_logs` (`success`, 3.468 processados / 197 atualizados), 0 resíduo após rollback.
- **Guarda**: `tests/db/spot-removed-sweep-cron.test.ts`, 8/8 verdes.
- **Pendência**: aplicar a migration em produção (PR aberta por regra 8).

## Correção da tautologia de RLS em atributos de catálogo (2026-12-13)

**`P1 · 15`, `P1 · 16` e o item de tautologia → `parcial · migration`.** Medido em produção:
`attribute_definitions` e `attribute_groups` têm as 8 policies com
`organization_id IN (SELECT <tabela>.organization_id FROM profiles ...)`, que é `X IN (X)` — sempre
verdadeiro para quem tem perfil. `material_variations` já estava correta. As duas migrations que
tentaram corrigir (20261130011644 e 20261206111500) constam como aplicadas em
`supabase_migrations.schema_migrations`, mas o texto antigo voltou ao banco.

Migration `20261224160000_corrige_tautologia_rls_atributos.sql` reescreve as 8 policies com o escopo
real (`SELECT pr.organization_id FROM profiles pr WHERE pr.id = auth.uid()`), mantém
`is_org_owner_or_admin(organization_id)` no UPDATE e adiciona guarda que aborta se a auto-referência
voltar. Rollback em `supabase/rollbacks/20261224160000_rollback.sql`.

Validação desta rodada: `tests/db/rls-tautologia-atributos.test.ts` — **7/7 verdes**; transação com
`ROLLBACK` contra produção → 0 policies auto-referentes dentro da transação, 8 depois do rollback; leitura
como `authenticated` preservada (46 definições e 8 grupos). Nada aplicado em produção (regra 8).

## 2026-12-13 — `consent_logs` (LGPD): registro do aceite dos termos + gate no app

O anexo A (linha 37) dizia `nao_iniciado`: nao existia registro de quem aceitou os Termos de Uso ou a
Politica de Privacidade, quando nem em qual versao. Medido antes de agir: **zero** ocorrencias de
`consent_log` no repositorio e **zero** de `consent` em `src`; as paginas publicas existiam
(`src/routes/public-routes.tsx:57-58`) mas ninguem provava o aceite.

Implementado ponta a ponta:

- `supabase/migrations/20261223160000_consent_logs_lgpd.sql` — tabela `public.consent_logs`
  (`user_id` FK `auth.users` on delete cascade, `kind` com check `terms|privacy|marketing`, `version`
  com check `^\d{4}-\d{2}-\d{2}$`, `accepted_at`, `ip_address`, `user_agent`, `metadata`), indice unico
  `(user_id, kind, version)` e indice de leitura `(user_id, kind, accepted_at desc)`. RLS ligada:
  `select` para o dono ou `is_supervisor_or_above()`, `insert` so com `user_id = auth.uid()`; **sem**
  policy de UPDATE/DELETE (log imutavel) e `revoke all ... from anon`. Rollback em
  `supabase/rollbacks/20261223160000_rollback.sql`.
- `src/lib/legal/consent.ts` — `CONSENT_VERSIONS` (`2026-05-16`, a data publicada no rodape das duas
  paginas), `missingConsents()`, `fetchAcceptedConsents()` (propaga erro) e `recordConsent()`
  (idempotente: trata `23505` como sucesso).
- `src/hooks/legal/useConsentGate.ts` — react-query por usuario com `retry: false`; **fail-open**:
  `mustAccept` so fica `true` quando a leitura teve sucesso e falta aceite da versao vigente.
- `src/components/legal/ConsentGate.tsx` — modal nao fechavel (Esc, clique fora e interacao externa
  bloqueados), checkbox de ciencia + links para `/termos` e `/privacidade`, botao "Aceitar e continuar".
- `src/components/layout/MainLayout.tsx` — `<ConsentGate />` montado no layout autenticado.

Verificado: `tests/components/legal/ConsentGate.test.tsx` 4/4 (nao renderiza com aceite em dia; bloqueia
sem checkbox; registra ao confirmar; `missingConsents` ignora versao vigente e cobra a atrasada),
`tsc -p tsconfig.app.json` 0 erros e eslint sem erro nos arquivos novos.

RESSALVA: a migration **nao foi aplicada** em producao (DDL, regra 8 — PR aberta aguardando aval do dono).
Como o gate e fail-open, o app continua funcionando sem a tabela; no dia em que a migration entrar, o
aceite passa a ser cobrado e registrado.
## 2026-12-13 — webhooks de saída: pedido e desconto (anexo A linha 11)

Medição antes de mexer (produção, projeto `doufsxqlfjyuvxuezpln`):

- `pg_proc` de `dispatch_quote_webhook_event`: 49 linhas de corpo, só `quote.created` / `quote.<status>`, grava em `webhook_outbox`. Nenhuma menção a `orders` ou `discount_approval_requests` — a versão multi-tabela de `20260514112149_edge_function_secrets_callers_hardening.sql` foi sobrescrita pela de `20260419130037`.
- `pg_trigger` em `public.quotes`: 15 triggers, nenhuma de webhook. Em `public.orders`: 5, nenhuma. Em `public.discount_approval_requests`: 12, nenhuma.
- `public.webhook_outbox`: **0 linhas** em qualquer evento.
- `public.outbound_webhooks`: 1 endpoint ativo (`Promo Champions Sync`) inscrito em `quote.sent, quote.approved, quote.rejected`.
- `webhook-dispatcher` (489 linhas) é genérico: casa `outbound_webhooks.events` por `contains`, sem allowlist de nome de evento.
- `fn_process_webhook_outbox_batch` existe, mas nenhum cron com nome `webhook-outbox` está agendado em `cron.job`.

Decisão: manter o modelo de **outbox** (assíncrono, já previsto por `20261223140000` e `20261223140100`, ambas em `main`) em vez do `http_post` síncrono de 14/05, que segurava a transação do pedido por até 5s.

Entregue em `20261223150000_webhooks_quote_order_discount.sql`: função multi-tabela (três ramos + filtro de assinatura + `EXCEPTION WHEN OTHERS`) e as três triggers. Rollback em `supabase/rollbacks/20261223150000_rollback.sql` restaura o corpo que está em produção hoje.

Verificação: aplicada e exercitada em Postgres 15 descartável (`docker run postgres:15-alpine`) com tabelas mínimas — 9 asserções cobertas por `tests/db/webhooks-multi-tabela-guard.test.ts` (9/9 verde), incluindo o caso "última definição da função no repositório vence", que impede uma migration nova de apagar os ramos de pedido/desconto em silêncio.

**Ressalva (regra 8)**: sem aplicação em produção. As três migrations (`140000`, `140100`, `150000`) estão no repositório e nenhuma rodou; até rodarem, `webhook_outbox` continua vazia e nada é entregue.
## 2026-12-13 — segunda metade do pipeline do preco de gravacao da Spot (anexo A linha 9)

`fn_promote_customization_to_gold` existe em producao, e idempotente (`ON CONFLICT DO UPDATE`
em `product_customization_prices`) e **nenhum** `cron.job` a executava. Medido em 13/12/2026:

| Objeto | Estado |
|---|---|
| `supplier_customization_raw` | 327 linhas, todas `pending`, `processed_at` NULL |
| `supplier_products_raw` | 3.979 linhas do fornecedor, atualizadas no mesmo dia |
| `product_customization_prices` | 28.449 linhas, `max(updated_at)` = **2026-06-13** |
| `cron.job` | nenhum job com `promote`/`customization` no comando |

Execucao medida em transacao com `ROLLBACK`: **5,8 s**, `products_processed` 1.219,
`records_inserted_or_updated` 33.159, `skipped` 0 — ou seja **4.607 precos por produto
faltando na gold**. O preco de personalizacao usado na cotacao estava congelado ha seis meses
enquanto o catalogo do fornecedor era atualizado de hora em hora.

`supabase/migrations/20261223170000_cron_spot_customization_promote.sql` cria
`fn_spot_customization_promote_tick()` (promove, marca o lote como `processed`, registra em
`spot_stock_collect_log` fase `cust_promote`) e agenda `spot-cust-promote-daily` as 06:00 UTC
via `fn_cron_safe_run(4402, ...)`. `updated_at` **nao** e tocado, para nao apagar o alerta de
bronze parado (`raw_age_days` -> `isSpotCustomizationStale`).

Nao aplicado em producao — DDL/cron aguardam aval (regra 8). A coleta do bronze continua na
PR #5258 (`20261213140000_spot_customization_weekly_sync.sql`), tambem retida.

## Estoque/Fornecedores ? SPOT: cat?logo di?rio e desativa??o por aus?ncia (2026-12-13)

- **estoque-fornecedores-frete linha 13** `orfao ? codigo` ? `resolvido ? codigo`: a desativa??o de produto descontinuado
  passou a ser derivada do feed. O endpoint `CanceledProducts` da SPOT responde HTTP 200 com
  `{"CanceledProducts":null,"Count":0,"ErrorCode":2}` em todas as varia??es testadas (`lang`, `date`, `sinceDate`,
  `UpdateDate`) e o singular devolve HTML, ent?o cancelado n?o tem sinal direto: o produto ativo deixa de aparecer no
  `OptionalsComplete` e em `stocks`. `fn_spot_catalog_deactivate_absent` desativa com trava de sanidade (`min_ratio`
  0,9 ? feed menor que 90% da base n?o muda nada) e grava cada movimento em `spot_catalog_absent_log`, o que torna a
  decis?o revers?vel: produto que volta ao feed ? reativado automaticamente. Medido hoje: 1.279 refer?ncias no feed
  contra 1.233 produtos na base, 83 delas ativas sem correspond?ncia no feed.
- **estoque-fornecedores-frete linha 14** `abandonado ? codigo` ? `resolvido ? codigo`: `fn_spot_catalog_collect_sync`
  fecha o ciclo Bronze ? Prata ? Ouro que estava parado desde 26/06/2026. A causa foi medida: `max(processed_at)` em
  `supplier_products_raw` era 26/06/2026 enquanto 3.671 linhas tinham `updated_at` posterior ? data de processamento,
  e nenhum `cron.job` chamava `fn_spot_process_batch`/`fn_spot_process_ref`. O coletor autentica, baixa o
  `OptionalsComplete` (31.163.307 bytes / 3.776 SKUs / 1.279 refer?ncias, validado ao vivo), ingere por
  `fn_ingest_bronze_batch`, promove os pendentes e marca o raw como `processed` ? sem esse ?ltimo passo o lote
  reprocessaria as mesmas refer?ncias todo dia. Cron `spot-catalog-daily-sync` de hora em hora com guard de frescor de
  20 h respeita a cota de 22 leituras/dia do feed.

