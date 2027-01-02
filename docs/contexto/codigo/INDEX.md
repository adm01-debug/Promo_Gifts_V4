# Contexto do projeto para agentes de IA

GERADO AUTOMATICAMENTE por scripts/ai-context/gerar.mjs — não editar à mão; será sobrescrito.
Publicado em `docs/contexto/codigo/` na branch `contexto` (gerada, nunca abra PR dela) a cada push em `main` e de hora em hora pelo workflow `contexto.yml`; índice único das três fontes em `docs/contexto/00-INDEX.md`. Gere local com `node scripts/ai-context/gerar.mjs`. Commit-base: `3ba557b6990aee6f5649395ba6b5caeccb38ce44` (2027-01-02T08:08:06-03:00).

## Como usar (leia antes de planejar ou executar qualquer tarefa)
1. **Tela/rota/menu** → `rotas.json` (url/vista/menu → arquivo → hooks → tabelas → edges; `rotas_http_backend` para APIs) e `modulos.json` (módulo inteiro + dependências entre módulos).
2. **Hook/serviço/lógica** → `hooks.json`, `logica.json` (quem usa, o que toca, se tem teste).
3. **Edge function / serverless** → `edge-functions.json` (verify_jwt, tabelas, env, quem chama, órfãs).
4. **Banco** → `banco.json` (colunas, RLS, policies, índices, FKs, triggers, cron jobs, buckets, drift migration×types, uso no código) — visão do código; para o banco vivo use o MCP.
5. **Antes de criar arquivo** → `convencoes.json` (onde ficam as coisas, nomenclatura, alias), `componentes.json` (nomes duplicados, órfãos), `grafo.json` (hubs, ciclos de import) e `grafo-graphify.json` (grafo por AST: comunidades, símbolos mais chamados, comunidade de cada arquivo).
6. **CI/scripts/deploy/env/integrações/permissões/flags** → `ferramentas.json` e `scripts.json`.
7. **Antes de abrir PR** → `testes.json` (o que tem e não tem teste, onde os testes ficam), `baseline.json` (alertas, TODOs, hotspots, últimos commits).
Os JSONs são grandes: filtre com `grep`/`jq` pelo caminho/arquivo/tabela da sua tarefa; não carregue tudo.

## Stack
- linguagens: TypeScript (6248), SQL (4344), Markdown (1768), JavaScript (485), JSON (173), YAML (125), Shell (36), Python (35)
- linguagem_principal: TypeScript
- framework: React
- backend_http: n/d
- bundler: Vite
- roteador: react-router
- banco: Supabase
- testes: vitest, playwright
- ui: tailwind, radix/shadcn
- estado: react-query, zustand
- gerenciador_pacotes: npm
- node: 22.22.1
- python: n/d
- deploy: vercel
- monorepo: n/d
- pastas_fonte: src

## Números
| item | qtd |
|---|---|
| arquivos_total | 13510 |
| arquivos_codigo | 6763 |
| linhas_codigo | 1220842 |
| rotas | 178 |
| rotas_http_backend | 13 |
| vistas_por_id | 0 |
| itens_menu | 227 |
| modulos | 203 |
| componentes | 1486 |
| hooks | 811 |
| edge_functions | 118 |
| tabelas | 660 |
| migrations | 3499 |
| cron_jobs | 195 |
| testes | 3240 |
| workflows | 97 |
| scripts | 311 |
| docs_md | 1768 |

## Onde ficam as coisas
- telas: src/pages (149), src/components (3), api/health.ts (1)
- componentes: src/components (1123), src/pages (242), recovery/src-legacy (100)
- hooks: src/hooks (458), recovery/src-legacy (196), src/components (90)
- servicos_logica: src/lib (354), src/utils (37), src/services (26)
- testes: tests/ (1177), co-localizado (__tests__) (1170), e2e/ (642)
- edge_functions: supabase/functions
- migrations: supabase/migrations
- scripts: scripts/ci-local (11), scripts/lib (8), scripts/replay-migration-chain (8)
- docs: docs (155), (raiz) (14), .github (4)
- nomenclatura: {"componentes":"PascalCase (96%)","hooks":"use + PascalCase","servicos":"camelCase (50%)","edge_functions":"kebab-case (99%)","tabelas":"snake_case (87%)"}
- instruções para agentes no repo: .claude/CLAUDE.md, AGENTS.md, CLAUDE.md

## Módulos (menu → domínio)
| módulo | itens de menu | telas/rotas | arquivos | hooks locais | edges | tabelas |
|---|---|---|---|---|---|---|
| api | 0 | 4 | 4 | 0 | 0 | 0 |
| components/access | 1 | 1 | 2 | 0 | 0 | 1 |
| components/admin | 0 | 0 | 420 | 534 | 10 | 144 |
| components/audit | 1 | 1 | 4 | 21 | 0 | 9 |
| components/auth | 0 | 0 | 8 | 17 | 0 | 5 |
| components/bi | 0 | 0 | 23 | 297 | 4 | 45 |
| components/cart | 0 | 0 | 17 | 288 | 4 | 45 |
| components/catalog | 0 | 0 | 8 | 328 | 5 | 56 |
| components/collections | 0 | 0 | 17 | 295 | 5 | 50 |
| components/common | 0 | 0 | 25 | 305 | 4 | 47 |
| components/compare | 0 | 0 | 24 | 294 | 5 | 48 |
| components/dashboard | 0 | 0 | 10 | 303 | 4 | 57 |
| components/dev | 0 | 0 | 6 | 21 | 0 | 8 |
| components/effects | 0 | 0 | 5 | 28 | 0 | 8 |
| components/engraving | 0 | 0 | 6 | 54 | 0 | 11 |
| components/expert | 0 | 0 | 14 | 287 | 5 | 45 |
| components/favorites | 0 | 0 | 13 | 284 | 4 | 45 |
| components/filters | 0 | 0 | 23 | 285 | 4 | 46 |
| components/freight-plan | 0 | 0 | 9 | 18 | 0 | 10 |
| components/intelligence | 0 | 0 | 28 | 305 | 4 | 49 |
| components/inventory | 0 | 0 | 48 | 341 | 5 | 56 |
| components/kit-builder | 0 | 0 | 55 | 338 | 4 | 62 |
| components/kit-library | 0 | 0 | 9 | 33 | 0 | 9 |
| components/layout | 4 | 4 | 25 | 605 | 11 | 139 |
| components/magic-up | 0 | 0 | 18 | 284 | 4 | 45 |
| components/mockup | 0 | 0 | 48 | 291 | 4 | 45 |
| components/notifications | 0 | 0 | 7 | 32 | 0 | 9 |
| components/novelties | 0 | 0 | 7 | 318 | 5 | 50 |
| components/pdf | 0 | 0 | 15 | 0 | 0 | 0 |
| components/pricing | 0 | 0 | 21 | 284 | 4 | 45 |
| components/products | 0 | 0 | 120 | 340 | 5 | 58 |
| components/quotes | 0 | 0 | 72 | 356 | 5 | 67 |
| components/replenishments | 0 | 0 | 9 | 319 | 5 | 50 |
| components/search | 0 | 0 | 27 | 311 | 5 | 52 |
| components/security | 0 | 0 | 10 | 52 | 0 | 18 |
| components/shared | 0 | 0 | 5 | 20 | 0 | 8 |
| components/simulator | 0 | 0 | 26 | 64 | 0 | 11 |
| components/system | 0 | 0 | 18 | 38 | 0 | 7 |
| components/ui | 0 | 0 | 61 | 35 | 1 | 8 |
| components/workflows | 0 | 0 | 5 | 2 | 0 | 2 |
| contexts | 0 | 0 | 10 | 320 | 4 | 53 |
| hooks | 0 | 0 | 9 | 17 | 0 | 6 |
| hooks/admin | 0 | 0 | 71 | 130 | 1 | 42 |
| hooks/auth | 0 | 0 | 11 | 13 | 0 | 5 |
| hooks/bi | 0 | 0 | 14 | 46 | 0 | 8 |
| hooks/collections | 0 | 0 | 5 | 294 | 4 | 50 |
| hooks/common | 0 | 0 | 23 | 287 | 4 | 45 |
| hooks/comparison | 0 | 0 | 6 | 289 | 4 | 47 |
| hooks/crm | 0 | 0 | 9 | 30 | 0 | 5 |
| hooks/favorites | 0 | 0 | 10 | 284 | 4 | 45 |
| hooks/freight | 0 | 0 | 12 | 19 | 0 | 11 |
| hooks/gravacao | 0 | 0 | 8 | 7 | 0 | 5 |
| hooks/intelligence | 0 | 0 | 43 | 288 | 4 | 45 |
| hooks/kit-builder | 0 | 0 | 28 | 31 | 0 | 9 |
| hooks/mockup | 0 | 0 | 17 | 285 | 4 | 45 |
| hooks/products | 0 | 0 | 122 | 383 | 4 | 79 |
| hooks/quotes | 0 | 0 | 36 | 330 | 4 | 59 |
| hooks/simulation | 0 | 0 | 17 | 47 | 0 | 6 |
| hooks/simulator | 0 | 0 | 9 | 54 | 0 | 7 |
| hooks/stock | 0 | 0 | 18 | 47 | 0 | 14 |
| hooks/tecnicas | 0 | 0 | 6 | 47 | 0 | 6 |
| hooks/ui | 0 | 0 | 18 | 32 | 0 | 9 |
| hooks/voice | 0 | 0 | 10 | 1 | 2 | 1 |
| integrations/supabase | 0 | 0 | 7 | 4 | 0 | 2 |
| lib | 0 | 0 | 65 | 592 | 11 | 137 |
| lib/access | 0 | 0 | 6 | 4 | 0 | 3 |
| lib/auth | 0 | 0 | 22 | 14 | 0 | 5 |
| lib/backend-data | 0 | 0 | 12 | 7 | 0 | 2 |
| lib/bi | 0 | 0 | 8 | 9 | 0 | 2 |
| lib/edge | 0 | 0 | 5 | 0 | 0 | 0 |
| lib/external-db | 0 | 0 | 24 | 47 | 0 | 7 |
| lib/freight | 0 | 0 | 24 | 0 | 0 | 1 |
| lib/inventory | 0 | 0 | 10 | 0 | 0 | 0 |
| lib/kit-builder | 0 | 0 | 22 | 7 | 0 | 4 |
| lib/lead-time | 0 | 0 | 7 | 0 | 0 | 0 |
| lib/ops | 0 | 0 | 8 | 0 | 0 | 0 |
| lib/personalization | 0 | 0 | 19 | 47 | 0 | 6 |
| lib/products | 0 | 0 | 5 | 2 | 0 | 3 |
| lib/quotes | 0 | 0 | 17 | 321 | 4 | 58 |
| lib/security | 0 | 0 | 13 | 4 | 0 | 2 |
| lib/system | 0 | 0 | 7 | 4 | 0 | 2 |
| lib/telemetry | 0 | 0 | 17 | 1 | 0 | 1 |
| lib/validations | 0 | 0 | 5 | 0 | 0 | 0 |
| pages | 11 | 8 | 8 | 366 | 5 | 70 |
| pages/__visual | 0 | 9 | 9 | 304 | 4 | 56 |
| pages/admin | 97 | 69 | 95 | 647 | 13 | 182 |
| pages/auth | 7 | 7 | 12 | 14 | 0 | 4 |
| pages/bi | 5 | 3 | 3 | 320 | 4 | 49 |
| pages/clients | 3 | 3 | 3 | 297 | 5 | 45 |
| pages/collections | 4 | 3 | 7 | 325 | 5 | 52 |
| pages/crm | 3 | 2 | 2 | 6 | 0 | 2 |
| pages/dev | 0 | 8 | 8 | 2 | 0 | 0 |
| pages/freight | 2 | 1 | 1 | 310 | 4 | 58 |
| pages/kit-builder | 1 | 1 | 5 | 338 | 4 | 62 |
| pages/magazine | 4 | 4 | 65 | 85 | 1 | 12 |
| pages/magic-up | 0 | 0 | 5 | 284 | 4 | 45 |
| pages/mockups | 5 | 2 | 10 | 295 | 5 | 45 |
| pages/orders | 1 | 1 | 1 | 1 | 0 | 2 |
| pages/products | 15 | 10 | 34 | 374 | 5 | 67 |
| pages/public | 4 | 4 | 1 | 0 | 0 | 0 |
| pages/quotes | 13 | 10 | 26 | 359 | 4 | 67 |
| pages/system | 4 | 3 | 4 | 313 | 4 | 49 |
| pages/tools | 11 | 8 | 9 | 315 | 5 | 58 |
| routes | 0 | 0 | 10 | 804 | 15 | 207 |
| services | 0 | 0 | 26 | 47 | 1 | 30 |
| stores | 0 | 0 | 9 | 0 | 0 | 2 |
| types | 0 | 0 | 20 | 6 | 0 | 2 |
| utils | 0 | 0 | 38 | 303 | 5 | 48 |

## Rotas (url → arquivo)
- `/` [tela] → src/pages/Index.tsx
- `/__test/alert-dialog` [tela] → src/pages/dev/AlertDialogHarness.tsx
- `/__test/cnpj-form` [tela] → src/pages/dev/CnpjFormHarness.tsx
- `/__test/color-swatches` [tela] → src/pages/dev/ColorSwatchesHarness.tsx
- `/__test/confirm-dialog` [tela] → src/pages/dev/ConfirmDialogHarness.tsx
- `/__test/dialog` [tela] → src/pages/dev/DialogHarness.tsx
- `/__test/magazine-ring` [tela] → src/pages/dev/MagazineRingHarness.tsx
- `/__test/tab-skip` [tela] → src/pages/dev/TabSkipHarness.tsx
- `/__test/undo-toast` [tela] → src/pages/dev/UndoToastHarness.tsx
- `/__visual/calendar` [tela] → src/pages/__visual/CalendarHarness.tsx
- `/__visual/date-picker-field` [tela] → src/pages/__visual/DatePickerFieldHarness.tsx
- `/__visual/negotiation-markup-card` [tela] → src/pages/__visual/NegotiationMarkupCardHarness.tsx
- `/__visual/preview-button` [tela] → src/pages/__visual/PreviewButtonHarness.tsx
- `/__visual/quote-add-product-button` [tela] → src/pages/__visual/QuoteAddProductButtonHarness.tsx
- `/__visual/quote-freight-block` [tela] → src/pages/__visual/QuoteFreightBlockHarness.tsx
- `/__visual/quote-item-editor-sheet` [tela] → src/pages/__visual/QuoteItemEditorSheetHarness.tsx
- `/__visual/quote-items-list-mobile` [tela] → src/pages/__visual/QuoteItemsListMobileHarness.tsx
- `/__visual/quote-view-order` [tela] → src/pages/__visual/QuoteViewOrderHarness.tsx
- `/*` [tela] → src/pages/NotFound.tsx
- `/admin` [redirect] → **ARQUIVO NÃO RESOLVIDO**
- `/admin/alertas` [tela] → src/pages/admin/AdminAlertasPage.tsx (protegida)
- `/admin/aprovacoes-desconto` [redirect] → **ARQUIVO NÃO RESOLVIDO**
- `/admin/aprovacoes-desconto` [tela] → src/pages/admin/DiscountApprovalsPage.tsx
- `/admin/aprovacoes-desconto/:id` [tela] → src/pages/admin/DiscountRequestDetailPage.tsx
- `/admin/audit-suite` [tela] → src/components/audit/AuditReport.tsx
- `/admin/auditoria-propriedade` [tela] → src/pages/admin/OwnershipAuditAdminPage.tsx (protegida)
- `/admin/badges-inteligencia` [tela] → src/pages/admin/IntelligenceBadgeSettingsPage.tsx
- `/admin/cadastros` [tela] → src/pages/admin/AdminCadastrosPage.tsx (protegida)
- `/admin/cadastros/produto/:id` [tela] → src/pages/admin/AdminProductFormPage.tsx (protegida)
- `/admin/categoria-a-revisar` [tela] → src/pages/admin/AdminCategoriaRevisarPage.tsx (protegida)
- `/admin/client-performance` [tela] → src/pages/admin/AdminClientPerformancePage.tsx (protegida)
- `/admin/cloudflare-images` [tela] → src/pages/admin/AdminCloudflareImagesPage.tsx (protegida)
- `/admin/colaboradores` [tela] → src/pages/admin/AdminColaboradoresPage.tsx (protegida)
- `/admin/comissoes` [tela] → src/components/layout/DeprecatedRoute.tsx
- `/admin/conexoes` [tela] → src/pages/admin/AdminConexoesPage.tsx (protegida)
- `/admin/conexoes/status` [tela] → src/pages/admin/AdminConexoesStatusPage.tsx (protegida)
- `/admin/consumo-ia` [tela] → src/pages/admin/AdminAiUsagePage.tsx (protegida)
- `/admin/curva-abc` [tela] → src/pages/admin/AdminCurvaAbcPage.tsx (protegida)
- `/admin/dados-backend` [tela] → src/pages/admin/AdminDadosBackendPage.tsx (protegida)
- `/admin/datas-comemorativas` [tela] → src/pages/admin/AdminDatasComemorativasPage.tsx (protegida)
- `/admin/descontinuados` [tela] → src/pages/admin/AdminDescontinuadosPage.tsx (protegida)
- `/admin/design-tokens` [tela] → src/pages/admin/AdminDesignTokensPage.tsx (protegida)
- `/admin/diagnosticos` [tela] → src/pages/admin/AdminDiagnosticosPage.tsx (protegida)
- `/admin/ema-health` [tela] → src/pages/admin/EmaHealthPage.tsx
- `/admin/embalagens` [tela] → src/pages/admin/AdminEmbalagensPage.tsx (protegida)
- `/admin/embalagens/ferramentas` [tela] → src/pages/admin/AdminEmbalagensFerramentasPage.tsx (protegida)
- `/admin/experiencia-usuario` [tela] → src/pages/admin/AdminExperienciaUsuarioPage.tsx (protegida)
- `/admin/external-db` [tela] → src/pages/admin/AdminExternalDbPage.tsx (protegida)
- `/admin/faqs` [tela] → src/pages/admin/AdminFaqsPage.tsx (protegida)
- `/admin/fila-imagens-asia` [tela] → src/pages/admin/AdminFilaImagensAsiaPage.tsx (protegida)
- `/admin/frete` [tela] → src/pages/admin/AdminFreteSettingsPage.tsx (protegida)
- `/admin/grupos-similares` [tela] → src/pages/admin/AdminGruposSimilaresPage.tsx (protegida)
- `/admin/infra-ops` [tela] → src/pages/admin/AdminInfraOpsPage.tsx (protegida)
- `/admin/kit-templates` [tela] → src/pages/admin/KitTemplatesAdminPage.tsx (protegida)
- `/admin/kit-templates/metricas` [tela] → src/pages/admin/KitTemplatesMetricsPage.tsx
- `/admin/limites-desconto` [tela] → src/pages/admin/SellerDiscountLimitsAdminPage.tsx (protegida)
- `/admin/login-attempts` [tela] → src/pages/admin/AdminLoginAttemptsPage.tsx (protegida)
- `/admin/mfa-pendencias` [tela] → src/pages/admin/MfaPendenciasPage.tsx
- `/admin/novidades-pipeline` [tela] → src/pages/admin/AdminNovidadesPipelinePage.tsx (protegida)
- `/admin/observabilidade` [tela] → src/pages/admin/ObservabilityDashboard.tsx
- `/admin/performance` [tela] → src/components/layout/DeprecatedRoute.tsx
- `/admin/performance-comercial` [tela] → src/components/layout/DeprecatedRoute.tsx
- `/admin/permissoes` [tela] → src/pages/admin/PermissionsPage.tsx
- `/admin/personalizacao` [redirect] → **ARQUIVO NÃO RESOLVIDO**
- `/admin/plano-compra-ruptura` [tela] → src/pages/admin/RupturePurchasePlanPage.tsx
- `/admin/portao-publicacao` [tela] → src/pages/admin/AdminPortaoPublicacaoPage.tsx (protegida)
- `/admin/produtos-sem-foto` [tela] → src/pages/admin/AdminProdutosSemFotoPage.tsx (protegida)
- `/admin/promessas-fornecedor` [tela] → src/pages/admin/AdminPromessasFornecedorPage.tsx (protegida)
- `/admin/prompts-ia` [tela] → src/pages/admin/AdminPromptsIAPage.tsx (protegida)
- `/admin/qa` [tela] → src/pages/QAPage.tsx
- `/admin/qa/sidebar` [tela] → src/pages/SidebarQAPage.tsx
- `/admin/rate-limit` [tela] → src/pages/system/RateLimitDashboardPage.tsx
- `/admin/rbac-rotas` [tela] → src/pages/admin/AdminRbacRoutesPage.tsx (protegida)
- `/admin/rls-denials` [tela] → src/pages/admin/RlsDenialsAdminPage.tsx (protegida)
- `/admin/role-permissoes` [tela] → src/pages/admin/RolePermissionsPage.tsx
- `/admin/roles` [tela] → src/pages/admin/RolesPage.tsx
- `/admin/saude-banco` [tela] → src/pages/admin/AdminSaudeBancoPage.tsx (protegida)
- `/admin/saude-fiscal` [tela] → src/pages/admin/AdminSaudeFiscalPage.tsx (protegida)
- `/admin/seguranca` [tela] → src/pages/admin/AdminSegurancaPage.tsx (protegida)
- `/admin/seguranca-acesso` [tela] → src/pages/admin/AdminSegurancaAcessoPage.tsx (protegida)
- `/admin/seguranca/chaves` [tela] → src/pages/admin/AdminSegurancaChavesPage.tsx (protegida)
- `/admin/seguranca/exemplos-challenge` [tela] → src/pages/admin/DevChallengeExamplesPage.tsx
- `/admin/seguranca/migracao-papeis` [tela] → src/pages/admin/AdminMigracaoPapeisPage.tsx (protegida)
- `/admin/seo-catalogo` [tela] → src/pages/admin/AdminSeoCatalogoPage.tsx (protegida)
- `/admin/sessoes` [tela] → src/pages/admin/AdminSessionsPage.tsx (protegida)
- `/admin/status` [tela] → src/pages/system/SystemStatusPage.tsx
- `/admin/storage-test` [tela] → src/pages/admin/StorageTestPage.tsx
- `/admin/tags-automaticas` [tela] → src/pages/admin/AdminTagsAutomaticasPage.tsx (protegida)
- `/admin/telemetria` [tela] → src/pages/admin/AdminTelemetriaPage.tsx (protegida)
- `/admin/temas` [tela] → src/pages/admin/AdminTemasPage.tsx (protegida)
- `/admin/uso-do-catalogo` [tela] → src/pages/admin/AdminUsoCatalogoPage.tsx (protegida)
- `/admin/usuarios` [tela] → src/pages/admin/AdminUsuariosPage.tsx (protegida)
- `/admin/usuarios/promover` [tela] → src/pages/admin/AdminPromoverUsuarioPage.tsx (protegida)
- `/admin/v4-callbacks` [tela] → src/pages/admin/AdminV4CallbacksPage.tsx (protegida)
- `/admin/validade-precos` [tela] → src/pages/admin/PriceFreshnessSettings.tsx
- `/admin/video-variantes` [tela] → src/pages/admin/AdminVideoVariantsPage.tsx (protegida)
- `/admin/vinculos-vendedor-crm` [tela] → src/pages/admin/AdminCrmSellerLinksPage.tsx (protegida)
- `/admin/workflows` [tela] → src/pages/admin/AdminWorkflowsPage.tsx (protegida)
- `/api/health` [api] → api/health.ts
- `/api/monitoring` [api] → api/monitoring.ts
- `/api/ready` [api] → api/ready.ts
- `/api/sitemap` [api] → api/sitemap.ts
- `/auth` [tela] → src/pages/auth/Auth.tsx (protegida)
- `/auth/callback` [tela] → src/pages/auth/SSOCallbackPage.tsx
- `/busca-preco` [tela] → src/pages/tools/AdvancedPriceSearchPage.tsx
- `/cadastro-gravacao` [redirect] → **ARQUIVO NÃO RESOLVIDO**
- `/cadastro-produtos` [redirect] → **ARQUIVO NÃO RESOLVIDO**
- `/calendario-comemorativo` [tela] → src/pages/CommemorativeCalendarPage.tsx
- `/carrinhos` [tela] → src/pages/products/CartsListPage.tsx
- `/carrinhos/:cartId` [tela] → src/pages/products/SellerCartsPage.tsx
- `/clientes` [tela] → src/pages/clients/ClientsPage.tsx
- `/clientes/:id` [tela] → src/pages/clients/ClientDetailPage.tsx
- `/colecao-publica/:token` [tela] → src/pages/public/LinkIndisponivelPage.tsx
- `/colecoes` [tela] → src/pages/collections/CollectionsHubPage.tsx
- `/colecoes/:id` [tela] → src/pages/collections/CollectionDetailPage.tsx
- `/colecoes/promo/:slug` [tela] → src/pages/collections/B2bCollectionDetailPage.tsx
- `/comissoes` [tela] → src/components/layout/DeprecatedRoute.tsx
- `/comparar` [tela] → src/pages/products/ComparePage.tsx
- `/configuracoes` [redirect] → **ARQUIVO NÃO RESOLVIDO**
- `/crm/negocios` [tela] → src/pages/crm/CrmDealsPage.tsx
- `/crm/negocios/:dealId` [tela] → src/pages/crm/CrmDealDetailPage.tsx
- `/dashboard` [tela] → src/pages/CustomizableDashboard.tsx
- `/debug/images` [tela] → src/pages/tools/OptimizedImageDemo.tsx
- `/dropbox` [tela] → src/pages/tools/DropboxBrowserPage.tsx
- `/estoque` [tela] → src/pages/admin/StockDashboardPage.tsx
- `/external-db-test` [tela] → src/pages/system/ExternalDatabaseTest.tsx
- `/favoritos` [tela] → src/pages/products/FavoritesPage.tsx
- `/ferramentas/bi` [tela] → src/pages/bi/BusinessIntelligencePage.tsx
- `/ferramentas/bi/comparar` [tela] → src/pages/clients/ClientComparatorPage.tsx
- `/ferramentas/cobertura` [tela] → src/pages/tools/CoverageInsightsDashboardPage.tsx
- `/filtros` [tela] → src/pages/products/FiltersPage.tsx
- `/forgot-password-confirmation` [tela] → src/pages/auth/ForgotPasswordConfirmation.tsx
- `/gerador-mockup` [redirect] → **ARQUIVO NÃO RESOLVIDO**
- `/inteligencia-comercial` [tela] → src/pages/bi/CommercialIntelligencePage.tsx
- `/kit-builder` [tela] → **ARQUIVO NÃO RESOLVIDO**
- `/login` [tela] → src/pages/auth/Auth.tsx (protegida)
- `/magazine` [tela] → src/pages/magazine/MagazineListPage.tsx
- `/magazine/:id` [tela] → src/pages/magazine/MagazineEditorPage.tsx
- `/magazine/:id/print` [tela] → src/pages/magazine/MagazinePrintPage.tsx
- `/magazine/print` [tela] → src/pages/public/LinkIndisponivelPage.tsx
- `/magazine/templates` [tela] → src/pages/magazine/templates-gallery/MagazineTemplatesGalleryPage.tsx
- `/magic-up` [tela] → src/pages/tools/MagicUp.tsx
- `/match` [tela] → src/pages/products/ProductMatchPage.tsx
- `/meus-kits` [tela] → src/pages/kit-builder/KitLibraryPage.tsx
- `/mockup` [redirect] → **ARQUIVO NÃO RESOLVIDO**
- `/mockup-generator` [tela] → src/pages/mockups/MockupGenerator.tsx
- `/mockups/historico` [tela] → src/pages/mockups/MockupHistoryPage.tsx
- `/montar-kit` [tela] → **ARQUIVO NÃO RESOLVIDO**
- `/novidades` [tela] → src/pages/products/NoveltiesPage.tsx
- `/orcamentos` [tela] → src/pages/quotes/QuotesListPage.tsx
- `/orcamentos/:id` [tela] → src/pages/quotes/QuoteViewPage.tsx
- `/orcamentos/:id/editar` [tela] → src/pages/quotes/QuoteBuilderPage.tsx
- `/orcamentos/dashboard` [tela] → src/pages/quotes/QuotesDashboardPage.tsx
- `/orcamentos/follow-ups` [tela] → src/pages/quotes/FollowUpsPage.tsx
- `/orcamentos/kanban` [tela] → src/pages/quotes/QuotesKanbanPage.tsx
- `/orcamentos/lista` [tela] → src/pages/quotes/QuotesListPage.tsx
- `/orcamentos/novo` [tela] → src/pages/quotes/QuoteBuilderPage.tsx
- `/orcamentos/templates` [tela] → src/pages/quotes/QuoteTemplatesPage.tsx
- `/pedidos/:id` [tela] → src/pages/orders/OrderViewPage.tsx
- `/perfil` [redirect] → **ARQUIVO NÃO RESOLVIDO**
- `/privacidade` [tela] → src/pages/auth/PrivacyPage.tsx
- `/produto` [redirect] → **ARQUIVO NÃO RESOLVIDO**
- `/produto/:id` [tela] → src/pages/products/ProductDetail.tsx
- `/produtos` [tela] → src/pages/products/FiltersPage.tsx
- `/promoflix-playground` [tela] → src/pages/PromoFlixPlayground.tsx
- `/r/:code` [tela] → src/pages/public/LinkIndisponivelPage.tsx
- `/raio-x` [tela] → src/pages/tools/VisualSearchPage.tsx
- `/regras-orcamento` [tela] → src/pages/quotes/CommercialRulesPage.tsx
- `/reposicao` [tela] → src/pages/products/ReplenishmentsPage.tsx
- `/reset-password` [tela] → src/pages/auth/ResetPassword.tsx
- `/revista-publica/:token` [tela] → src/pages/public/LinkIndisponivelPage.tsx
- `/simulacao` [tela] → src/pages/Simulation.tsx
- `/simulador` [tela] → src/pages/tools/SimuladorWizard.tsx
- `/simulador-frete` [tela] → src/pages/freight/FreightSimulatorPage.tsx
- `/simulador-precos` [tela] → src/pages/tools/PriceSimulatorPage.tsx
- `/tendencias` [tela] → src/pages/bi/TrendsPage.tsx
- `/termos` [tela] → src/pages/auth/TermsPage.tsx
- `/unauthorized` [tela] → src/components/access/UnauthorizedPage.tsx (protegida)

## Rotas HTTP de backend
- `OPTIONS  }
    return new Response(
      JSON.stringify({
        error: ERR.KEY_AUTO_REVOKED_DEV,
        message: ` → supabase/functions/mcp-server/index.ts
- `GET /{t}` → scripts/ai-context/cenarios.mjs
- `GET /a` → scripts/ai-context/cenarios.mjs
- `GET /a` → scripts/ai-context/cenarios.mjs
- `POST /b` → scripts/ai-context/cenarios.mjs
- `POST /b` → scripts/ai-context/cenarios.mjs
- `DELETE /c` → scripts/ai-context/cenarios.mjs
- `PUT /d` → scripts/ai-context/cenarios.mjs
- `GET /items` → scripts/ai-context/gerar.unit.mjs
- `GET /u` → scripts/ai-context/cenarios.mjs
- `GET /users` → scripts/ai-context/cenarios.mjs
- `POST /users/:id` → scripts/ai-context/cenarios.mjs
- `GET /x` → scripts/ai-context/cenarios.mjs

## Vistas por id (menu/ViewRouter → arquivo)
- (nenhum)

## Edge functions
- `ai-recommendations` (verify_jwt=false) — tabelas: -; chamada por 2 arquivo(s) do front
- `analyze-logo-colors` — tabelas: -; chamada por 1 arquivo(s) do front
- `anonymize-user` — tabelas: consent_logs, login_attempts, profiles; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `app-vitals-ingest` — tabelas: -; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `asia-ingestion` (verify_jwt=false) — tabelas: supplier_products_raw; chamada por 0 arquivo(s) do front
- `audit-suite` — tabelas: seller_cart_items, seller_carts, user_roles; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `backfill-image-dimensions` (verify_jwt=false) — tabelas: product_images; chamada por 0 arquivo(s) do front, por SQL/cron
- `bi-copilot` — tabelas: -; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `block-ip-temporarily` — tabelas: admin_audit_log, ip_access_control; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `bulk-random-passwords` — tabelas: admin_audit_log; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `cart-concurrency` — tabelas: seller_cart_items, seller_carts; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `cart-limit` — tabelas: seller_carts; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `cart-rls` — tabelas: seller_carts; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `categories-api` — tabelas: categories, categories_tree_visual, product_category_assignments, products; chamada por 1 arquivo(s) do front
- `champions-cadencias` — tabelas: -; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `check-login` (verify_jwt=false) — tabelas: -; chamada por 0 arquivo(s) do front, por SQL/cron
- `ci-vitality-monitor` (verify_jwt=false) — tabelas: ci_vitality_alerts, ci_vitality_snapshots; chamada por 0 arquivo(s) do front, por SQL/cron
- `cleanup-notifications` (verify_jwt=false) — tabelas: -; chamada por 0 arquivo(s) do front, por SQL/cron
- `cleanup-novelties` (verify_jwt=false) — tabelas: product_novelties, products; chamada por 0 arquivo(s) do front, por SQL/cron
- `cnpj-lookup` — tabelas: -; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `collections-watcher` (verify_jwt=false) — tabelas: collection_items, collections, products, workspace_notifications; chamada por 0 arquivo(s) do front, por SQL/cron
- `commemorative-dates` — tabelas: v_commemorative_dates_with_colors; chamada por 1 arquivo(s) do front
- `comparison-ai-advisor` — tabelas: -; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `comparison-price-watcher` (verify_jwt=false) — tabelas: price_history, product_variants, user_comparisons, workspace_notifications; chamada por 0 arquivo(s) do front, por SQL/cron
- `connection-tester` — tabelas: connection_test_history, external_connections, user_roles; chamada por 4 arquivo(s) do front
- `connections-auto-test` (verify_jwt=false) — tabelas: external_connections; chamada por 0 arquivo(s) do front, por SQL/cron
- `connections-health-check` (verify_jwt=false) — tabelas: connection_test_history, external_connections, outbound_webhooks, secret_rotation_log, user_roles, workspace_notifications; chamada por 0 arquivo(s) do front, por SQL/cron
- `connections-hub-audit` — tabelas: webhook_deliveries; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `contract-check` — tabelas: -; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `cors-audit` — tabelas: -; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `crm-callback-alerts` (verify_jwt=false) — tabelas: crm_callback_events, system_settings, user_roles, workspace_notifications; chamada por 0 arquivo(s) do front, por SQL/cron
- `crm-callback-reprocess` (verify_jwt=false) — tabelas: crm_callback_events, user_roles; chamada por 1 arquivo(s) do front
- `crm-db-bridge` (verify_jwt=false) — tabelas: companies, crm_seller_identity_links, user_roles, users; chamada por 2 arquivo(s) do front
- `detect-new-device` — tabelas: device_login_notifications, user_known_devices, workspace_notifications; chamada por 1 arquivo(s) do front
- `dp-colaboradores-bridge` — tabelas: -; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `dropbox-list` — tabelas: -; chamada por 1 arquivo(s) do front
- `e2e-cleanup` (verify_jwt=false) — tabelas: e2e_cleanup_audit, quote_items, quotes; chamada por 0 arquivo(s) do front
- `elevenlabs-scribe-token` — tabelas: -; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `elevenlabs-tts` — tabelas: -; chamada por 1 arquivo(s) do front
- `ema-pipeline-health` — tabelas: -; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `eventos-despachante` (verify_jwt=false) — tabelas: -; chamada por 0 arquivo(s) do front, por SQL/cron
- `eventos-inbox` (verify_jwt=false) — tabelas: -; chamada por 0 arquivo(s) do front, por SQL/cron
- `expert-chat` — tabelas: categories, companies, contacts, customers, orders, product_category_assignments, products, profiles, quotes, suppliers; chamada por 2 arquivo(s) do front
- `external-db-bridge` — tabelas: -; chamada por 9 arquivo(s) do front, por SQL/cron
- `external-db-inspect` (verify_jwt=false) — tabelas: user_roles; chamada por 1 arquivo(s) do front
- `favorites-watcher` (verify_jwt=false) — tabelas: favorite_items, products, workspace_notifications; chamada por 0 arquivo(s) do front, por SQL/cron
- `force-global-logout` — tabelas: admin_audit_log, user_roles; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `freight-quote` — tabelas: -; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `full-op-diagnostics` — tabelas: step_up_tokens; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `generate-ad-image` — tabelas: -; chamada por 1 arquivo(s) do front
- `generate-ad-prompt` — tabelas: -; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `generate-blurhashes` — tabelas: product_images; chamada por 0 arquivo(s) do front, por SQL/cron
- `generate-mockup` — tabelas: -; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `generate-product-seo` — tabelas: -; chamada por 1 arquivo(s) do front
- `get-visitor-info` (verify_jwt=false) — tabelas: -; chamada por 2 arquivo(s) do front
- `github-credentials-test` — tabelas: admin_audit_log, integration_credentials, user_roles; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `hash-product-images` — tabelas: product_images; chamada por 0 arquivo(s) do front, por SQL/cron
- `health-check` — tabelas: products, profiles; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `image-proxy` (verify_jwt=false) — tabelas: -; chamada por 1 arquivo(s) do front
- `intelligence-substitute-applied` — tabelas: ai_usage_events; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `kit-ai-builder` — tabelas: -; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `kit-identity-suggest` — tabelas: -; chamada por 1 arquivo(s) do front
- `load-test` — tabelas: -; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `log-login-attempt` (verify_jwt=false) — tabelas: login_attempts; chamada por 1 arquivo(s) do front
- `magazine-import-local` (verify_jwt=false) — tabelas: -; chamada por 1 arquivo(s) do front
- `magazine-public-react` (verify_jwt=false) — tabelas: -; chamada por 0 arquivo(s) do front
- `magazine-public-view` (verify_jwt=false) — tabelas: -; chamada por 0 arquivo(s) do front
- `magazine-reader-state-read` (verify_jwt=false) — tabelas: -; chamada por 0 arquivo(s) do front
- `magazine-reader-state-write` (verify_jwt=false) — tabelas: -; chamada por 0 arquivo(s) do front
- `magic-up-score` — tabelas: -; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `manage-users` — tabelas: admin_audit_log, profiles, user_roles; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `market-intelligence-insights` — tabelas: ai_insights_cache, ai_usage_events, order_items, orders, quotes; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `materials-api` — tabelas: material_groups, material_types, mv_material_group_stats, product_materials; chamada por 1 arquivo(s) do front
- `mcp-keys-issue` — tabelas: mcp_api_keys, step_up_audit_log; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `mcp-keys-revoke` — tabelas: mcp_api_keys; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `mcp-keys-rotate` — tabelas: mcp_api_keys, step_up_audit_log; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `mcp-keys-update` — tabelas: mcp_api_keys, step_up_audit_log; chamada por 1 arquivo(s) do front
- `mcp-query` — tabelas: -; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `mcp-server` (verify_jwt=false) — tabelas: admin_audit_log, orders, quotes; chamada por 1 arquivo(s) do front
- `migrate-helper` — tabelas: -; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `mockup-assistant` — tabelas: -; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `notify-quote-client-response` — tabelas: -; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `ownership-audit` (verify_jwt=false) — tabelas: ownership_audit_reports; chamada por 0 arquivo(s) do front
- `ownership-repair` — tabelas: ownership_repair_logs; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `process-queue` (verify_jwt=false) — tabelas: -; chamada por 0 arquivo(s) do front, por SQL/cron
- `process-scheduled-reports` (verify_jwt=false) — tabelas: orders, quotes, scheduled_reports; chamada por 0 arquivo(s) do front, por SQL/cron
- `product-visual-search` — tabelas: categories, product_images, products; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `product-webhook` — tabelas: categories, product_sync_logs, products, webhook_request_nonces; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `quote-followup-reminders` (verify_jwt=false) — tabelas: follow_up_reminders, quotes; chamada por 0 arquivo(s) do front, por SQL/cron
- `quote-sync-promo-champions` — tabelas: quote_items, quotes, request_rate_limits; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `quotes-lifecycle` — tabelas: -; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `rate-limit-check` — tabelas: -; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `receive-crm-callback` (verify_jwt=false) — tabelas: crm_callback_events; chamada por 0 arquivo(s) do front
- `rls-audit` — tabelas: discount_approval_requests, orders, quotes; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `rls-integration-tests` — tabelas: user_roles; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `rls-matrix-export` — tabelas: -; chamada por 1 arquivo(s) do front
- `run-workflow` — tabelas: ai_workflow_runs, ai_workflows; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `secrets-manager` — tabelas: admin_audit_log, integration_credentials, secret_rotation_log, user_roles; chamada por 2 arquivo(s) do front
- `secure-upload` — tabelas: file_scan_logs; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `semantic-search` — tabelas: -; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `send-digest` (verify_jwt=false) — tabelas: workspace_notifications; chamada por 0 arquivo(s) do front, por SQL/cron
- `send-notification` (verify_jwt=false) — tabelas: notification_templates, workspace_notifications; chamada por 0 arquivo(s) do front
- `send-scheduled-reports` (verify_jwt=false) — tabelas: orders, quotes, scheduled_reports; chamada por 0 arquivo(s) do front, por SQL/cron
- `send-transactional-email` — tabelas: workspace_notifications; chamada por 1 arquivo(s) do front
- `simulation-orchestrator` — tabelas: -; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `step-up-verify` — tabelas: step_up_audit_log; chamada por 1 arquivo(s) do front
- `sync-external-db` (verify_jwt=false) — tabelas: -; chamada por 0 arquivo(s) do front
- `test-inventory-orchestrator` — tabelas: -; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `tests` — tabelas: -; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `trends-insights` — tabelas: product_views, search_analytics; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `validate-access` — tabelas: access_blocked_log, access_security_settings, city_whitelist, ip_whitelist, login_attempts; chamada por 1 arquivo(s) do front
- `verify-2fa-token` — tabelas: admin_audit_log, user_2fa_settings, user_roles; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `verify-email` — tabelas: -; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `visual-search` — tabelas: categories, edge_function_invocations, products; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `voice-agent` — tabelas: -; chamada por 1 arquivo(s) do front
- `webhook-dispatcher` (verify_jwt=false) — tabelas: outbound_webhooks, webhook_deliveries; chamada por 0 arquivo(s) do front, por SQL/cron
- `webhook-inbound` (verify_jwt=false) — tabelas: inbound_webhook_endpoints, inbound_webhook_events, integration_credentials; chamada por 1 arquivo(s) do front
- `word-magic` — tabelas: ai_enrichment_queue, products; chamada por 0 arquivo(s) do front — **ÓRFÃ**

## Cron jobs (pg_cron / vercel)
- `ai-enqueue-daily` 17 4 * * * (20260623172143_fix10_stagger_daily_jobs_3am_storm_v2.sql)
- `ai-queue-stuck-cleanup` 34 * * * * (20260623171906_fix06_redistribuir_cron_horarios_saindo_00.sql)
- `alert-products-without-images` 0 8 * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `alert-supplier-settings-incomplete` 0 9 * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `analyze-dictionaries-daily` 0 2 * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `analyze-weekly-supplement` 0 3 * * 6 (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `anon-catalog-grant-audit-6h` 0 */6 * * * (20260717144811_schedule_anon_catalog_grant_audit_v1.sql)
- `anon-insert-rate-purge` 1,16,31,46 * * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `app_vitals_purge_weekly` 20 4 * * 0 (20261209210002_app_vitals_tabela_web_vitals.sql)
- `asia-enqueue-new-products` 19,49 * * * * (20260623171843_fix05_redistribuir_cron_30min_20min_jobs.sql)
- `asia-image-uploader` 9,29,49 * * * * (20260623184122_fix_final_guard_remaining_high_freq_jobs.sql)
- `asia-import-youtube-videos` 8 10 * * * (20261220180000_medallion_2_7_crons_kit_e_videos_asia_embutidos.sql)
- `asia-stock-sync` 52 * * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `auto-block-extreme-offenders` */15 * * * * (20260419125044_030d3b11-a20a-4092-8fd3-f30da17ff7e8.sql)
- `auto-block-offenders` 1,16,31,46 * * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `auto-revoke-orphan-mcp-full-keys` */15 * * * * (20260426122751_c0bc82e4-dc78-47da-8da4-74691b181d3d.sql)
- `backfill-image-dimensions` 2,7,12,17,22,27,32,37,42,47,52,57 * * * * → edge backfill-image-dimensions (20260623171825_fix04_redistribuir_cron_10min_jobs.sql)
- `backfill-queue-reap-stuck` 2,17,32,47 * * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `backfill-supplier-external-id` 17 */6 * * * (20261215120000_backfill_supplier_external_id_recorrente.sql)
- `category-resync-weekly` 0 2 * * 0 (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `cf-recon-collect` * * * * * (20260616172002_product_images_cf_reconciliation_cron.sql)
- `cf-recon-dispatch` * * * * * (20260616172002_product_images_cf_reconciliation_cron.sql)
- `check-dead-letters-daily` 0 8 * * * (20260707113531_205c38da-b21e-455b-bf0a-fe762e894e57.sql)
- `ci-vitality-monitor` 53 * * * * → edge ci-vitality-monitor (20261224170000_ci_vitality_monitor.sql)
- `ci-vitality-retention` 27 4 * * * (20261224170000_ci_vitality_monitor.sql)
- `cleanup-edge-rate-limits` 37 * * * * (20260623171906_fix06_redistribuir_cron_horarios_saindo_00.sql)
- `cleanup-expired-auth-sessions` 0 4 * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `cleanup-expired-collections-trash` 25 2 * * * (20261209080003_retencao_agenda_limpezas_orfas.sql)
- `cleanup-expired-favorites-trash` 15 2 * * * → edge cleanup-notifications (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `cleanup-expired-token-revocations` 43 * * * * (20260623171906_fix06_redistribuir_cron_horarios_saindo_00.sql)
- `cleanup-log-tables-weekly` 7 3 * * 0 (20260623184012_fix_b3_b4_b5_guard_xbz_sunday_v2.sql)
- `cleanup-notifications` 10 3 * * * → edge cleanup-notifications (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `cleanup-novelties` 5 4 * * * → edge cleanup-novelties (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `cleanup-product-webhook-nonces-hourly` 17 * * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `cleanup-request-rate-limits` 23 * * * * (20261209080003_retencao_agenda_limpezas_orfas.sql)
- `cleanup-security-logs` 30 3 * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `cleanup-skipped-backfill-items` 0 2 * * 0 (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `cleanup-stale-ai-pending-logs` 3,13,23,33,43,53 * * * * → edge backfill-image-dimensions (20260623171825_fix04_redistribuir_cron_10min_jobs.sql)
- `cleanup-webhook-delivery-locks-hourly` 47 * * * * → edge comparison-price-watcher (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `cleanup-webhook-logs-daily` 10 4 * * * (20261222120000_fix_cleanup_webhook_logs_column_and_cron.sql)
- `collections-watcher` 23 6 * * * → edge collections-watcher (20260623172143_fix10_stagger_daily_jobs_3am_storm_v2.sql)
- `color-health-daily` 19 6 * * * (20260623172143_fix10_stagger_daily_jobs_3am_storm_v2.sql)
- `comparison-price-watcher` 40 6 * * * → edge comparison-price-watcher (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `connections-auto-test` 9,24,39,54 * * * * → edge connections-auto-test (20260623171803_fix03_redistribuir_cron_15min_jobs.sql)
- `connections-health-check` 3,18,33,48 * * * * → edge connections-health-check (20260623171803_fix03_redistribuir_cron_15min_jobs.sql)
- `crm_callback_alerts` * * * * * → edge crm-callback-alerts (20261224120000_cron_crm_callback_alerts.sql)
- `cron_job_run_details_purge_weekly` 0 4 * * 0 (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `daily-expire-quotes` 30 3 * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `dashboard-insights-cache-cleanup` 48 * * * * (20260623171906_fix06_redistribuir_cron_horarios_saindo_00.sql)
- `dispatcher-failure-alert` 5,20,35,50 * * * * → edge hash-product-images (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `dispatcher-log-cleanup` 0 3 * * 0 (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `dispatcher-log-sync` */2 * * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `expire-discount-approval-requests` 45 3 * * * (20261214100000_cron_expira_discount_approval_requests.sql)
- `expire-product-novelties` 7 3 * * * (20260623172143_fix10_stagger_daily_jobs_3am_storm_v2.sql)
- `expire-stale-password-reset-requests` 7 6 * * * → edge collections-watcher (20260623172143_fix10_stagger_daily_jobs_3am_storm_v2.sql)
- `expire-supplier-promises` 11 4 * * * (20260623172143_fix10_stagger_daily_jobs_3am_storm_v2.sql)
- `external-db-bridge-keepalive` */4 * * * * → edge external-db-bridge (20260525170000_harden_cron_runtime_secrets_and_acl.sql)
- `fantasmas-deactivate-guard` 4,34 * * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `favorites-watcher` 20 6 * * * → edge favorites-watcher (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `fix_price_verified_drift_daily` 15 3 * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `fotos-api-enfileirar` 50 0-7 * * * (20261225140000_fotos_pela_api_do_fornecedor.sql)
- `frontend-telemetry-retention` 40 3 * * * (20261209080003_retencao_agenda_limpezas_orfas.sql)
- `generate-blurhashes` 40 9-23/2 * * * → edge generate-blurhashes (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `hardening-regression-check-daily` 0 4 * * * (20260419121414_3259f186-81ef-478e-80da-0d5950fc86fe.sql)
- `hash-product-images` 26 9-23/2 * * * → edge hash-product-images (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `image-dimensions-backfill` 31 */3 * * * → edge run-script (20260623171928_fix07_redistribuir_cron_multi_hora_saindo_00.sql)
- `image-freshness-watchdog` */15 * * * * (20261209100000_imagens_fila_quarentena_cron_xbz_alerta.sql)
- `kill_switch_hits_purge_weekly` 0 4 * * 0 (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `kit-component-auto-approve` 26,56 * * * * (20260623171843_fix05_redistribuir_cron_30min_20min_jobs.sql)
- `kit-component-auto-promote` 46 * * * * (20260623171906_fix06_redistribuir_cron_horarios_saindo_00.sql)
- `kit-component-variant-skus-refresh` 20 */6 * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `kit-enrich-daily` 45 3 * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `kit-ficha-fetch` 12 1,4,7 * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `kit-ficha-parse-site` 33 1-8 * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `kit-ficha-promote` 38 * * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `kit-material-propagate` 10 */6 * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `kit-sync-personalization-notes` 31 6,18 * * * (20260623172143_fix10_stagger_daily_jobs_3am_storm_v2.sql)
- `magazine-cleanup-nightly` 15 3 * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `magazine-partition-maintenance` 0 4 * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `magazine-view-rollup-hourly` 5 * * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `medallion-coverage-daily` 37 3 * * * (20260611014254_m18_medallion_coverage_monitoring_2026.sql)
- `medallion-promote-tick` 6,16,26,36,46,56 * * * * (20260623184122_fix_final_guard_remaining_high_freq_jobs.sql)
- `mockup-credits-reset-diario` 44 3 * * * (20261209171000_mockup_job_e_credito_porta_de_entrada.sql)
- `monitor-connections` * * * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `notebook-specs-daily` 7 5 * * * (20260623172143_fix10_stagger_daily_jobs_3am_storm_v2.sql)
- `novelties-safeguard-hourly` 5 * * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `novelties-sync-bihourly` 20 */2 * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `ops-grants-self-heal` 0 6 * * 1 (20260703214322_grants_self_healing_weekly.sql)
- `pgrst-schema-reload` */15 * * * * (20260623185850_pgrst_auto_schema_reload_cron.sql)
- `pgss-history-weekly` 41 3 * * 1 (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `pipeline-health-check-4h` 1 */4 * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `pipeline-health-hourly` 15 * * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `pipeline-print-profiles` 14,29,44,59 * * * * → edge process-queue (20260623171803_fix03_redistribuir_cron_15min_jobs.sql)
- `pipeline-run-log-purge-weekly` 0 4 * * 0 (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `populate-novelties-from-supplier` 5 3 * * * → edge process-scheduled-reports (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `pre-generate-market-insights` 44 1,7,13,19 * * * (20260623171928_fix07_redistribuir_cron_multi_hora_saindo_00.sql)
- `preco-conferido-api` 47 * * * * (20261226040000_preco_conferido_pela_api.sql)
- `process-pending-products` 2,7,12,17,22,27,32,37,42,47,52,57 * * * * (20260623184122_fix_final_guard_remaining_high_freq_jobs.sql)
- `process-queue` 4,14,24,34,44,54 * * * * → edge process-queue (20260623171825_fix04_redistribuir_cron_10min_jobs.sql)
- `process-scheduled-reports` 5 * * * * → edge process-scheduled-reports (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `promo-eventos-despachante` * * * * * → edge eventos-despachante (20270101000500_eventos_despachante_agendado.sql)
- `promo-tarefas-robos` * * * * * (20270101000100_promo_tarefas.sql)
- `promo-tarefas-varrer-atrasos` 15 11 * * 1-5 (20270101000100_promo_tarefas.sql)
- `purge_crm_callback_events_daily` 17 3 * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `purge-audit-logs-daily` 0 3 * * * (20260503134916_03743408-92b5-4ba0-aa2b-5ec84beb7894.sql)
- `purge-expired-restock-dates` 13 6 * * * → edge collections-watcher (20260623172143_fix10_stagger_daily_jobs_3am_storm_v2.sql)
- `purge-expired-security` 6,21,36,51 * * * * → edge connections-auto-test (20260623171803_fix03_redistribuir_cron_15min_jobs.sql)
- `purge-kit-quote-requests` 23 3 * * 0 (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `purge-kit-save-requests` 17 3 * * 0 (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `purge-magazine-duplicate-requests` 31 3 * * 0 (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `purge-spr-history-daily` 30 3 * * * (20260604233004_spr_maintenance_and_history_retention.sql)
- `qa-image-coverage-hourly` 51 * * * * (20260623171906_fix06_redistribuir_cron_horarios_saindo_00.sql)
- `qa-imageless-products` 29,59 * * * * (20260623171843_fix05_redistribuir_cron_30min_20min_jobs.sql)
- `quote-followup-reminders` 17 9 * * * → edge quote-followup-reminders (20260623172143_fix10_stagger_daily_jobs_3am_storm_v2.sql)
- `reconcile-category-products-count` 5,20,35,50 * * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `reconcile-stock-gold-daily` 10 5 * * * (20260610122504_p0_estoque_01_fn_reconcile_stock_gold.sql)
- `refresh-all-materialized-views` 38 * * * * → edge run-script (20260623171906_fix06_redistribuir_cron_horarios_saindo_00.sql)
- `refresh-analytics-mv-product-intelligence` 30 2 * * * (20260618172743_feat_pgcron_mv_refresh_schedule.sql)
- `refresh-analytics-mv-stock-velocity` 13 23 * * * (20260623172143_fix10_stagger_daily_jobs_3am_storm_v2.sql)
- `refresh-backfill-queue-expiry` 33 */4 * * * (20260623171928_fix07_redistribuir_cron_multi_hora_saindo_00.sql)
- `refresh-category-ancestors` 7 1 * * * (20260623172143_fix10_stagger_daily_jobs_3am_storm_v2.sql)
- `refresh-mv-ema-kpi-by-level` 16 * * * * (20260623171928_fix07_redistribuir_cron_multi_hora_saindo_00.sql)
- `refresh-mv-product-images-audit` 42 */6 * * * (20260623171928_fix07_redistribuir_cron_multi_hora_saindo_00.sql)
- `refresh-mv-product-leaf-category` 37 */4 * * * (20260623171928_fix07_redistribuir_cron_multi_hora_saindo_00.sql)
- `refresh-mv-stock-rupture-alert` 15 * * * * → edge generate-blurhashes (20260623171928_fix07_redistribuir_cron_multi_hora_saindo_00.sql)
- `refresh-mv-supplier-reliability` 8,23,38,53 * * * * (20260623171803_fix03_redistribuir_cron_15min_jobs.sql)
- `reposicao-backfill-hourly` 42 */4 * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `resync-product-physical-weekly` 0 3 * * 0 → edge send-digest (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `retry-failed-webhook-deliveries-10min` */10 * * * * (20261222120000_fix_cleanup_webhook_logs_column_and_cron.sql)
- `revoke-truncate-daily` 5 0 * * * → edge send-digest (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `schema-drift-check` 11 2 * * * (20260623172143_fix10_stagger_daily_jobs_3am_storm_v2.sql)
- `send-digest` 0 8 * * 1 → edge send-digest (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `send-scheduled-reports` 10 * * * * → edge send-scheduled-reports (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `seo-populate-new-products` 13 5 * * * (20260623172143_fix10_stagger_daily_jobs_3am_storm_v2.sql)
- `seo-recalculate-stale-scores` 30 5 * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `sm-category-collect` 12,27,42,57 * * * * (20260623171803_fix03_redistribuir_cron_15min_jobs.sql)
- `sm-category-enqueue` 11,26,41,56 * * * * (20260623171803_fix03_redistribuir_cron_15min_jobs.sql)
- `sm-session-check` 7 8 * * * → edge quote-followup-reminders (20260623172143_fix10_stagger_daily_jobs_3am_storm_v2.sql)
- `sm-site-scrape` 4,14,24,34,44,54 * * * * (20260623184122_fix_final_guard_remaining_high_freq_jobs.sql)
- `sm-site-scrape-auth` 19,39,59 * * * * (20260623172515_fix15_eliminar_colisoes_07_37.sql)
- `sm-stock-guard` 51 * * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `sm-url-discover-collect` 8,18,28,38,48,58 * * * * (20260623172515_fix15_eliminar_colisoes_07_37.sql)
- `sm-url-discover-search` 5,15,25,35,45,55 * * * * (20260623171825_fix04_redistribuir_cron_10min_jobs.sql)
- `sm-url-map-rebuild` 30 3 * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `sm-variant-coherence-guard` 57 * * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `smoke_tests_monthly` 0 3 1 * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `smoke_tests_runs_purge` 0 4 1 * * (20260525005350_colapso_fase5_smoke_tests_mensal_history_v2.sql)
- `snapshot-hardening-daily` 5 4 * * * (20260419125044_030d3b11-a20a-4092-8fd3-f30da17ff7e8.sql)
- `somarcas-estoque-parado-alerta` 6,36 * * * * (20261222170000_alerta_estoque_xbz_somarcas_parado.sql)
- `spot-catalog-daily-sync` 15 * * * * (20261213150000_spot_catalog_daily_sync.sql)
- `spot-cust-promote-daily` 0 6 * * * (20261223170000_cron_spot_customization_promote.sql)
- `spot-cust-weekly-sync` */10 4-5 * * 0 (20261213140000_spot_customization_weekly_sync.sql)
- `spot-estoque-parado-alerta` */30 * * * * (20261210160000_alerta_estoque_spot_parado.sql)
- `spot-health-check-daily` 11 9 * * * → edge quote-followup-reminders (20260623172143_fix10_stagger_daily_jobs_3am_storm_v2.sql)
- `spot-relink-family-images` 22,52 * * * * (20260623171843_fix05_redistribuir_cron_30min_20min_jobs.sql)
- `spot-removed-sweep` 45 4 * * * (20261224130000_cron_spot_removed_sweep.sql)
- `spot-stock-collect-dispatch` 5 * * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `spot-stock-collect-harvest` 25 * * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `spot-stock-fast-sync` 10,40 * * * * (20260623172515_fix15_eliminar_colisoes_07_37.sql)
- `spr-requeue-failed-hourly` 25 * * * * (20260610121713_p0_quarentena_01_promote_failures_marcam_bronze.sql)
- `stock_daily_aggregation` 30 22 * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `stock_snapshots_weekly_purge` 11 3 * * 0 (20260623184012_fix_b3_b4_b5_guard_xbz_sunday_v2.sql)
- `stock-daily-backfill-today` 15 3 * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `supplier-freshness-alert-daily` 25 9 * * * (20261209090000_frescor_fornecedor_dado_novo_vs_rotina.sql)
- `supplier-history-default-partition-alert` 15 4 * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `supplier-history-partition-maintenance` 0 4 * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `sync-derived-product-flags` 23 2 * * * (20260623172143_fix10_stagger_daily_jobs_3am_storm_v2.sql)
- `sync-dynamic-collections` 10 3 * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `sync-is-new-expires-at` 10 3 * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `sync-is-stockout-universal` 0,15,30,45 * * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `sync-supplier-timestamps-hourly` 57 * * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `table-size-history-daily` 17 3 * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `tags-auto-incremental` 7,37 * * * * (20261209040001_tags_automaticas_reaplicar_e_cron.sql)
- `vacuum-analyze-weekly` 0 2 * * 6 (20260605014600_fix_vacuum_analyze_weekly_cron_no_vacuum_in_txn.sql)
- `vacuum-daily-summary-now` * * * * * (20261101193530_perf002_vacuum_fix_separate_jobs.sql)
- `vacuum-high-dead-tuples` 30 4 * * 0 (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `vacuum-product-novelties` 3 3 * * 0 (20260623184012_fix_b3_b4_b5_guard_xbz_sunday_v2.sql)
- `vacuum-product-variants-weekly` 8 3 * * 0 (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `vacuum-products-post-refactor-20260623` * * * * * (20260623131753_products_7_vacuum_analyze_20260623.sql)
- `vacuum-products-weekly` 3 3 * * 0 (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `vacuum-request-rate-limits` 30 3 * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `vacuum-snapshots-now` * * * * * (20261101193530_perf002_vacuum_fix_separate_jobs.sql)
- `vacuum-stock-snapshots` 0 3 * * 0 (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `video-botcheck-heal` 30 1 * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `video-recover-stuck` 13,28,43,58 * * * * (20260623171803_fix03_redistribuir_cron_15min_jobs.sql)
- `webhook-logs-cleanup-daily` 30 3 * * * (20260419132122_f0173d5d-9d5c-4974-bf22-bfb2f22f7000.sql)
- `webhook-outbox-processor` */2 * * * * (20261223140100_webhook_outbox_cron.sql)
- `webhook-retry-failed` */10 * * * * (20260419132122_f0173d5d-9d5c-4974-bf22-bfb2f22f7000.sql)
- `wraparound-toast-sequence-monitor` 0 6 * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `xbz-enrich-gold-extractors` 6,16,26,36,46,56 * * * * (20260623172515_fix15_eliminar_colisoes_07_37.sql)
- `xbz-estoque-parado-alerta` 3,33 * * * * (20261222170000_alerta_estoque_xbz_somarcas_parado.sql)
- `xbz-image-cycle` */15 1-8 * * * (20261209100000_imagens_fila_quarentena_cron_xbz_alerta.sql)
- `xbz-image-uploader` 3,13,23,33,43,53 * * * * → edge xbz-image-uploader (20260623184012_fix_b3_b4_b5_guard_xbz_sunday_v2.sql)
- `xbz-site-scrape` 1,31 1-8 * * * (20261207013000_reconcilia_crons_fora_de_banda.sql)
- `xbz-stock-sync` 8,23,38,53 * * * * (20260623184122_fix_final_guard_remaining_high_freq_jobs.sql)

## Integrações externas
- SDKs: ElevenLabs, Sentry, Supabase, react-query, zod
- hosts mais citados: doufsxqlfjyuvxuezpln.supabase.co, wa.me, www.promogifts.com.br, cdn.test, imagedelivery.net, test.supabase.co, edge.test, fixture.invalid, api.supabase.com, edge.local, x.supabase.co, edge-contract.invalid, example.test, ai.gateway.lovable.dev, api.ipify.org
- webhooks recebidos: ai-recommendations, asia-ingestion, backfill-image-dimensions, check-login, ci-vitality-monitor, cleanup-notifications, cleanup-novelties, collections-watcher, comparison-price-watcher, connections-auto-test, connections-health-check, crm-callback-alerts, crm-callback-reprocess, crm-db-bridge, e2e-cleanup, eventos-despachante, eventos-inbox, external-db-inspect, favorites-watcher, get-visitor-info, image-proxy, log-login-attempt, magazine-import-local, magazine-public-react, magazine-public-view, magazine-reader-state-read, magazine-reader-state-write, mcp-server, ownership-audit, process-queue, process-scheduled-reports, quote-followup-reminders, receive-crm-callback, send-digest, send-notification, send-scheduled-reports, sync-external-db, webhook-dispatcher, webhook-inbound
- env de integração (só nomes): CF_ORIGIN_SECRET, CONNECTIONS_AUTO_TEST_SECRET, CRM_CALLBACK_API_KEY, CSRF_SECRET, E2E_CLEANUP_TOKEN, LOVABLE_API_KEY, PRODUCT_WEBHOOK_ALLOWED_ORIGINS, PRODUCT_WEBHOOK_BATCH_SIZE, PROMO_EVENTOS_CRON_SECRET, PROMO_EVENTOS_WEBHOOK_SECRETS, QUOTE_SYNC_API_KEY, TURNSTILE_SECRET_KEY, VITE_SENTRY_DSN, VITE_SENTRY_ENVIRONMENT, WEBHOOK_DISPATCHER_SECRET

## Permissões / papéis
- papéis no código: alert (106), status (93), dev (53), button (40), group (39), user (37), admin (35), vendedor (29), listitem (27), agente (26), supervisor (24), dialog (22), radio (21), system (21), list (18), radiogroup (18), tooltip (18), authenticated (16), option (14), img (12), anon (11), combobox (11), region (11), tablist (10), seller (9), tab (9), assistant (8), listbox (8), progressbar (8), switch (8), main (7), checkbox (6), manager (6), menu (6), navigation (6), public (6), columnheader (5), document (5), slider (4), alertdialog (3), cell (3), link (3), note (3), presentation (3), separator (3), toolbar (3), OFFSET (2), PUBLIC (2), agent (2), coordenador (2), desconhecido (2), editor (2), grid (2), gridcell (2), log (2), menuitem (2), publico (2), service_role (2), table (2), Paperclip (1), Textos (1), banner (1), complementary (1), contentinfo (1), heading (1), none (1), searchbox (1), spinbutton (1), string (1), sup (1), superadmin_bypass (1), tool (1), x (1)
- enums de papel: app_role: admin|manager|vendedor|supervisor|dev|supervisor|dev|agente|coordenador; org_role: owner|admin|member; role_migration_status: pending|running|completed|failed|partial|dry_run; role_migration_item_status: pending|success|failed|skipped|dry_run
- guards: src/components/admin/telemetry/RegressionGuardrailBanner.tsx, src/components/layout/ProtectedRoute.tsx, src/components/system/RootInteractivityGuard.tsx · rotas protegidas: 57 · públicas: /, /__test/alert-dialog, /__test/cnpj-form, /__test/color-swatches, /__test/confirm-dialog, /__test/dialog, /__test/magazine-ring, /__test/tab-skip, /__test/undo-toast, /__visual/calendar, /__visual/date-picker-field, /__visual/negotiation-markup-card, /__visual/preview-button, /__visual/quote-add-product-button, /__visual/quote-freight-block, /__visual/quote-item-editor-sheet, /__visual/quote-items-list-mobile, /__visual/quote-view-order, /*, /admin/aprovacoes-desconto, /admin/aprovacoes-desconto/:id, /admin/audit-suite, /admin/badges-inteligencia, /admin/comissoes, /admin/ema-health, /admin/kit-templates/metricas, /admin/mfa-pendencias, /admin/observabilidade, /admin/performance, /admin/performance-comercial, /admin/permissoes, /admin/plano-compra-ruptura, /admin/qa, /admin/qa/sidebar, /admin/rate-limit, /admin/role-permissoes, /admin/roles, /admin/seguranca/exemplos-challenge, /admin/status, /admin/storage-test, /admin/validade-precos, /auth/callback, /busca-preco, /calendario-comemorativo, /carrinhos, /carrinhos/:cartId, /clientes, /clientes/:id, /colecao-publica/:token, /colecoes, /colecoes/:id, /colecoes/promo/:slug, /comissoes, /comparar, /crm/negocios, /crm/negocios/:dealId, /dashboard, /debug/images, /dropbox, /estoque, /external-db-test, /favoritos, /ferramentas/bi, /ferramentas/bi/comparar, /ferramentas/cobertura, /filtros, /forgot-password-confirmation, /inteligencia-comercial, /kit-builder, /magazine, /magazine/:id, /magazine/:id/print, /magazine/print, /magazine/templates, /magic-up, /match, /meus-kits, /mockup-generator, /mockups/historico, /montar-kit, /novidades, /orcamentos, /orcamentos/:id, /orcamentos/:id/editar, /orcamentos/dashboard, /orcamentos/follow-ups, /orcamentos/kanban, /orcamentos/lista, /orcamentos/novo, /orcamentos/templates, /pedidos/:id, /privacidade, /produto/:id, /produtos, /promoflix-playground, /r/:code, /raio-x, /regras-orcamento, /reposicao, /reset-password, /revista-publica/:token, /simulacao, /simulador, /simulador-frete, /simulador-precos, /tendencias, /termos
- feature flags: useEmaRupture, useColorSwatchesV2, ENABLE_NAV_METRICS, FEATURE_GROUPS, FEATURE_ITEMS, FEATURE_X, magic_up, nova-tela, novo-inbox, supplierReliability

## Alertas (baseline.json → alertas)
- rotas_sem_arquivo: 2 — ex.: /kit-builder, /montar-kit
- componentes_ambiguos: 0
- menu_sem_destino: 18 — ex.: Ação -> #fab, AI Router -> ai-router, Bem-vindo ao Promo Brindes! -> welcome
- edges_orfas: 57 — ex.: anonymize-user, app-vitals-ingest, audit-suite
- edges_chamadas_sem_pasta: 4 — ex.: cadencias-para-gifts, quote-sync, receive-quote-webhook
- tabelas_sem_rls: 31 — ex.: _backup_quotes_orgid_null_20260614, _bkp_asia_raw_pre_fix_referencia, _bkp_products_padronizacao_id_20261221
- tabelas_usadas_sem_definicao: 20 — ex.: ai_models, auto_tag_rules, categories_tree_visual
- tabelas_com_drift_migration_vs_types: 0
- rpcs_sem_definicao: 5 — ex.: fn_list_deactivation_requests, fn_reject_product_deactivation, fn_rupture_health_check
- componentes_orfaos: 126 — ex.: _resgate/2026-12-14/SecurityLevelsCard.tsx, _resgate/2026-12-14/SecurityLevelsCard2.tsx, docs/agentes/resgates/quote-comments/codigo/QuoteCommentsSection.tsx
- componentes_com_nome_duplicado: 129 — ex.: AdminTemplatesManager, AdvancedPriceSearchPage, Auth
- scripts_orfaos: 1 — ex.: scripts/e2e-lab-seed.sql
- env_usadas_nao_declaradas: 24 — ex.: CI, DEV, E102_DATABASE_URL
- ciclos_de_import: 20
- possiveis_segredos_no_codigo: 8 — ex.: scripts/ai-context/cenarios.mjs:102, src/components/admin/connections/__tests__/ConnectionSecurity.unit.test.tsx:9, src/integrations/supabase/client.ts:27

## Grafo de código (graphify)
- 59802 nós · 102346 arestas · 3269 comunidades · grafo do commit `3ba557b6`
- comunidades maiores: vitest (997), @tanstack/react-query (696), @testing-library/react (641), lucide-react (548), ref_hooks (540), sonner (532), ref_node_child_process (500), react (499), ref_components (469), ref_node_fs (467), ref_pages (462), ref_utils (363)
- símbolos mais chamados: gotoAndSettle() (e2e/helpers/nav.ts), re (?), json (?), q() (scripts/supabase_snapshot/snapshot.py), analyze() (tests/scripts/test_personalization_artifact_diagnostics.py), subprocess (?), outer() (tests/scripts/test_personalization_artifact_diagnostics.py), concludeCheck() (scripts/check-result-contract.mjs), querySupabaseReadOnly() (scripts/supabase-read-only-query.mjs), useExternalDatabase() (recovery/src-legacy/src/hooks/useExternalDatabase.ts), loginAs() (e2e/helpers/auth.ts), inner() (tests/scripts/test_personalization_artifact_diagnostics.py)
- consulta local: `graphify query "<pergunta>"`, `graphify path "<A>" "<B>"`, `graphify explain "<X>"`

## Hotspots (arquivos mais alterados, 90 dias)
- supabase/MIGRATIONS_SYNC_LOG.md (82)
- package.json (28)
- package-lock.json (25)
- audit/supabase-reference-catalog.temporary.json (14)
- docs/coordenacao/conflitos-semanticos.md (14)
- src/lib/rbac/route-matrix.ts (12)
- src/integrations/supabase/types.ts (11)
- src/routes/lazy-pages.ts (9)
- CHANGELOG.md (8)
- scripts/automation.config.json (8)
- src/pages/quotes/QuoteViewPage.tsx (8)
- supabase/functions/_shared/edge-authz-manifest.ts (8)
- supabase/baseline/20261224231000_cron_jobs.json (7)
- .github/workflows/deploy-gates.yml (6)
- src/components/quotes/QuoteTemplateForm.tsx (6)

## Workflows
- `_e2e-relevance.yml` — Reusable — E2E Runtime Relevance (workflow_call)
- `_secrets-check.yml` — _secrets-check (reusable) (workflow_call)
- `anon-column-grant-replay.yml` — E118i — replay do fechamento de coluna ao visitante (pull_request)
- `auth-fuzz-weekly.yml` — Auth surface fuzz (weekly) (schedule, workflow_dispatch; cron 12 5 * * 1)
- `branch-protection-sentinel.yml` — Branch Protection Sentinel (push, workflow_dispatch)
- `bundle-size-report.yml` — Bundle size report (pull_request)
- `cache-prune.yml` — Cache Prune (schedule, workflow_dispatch; cron 11 7 * * 1)
- `capacity-growth-report.yml` — capacity-growth-report (schedule, workflow_dispatch; cron 12 11 * * 1)
- `ci-metrics-weekly.yml` — CI Metrics Weekly (E66/E87) (schedule, workflow_dispatch; cron 15 7 * * 1)
- `ci-security-drift.yml` — CI Security & Drift Checks (push, schedule, workflow_dispatch; cron 55 5 * * 1)
- `ci.yml` — CI (pull_request, push, workflow_dispatch)
- `codeql.yml` — CodeQL (pull_request, push, schedule; cron 33 9 * * 1)
- `contexto.yml` — Contexto para agentes de IA (1 h) (push, schedule, workflow_dispatch; cron 7 * * * *)
- `contract-tests.yml` — Contract Tests (pull_request, workflow_dispatch)
- `cron-failure-report.yml` — cron-failure-report (schedule, workflow_dispatch; cron 25 1,7,13,19 * * *)
- `cross-reference-issues.yml` — Cross-reference PR ↔ Issue (issues, pull_request)
- `daily-flows-simulation.yml` — Daily flows simulation (schedule, workflow_dispatch; cron 12 6 * * *)
- `db-apply-migration.yml` — DB — Aplicação controlada de migration única (E15) (workflow_dispatch)
- `db-data-backup.yml` — db-data-backup (schedule, workflow_dispatch; cron 40 6 * * 4)
- `db-schema-drift-check.yml` — db-schema-drift-check (schedule, workflow_call, workflow_dispatch; cron 29 9 * * *)
- `ddl-out-of-band-detector.yml` — ddl-out-of-band-detector (schedule, workflow_dispatch; cron 8 8 * * 1)
- `delete-orphan-edges.yml` — Delete Orphan Edge Functions (workflow_dispatch)
- `delivery-quality.yml` — Quote Builder Delivery Quality (push)
- `deploy-edge-functions.yml` — Deploy Edge Functions (workflow_call, workflow_dispatch)
- `deploy-gates.yml` — Deploy Gates (pull_request, push, workflow_dispatch)
- `deploy-vercel.yml` — Deploy to Vercel (Manual Fallback) (workflow_dispatch)
- `deployment-failure-alert.yml` — Deployment Failure Alert (deployment_status)
- `dr-drill-reminder.yml` — DR Drill Reminder (schedule, workflow_dispatch; cron 7 9 1-7 1,4,7,10 1)
- `drafts-index-check.yml` — drafts-index-check (pull_request, push, workflow_dispatch)
- `e2e-cart.yml` — E2E Cart — Matrix (E79) (push, workflow_dispatch)
- `e2e-check-calendar-snapshots.yml` — E2E · Check Calendar snapshots (workflow_dispatch)
- `e2e-color-swatch-grid.yml` — E2E • ColorSwatch 2 linhas (Grid) (push, workflow_dispatch)
- `e2e-critical-flows.yml` — E2E — Fluxos críticos (catálogo, kit, login, mockup) (pull_request, push, workflow_dispatch)
- `e2e-crm-callback-approved.yml` — E2E — CRM Callback (approved → V4 → CRM) (push, schedule, workflow_dispatch; cron 20 6 * * *)
- `e2e-customization-collapse.yml` — E2E — Customization Collapse (LocationPanel) (push, workflow_dispatch)
- `e2e-dialogs-pr-check.yml` — E2E · Dialogs visual PR check (workflow_dispatch)
- `e2e-discount-approval.yml` — E2E Discount Approval (04c*) (push, workflow_dispatch)
- `e2e-flows.yml` — E2E — Critical Flows & Error Boundaries (push, workflow_dispatch)
- `e2e-focused.yml` — E2E Focused UI — Matrix (E78) (schedule, workflow_dispatch; cron 7 2 * * 1)
- `e2e-freight.yml` — E2E Freight — Matrix (E80) (push, workflow_dispatch)
- `e2e-magazine-header.yml` — E2E — Magazine Header Layout (push, workflow_dispatch)
- `e2e-pdf-dialog.yml` — E2E — PDF Dialog (watermark pixel-diff, authed) (push, workflow_dispatch)
- `e2e-personalization.yml` — E2E — Personalization Flow (push, workflow_dispatch)
- `e2e-prova-orfaos-a.yml` — E2E — Prova logada das telas religadas (órfãos A) (workflow_dispatch)
- `e2e-quotes.yml` — E2E Quotes — Matrix (E77) (workflow_dispatch)
- `e2e-stock.yml` — E2E Stock — Matrix (E80) (schedule, workflow_dispatch; cron 27 4 * * *)
- `e2e-swatch-quickview.yml` — E2E • Swatch QuickView (Lista + Tabela) (push)
- `e2e-visual-preview-button.yml` — E2E — Visual Regression (Preview button) (push, workflow_dispatch)
- `e2e.yml` — E2E (Playwright) (push, workflow_dispatch)
- `edge-functions-deno-tests.yml` — Edge Functions — Deno Tests (pull_request, push, workflow_dispatch)
- `edge-functions-drift-check.yml` — edge-functions-drift-check (pull_request, schedule, workflow_dispatch, workflow_run; cron 6 9 * * *)
- `edge-integration-all.yml` — Edge Integration Tests — All Functions (pull_request, push, workflow_dispatch)
- `freio-atualizacoes.yml` — Freio de atualização em massa (push, schedule, workflow_dispatch; cron 9,24,39,54 * * * *)
- `gitleaks-history-audit.yml` — Gitleaks — Full History Audit (push, schedule, workflow_dispatch; cron 44 6 * * *)
- `global-search-gate.yml` — Global Search Quality Gate (push)
- `inventario-estado-semanal.yml` — Inventário do estado real (semanal) (schedule, workflow_dispatch; cron 41 12 * * 1)
- `kit-coverage-integration.yml` — Kit Coverage — Integration (schedule, workflow_dispatch; cron 41 3 * * *)
- `labels-sync.yml` — Sync labels (push, workflow_dispatch)
- `lighthouse.yml` — Lighthouse (Gate 4) (pull_request, push, workflow_dispatch)
- `log-login-fuzz-weekly.yml` — log-login-attempt — Fuzz Stress Weekly (schedule, workflow_dispatch; cron 17 6 * * 1)
- `magazine-flakiness.yml` — Magazine Flakiness Guard (schedule, workflow_dispatch; cron 18 6 * * 1)
- `magazine-mutation.yml` — Magazine Mutation Testing (pull_request, schedule, workflow_dispatch; cron 27 6 * * 1)
- `magazine-unit-tests.yml` — Magazine Unit Tests (pull_request, push)
- `migration-dry-run.yml` — migration-dry-run (workflow_dispatch)
- `nightly-full.yml` — Nightly Full CI (schedule, workflow_dispatch; cron 43 2 * * *)
- `optimized-image-e2e.yml` — OptimizedImage E2E CI (push)
- `p0-suites.yml` — P0 Suites (pull_request, schedule, workflow_dispatch; cron 17 4 * * *)
- `pdf-quality.yml` — PDF Quality Gate (pull_request, push, workflow_dispatch)
- `pdf-visual-regression.yml` — PDF Visual Regression (workflow_dispatch)
- `personalization-trace-diagnostics.yml` — Personalização — diagnóstico readonly do artifact fixo (pull_request, workflow_dispatch)
- `pgss-slo-report.yml` — pgss-slo-report (schedule, workflow_dispatch; cron 52 10 * * 1)
- `policies-baseline.yml` — Policies Baseline (schedule, workflow_dispatch; cron 34 11 * * 1)
- `pr-size-guard.yml` — PR Size Guard (E185) (pull_request)
- `prod-health.yml` — Static Health Checks (push, workflow_dispatch)
- `quote-number-hardening-verify.yml` — Quote Number Hardening — Verify (canonical DB) (push, schedule, workflow_dispatch; cron 15 */6 * * *)
- `ratchet-weekly.yml` — Ratchet Weekly — Baixar baselines (schedule, workflow_dispatch; cron 54 8 * * 1)
- `regenerate-supabase-types.yml` — Regenerate Supabase Types (workflow_dispatch)
- `release-please.yml` — Release Please (push)
- `replenishment-quality.yml` — CI - Replenishment Module Quality Gate (push)
- `required-checks-guard.yml` — Required Checks Guard (pull_request, push, schedule, workflow_dispatch; cron 45 8 * * *)
- `schema-snapshot-export.yml` — schema-snapshot-export (schedule, workflow_dispatch; cron 36 6 * * 1)
- `security-definer-acl-multi-env.yml` — SECURITY DEFINER ACL — Multi-Env (push, schedule, workflow_dispatch; cron 9 10 * * *)
- `security.yml` — Security Scan (pull_request, push, schedule; cron 25 6 * * 1)
- `sentinel-self-test.yml` — Sentinel Self-Test (pull_request, workflow_dispatch)
- `sitemap-production-preconditions.yml` — Sitemap — precondições públicas de ativação (schedule, workflow_dispatch; cron 17 11 * * *)
- `ssot-supabase.yml` — SSOT Supabase Guard (pull_request, push)
- `stale.yml` — Mark stale issues and pull requests (schedule; cron 16 11 * * *)
- `static-checks.yml` — Static Checks (pull_request, push, workflow_dispatch)
- `stock-rupture-fuzz.yml` — stock-rupture-fuzz (schedule, workflow_dispatch; cron 11 4 * * *)
- `supabase-linter-gate.yml` — Supabase Linter Gate (push, schedule, workflow_dispatch; cron 57 6 * * *)
- `supabase-security-gate.yml` — Gate 5 — Supabase Security Audit (pull_request, push)
- `supplier-comparison.yml` — Supplier Comparison CI (workflow_dispatch)
- `ts-unused-ratchet.yml` — TS Unused Locals Ratchet (pull_request, push, schedule; cron 47 6 * * 1)
- `update-snapshots.yml` — E2E · Atualizar snapshots visuais (E155) (push, workflow_dispatch)
- `uptime-monitor.yml` — Uptime Monitor (schedule, workflow_dispatch; cron 11 0,22 * * *)
- `visual-tests.yml` — Visual Baseline Tests — Nightly (push)
- `wraparound-monitor-report.yml` — wraparound-monitor-report (schedule, workflow_dispatch; cron 19 5 * * *)

## Scripts npm
- `maintenance:doctor`: `sh scripts/maintenance/run.sh doctor --root .`
- `maintenance:check`: `sh scripts/maintenance/run.sh check --root . --ref origin/main`
- `maintenance:heal`: `sh scripts/maintenance/run.sh heal --root . --ref origin/main`
- `test:maintenance`: `node --test scripts/maintenance/maintenance.unit.mjs`
- `e2e:generate-fixtures`: `tsx e2e/scripts/generate-fixtures.ts`
- `e2e:watch-fixtures`: `npx chokidar-cli "e2e/fixtures/permissions-matrix.ts" -c "npm run e2e:generate-fixtures"`
- `e2e:install`: `playwright install --with-deps chromium`
- `e2e:confirm-dialog`: `playwright test e2e/ui/confirm-dialog-visual.spec.ts --project=chromium-public`
- `e2e:confirm-dialog:update`: `playwright test e2e/ui/confirm-dialog-visual.spec.ts --project=chromium-public --update-snapshots`
- `e2e:alert-dialog`: `playwright test e2e/ui/alert-dialog-visual.spec.ts --project=chromium-public`
- `e2e:alert-dialog:update`: `playwright test e2e/ui/alert-dialog-visual.spec.ts --project=chromium-public --update-snapshots`
- `e2e:dialog`: `playwright test e2e/ui/dialog-visual.spec.ts --project=chromium-public`
- `e2e:dialog:update`: `playwright test e2e/ui/dialog-visual.spec.ts --project=chromium-public --update-snapshots`
- `e2e:magazine-ring`: `playwright test e2e/ui/magazine-ring-visual.spec.ts --project=chromium-public`
- `e2e:magazine-ring:update`: `playwright test e2e/ui/magazine-ring-visual.spec.ts --project=chromium-public --update-snapshots`
- `e2e:undo-toast`: `playwright test e2e/ui/undo-toast-visual.spec.ts --project=chromium-public`
- `e2e:undo-toast:update`: `playwright test e2e/ui/undo-toast-visual.spec.ts --project=chromium-public --update-snapshots`
- `e2e:cnpj`: `playwright test e2e/ui/cnpj-normalize.spec.ts --project=chromium-public`
- `e2e:dialogs`: `playwright test e2e/ui/confirm-dialog-visual.spec.ts e2e/ui/alert-dialog-visual.spec.ts e2e/ui/dialog-visual.spec.ts e2e/ui/undo-toast-visual.spec.ts --project=chromium-public`
- `e2e:dialogs:update`: `playwright test e2e/ui/confirm-dialog-visual.spec.ts e2e/ui/alert-dialog-visual.spec.ts e2e/ui/dialog-visual.spec.ts e2e/ui/undo-toast-visual.spec.ts --project=chromium-public --update-snapshots`
- `e2e:quote-conditions`: `bash scripts/e2e/quote-conditions-local.sh`
- `e2e:quote-conditions:update`: `bash scripts/e2e/quote-conditions-local.sh --update`
- `e2e:quote-freight`: `playwright test e2e/visual/quote-freight-block.spec.ts --project=chromium-public`
- `e2e:quote-freight:update`: `playwright test e2e/visual/quote-freight-block.spec.ts --project=chromium-public --update-snapshots`
- `e2e:quote-freight:local`: `bash scripts/e2e/quote-freight-local.sh`
- `e2e:quote-freight:local:update`: `bash scripts/e2e/quote-freight-local.sh --update`
- `e2e:calendar`: `bash scripts/e2e/calendar-local.sh`
- `e2e:calendar:update`: `bash scripts/e2e/calendar-local.sh --update`
- `e2e:calendar:conditions`: `playwright test e2e/ui/calendar-visual.spec.ts --project=chromium-public --grep "Condições"`
- `e2e:calendar:conditions:update`: `playwright test e2e/ui/calendar-visual.spec.ts --project=chromium-public --grep "Condições" --update-snapshots`
- `e2e:collapse`: `playwright test e2e/flows/04d-customization-collapse.spec.ts e2e/customization/collapse-reflow.spec.ts --project=chromium-authed`
- `e2e:collapse:update`: `playwright test e2e/customization/collapse-reflow.spec.ts --project=chromium-authed --update-snapshots`
- `e2e:collapse:update:mobile`: `playwright test e2e/customization/collapse-reflow.spec.ts --project=chromium-authed --grep "\\[mobile\\]" --update-snapshots`
- `e2e:collapse:update:tablet`: `playwright test e2e/customization/collapse-reflow.spec.ts --project=chromium-authed --grep "\\[tablet\\]" --update-snapshots`
- `e2e:collapse:update:desktop`: `playwright test e2e/customization/collapse-reflow.spec.ts --project=chromium-authed --grep "\\[desktop\\]" --update-snapshots`
- `e2e:collapse:update:all`: `playwright test e2e/customization/collapse-reflow.spec.ts --project=chromium-authed --update-snapshots --reporter=list`
- `e2e:collapse:seed`: `npx playwright test --project=setup && npm run e2e:collapse:update:all`
- `e2e:collapse:calibrate`: `node scripts/qa/calibrate-collapse-thresholds.mjs`
- `e2e:collapse:calibrate:dry-run`: `node scripts/qa/calibrate-collapse-thresholds.mjs --dry-run`
- `e2e:collapse:check-baselines`: `node scripts/qa/check-collapse-baselines.mjs`
- `e2e:visual-diff-report`: `node scripts/build-visual-diff-report.mjs --results test-results --out visual-diff-report/index.html --title 'Visual diffs'`
- `e2e:bootstrap`: `npm ci && npm run e2e:install`
- `dev`: `npm run e2e:generate-fixtures && vite`
- `build`: `node scripts/guard-canonical-project.mjs && node scripts/validate-supabase-config.mjs && node scripts/check-pptx-image-parser-exposure.mjs && vite build && node scripts/check-chunk-cycles.mjs && node scripts/check-production-harnesses.mjs`
- `build:dev`: `vite build --mode development`
- `preview`: `vite preview`
- `check:no-prod-leak`: `node scripts/check-no-prod-leak.mjs`
- `check:vercel-promotion-gate`: `node scripts/check-vercel-promotion-gate.mjs`
- `test:vercel-promotion-gate`: `node --test scripts/check-vercel-promotion-gate.unit.mjs`
- `check:select-columns`: `node scripts/check-select-columns.mjs`
- `check:bundle-size`: `node scripts/check-bundle-size.mjs`
- `check:chunk-cycles`: `node scripts/check-chunk-cycles.mjs`
- `check:production-harnesses`: `node scripts/check-production-harnesses.mjs`
- `check:actions-policy`: `node scripts/check-actions-policy.mjs`
- `check:dependency-audit`: `node scripts/check-dependency-audit.mjs`
- `check:pptx-image-parser-exposure`: `node scripts/check-pptx-image-parser-exposure.mjs`
- `check:bundle-size:update`: `node scripts/check-bundle-size.mjs --update-baseline`
- `check:bundle-size:ratchet`: `node scripts/check-bundle-size.mjs --check-ratchet`
- `check:doc-refs`: `node scripts/check-doc-refs.mjs docs/PERF_OPTIMIZATIONS.md`
- `check:schema-reference-drift`: `node scripts/check-schema-reference-drift.mjs`
- `check:types-inventory`: `node scripts/extract-types-inventory.mjs`
- `check:types-inventory-drift`: `node scripts/check-types-inventory-drift.mjs`
- `graphify:enrich-types`: `node scripts/graphify/enrich-typescript-references.mjs`
- `graphify:postprocess-report`: `node scripts/graphify/postprocess-report.mjs`
- `graphify:sql`: `python3 scripts/graphify/build-sql-graph.py`
- `graphify:refresh`: `uv tool run --from graphifyy==0.9.91 graphify update . --force && npm run graphify:enrich-types && uv tool run --from graphifyy==0.9.91 graphify cluster-only . --graph graphify-out/graph.json --no-viz && npm run graphify:postprocess-report`
- `check:todo-baseline`: `node scripts/check-todo-baseline.mjs`
- `check:todo-baseline:update`: `node scripts/check-todo-baseline.mjs --update`
- `check:as-assertions-baseline`: `node scripts/check-as-assertions-baseline.mjs`
- `check:as-assertions-baseline:update`: `node scripts/check-as-assertions-baseline.mjs --update`
- `check:as-unknown-baseline`: `node scripts/check-as-unknown-baseline.mjs`
- `check:as-unknown-baseline:update`: `node scripts/check-as-unknown-baseline.mjs --update`
- `check:eslint-disable-baseline`: `node scripts/check-eslint-disable-baseline.mjs`
- `check:eslint-disable-baseline:update`: `node scripts/check-eslint-disable-baseline.mjs --update`
- `check:file-size-baseline`: `node scripts/check-file-size-baseline.mjs`
- `check:file-size-baseline:update`: `node scripts/check-file-size-baseline.mjs --update`
- `check:timer-cleanup`: `node scripts/check-timer-cleanup.mjs`
- `check:indexed-access-ratchet`: `node scripts/check-indexed-access-ratchet.mjs`
- `check:indexed-access-ratchet:update`: `node scripts/check-indexed-access-ratchet.mjs --update`
- `check:contract-coverage`: `node scripts/check-contract-coverage.mjs`
- `check:soft-delete-policy`: `node scripts/check-soft-delete-policy.mjs`
- `check:soft-delete-policy:update`: `node scripts/check-soft-delete-policy.mjs --update`
- `check:policies-baseline`: `node scripts/check-policies-baseline.mjs`
- `check:policies-baseline:update`: `node scripts/check-policies-baseline.mjs --update-baseline`
- `check:rls-no-policy`: `node scripts/check-rls-no-policy-drift.mjs --gate`
- `check:rls-no-policy:update`: `node scripts/check-rls-no-policy-drift.mjs --update-allowlist`
- `check:anon-rate-guard`: `node scripts/check-anon-insert-rate-guard.mjs --gate`
- `check:migration-receipts`: `node scripts/check-migration-receipts.mjs --gate`
- `check:edge-zod-ratchet`: `node scripts/check-edge-zod-ratchet.mjs`
- `check:edge-zod-ratchet:update`: `node scripts/check-edge-zod-ratchet.mjs --update-baseline`
- `test`: `TZ=America/Sao_Paulo vitest run`
- `test:quote-rpc:postgres`: `node scripts/simulate-quote-rpc-proposals.mjs`
- `test:device-trust:postgres`: `python3 tests/sql/device-trust/run-tests.py --output-dir work/device-trust-sql`
- `test:depara-categoria:postgres`: `python3 tests/sql/depara-categoria/run-tests.py --output-dir work/depara-categoria-sql`
- `test:custom-kits-rls:postgres`: `python3 tests/sql/custom-kits-rls/run-tests.py --output-dir work/custom-kits-rls-sql`
- `test:quote-transitions:postgres`: `python3 tests/sql/quote-status-transitions/run-tests.py --output-dir work/quote-status-transitions-sql`
- `test:quote-discount-invariant:postgres`: `python3 tests/sql/quote-discount-invariant/run-tests.py --output-dir work/quote-discount-invariant-sql`
- `test:promo-code:postgres`: `python3 tests/sql/promo-code/run-tests.py --output-dir work/promo-code-sql`
- `test:anon-codigo-fornecedor:postgres`: `python3 tests/sql/anon-codigo-fornecedor/run-tests.py --output-dir work/anon-codigo-fornecedor-sql`
- `test:spot-catalog-sync:postgres`: `python3 tests/sql/spot-catalog-sync/run-tests.py --output-dir work/spot-catalog-sync-sql`
- `test:envio-orcamento:postgres`: `python3 tests/sql/envio-orcamento/run-tests.py`
- `test:kit-quote:postgres`: `python3 tests/sql/kit-quote/run-tests.py --output-dir work/kit-quote-sql`
- `test:kit-fit-parity:postgres`: `python3 tests/sql/kit-fit-parity/run-tests.py`
- `test:quote-comments:postgres`: `python3 tests/sql/quote-comments/run-tests.py --output-dir work/quote-comments-sql`
- `test:spot-customization-ingest:postgres`: `python3 tests/sql/spot-customization-ingest/run-tests.py`
- `check:quote-rpc:canonical`: `node scripts/check-quote-rpc-canonical-readiness.mjs`
- `test:quality`: `TZ=America/Sao_Paulo vitest run --exclude 'tests/hooks/**'`
- `test:ci-core`: `TZ=America/Sao_Paulo STRICT_TEST_SIDE_EFFECTS=1 vitest run tests/contracts/migrated-endpoints.contract.test.ts src/lib/theme-presets.test.ts tests/components/products/ProductSparkline.labels.test.tsx src/pages/filters/__tests__/FiltersPage.sorting.test.tsx src/components/products/__tests__/ProductSortAccessibility.test.tsx tests/unit/supabase-schema-contract.test.ts tests/unit/favorites-migration.test.ts tests/unit/trending-score.test.ts tests/unit/variant-matching.test.ts tests/unit/text-utils.test.ts tests/unit/print-area-grouping.test.ts tests/unit/format.test.ts tests/unit/to-error-message.test.ts tests/unit/catalog-stock-status.test.ts tests/unit/masked-suffix.test.ts tests/unit/forecast.test.ts tests/unit/stock-chart-utils.test.ts tests/unit/novelty-dates.test.ts tests/unit/sensitive-masking.test.ts tests/unit/error-kind-inference.test.ts tests/unit/connection-error-copy.test.ts tests/unit/roles.test.ts tests/unit/supplier-colors.test.ts tests/unit/date-utils.test.ts tests/unit/format-utils.test.ts tests/unit/quote-status-config.test.ts tests/config/vitest-config-smoke.test.ts tests/config/e2e-http-status.test.ts tests/scripts/check-supabase-reference-catalog.test.mjs tests/scripts/check-migration-filename-contract.test.mjs tests/scripts/check-schema-reference-drift.test.mjs tests/scripts/check-result-contract.test.mjs tests/scripts/check-internal-functions-closed.test.mjs tests/scripts/check-production-harnesses.test.mjs tests/scripts/check-dependency-audit.test.mjs tests/scripts/e2e-relevance.test.mjs tests/scripts/check-types-inventory-drift.test.mjs tests/scripts/check-pptx-image-parser-exposure.test.mjs tests/scripts/contexto-produtores.test.mjs tests/scripts/rpc-live-evidence-contract.test.mjs tests/scripts/check-service-role-rpc-consumers.test.mjs tests/scripts/strict-test-side-effects-contract.test.mjs tests/security/lint-0011-drift.test.ts tests/security/lint-0029-drift.test.ts tests/security/secdef-anon-drift.test.ts tests/security/security-definer-acl-gate.test.ts src/components/mockup/logo-editor/__tests__/LogoControls.test.tsx src/hooks/mockup/__tests__/mockupAreas.preserve.test.ts src/hooks/mockup/__tests__/mockupBatch.partial.test.ts src/hooks/mockup/__tests__/mockupDimensions.guard.test.ts src/hooks/mockup/__tests__/mockupEntry.params.test.ts src/hooks/mockup/__tests__/mockupGeneration.abort.test.ts src/hooks/mockup/__tests__/mockupRestore.selection.test.ts src/hooks/mockup/__tests__/useMockupGenerator.techniques.test.ts tests/components/mockup/acceptance/grupo1.acceptance.test.tsx tests/components/mockup/acceptance/grupo3.acceptance.test.tsx tests/components/mockup/acceptance/grupo4.acceptance.test.tsx tests/components/mockup/acceptance/grupo5.acceptance.test.tsx tests/components/mockup/acceptance/grupo6.acceptance.test.tsx tests/components/mockup/acceptance/grupo7.acceptance.test.tsx src/hooks/simulation/__tests__/useLogoColorAnalysis.test.ts src/components/mockup/__tests__/mockupA11y.slice2.test.tsx src/hooks/mockup/__tests__/mockupSelectionSnapshot.test.ts src/components/mockup/__tests__/MockupResultCard.states.test.tsx src/components/mockup/__tests__/MockupResultCard.preserved.test.tsx src/hooks/mockup/__tests__/mockupProjectSaved.test.ts src/pages/mockups/mockup-generator/__tests__/fichaDaAreaDaImagem.test.ts src/hooks/mockup/__tests__/trocaDeProjeto.test.ts tests/edge-functions/mockup-assistant.test.ts tests/security/crm-db-bridge-ownership.test.ts`
- `test:ci-core:coverage`: `TZ=America/Sao_Paulo vitest run tests/contracts/migrated-endpoints.contract.test.ts src/lib/theme-presets.test.ts tests/components/products/ProductSparkline.labels.test.tsx --coverage --coverage.include=src/lib/theme-presets.ts --coverage.include=src/components/products/ProductSparkline.tsx --coverage.reporter=text --coverage.reporter=json --coverage.reporter=json-summary --coverage.thresholds.lines=50 --coverage.thresholds.functions=50 --coverage.thresholds.branches=30 --coverage.thresholds.statements=50`
- `ci:local`: `node scripts/ci-local/index.mjs run`
- `ci:local:list`: `node scripts/ci-local/index.mjs list`
- `ci:local:all`: `node scripts/ci-local/index.mjs run --all`
- `ci:local:nightly`: `node scripts/ci-local/index.mjs run --event schedule --all`
- `ci:local:fast`: `node scripts/ci-local/index.mjs fast`
- `ci:local:extras`: `node scripts/ci-local/index.mjs extras`
- `ci:local:compare`: `node scripts/ci-local/index.mjs compare`
- `test:deploy-gate`: `TZ=America/Sao_Paulo vitest run tests/contracts/migrated-endpoints.contract.test.ts src/lib/theme-presets.test.ts tests/components/products/ProductSparkline.labels.test.tsx --reporter=dot`
- `test:watch`: `TZ=America/Sao_Paulo vitest`
- `test:run`: `TZ=America/Sao_Paulo vitest run`
- `test:coverage`: `TZ=America/Sao_Paulo vitest run --coverage`
- `coverage`: `TZ=America/Sao_Paulo vitest run --coverage`
- `test:price-freshness`: `TZ=America/Sao_Paulo bash -c 'set -euo pipefail; files=( tests/utils/price-freshness*.test.ts tests/components/PriceFreshnessBadge*.test.tsx ); vitest run "${files[@]}" --coverage --coverage.reporter=text --coverage.reporter=json-summary --coverage.reporter=html --coverage.include=src/utils/price-freshness.ts --coverage.include=src/components/products/PriceFreshnessBadge.tsx --coverage.thresholds.statements=0 --coverage.thresholds.branches=0 --coverage.thresholds.functions=0 --coverage.thresholds.lines=0 && node scripts/check-price-freshness-coverage.mjs'`
- `test:kit-coverage:integration`: `RUN_INTEGRATION_TESTS=1 TZ=America/Sao_Paulo vitest run src/lib/external-db/kit-coverage.integration.test.ts`
- `test:cloud-status`: `TZ=America/Sao_Paulo vitest run tests/components/CloudStatusBanner.test.tsx tests/hooks/useDevGate.test.ts`
- `test:cloud-status-coverage`: `TZ=America/Sao_Paulo vitest run tests/components/CloudStatusBanner.test.tsx tests/hooks/useDevGate.test.ts tests/hooks/useDevGate.ssr-contract.test.tsx --coverage --coverage.reporter=text --coverage.reporter=json-summary --coverage.include=src/components/system/CloudStatusBanner.tsx --coverage.include=src/hooks/admin/useDevGate.ts && node scripts/check-cloud-status-coverage.mjs`
- `test:magazine`: `TZ=America/Sao_Paulo vitest run tests/magazine/ tests/utils/tailwindRings.interaction.test.tsx src/pages/magazine/ src/services/__tests__/magazine*.test.ts src/lib/external-db/__tests__/productsCompleteness.test.ts tests/integration/magazine-service-fuzz.test.ts`
- `test:magazine:coverage`: `TZ=America/Sao_Paulo vitest run tests/magazine/ tests/utils/tailwindRings.interaction.test.tsx src/pages/magazine/ src/services/__tests__/magazine*.test.ts src/lib/external-db/__tests__/productsCompleteness.test.ts tests/integration/magazine-service-fuzz.test.ts --coverage --coverage.include='src/pages/magazine/**/*.{ts,tsx}' --coverage.include='src/services/magazineService.ts' --coverage.reporter=text --coverage.reporter=json-summary --coverage.reportsDirectory=coverage/magazine --coverage.thresholds.lines=58 --coverage.thresholds.functions=51 --coverage.thresholds.branches=48 --coverage.thresholds.statements=56 && node scripts/test-magazine-coverage.mjs`
- `test:magazine:sql`: `bash scripts/test-magazine-hardening-v2.sh`
- `test:magazine:flakiness`: `node scripts/magazine-flakiness-report.mjs --runs=10 --pattern=tests/magazine/,tests/utils/tailwindRings.interaction.test.tsx,src/pages/magazine/,src/services/__tests__/magazine,tests/integration/magazine-service-fuzz.test.ts`
- `test:magazine:flakiness:strict`: `node scripts/magazine-flakiness-report.mjs --runs=10 --strict --pattern=tests/magazine/,tests/utils/tailwindRings.interaction.test.tsx,src/pages/magazine/,src/services/__tests__/magazine,tests/integration/magazine-service-fuzz.test.ts`
- `test:magazine:mutation`: `node scripts/mutation-test-magazine.mjs`
- `lint`: `npm run lint:baseline`
- `lint:check`: `npm run lint:config && eslint src --max-warnings=0`
- `lint:baseline`: `npm run lint:config && node scripts/check-eslint-baseline.mjs`
- `lint:baseline:incremental`: `npm run lint:config && node scripts/check-eslint-baseline.mjs --incremental`
- `lint:baseline:scope`: `node scripts/eslint-baseline-scope-add.mjs`
- `lint:baseline:update`: `node scripts/eslint-baseline-generate.mjs`
- `ssot:validate`: `node scripts/validate-supabase-config.mjs`
- `ssot:guard`: `node scripts/guard-canonical-project.mjs`
- `ssot:hosts`: `node scripts/check-docs-supabase-hosts.mjs`
- `check:security-headers`: `node scripts/check-security-headers.mjs`
- `ssot:all`: `npm run ssot:validate && npm run ssot:guard && npm run ssot:hosts`
- `ssot:report`: `node scripts/ssot-report.mjs`
- `ssot:report:json`: `node scripts/ssot-report.mjs --json`
- `ssot:report:validate`: `node scripts/validate-ssot-report.mjs`
- `ssot:report:bump`: `node scripts/ssot-report-bump.mjs`
- `ssot:report:markdown`: `node scripts/ssot-report-markdown.mjs`
- `ssot:schema:publish`: `node scripts/publish-ssot-schema.mjs`
- `ssot:schema:check`: `node scripts/publish-ssot-schema.mjs --check`
- `typecheck`: `npm run typecheck:full`
- `qa:lint`: `npm run lint:config && eslint src --max-warnings=0`
- `qa:typecheck`: `tsc -p tsconfig.app.json --noEmit`
- `qa:full`: `npm run check:runtime && npm run check:package-duplicate-scripts && npm run check:supabase-reference-catalog && npm run check:migration-filename-contract && npm run lint:baseline && npm run qa:typecheck && npm run qa:lint`
- `qa:round`: `node scripts/round-quality-report.mjs`
- `qa:round:fast`: `node scripts/round-quality-report.mjs --no-eslint`
- `format`: `prettier --write "src/**/*.{ts,tsx,css}"`
- `format:check`: `prettier --check "src/**/*.{ts,tsx,css}"`
- `prepare`: `husky`
- `test:e2e`: `npx playwright test --grep-invert @smoke && npx playwright test e2e/product-card-click.spec.ts --project=chromium-public --project=mobile-chrome`
- `test:e2e:auth-baseline`: `npx playwright test e2e/flows/99-auth-ui-baseline.spec.ts`
- `visual:preview`: `bash scripts/visual-preview-local.sh`
- `visual:preview:update`: `bash scripts/visual-preview-local.sh --update`
- `visual:preview:all`: `bash scripts/visual-preview-local.sh --update && bash scripts/visual-preview-local.sh`
- `check:visual-preview-suite`: `node scripts/check-visual-preview-suite.mjs`
- `test:e2e:auth-baseline:update`: `npx playwright test e2e/flows/99-auth-ui-baseline.spec.ts --update-snapshots`
- `test:e2e:ui`: `npx playwright test --grep-invert @smoke --ui`
- `test:e2e:headed`: `npx playwright test --grep-invert @smoke --headed`
- `test:e2e:debug`: `npx playwright test --grep-invert @smoke --debug`
- `test:e2e:report`: `npx playwright show-report`
- `test:e2e:install`: `npx playwright install --with-deps chromium`
- `test:theme-validation`: `npx playwright test e2e/theme-validation.spec.ts --project=chromium-public --project=chromium-authed --project=mobile-chrome && node scripts/generate-theme-report.mjs`
- `test:e2e:tooltips`: `npx playwright test e2e/tooltips-a11y.spec.ts`
- `check:removed-phrases`: `node scripts/check-removed-phrases.mjs`
- `check:no-salvar-alteracoes-draft`: `node scripts/check-no-salvar-alteracoes-draft.mjs`
- `recalibrate:watermark`: `node scripts/recalibrate-watermark-thresholds.mjs`
- `check:seller-scope`: `node scripts/check-seller-scope.mjs`
- `check:route-error-element`: `node scripts/check-route-error-element.mjs`
- `check:aschild-nesting`: `node scripts/check-aschild-nesting.mjs`
- `check:route-ref-usage`: `node scripts/check-route-ref-usage.mjs`
- `test:strict-ref`: `TZ=America/Sao_Paulo STRICT_REF_WARNINGS=1 vitest run && node scripts/consolidate-console-snapshot.mjs`
- `smoke`: `node scripts/smoke-tests.mjs && npm run test:ci-core`
- `test:e2e:smoke`: `node scripts/run-smoke-filtered.mjs`
- `test:e2e:smoke:headed`: `npx playwright test --project=chromium-smoke --workers=1 --headed`
- `test:e2e:smoke:ui`: `npx playwright test --project=chromium-smoke --workers=1 --ui`
- `test:e2e:smoke:debug`: `npx playwright test --project=chromium-smoke --workers=1 --debug`
- `test:e2e:smoke:report`: `npm run test:e2e:smoke; node scripts/e2e-smoke-summary.mjs; node scripts/e2e-feature-summary.mjs`
- `test:e2e:regression`: `npx playwright test --project=chromium-public --project=chromium-authed`
- `test:e2e:regression:headed`: `npx playwright test --project=chromium-public --project=chromium-authed --headed`
- `test:e2e:regression:ui`: `npx playwright test --project=chromium-public --project=chromium-authed --ui`
- `test:e2e:regression:report`: `npm run test:e2e:regression; node scripts/e2e-feature-summary.mjs`
- `test:e2e:mobile`: `npx playwright test --project=mobile-chrome`
- `test:e2e:header-sticky`: `npx playwright test e2e/flows/22-header-sticky.spec.ts --project=chromium-authed --max-failures=1 --reporter=github,list`
- `test:e2e:all`: `npm run test:e2e:smoke && npm run test:e2e:regression`
- `e2e:summary`: `node scripts/e2e-feature-summary.mjs`
- `e2e:smoke-summary`: `node scripts/e2e-smoke-summary.mjs`
- `e2e:smoke-tags-check`: `node scripts/check-smoke-tags.mjs`
- `e2e:smoke-coverage-doc`: `node scripts/e2e-smoke-coverage-doc.mjs`
- `e2e:smoke-coverage-check`: `node scripts/e2e-smoke-coverage-doc.mjs --check`
- `check:security-definer-acl`: `node scripts/check-security-definer-acl.mjs --baseline .security-definer-acl-baseline.json`
- `draft:dry-run`: `node scripts/dry-run-migration-draft.mjs`
- `test:security-definer-acl`: `TZ=America/Sao_Paulo vitest run tests/security/security-definer-acl.test.ts`
- `test:restore-seller-cart-rpc`: `TZ=America/Sao_Paulo vitest run tests/security/restore-seller-cart-rpc.test.ts`
- `check:restore-seller-cart-rpc`: `node scripts/check-restore-seller-cart-rpc.mjs`
- `check:client-structured-logging`: `node scripts/check-client-structured-logging.mjs`
- `check:edge-cors`: `node scripts/check-edge-cors-headers.mjs`
- `check:fab-a11y`: `node scripts/check-fab-accessibility.mjs`
- `check:outline-none`: `node scripts/check-outline-none.mjs`
- `check:outline-none:update-baseline`: `UPDATE_BASELINE=1 node scripts/check-outline-none.mjs`
- `audit:db-frontend`: `node scripts/audit-db-frontend-coverage.mjs`
- `audit:credentials`: `node scripts/audit-credentials.mjs --baseline .audit-credentials-baseline.json`
- `audit:credentials:all`: `node scripts/audit-credentials.mjs`
- `audit:credentials:update-baseline`: `node scripts/audit-credentials.mjs --update-baseline .audit-credentials-baseline.json`
- `check:no-inline-cors`: `node scripts/check-no-inline-cors.mjs`
- `check:ai-key-contract`: `node scripts/simulate-ai-key-scenarios.mjs`
- `check:iframe-sandbox`: `node scripts/check-iframe-sandbox.mjs`
- `check:lint-0029`: `node scripts/check-lint-0029-drift.mjs`
- `check:lint-0011`: `node scripts/check-lint-0011-drift.mjs`
- `check:headers-mirror`: `node scripts/check-headers-mirror.mjs`
- `check:secdef-anon`: `node scripts/check-secdef-anon-drift.mjs`
- `check:secdef-search-path`: `node scripts/check-secdef-search-path-safety.mjs`
- `check:ddl-out-of-band`: `node scripts/check-ddl-out-of-band.mjs`
- `check:ledger-manifest-drift`: `node scripts/check-ledger-manifest-drift.mjs`
- `ledger:verify-statements`: `node scripts/check-ledger-statements-gate.mjs`
- `check:allowlist-memory`: `node scripts/check-allowlist-memory-crosscheck.mjs`
- `check:clickable`: `node scripts/check-clickable-drift.mjs`
- `check:no-followup-frontend`: `node scripts/check-no-followup-frontend.mjs`
- `check:summary-color-tokens`: `node scripts/check-summary-color-tokens.mjs`
- `check:no-template-thumbnail`: `node scripts/check-no-template-thumbnail.mjs`
- `build:cors-snapshot`: `node scripts/build-cors-snapshot.mjs`
- `test:e2e:critical`: `npx playwright test --project=chromium-public e2e/catalog.spec.ts e2e/kit-builder.spec.ts e2e/login.spec.ts e2e/mockup-generate.spec.ts`
- `test:edge:integration`: `npx supabase test db --file supabase/functions/tests/edge_integration.test.ts`
- `test:edge:integration:all`: `TZ=America/Sao_Paulo vitest run tests/edge-functions/integration/ --reporter=verbose`
- `test:edge:live`: `TZ=America/Sao_Paulo vitest run tests/edge-functions/live/ --reporter=verbose`
- `test:edge:live:coverage`: `TZ=America/Sao_Paulo vitest run tests/edge-functions/live/ --reporter=verbose --coverage --coverage.reporter=text --coverage.reporter=json-summary --coverage.thresholds.lines=0 --coverage.thresholds.functions=0 --coverage.thresholds.branches=0 --coverage.thresholds.statements=0`
- `check:edge-live-coverage`: `node scripts/check-edge-live-coverage.mjs`
- `check:log-login-contract`: `node scripts/check-log-login-attempt-contract.mjs`
- `check:secrets-inventory`: `node scripts/check-secrets-inventory.mjs --gate`
- `test:edge:integration:coverage`: `TZ=America/Sao_Paulo vitest run tests/edge-functions/integration/ --reporter=verbose --coverage --coverage.reporter=text --coverage.reporter=json-summary --coverage.thresholds.lines=0 --coverage.thresholds.functions=0 --coverage.thresholds.branches=0 --coverage.thresholds.statements=0`
- `test:fuzz`: `node scripts/fuzz-testing.mjs`
- `test:fuzz:uploads`: `node scripts/fuzz-edge-uploads.mjs`
- `test:fuzz:all`: `node scripts/fuzz-testing.mjs && node scripts/fuzz-edge-uploads.mjs`
- `test:e2e:flows`: `npx playwright test e2e/flows/25-quote-full-flow.spec.ts e2e/flows/26-catalog-to-kit-flow.spec.ts e2e/flows/27-admin-critical-routes.spec.ts e2e/flows/28-error-boundaries.spec.ts e2e/flows/30-quote-wizard-validations.spec.ts`
- `test:e2e:mobile:flows`: `npx playwright test e2e/flows/29-mobile-critical-routes.spec.ts --project=mobile-chrome`
- `test:e2e:error-boundaries`: `npx playwright test e2e/flows/28-error-boundaries.spec.ts`
- `check:critical-coverage`: `node scripts/test-critical-coverage.mjs`
- `check:runtime`: `node scripts/check-runtime-contract.mjs`
- `typecheck:full`: `tsc -p tsconfig.app.json --noEmit`
- `typecheck:tests`: `node scripts/check-tsc-tests-baseline.mjs`
- `typecheck:tests:baseline:update`: `node scripts/check-tsc-tests-baseline.mjs --update`
- `check:product-type-duplicates`: `node scripts/check-product-type-duplicates.mjs`
- `check:product-type-duplicates:update`: `node scripts/check-product-type-duplicates.mjs --update`
- `ci:verify`: `node scripts/verify-build-integrity.mjs`
- `ci:build`: `npm run ci:verify && node scripts/check-build-warnings.mjs`
- `ci:build:warnings`: `node scripts/check-build-log.mjs`
- `typecheck:baseline:update`: `node scripts/tsc-baseline-generate.mjs`
- `check:observability`: `node scripts/observability-check.mjs`
- `check:toast-leaks`: `node scripts/check-toast-leaks.mjs`
- `check:package-duplicate-scripts`: `node scripts/check-package-duplicate-scripts.mjs`
- `test:stress`: `node scripts/massive-load-test.mjs`
- `test:fuzz:full`: `node scripts/fuzz-testing.mjs`
- `test:contract`: `node scripts/contract-testing.mjs`
- `check:proposed-configs`: `node scripts/check-eslint-config-current.mjs --strict`
- `coverage:report`: `node scripts/generate-coverage-report.mjs`
- `coverage:report:check`: `node scripts/generate-coverage-report.mjs --check`
- `test:fuzz:dry`: `node scripts/fuzz-testing.mjs`
- `types:generate:supabase`: `supabase gen types typescript --project-id doufsxqlfjyuvxuezpln --schema public,graphql_public > src/integrations/supabase/types.ts.new && mv src/integrations/supabase/types.ts.new src/integrations/supabase/types.ts`
- `coverage:ci:collect`: `node scripts/collect-coverage-ci.mjs`
- `coverage:ci:report`: `node scripts/collect-coverage-ci.mjs --skip-run`
- `test:supplier-comparison`: `TZ=America/Sao_Paulo vitest run src/hooks/products/useSupplierComparison.ts tests/hooks/useSupplierComparison.property.test.ts tests/hooks/useSupplierComparison.test.ts --coverage --coverage.include=src/hooks/products/useSupplierComparison.ts --coverage.thresholds.lines=90 --coverage.thresholds.functions=90 --coverage.thresholds.branches=85 --coverage.thresholds.statements=90`
- `test:freight`: `TZ=America/Sao_Paulo vitest run tests/unit/freight-quest/ tests/integration/freight-quest/ tests/fuzz/freight-quest-fuzzer.test.ts tests/edge-functions/integration/freight-quest-webhook-simulation.test.ts --reporter=verbose`
- `test:freight:unit`: `TZ=America/Sao_Paulo vitest run tests/unit/freight-quest/ --reporter=verbose`
- `test:freight:integration`: `TZ=America/Sao_Paulo vitest run tests/integration/freight-quest/ tests/edge-functions/integration/freight-quest-webhook-simulation.test.ts --reporter=verbose`
- `test:freight:fuzz`: `TZ=America/Sao_Paulo vitest run tests/fuzz/freight-quest-fuzzer.test.ts --reporter=verbose`
- `test:freight:coverage`: `TZ=America/Sao_Paulo vitest run tests/unit/freight-quest/ tests/integration/freight-quest/ --coverage --coverage.include=src/components/kit-builder/FreightEstimator.tsx --coverage.include=src/components/quotes/ --coverage.reporter=text --coverage.reporter=json-summary`
- `test:freight:load`: `node scripts/freight-quest-load-test.mjs`
- `test:e2e:freight`: `npx playwright test e2e/flows/freight-quest-complete-flow.spec.ts --project=chromium-public`
- `test:replenishment:full`: `npm run test:replenishment:unit && npm run test:replenishment:e2e && npm run test:replenishment:dashboard`
- `test:replenishment:unit`: `TZ=America/Sao_Paulo vitest run tests/replenishment/`
- `test:replenishment:e2e`: `npx playwright test e2e/replenishment/`
- `test:replenishment:dashboard`: `node scripts/replenishment-ci/metrics-dashboard.mjs`
- `test:auth:stability`: `npx playwright test e2e/auth-stability.spec.ts`
- `build:verify`: `npm run typecheck && npm run lint:baseline && npm run build`
- `test:e2e:novelties:snapshots`: `playwright test e2e/catalog/novelties-visual-snapshot.spec.ts --project=chromium --update-snapshots`
- `test:e2e:card-parity`: `npx playwright test e2e/catalog/novidades-reposicao-card-parity.spec.ts --project=chromium-authed`
- `test:e2e:carrinhos`: `npx playwright test e2e/carrinhos --project=chromium-authed`
- `test:e2e:carrinhos:update`: `npx playwright test e2e/carrinhos --project=chromium-authed --update-snapshots`
- `test:e2e:quotes-undo`: `node scripts/run-e2e-quotes-undo.mjs`
- `test:e2e:quotes-undo:mock`: `node scripts/run-e2e-quotes-undo.mjs --mock`
- `test:e2e:quotes-undo:headed`: `node scripts/run-e2e-quotes-undo.mjs --headed`
- `test:e2e:quotes-undo:ui`: `node scripts/run-e2e-quotes-undo.mjs --ui`
- `e2e:mock-auth-setup`: `node scripts/e2e-mock-auth-setup.mjs`
- `schema:snapshot`: `node scripts/export-schema-snapshot.mjs`
- `drafts:list`: `node scripts/list-migration-drafts.mjs`
- `drafts:check`: `node scripts/list-migration-drafts.mjs --check`
- `check:migration-refs`: `node scripts/check-migration-path-references.mjs`
- `check:migration-filename-contract`: `node scripts/check-migration-filename-contract.mjs`
- `check:supabase-reference-catalog`: `node scripts/check-supabase-reference-catalog.mjs`
- `drafts:status`: `node scripts/map-drafts-to-migrations.mjs`
- `drafts:status:check`: `node scripts/map-drafts-to-migrations.mjs --check`
- `draft:promote`: `node scripts/promote-draft-migration.mjs`
- `drafts:target:check`: `node scripts/check-draft-canonical-target.mjs`
- `drafts:pr-comment`: `node scripts/build-drafts-pr-comment.mjs`
- `check:cnpj-render`: `node scripts/check-cnpj-render.mjs`
- `test:cnpj`: `TZ=America/Sao_Paulo vitest run src/utils/masks.test.ts src/utils/cnpj-schema.test.ts "src/utils/__tests__/cnpj-" src/components/__tests__/cnpj-render.test.tsx`
- `test:cart-header`: `TZ=America/Sao_Paulo vitest run src/pages/products/__tests__/CartShippingDeadlineLayout.test.ts src/pages/products/__tests__/CartHeaderExhaustiveFuzz.test.ts src/pages/products/__tests__/CartHeaderEdgeCases.test.ts`
- `test:cart-header:report`: `node scripts/qa/cart-header-fuzz-report.mjs`
- `e2e:cart-header`: `playwright test e2e/visual/cart-header-actions.spec.ts --project=chromium-authed`
- `e2e:cart-header:update`: `playwright test e2e/visual/cart-header-actions.spec.ts --project=chromium-authed --update-snapshots`
- `lint:config`: `node scripts/check-eslint-config-parses.mjs`
- `lint:lockfile`: `node scripts/check-lockfile-sync.mjs`
- `simulate:bi-degradation`: `node scripts/simulate-bi-partial-degradation.mjs`
- `check:public-views-drift`: `node scripts/check-public-views-drift.mjs`
- `check:migrations-sync-log-gate`: `node scripts/check-migrations-sync-log-gate.mjs`
- `plan:status`: `node scripts/plan-status.mjs`
- `e2e:install:all-browsers`: `playwright install --with-deps chromium firefox webkit`
- `e2e:editor-sheet`: `playwright test e2e/quotes/quote-item-editor-sheet-header.spec.ts --project=chromium-public --project=firefox-public --project=webkit-public`
- `e2e:editor-sheet:update`: `playwright test e2e/quotes/quote-item-editor-sheet-header.spec.ts --project=chromium-public --project=firefox-public --project=webkit-public --update-snapshots`
- `automation:doctor`: `node scripts/automation.mjs doctor`
- `automation:test`: `node scripts/automation.mjs test`
- `automation:check`: `node scripts/automation.mjs check --ref HEAD`
- `automation:heal`: `node scripts/automation.mjs heal --ref origin/main`
- `automation:nightly`: `node scripts/automation.mjs nightly --ref origin/main`
- `automation:graph`: `node scripts/automation.mjs graph`
- `automation:status`: `node scripts/automation.mjs graph status`
- `automation:install-hooks`: `node scripts/automation.mjs install-hooks`
- `automation:uninstall-hooks`: `node scripts/automation.mjs uninstall-hooks`
- `docs:counts`: `node scripts/generate-doc-counts.mjs --write`
- `docs:counts:check`: `node scripts/generate-doc-counts.mjs --check`
- `check:sensitive-rls`: `node scripts/check-sensitive-tables-rls.mjs`
- `test:webhook-outbox:postgres`: `bash tests/sql/webhook-outbox/run-tests.sh`

## Documentos (raiz e docs/)
- `.github/BRANCH_PROTECTION_QUOTE_SUMMARY.md` — Branch Protection — Quote Summary (sticky header + action buttons) (49 linhas)
- `.github/BRANCH_PROTECTION_SETUP.md` — Como ligar Branch Protection em `main` (5 minutos) (138 linhas)
- `.github/PULL_REQUEST_TEMPLATE.md` (112 linhas)
- `.github/SENTINEL_CHANGELOG.md` — Sentinel Changelog (188 linhas)
- `AGENTS.md` — AGENTS.md — Promo Gifts V4 (129 linhas)
- `CHANGELOG.md` — Changelog (3434 linhas)
- `CI_PROVA_P33.md` — CI_PROVA_P33.md — Prova Final de Conclusão CI (Sessão P33, 2026-10-30) (97 linhas)
- `CLAUDE.md` (2 linhas)
- `CONTRIBUTING.md` — Guia de Contribuição (299 linhas)
- `PENDENCIAS.md` — PENDENCIAS.md — Workflows com falha não corrigível nesta sessão (1091 linhas)
- `PERFORMANCE-ANALYSIS.md` — 🔍 Relatório de Análise de Performance - MainLayout (195 linhas)
- `README.md` — 🎁 Promo Brindes — Plataforma de Vendas de Brindes Promocionais (841 linhas)
- `RECOVERY_PLAN.md` — 🛠️ RECOVERY PLAN — Restauração de 65 tabelas faltantes (235 linhas)
- `RELATORIO_CI.md` — RELATORIO_CI.md — Baseline × Final CI (1194 linhas)
- `RELATORIO_CI_P34.md` — RELATORIO_CI_P34.md — Prova Final Sessão P34 (2026-10-30) (64 linhas)
- `SECURITY.md` — Política de Segurança — Promo Gifts (89 linhas)
- `STATUS.md` — 📡 Status do Projeto (34 linhas)
- `SUPABASE_CONNECTION.md` — Conexão Supabase — SSOT (Single Source of Truth) (64 linhas)
- `docs/01_CRIAR_PRIMEIRA_ORGANIZATION.md` — 🏢 Como Criar sua Primeira Organization (440 linhas)
- `docs/02_INTEGRACAO_FRONTEND_REACT.md` — 💻 Integração Frontend (React) (845 linhas)
- `docs/03_ARQUITETURA_DO_SISTEMA.md` — 🏗️ Arquitetura do Sistema (587 linhas)
- `docs/04_EXPLICACAO_DAS_POLICIES.md` — 🔐 Explicação das Policies (RLS) (947 linhas)
- `docs/05_ROADMAP_PROXIMOS_PASSOS.md` — 🚀 Roadmap - Próximos Passos (731 linhas)
- `docs/ACCESSIBILITY.md` — ♿ Guia de Acessibilidade (a11y) (145 linhas)
- `docs/ADR_FRONTEIRA_MOCKUP_MAGICUP.md` — ADR — fronteira entre os módulos Mockup e Magic Up (157 linhas)
- `docs/ANALISE_109_TABELAS_BANCO_EXTERNO.md` — 📊 Análise Exaustiva das 109 Tabelas do Banco de Dados Externo (432 linhas)
- `docs/API.md` — 📡 Documentação de APIs - Gifts Store (260 linhas)
- `docs/ARQUITETURA_BRIDGE_REST_NATIVE.md` — 🌉➡️🗄️ A Mudança da "Bridge": de Edge Function para PostgREST Nativo (265 linhas)
- `docs/ARQUITETURA_ECOSSISTEMA_PROMO.md` — Arquitetura do ecossistema Promo Brindes (96 linhas)
- `docs/AUDITORIA-BACKEND-2026-05-25.md` — Auditoria de Arquitetura Back-End — promo-gifts-v4 (381 linhas)
- `docs/AUDITORIA-EXAUSTIVA-2026-05-23.md` — Auditoria exaustiva de bugs e falhas — `promo-gifts-v4` (355 linhas)
- `docs/AUDITORIA-EXAUSTIVA-2026-11-14.md` — Auditoria exaustiva — 2026-11-14 (81 linhas)
- `docs/AUDITORIA-TECNICA-2026-11-28.md` — Promo Gifts V4 (732 linhas)
- `docs/AUDITORIA_2026-05-07.md` — 📋 Auditoria PromoGifts — Plano de Faxina e Migração (962 linhas)
- `docs/AUDITORIA_BUGS_2026-05-23.md` — Auditoria de Bugs e Falhas — 2026-05-23 (490 linhas)
- `docs/AUDITORIA_DB_FRONTEND_2026-05-31.md` — Auditoria Exaustiva: Banco de Dados ↔ Front-end — Promo Gifts v4 (223 linhas)
- `docs/AUDITORIA_E2E_2026-05-22.md` — AUDITORIA E2E — Bateria de Testes (PROMPT-3) (352 linhas)
- `docs/AUDITORIA_INDEPENDENTE_PRE_PRODUCAO_2026-05-13.md` — Auditoria Independente Pré-Produção — Promo_Gifts (213 linhas)
- `docs/AUDITORIA_PLANEJADO_NAO_EXECUTADO_2026-10-11.md` — Auditoria exaustiva — Funcionalidades planejadas e não executadas (342 linhas)
- `docs/AUDITORIA_SISTEMA.md` — AUDITORIA COMPLETA DO SISTEMA — PromoGifts (ADM01) (830 linhas)
- `docs/AUDITORIA_SUPER_FILTRO_2026-05-26.md` — Auditoria Exaustiva — Super Filtro (282 linhas)
- `docs/AUDITORIA_fn_process_raw_v2_vs_process_spot_products.md` — Auditoria de Migração: `process_spot_products` → `fn_process_raw_v2` (250 linhas)
- `docs/AUDIT_FRONTEND_DATABASE.md` — Auditoria Técnica: Front-end ↔ Banco de Dados (526 linhas)
- `docs/AUDIT_FRONTEND_DATABASE_summary.md` — Sumário Executivo — Auditoria Front-end ↔ DB (Promo_Gifts) (30 linhas)
- `docs/AUDIT_INDEPENDENTE.md` — AUDITORIA INDEPENDENTE — PROMO_GIFTS (1186 linhas)
- `docs/AUDIT_REPORT.md` — Auditoria Técnica — Relatório de Triagem (210 linhas)
- `docs/AUDIT_REPORT_20260602.md` — Auditoria Exaustiva Supabase — 20 Etapas (91 linhas)
- `docs/AUDIT_REPORT_20260604_FULL.md` — Relatório de Auditoria Exaustiva — Promo Gifts v4 (448 linhas)
- `docs/AUTH-GOOGLE-PROD-CHECKLIST.md` — Checklist — Validação do Login com Google em Produção (161 linhas)
- `docs/AUTH-GOOGLE-SETUP.md` — Login com Google — Ativação (52 linhas)
- `docs/AUTH-SSO-ACTIVATION.md` — 🔐 Ativação SSO em Produção — Guia Pré-Deploy (237 linhas)
- `docs/AUTOMACAO_LOCAL.md` — Automação local — Promo_Gifts_V4 (443 linhas)
- `docs/BRANCH_PROTECTION.md` — 🔒 Branch Protection — `main` (94 linhas)
- `docs/BUG_REPORT_20260526.md` — 🔍 Relatório de Auditoria Exaustiva de Integrações (177 linhas)
- `docs/CATEGORY_ICONS_GUIDE.md` — Sistema de Ícones de Categorias (302 linhas)
- `docs/COMPANY_LIST_AVATAR.md` — CompanyListAvatar — SSOT do avatar de empresa em listas (89 linhas)
- `docs/CONFIGURACAO_LOCALE_PT_BR.md` — 🇧🇷 REMOÇÃO DE i18n E CONFIGURAÇÃO PT-BR - GIFTS-STORE (514 linhas)
- `docs/CONTRADIÇÕES_DOCUMENTADAS.md` — Contradições documentadas — promo-gifts-v4 (15 linhas)
- `docs/DARK_MODE.md` — 🌙 Guia de Dark Mode - Gifts Store (80 linhas)
- `docs/DATA_DICTIONARY.md` — Data Dictionary — Promo Gifts (Local Supabase) (101 linhas)
- `docs/DB_CONNECTION_POOL.md` — DB Connection Pool — Promo Gifts (136 linhas)
- `docs/DB_FRONTEND_COVERAGE.md` — DB ↔ Frontend Coverage Report (363 linhas)
- `docs/DECISION-LOG-2026-05-21-v2.md` — DECISION-LOG v2 — Onda "CI Green" (we-dream-big / PromoGifts) (109 linhas)
- `docs/DEPLOYMENT.md` — Deployment Guide — Promo_Gifts (149 linhas)
- `docs/DESIGN_TOKENS.md` — Design Tokens — Orange Premium SSOT (271 linhas)
- `docs/DIAGNOSTICO_BANCO.md` — 🔍 Diagnóstico de Comunicação com Banco de Dados (106 linhas)
- `docs/DISASTER_RECOVERY.md` — Plano de Recuperação de Desastre (DR) — Promo Gifts V4 (80 linhas)
- `docs/DIVIDA_CRONICA.md` — Dívida Crônica — Promo Gifts V4 (80 linhas)
- `docs/E12_DETECTOR_DDL_OUT_OF_BAND_2026-09-16.md` — E12 — Detector de DDL fora do fluxo (out-of-band) (2026-09-16) (185 linhas)
- `docs/E2E_SMOKE_COVERAGE.md` — Auditoria de cobertura — Smoke E2E (69 linhas)
- `docs/E41_DIFF_ESTRUTURAL_TYPES_2026-09-16.md` — E41 — Diff estrutural de `types.ts` (substitui o proxy `grep -c "export type"`) (216 linhas)
- `docs/EDGE_FUNCTIONS.md` — Edge Functions — Catálogo Completo (112 linhas)
- `docs/ENVIRONMENTS_PARITY.md` — Ambientes e Paridade Mínima (local / CI / staging) (136 linhas)
- `docs/EXCEL_INTEGRATION_GUIDE.md` — 📊 Guia de Integração - Botão Export Excel (140 linhas)
- `docs/FABRICA_VPS.md` — 🏭 Fábrica de Correções (VPS Hostinger) (61 linhas)
- `docs/FABRICA_VPS_FAQ.md` — ❓ FAQ da Fábrica de Correções (VPS Hostinger) (49 linhas)
- `docs/FLAG_faxina_archive_false_positives_20260621.md` — 🚩 FLAG — Faxina arquivando tabelas com `.from()` vivo (falsos-positivos) + código morto a limpar (49 linhas)
- `docs/FORM_VALIDATION.md` (5 linhas)
- `docs/FOTOGRAFIA_PG_CATALOG_2026-08-26.md` — Fotografia pg_catalog — 2026-08-26 (25 linhas)
- `docs/FUNCIONALIDADES_E_FERRAMENTAS.md` — 📋 Inventário Completo de Funcionalidades e Ferramentas (1274 linhas)
- `docs/HANDOFF-2026-05-07-SESSAO-NOITE.md` — 🤝 HANDOFF SUPLEMENTAR — Sessão de noite 07/05/2026 (192 linhas)
- `docs/HANDOFF-2026-05-07.md` — 🤝 HANDOFF — Continuidade do projeto PromoGifts (587 linhas)
- `docs/HOOKS_AUDIT.md` — Auditoria Exaustiva de Hooks — promo-gifts-v4 (216 linhas)
- `docs/HOOKS_USAGE_GUIDE.md` — 📚 Guia de Uso dos Hooks (253 linhas)
- `docs/IDEMPOTENCY_MANIFESTO.md` — Manifesto de Idempotência — Edges de Escrita (31 linhas)
- `docs/INCIDENTE-2026-12-18-MAIN-SOBRESCRITA.md` — Incidente 18/12/2026 — a `main` apontou por ~4 minutos para um commit de 29/out (73 linhas)
- `docs/INCIDENTE_2026-10-13_BASELINE.md` — Incidente 2026-10-13 — Baseline para comparação em 30 dias (109 linhas)
- `docs/INDEX.md` — Índice de Documentação — Promo Gifts V4 (77 linhas)
- `docs/INTEGRACAO_FRONTEND_MEDALLION.md` — Integração Frontend ↔ Arquitetura Medallion (Bronze → Prata → Ouro) (170 linhas)
- `docs/INTEGRACAO_MEDALLION_FRONT.md` — Integração Front-end ↔ Arquitetura Medallion (Bronze / Prata / Ouro) (312 linhas)
- `docs/JORNADAS_PERSONAS_ROTAS_CRITICAS.md` — Jornadas fim-a-fim por persona (com rastreabilidade de rotas críticas) (221 linhas)
- `docs/LGPD.md` — LGPD — Política de Dados Pessoais (Promo_Gifts_V4) (29 linhas)
- `docs/MAGAZINE_MODULE.md` — Magazine Module — Architecture & Engineering Reference (201 linhas)
- `docs/MAGIC_UP_AUDITORIA_2026-10-08.md` — Auditoria do módulo Magic Up — resumo para a entrevista (08/10/2026) (166 linhas)
- `docs/MAGIC_UP_ONDA5_A11Y.md` — ♿ Magic Up — Onda 5 a11y guideline (81 linhas)
- `docs/MOBILE.md` — 📱 Guia de Responsividade Mobile (100 linhas)
- `docs/MOCKUP_DECISOES_2026-10-08.md` — Decisões do dono sobre o módulo Mockup — 08/10/2026 (111 linhas)
- `docs/MOCKUP_ESTADOS.md` — Estados do Mockup — glossário (204 linhas)
- `docs/MOCKUP_OPERACAO.md` — Operação do módulo Mockup (fluxo, estados, falhas, permissões e retenção) (207 linhas)
- `docs/MOCKUP_RETENCAO.md` — Mockup — Retenção e Lixeira (roteiro) (219 linhas)
- `docs/NOTIFICATION_SYSTEM.md` — 🔔 SISTEMA UNIFICADO DE NOTIFICAÇÕES (309 linhas)
- `docs/OBSERVABILITY.md` — Observabilidade — Promo Gifts (189 linhas)
- `docs/OBSERVABILITY_SLOS.md` — SLOs e Burn-Rate — Observabilidade (31 linhas)
- `docs/ONBOARDING.md` — Onboarding — Promo Gifts (Setup < 4h) (94 linhas)
- `docs/ONCALL.md` — Guia de Oncall — Promo Gifts V4 (195 linhas)
- `docs/PAGE_STRUCTURE_STANDARD.md` — Padrão de Estrutura de Páginas (89 linhas)
- `docs/PATCH_external_db_bridge_kill_switch.md` — Patch manual: `external-db-bridge/index.ts` — kill-switch integration (139 linhas)
- `docs/PERFORMANCE.md` — Performance Optimization (69 linhas)
- `docs/PERFORMANCE_AUDIT.md` — Performance Audit — N+1 & Hot Queries (65 linhas)
- `docs/PERF_OPTIMIZATIONS.md` — Otimizações de Performance — Guia Técnico (652 linhas)
- `docs/PLANO-20-ETAPAS-2026-05-23.md` — Plano de correção exaustiva — 20 etapas (57 linhas)
- `docs/PLANO_AB_DESLIGAMENTO_SWITCH.md` — Plano A/B — Desligamento do `external-db-bridge` (150 linhas)
- `docs/PLANO_MELHORIAS_200_ETAPAS.md` — PLANO DE MELHORIAS E CORREÇÕES — 200 ETAPAS (904 linhas)
- `docs/PLANO_MELHORIAS_200_ETAPAS_261104.md` — PLANO DE MELHORIAS E CORREÇÕES — Promo Gifts V4 (858 linhas)
- `docs/PLANO_MOCKUP_50_ETAPAS_2026-10-08.md` — Plano Mockup — 50 etapas (correções e melhorias) (81 linhas)
- `docs/PLANO_MOCKUP_50_ETAPAS_ADENDO_CODEX.md` — Adendo ao Plano Mockup — análise do documento do Codex (etapas 51–68) (126 linhas)
- `docs/POLITICA_IDIOMA_PT_BR.md` — 🚫 POLÍTICA DE IDIOMA - GIFTS-STORE (232 linhas)
- `docs/POSTMORTEM_2026-08-31_MERGE_CROSS_AGENTE.md` — Postmortem — Merge cross-agente sem PR (2026-08-31) (51 linhas)
- `docs/POSTMORTEM_2026-10-13_DDL_MCP_SEM_MIGRATION.md` — Postmortem — DDL via MCP sem migration (2026-10-13) (52 linhas)
- `docs/POSTMORTEM_TEMPLATE.md` — Post-Mortem — [Título do Incidente] (47 linhas)
- `docs/QA_ADMIN_LAYOUT.md` — Checklist de QA Visual - Módulo Admin (32 linhas)
- `docs/QA_REPORT_2026-05-22.md` — Relatório QA — 2026-05-22 (140 linhas)
- `docs/QUOTES_STATUS_TOOLTIPS.md` — Tooltips de status de orçamentos — SSOT (116 linhas)
- `docs/QUOTE_NUMBERING.md` — Numeração de Orçamentos (`quote_number`) — Arquitetura (90 linhas)
- `docs/RBAC_HELPERS.md` — Helpers semânticos de RBAC (RLS) (46 linhas)
- `docs/RBAC_MATRIX.md` — Matriz RBAC — Edge Functions (152 linhas)
- `docs/README.md` — 📚 Documentação do Gifts Store (143 linhas)
- `docs/RELATORIO_COLAPSO_2026-05-24.md` — 📋 Relatório Forense — Colapso Promo Gifts v4 (238 linhas)
- `docs/RELATORIO_COLAPSO_FASE2_2026-05-24.md` — Relatório Pós-Fase 2 — Colapso 2026-05-24 (98 linhas)
- `docs/RELATORIO_COLAPSO_FASE3_FINAL_2026-05-24.md` — Relatório Final Consolidado — Colapso 2026-05-24 | FASES 1+2+3 (211 linhas)
- `docs/RELATORIO_INTEGRACAO_BACK_FRONT_FINAL.md` — Missão Zero Bug 10/10 — Integração Back-End ↔ Front-End (234 linhas)
- `docs/RELEASE.md` — Checklist de Release — Promo Gifts V4 (139 linhas)
- `docs/REST_NATIVE_MIGRATION.md` — REST Native Migration (123 linhas)
- `docs/RLS_REWRITE_PLAN.md` — RLS Rewrite Plan — `user_roles` / `order_items` / `admin_audit_log` (93 linhas)
- `docs/ROBOFLOW_SETUP.md` — Roboflow Integration Setup Guide (185 linhas)
- `docs/RUNBOOK.md` — 📘 Runbook Operacional — Promo Brindes (243 linhas)
- `docs/RUNBOOK_COLAPSO_2026-05-24.md` — 🚨 Runbook — Colapso Promo Gifts v4 (2026-05-24) (154 linhas)
- `docs/RUNBOOK_CONNECTIONS.md` — 🔌 Runbook — Módulo `/admin/conexoes` (260 linhas)
- `docs/RUNBOOK_QUOTE_NUMBER_HARDENING.md` — Runbook — Hardening do `generate_quote_number` (143 linhas)
- `docs/SCHEMA_REFERENCE.md` — SCHEMA_REFERENCE.md — Banco Canônico PromoGifts (Gold/Medallion) (532 linhas)
- `docs/SECURITY-DEFINER-PATTERN.md` — Padrão SECURITY DEFINER + RLS no PromoGifts (164 linhas)
- `docs/SECURITY.md` — Security Best Practices (23 linhas)
- `docs/SECURITY_ALERTS.md` — 🛡️ Security Alerts — Configuração Completa (95 linhas)
- `docs/SECURITY_HEADERS.md` — Security Headers — Promo Gifts (104 linhas)
- `docs/SECURITY_RUNBOOK.md` — Security Runbook — Promo Gifts (66 linhas)
- `docs/SPOT_API_MCP_ANALISE_EXAUSTIVA.md` — Análise Exaustiva — API/MCP Spot (Stricker) (1205 linhas)
- `docs/STAGING_GATES_DESTRUTIVOS.md` — Staging para gates destrutivos (78 linhas)
- `docs/STATUS_POS_COLAPSO_2026-05-25.md` — 📊 Status Pós-Colapso — Follow-up de 25/05/2026 (486 linhas)
- `docs/STOCK_FILTER_COVERAGE_REPORT.md` — Stock Filter — Relatório de Cobertura & Fuzz (10/10) (74 linhas)
- `docs/SUPABASE_AUDIT_REPORT_20260602.md` — 🔬 RELATÓRIO DE AUDITORIA SUPABASE — `doufsxqlfjyuvxuezpln` (286 linhas)
- `docs/SUPABASE_PANEL_CONFIG.md` — Configuração de painel do Supabase canônico (IaC-lite) (85 linhas)
- `docs/SUPER_FILTRO_BUG_AUDIT_2026-05-26.md` — Auditoria Exaustiva — Super Filtro (217 linhas)
- `docs/TESTING.md` — Testing Guide (32 linhas)
- `docs/TEST_STABILITY_POLICY.md` — Política de estabilidade de testes (Smoke, Regressão e Integração) (72 linhas)
- `docs/UNUSED_INDEXES_AUDIT_2026-05-24.md` — Auditoria de índices não utilizados — Maio/2026 (103 linhas)
- `docs/_encoding_probe.md` (3 linhas)
- `docs/api-audit-2026-05-26.md` — Auditoria de APIs Externas — Promo Gifts v4 (225 linhas)
- `docs/auditoria-branches-261231.md` — Auditoria de branches — 31/12/2026 (446 linhas)
- `docs/auditoria-migrations-sem-recibo-2026-12-12.md` — Auditoria: migrations da `main` sem recibo no log e fora do ledger — 2026-12-12 (112 linhas)
- `docs/bronze-table-analysis.md` — 📊 Análise Exaustiva — Tabela Bronze (131 linhas)
- `docs/bugs-super-filtro-audit-2026-05.md` — Auditoria Super Filtro — 26/05/2026 (247 linhas)
- `docs/deploy-flow.md` — Fluxo de Deploy — Promo Brindes (92 linhas)
- `docs/design-system-audit-2026-05-25.md` — 🔍 Design System Audit — Promo Gifts v4 (150 linhas)
- `docs/hooks-audit-2026-05.md` — Hooks Audit -- promo-gifts-v4 (2026-05) (141 linhas)
- `docs/hooks-audit-round3-2026-05.md` — Auditoria de Hooks — Round 3 — Maio 2026 (201 linhas)
- `docs/hooks-audit-round4-2026-05.md` — Auditoria de Hooks — Round 4 — Maio 2026 (102 linhas)
- `docs/hooks-audit-round5-2026-05.md` — Hooks Audit — Round 5 (2026-05-27) (381 linhas)
- `docs/incident-response.md` — Resposta a incidentes — Promo Gifts V4 (59 linhas)
- `docs/issues-pendentes-2026-05-22.md` — Issues a abrir manualmente — Pós-incidente 2026-05-22 (170 linhas)
- `docs/magazine-ring-testing-audit.md` — Auditoria dos testes de ring do Magazine PreviewSidebar (225 linhas)
- `docs/motor-v2-test-report.md` — 🧪 Relatório Exaustivo de Testes — Motor V2 (Bronze Layer) (401 linhas)
- `docs/notifications-module-audit.md` — Auditoria — Módulo "Notificações de Estoque" (sino do header) (110 linhas)
- `docs/prod-readiness.md` — Prontidão para produção — inventário e prova (1148 linhas)
- subpastas de docs/: docs/arquivo (92), docs/auditoria-planejado-nao-implementado-2026-11-28 (64), docs/agentes (35), docs/estado (27), docs/redeploy (27), docs/plans (25), docs/db (17), docs/qa (15), docs/audits (13), docs/ci (12), docs/adr (11), docs/auditoria-planejado-nao-executado-2026-10-11 (11), docs/hardening (11), docs/validation (11), docs/runbooks (10), docs/architecture (9), docs/pendencias (9), docs/plano-execucao-2026-12-25 (8), docs/auditoria (6), docs/bugs (6), docs/security (6), docs/operations (5), docs/sessoes (5), docs/suppliers (5), docs/arquitetura (4), docs/audit (4), docs/reports (4), docs/testing (4), docs/RUNBOOKS (3), docs/contexto (3), docs/coordenacao (3), docs/design (3), docs/fabrica-vps (3), docs/faxina-261114 (3), docs/observability (3), docs/postmortems (3), docs/INCIDENTS (2), docs/auditoria-design (2), docs/contracts (2), docs/edge-functions (2), docs/frete (2), docs/historico (2), docs/incidente-2026-10-13 (2), docs/prompts (2), docs/quotes (2), docs/e2e (1), docs/garimpo (1), docs/graphify (1), docs/incidents (1), docs/integracoes (1), docs/migrations (1), docs/orfaos-banco (1), docs/pipelines (1), docs/promo-champions (1), docs/resgate-bd-docker (1), docs/storage (1), docs/ux (1), docs/workflows (1)
- CHANGELOG topo: [1.31.0](https://github.com/adm01-debug/Promo_Gifts_V4/compare/gifts-store-v1.30.2...gifts-store-v1.31.0) (2026-12-31)

## Últimos commits
- 2027-01-02 `3ba557b6` fix(telas): preço ausente, dado simulado e botões sem efeito (E422) (#6266)
- 2027-01-02 `9737d17a` fix(estoque): mostra sob consulta, próxima chegada e hora do estoque (E571) (#6256)
- 2027-01-02 `5116c39a` feat(quotes): validade da proposta editável em tela, inclusive pelo coordenador (E267) (#6252)
- 2027-01-02 `bccd7d63` fix(singu): ponte do cadastro passa a ser somente leitura (E696) (#6257)
- 2027-01-02 `b1163ef5` fix(kit): nome do cliente volta ao PDF do kit (E747) (#6255)
- 2027-01-02 `44795815` test(orcamento): prova o faturamento mínimo da gravação no banco, nos totais e no PDF (E223) (#6254)
- 2027-01-02 `42ae41b5` docs(db): concilia registro x arquivos x banco no corte de 02/01 (E194) (#6253)
- 2027-01-02 `bc49466d` fix(orcamento): formato da migration do desconto do item (E102) (#6250)
- 2027-01-02 `adcd76cd` fix(orcamento): desconto do item igual na tela e no servidor (E102) (#6240)
- 2027-01-01 `560eaaf6` fix(orcamento): destrava o Gate 1.3 no pacote de migrations do orçamento (substitui a #6236) (#6239)
- 2027-01-01 `d524a72d` fix(observabilidade): ponto único de erro das funções de servidor ao Sentry com máscara (E159) (#6230)
- 2027-01-01 `61c01ae4` test(e2e): sessao mock funcional no laboratorio e guarda anti-producao (E193) (#6229)
- 2027-01-01 `29e4ced0` chore(db): total do orcamento linha a linha (E102, transporte da #6172 na main de hoje) (#6225)
- 2026-12-31 `cda4773d` chore(drift): tira da allowlist as 4 linhas temporarias da prata (pos 20270104152000) (#6222)
- 2026-12-31 `0acd2875` fix(db): devolve leitura da prata para supervisor+ (pad_authenticated_read e pad_var_authenticated_read) (#6220)

## Arquivos deste diretório
- `docs/contexto/codigo/rotas.json`
- `docs/contexto/codigo/modulos.json`
- `docs/contexto/codigo/componentes.json`
- `docs/contexto/codigo/hooks.json`
- `docs/contexto/codigo/edge-functions.json`
- `docs/contexto/codigo/banco.json`
- `docs/contexto/codigo/ferramentas.json`
- `docs/contexto/codigo/scripts.json`
- `docs/contexto/codigo/testes.json`
- `docs/contexto/codigo/logica.json`
- `docs/contexto/codigo/grafo.json`
- `docs/contexto/codigo/grafo-arestas.json`
- `docs/contexto/codigo/convencoes.json`
- `docs/contexto/codigo/grafo-graphify.json`
- `docs/contexto/codigo/baseline.json`
- `docs/contexto/codigo/manifest.json` (commit, data, hashes, erros — único arquivo com data/hora)
