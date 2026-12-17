# Varredura de órfãos em `src/` — 2026-12-17

Varredura do padrão `cadastros-nav-items` (#5166): módulo criado ou extraído que nada consome. Base: `main` em `1adb04d8d`.

## Método

- Entrada: `index.html` → `src/main.tsx`. Grafo de imports por AST TypeScript (`ts.createSourceFile`), resolvendo alias `@/`, `import()`/lazy, `import.meta.glob`, `new URL(…, import.meta.url)` e `import('x').T`.
- Barrel não conta como uso: um re-export só é seguido se algum consumidor pede aquele nome.
- Órfão = arquivo de código em `src/`, fora de teste, inalcançável a partir da entrada. Inclui ilhas (só órfão importa) e "só teste".
- Confirmação: grep do caminho e de cada export em todo `src/` não-teste e não-órfão. Os 118 hits eram comentário, string ou nome homônimo; nenhum era import.
- Rotas: `path="…"` de `src/routes/*.tsx` × literais `'/rota'` em `src/` (fora de roteador, matriz RBAC, prefetch e lista de rotas restritas).
- Classificação: A = feature perdida; B = duplicata/substituído (versão viva citada); C = morto; D = intencional.

## Números

| métrica | valor |
|---|---|
| arquivos em `src/` | 3893 |
| código (.ts/.tsx) | 3863 |
| testes | 1216 |
| código não-teste | 2647 |
| alcançáveis | 2467 |
| órfãos | 180 |
| A / B / C / D / em PR aberta | 0 / 125 / 47 / 7 / 1 |

Nenhum arquivo órfão é feature perdida: todos têm versão viva (B), não têm propósito (C) ou são intencionais (D). As features perdidas estavam em **rotas sem link** (seção abaixo).

Por pasta: `src/components/products` 14 · `src/components/ui` 9 · `src/components/admin` 8 · `src/lib/personalization` 8 · `src/hooks/simulation` 7 · `src/components/common` 6 · `src/components/search` 6 · `src/hooks/common` 6 · `src/hooks/products` 6 · `src/components/layout` 5 · `src/components/pricing` 5 · `src/components/dev` 4 · `src/components/kit-builder` 4 · `src/components/personalization` 4 · `src/components/quotes` 4 · `src/components/simulator` 4 · `src/pages/quotes` 4 · `src/components/categories` 3 · `src/components/effects` 3 · `src/components/filters` 3 · `src/hooks/gravacao` 3 · `src/lib/rbac` 3 · `src/components/dashboard` 2 · `src/components/inventory` 2 · `src/components/loading` 2 · `src/components/onboarding` 2 · `src/hooks/dev` 2 · `src/hooks/favorites` 2 · `src/lib/validations` 2 · `src/pages/magazine` 2 · `src/pages/products` 2 · `src/components/BridgeStatusBanner.tsx` 1 · `src/components/audit` 1 · `src/components/expert` 1 · `src/components/freight-plan` 1 · `src/components/mobile` 1 · `src/components/mockup` 1 · `src/components/navigation` 1 · `src/components/novelties` 1 · `src/components/ramo-atividade` 1 · `src/components/security` 1 · `src/data/mockData.ts` 1 · `src/deploy-version.ts` 1 · `src/hooks/bi` 1 · `src/hooks/comparison` 1 · `src/hooks/crm` 1 · `src/hooks/mockup` 1 · `src/hooks/quotes` 1 · `src/hooks/simulator` 1 · `src/hooks/ui` 1 · `src/hooks/useBridgeStatusBanner.ts` 1 · `src/hooks/useDevGate.ts` 1 · `src/hooks/useReplenishments.ts` 1 · `src/hooks/voice` 1 · `src/integrations/lovable` 1 · `src/integrations/supabase` 1 · `src/lib/auth` 1 · `src/lib/design-policy.ts` 1 · `src/lib/external-db` 1 · `src/lib/kit-library` 1 · `src/lib/navigation` 1 · `src/lib/payments` 1 · `src/lib/print-area-grouping.ts` 1 · `src/lib/supabase` 1 · `src/lib/system` 1 · `src/lib/theme-presets-css-vars-patch.ts` 1 · `src/pages/kit-builder` 1 · `src/pages/system` 1 · `src/services/quoteItemsReorder.ts` 1 · `src/types/gravacao-database.ts` 1 · `src/types/index.ts` 1 · `src/types/mockup.ts` 1 · `src/types/product.ts` 1 · `src/utils/security-audit.ts` 1

## Itens A (features perdidas) e destino

- **A1 rota /admin/badges-inteligencia sem menu** — src/routes/admin-routes.tsx:179; nenhum href/Link no src. Destino: PR https://github.com/adm01-debug/Promo_Gifts_V4/pull/5532 (CI em andamento).
- **A2 rota /admin/conexoes/status sem link** — src/routes/admin-routes.tsx:194; página tem 'Voltar para Conexões' (AdminConexoesStatusPage.tsx:142) e nada leva a ela. Destino: PR https://github.com/adm01-debug/Promo_Gifts_V4/pull/5533 (CI em andamento).

## Rotas registradas sem link ou menu (25)

| rota | arquivo:linha | cat | evidência |
|---|---|---|---|
| `/debug/images` | src/routes/AppRoutes.tsx:133 | D | harness dev, só monta em import.meta.env.DEV (AppRoutes.tsx:128-133) |
| `/admin/performance` | src/routes/admin-routes.tsx:141 | D | DeprecatedRoute → /ferramentas/bi (admin-routes.tsx:141) |
| `/admin/performance-comercial` | src/routes/admin-routes.tsx:151 | D | DeprecatedRoute → /ferramentas/bi |
| `/admin/comissoes` | src/routes/admin-routes.tsx:160 | D | DeprecatedRoute → /admin/usuarios |
| `/admin/badges-inteligencia` | src/routes/admin-routes.tsx:179 | A | tela de config das badges (admin_settings.intelligence_badges) sem menu → A1 |
| `/admin/conexoes/status` | src/routes/admin-routes.tsx:194 | A | tela de status de sincronização sem link; tem "Voltar para Conexões" (AdminConexoesStatusPage.tsx:142) → A2 |
| `/admin/qa` | src/routes/admin-routes.tsx:199 | D | QA Playground dev (QAPage.tsx:64), harness de QA |
| `/admin/qa/sidebar` | src/routes/admin-routes.tsx:200 | D | QA visual da sidebar (SidebarQAPage.tsx:1-12), harness |
| `/admin/personalizacao` | src/routes/client-routes.tsx:30 | D | Navigate → /admin/cadastros (client-routes.tsx:30) |
| `/cadastro-produtos` | src/routes/client-routes.tsx:31 | D | Navigate → /admin/cadastros |
| `/cadastro-gravacao` | src/routes/client-routes.tsx:32 | D | Navigate → /admin/cadastros |
| `/comissoes` | src/routes/client-routes.tsx:34 | D | DeprecatedRoute → / |
| `/perfil` | src/routes/client-routes.tsx:48 | D | Navigate → /admin/usuarios (client-routes.tsx:48) |
| `/aprovar/:token` | src/routes/public-routes.tsx:64 | B | portal duplicado; links do sistema usam /aprovacao/:token (public-routes.tsx:65-68) |
| `/__test/color-swatches` | src/routes/public-routes.tsx:78 | D | harness de teste E2E condicional |
| `/__test/confirm-dialog` | src/routes/public-routes.tsx:81 | D | harness de teste E2E condicional |
| `/__test/alert-dialog` | src/routes/public-routes.tsx:83 | D | harness de teste E2E condicional |
| `/__test/dialog` | src/routes/public-routes.tsx:84 | D | harness de teste E2E condicional |
| `/__test/undo-toast` | src/routes/public-routes.tsx:85 | D | harness de teste E2E condicional |
| `/__test/cnpj-form` | src/routes/public-routes.tsx:86 | D | harness de teste E2E condicional |
| `/__test/tab-skip` | src/routes/public-routes.tsx:90 | D | harness de teste E2E condicional |
| `/orcamentos/lista` | src/routes/quote-routes.tsx:26 | B | alias de /orcamentos, mesmo QuotesListPage (quote-routes.tsx:24,26) |
| `/gerador-mockup` | src/routes/tools-routes.tsx:83 | D | Navigate → /mockup-generator |
| `/simulacao` | src/routes/tools-routes.tsx:93 | D | bancada de simulação de edge functions dev (pages/Simulation.tsx, invokeEdge) |
| `/promoflix-playground` | src/routes/tools-routes.tsx:130 | D | playground dev condicional (tools-routes.tsx:129) |

## Todos os órfãos (180)

| arquivo | cat | evidência | criado em |
|---|---|---|---|
| `components/BridgeStatusBanner.tsx` | C | src/lib/external-db/bridge-status-events.ts:2-9 bridge desativado, event bus no-op | 13c588251 2026-05-15 |
| `components/admin/ProductPersonalizationManager.tsx` | B | src/components/admin/personalization-manager/ProductPersonalizationManager.tsx:28 via EngravingRegistrationPage.tsx:10 | 13c588251 2026-05-15 |
| `components/admin/connections/ConnectionErrorDetailsDialog.tsx` | B | ConnectionTestDetailsDialog.tsx:138 aberto em SecretField.tsx:284 | 13c588251 2026-05-15 |
| `components/admin/connections/ErrorDetailsDialog.tsx` | B | ConnectionTestDetailsDialog.tsx:138 e SecretErrorAlert.tsx:48 | 13c588251 2026-05-15 |
| `components/admin/personalization/GroupInheritance.tsx` | B | personalization-manager/GroupInheritanceSection.tsx:25 | 13c588251 2026-05-15 |
| `components/admin/personalization/ProductSelector.tsx` | B | personalization-manager/ProductSelector.tsx | 13c588251 2026-05-15 |
| `components/admin/personalization/usePersonalizationData.ts` | B | personalization-manager/usePersonalizationManager.ts:26 | 13c588251 2026-05-15 |
| `components/admin/products/kit-components/index.ts` | C | barrel; ProductKitComponentsSection importado direto em ProductFormStepContent.tsx:43 | 13c588251 2026-05-15 |
| `components/admin/products/useProductDeactivationRequest.ts` | B | vivo inline em src/components/admin/products/useProductsManager.ts:36,39,170 (#4840) | 692948618 2026-12-11 |
| `components/audit/index.ts` | C | barrel; AuditHistory importado direto em AdminProductFormPage.tsx:46 | 13c588251 2026-05-15 |
| `components/categories/CategorySidebarPanel.tsx` | B | filters/ExternalCategoryFilter.tsx:24 em FilterPanel.tsx:13 | 13c588251 2026-05-15 |
| `components/categories/CategoryTreeNavigation.tsx` | B | ExternalCategoryFilter em FilterPanel.tsx:13, StockFilterToolbar.tsx:39 | 13c588251 2026-05-15 |
| `components/categories/index.ts` | C | barrel só de órfãos | 13c588251 2026-05-15 |
| `components/common/BulkActionsBar.tsx` | B | products/BulkActionBar.tsx (CatalogBulkModals.tsx:5) e common/BulkSelectionBar.tsx | 13c588251 2026-05-15 |
| `components/common/GlassElements.tsx` | C | nenhum uso; glass vivo via CSS src/index.css:1379 | 13c588251 2026-05-15 |
| `components/common/ImageWithFallback.tsx` | B | ui/OptimizedImage.tsx:20,49 | 13c588251 2026-05-15 |
| `components/common/LoadingOverlay.tsx` | C | sem uso; cópia órfã em components/loading/LoadingOverlay.tsx | 13c588251 2026-05-15 |
| `components/common/StatusTimeline.tsx` | B | quotes/QuoteStatusTimeline.tsx usado em QuoteViewPage.tsx:43 | 13c588251 2026-05-15 |
| `components/common/UrgencyBadge.tsx` | C | badges varejo sem demanda; StockBadge vivo em BaseProductGridCard.tsx:22 | 13c588251 2026-05-15 |
| `components/dashboard/DraggableDashboard.tsx` | B | pages/CustomizableDashboard.tsx:9-11,287 | 13c588251 2026-05-15 |
| `components/dashboard/index.ts` | C | barrel só de órfão | 13c588251 2026-05-15 |
| `components/dev/BridgeMetricsOverlay.tsx` | B | admin/telemetry/BridgesLiveCard.tsx via LiveSurfacesSection.tsx:36 | 13c588251 2026-05-15 |
| `components/dev/DevOnlyBridgeOverlay.tsx` | B | BridgesLiveCard em /admin/telemetria | 13c588251 2026-05-15 |
| `components/dev/metrics/BridgeMetricsSummary.tsx` | B | BridgesLiveCard.tsx | 13c588251 2026-05-15 |
| `components/dev/metrics/MetricUtils.ts` | C | helpers da ilha; formatBytes vivo em lib/ops/infra-telemetry.ts:112 | 13c588251 2026-05-15 |
| `components/effects/MiniConfetti.tsx` | B | canvas-confetti vivo em QuoteKanbanBoard.tsx:2 | 13c588251 2026-05-15 |
| `components/effects/SuccessCelebration.tsx` | C | nunca usado; celebração viva via canvas-confetti | 13c588251 2026-05-15 |
| `components/effects/index.ts` | C | barrel; MainLayout.tsx:9,18 importa direto | 13c588251 2026-05-15 |
| `components/expert/ExpertChatButton.tsx` | B | quotes/QuickQuoteFAB.tsx:8-11 montado em GlobalOverlay.tsx:44 | 13c588251 2026-05-15 |
| `components/filters/FilterSection.tsx` | B | filters/filter-panel/FilterSection.tsx (FilterPanel.tsx:24) | 13c588251 2026-05-15 |
| `components/filters/SavedFilters.tsx` | B | filters/PresetsBar.tsx + FilterPresets.ts:26 em FiltersPage.tsx:10 | 13c588251 2026-05-15 |
| `components/filters/index.ts` | C | barrel só de órfão | 13c588251 2026-05-15 |
| `components/freight-plan/index.ts` | C | barrel; FreightSimulatorPage.tsx:24-26 importa direto | 5ac27dbcf 2026-11-19 |
| `components/inventory/HealthScoreInfoDialog.tsx` | B | StockHealthBreakdownDrawer.tsx:15-16 via StockHealthDrawerEntry (StockDashboard.tsx:53) | 8c4e2fc73 2026-06-16 |
| `components/inventory/StockCategoryTreeSelect.tsx` | B | StockFilterToolbar.tsx:39 usa ExternalCategoryFilter | 13c588251 2026-05-15 |
| `components/kit-builder/KitMakerGuideHost.tsx` | B | KitMakerGuideDialog montado direto em src/pages/kit-builder/KitBuilderPage.tsx:273 (#4632) | 21ff0e0dd 2026-12-09 |
| `components/kit-builder/KitTemplates.tsx` | B | KitMakerLanding.tsx:31,206 (useKitTemplates/kit_templates) | 13c588251 2026-05-15 |
| `components/kit-builder/VolumeIndicator.tsx` | A (EM PR #5526) | PR aberta #5526 (claude/feat-volume-indicator) liga ao KitVisualPreview | 13c588251 2026-05-15 |
| `components/kit-builder/useDimensionDrafts.ts` | B | rascunho de medidas vivo inline em src/components/kit-builder/PersonalizationConfig.tsx:294-307 (#4810) | 6a8d79f03 2026-12-11 |
| `components/layout/Header.types.ts` | B | cópia viva inline em src/components/layout/Header.tsx:54 (extraído em #5010 e nunca importado) | cadfa3fb3 2026-12-11 |
| `components/layout/LayoutComponents.tsx` | C | nenhum import de Container/Section/Grid/Stack; só barrel órfão | 13c588251 2026-05-15 |
| `components/layout/PageHeader.tsx` | B | PersistentBreadcrumbs em layout/MainLayout.tsx:44-45 | 13c588251 2026-05-15 |
| `components/layout/PanelComponents.tsx` | C | nenhum uso; painéis vivos usam ui/sheet | 13c588251 2026-05-15 |
| `components/layout/index.ts` | C | barrel só de órfãos | 13c588251 2026-05-15 |
| `components/loading/LoadingOverlay.tsx` | C | nenhum uso; ModernSkeletons em CatalogContent.tsx:12 | 13c588251 2026-05-15 |
| `components/loading/index.ts` | C | barrel; ModernSkeletons importado direto | 13c588251 2026-05-15 |
| `components/mobile/index.ts` | C | barrel; SmartMobileNav direto em GlobalOverlay.tsx:11-12 | 13c588251 2026-05-15 |
| `components/mockup/TemplatePreview.tsx` | B | mockup/MockupConfigPanel.tsx:31 (MultiAreaManager) | 13c588251 2026-05-15 |
| `components/navigation/Breadcrumbs.tsx` | B | common/PersistentBreadcrumbs.tsx em MainLayout.tsx:44-45 | 13c588251 2026-05-15 |
| `components/novelties/NoveltiesSection.tsx` | B | pages/products/NoveltiesPage.tsx:5-6 | 13c588251 2026-05-15 |
| `components/onboarding/RestartTourButton.tsx` | B | layout/UserMenuShortcutItems.tsx:10,34 | 13c588251 2026-05-15 |
| `components/onboarding/index.ts` | C | barrel; OnboardingTour direto em GlobalOverlay.tsx:6 | 13c588251 2026-05-15 |
| `components/personalization/TechniqueSLACard.tsx` | B | pricing/simulator/TechniqueSelector.tsx via ProductPriceSimulator.tsx:15-18 | 13c588251 2026-05-15 |
| `components/personalization/TechniqueSelector.tsx` | B | pricing/simulator/TechniqueSelector.tsx via ProductPriceSimulator.tsx:18 | 13c588251 2026-05-15 |
| `components/personalization/ThemeCustomization.tsx` | C | nenhum consumidor | 13c588251 2026-05-15 |
| `components/personalization/index.ts` | C | barrel só de órfãos | 13c588251 2026-05-15 |
| `components/pricing/index.ts` | C | barrel; PriceSimulatorPage.tsx:2-3 importa direto | 13c588251 2026-05-15 |
| `components/pricing/simulator/StepIndicator.tsx` | B | StepProgressBar em ProductPriceSimulator.tsx:38 | 13c588251 2026-05-15 |
| `components/pricing/simulator/upsell/UpsellPlusPlus.tsx` | B | TecnicaRecomendadaCard (wizard/StepSpecs.tsx:32) + QuantityRangeComparison (ConfirmedSummary.tsx:26) | 13c588251 2026-05-15 |
| `components/pricing/simulator/upsell/index.ts` | C | barrel só de órfãos | 13c588251 2026-05-15 |
| `components/pricing/simulator/upsell/upsell-engine.ts` | B | mesmos equivalentes do UpsellPlusPlus; heurísticas fixas no código | 13c588251 2026-05-15 |
| `components/products/KitVisualComposition.tsx` | B | products/KitComposition.tsx:40 via ProductDetailHero.tsx:10 | 13c588251 2026-05-15 |
| `components/products/ProductVariations.tsx` | B | gallery/GalleryColorVariations.tsx via ProductGallery.tsx:368 | 13c588251 2026-05-15 |
| `components/products/RelatedProducts.tsx` | B | products/SimilarProducts.tsx em ProductDetail.tsx:9-10 | 13c588251 2026-05-15 |
| `components/products/ZoomableGallery.tsx` | B | products/ProductGallery.tsx:7,67-69 | 13c588251 2026-05-15 |
| `components/products/customization/ConfigurationPanel.tsx` | B | ConfigurationPanelV6.tsx:5 via LocationPanel.tsx:20 | 13c588251 2026-05-15 |
| `components/products/customization/LocationCard.tsx` | B | LocationPanel.tsx via ProductCustomizationOptions.tsx:22 | 13c588251 2026-05-15 |
| `components/products/customization/TechniqueOption.tsx` | B | customization/TechniqueCard.tsx em LocationPanel.tsx | 13c588251 2026-05-15 |
| `components/products/customization/VariationSelector.tsx` | B | LocationPanel.tsx + ConfigurationPanelV6.tsx | 13c588251 2026-05-15 |
| `components/products/customization/index.ts` | C | barrel; LocationPanel direto | 13c588251 2026-05-15 |
| `components/products/index.ts` | C | barrel; importados direto | 13c588251 2026-05-15 |
| `components/products/quick-view/QuickViewGallery.tsx` | B | galeria inline em ProductQuickView.tsx:109,320 | 13c588251 2026-05-15 |
| `components/products/zoomable-gallery/GalleryThumbnails.tsx` | B | ProductGallery.tsx + GalleryFullscreen | 13c588251 2026-05-15 |
| `components/products/zoomable-gallery/GalleryToolbar.tsx` | B | ProductGallery.tsx:69,105 | 13c588251 2026-05-15 |
| `components/products/zoomable-gallery/useGalleryZoom.ts` | B | zoom inline em ProductGallery.tsx:67-69 | 13c588251 2026-05-15 |
| `components/quotes/ItemsListEditor.tsx` | B | QuoteItemsList (QuoteItemEditorSheet.tsx:17) e QuoteItemsTable (QuoteViewPage.tsx:48) | 13c588251 2026-05-15 |
| `components/quotes/QuoteBuilderNavigation.tsx` | B | QuoteBuilderStepper em QuoteBuilderPage.tsx:228-231 | d27cc01a0 2026-05-18 |
| `components/quotes/QuoteCard.tsx` | B | QuoteCard inline em QuoteKanbanBoard.tsx:123 | 13c588251 2026-05-15 |
| `components/quotes/QuoteFilters.tsx` | B | busca em QuotesListPage.tsx:141 + QuotesStatusChips :36 | 13c588251 2026-05-15 |
| `components/ramo-atividade/index.ts` | C | barrel; RamosFilter.tsx:5-6 importa direto | 13c588251 2026-05-15 |
| `components/search/AdvancedSearch.tsx` | B | GlobalSearchPalette (Header.tsx:45) + SmartSearchInput (CatalogHeader.tsx:2) | 13c588251 2026-05-15 |
| `components/search/GlobalSearch.tsx` | B | GlobalSearchPalette.tsx:91 em Header.tsx:45 | 13c588251 2026-05-15 |
| `components/search/SearchWithSuggestions.tsx` | B | SmartSearchInput em CatalogHeader.tsx:2 | 13c588251 2026-05-15 |
| `components/search/VisualSearchButton.tsx` | B | VisualSearchPage /raio-x (tools-routes.tsx:96) | 13c588251 2026-05-15 |
| `components/search/global-search-privacy.ts` | B | redactPii vivo inline em src/components/search/useGlobalSearch.ts:103 (#5010) | cadfa3fb3 2026-12-11 |
| `components/search/voice/VoiceOverlaySections.tsx` | B | voice/VoiceSuggestionsPanel.tsx:157 em VoiceSearchOverlay.tsx:350 | 13c588251 2026-05-15 |
| `components/security/SecuritySettings.tsx` | B | AdminSegurancaPage.tsx:3 importa SecurityDashboard direto | 13c588251 2026-05-15 |
| `components/simulator/MockupPreview.tsx` | B | wizard/WizardMockupPreview em ConfirmedSummary.tsx:27 | 13c588251 2026-05-15 |
| `components/simulator/ScenarioComparison.tsx` | B | simulador antigo (useSimulation, morto) substituído pelo wizard /simulador (SimuladorWizard.tsx); comparação viva em wizard/StepComparison + QuantityRangeComparison — limítrofe: comparação A/B de cenários não existe viva | 13c588251 2026-05-15 |
| `components/simulator/TechniqueCard.tsx` | B | wizard/ComparisonCard (StepComparison.tsx:24) | 13c588251 2026-05-15 |
| `components/simulator/TechniqueCardHelpers.tsx` | B | wizard/ComparisonCard.tsx | 13c588251 2026-05-15 |
| `components/ui/DataCard.tsx` | B | ui/stat-card.tsx e ui/kpi-card.tsx | 13c588251 2026-05-15 |
| `components/ui/LabeledField.tsx` | C | nenhum uso (#435) | df83f021f 2026-05-26 |
| `components/ui/LoadingButton.tsx` | C | nenhum uso; Button+Loader2 inline | 13c588251 2026-05-15 |
| `components/ui/LoadingState.tsx` | B | ModernSkeletons via SkeletonLoaders.tsx:14 | 13c588251 2026-05-15 |
| `components/ui/StatusBadge.tsx` | B | QuotesStatusChips e ProductStatusBadge | 13c588251 2026-05-15 |
| `components/ui/carousel.tsx` | D | shadcn (biblioteca) | 13c588251 2026-05-15 |
| `components/ui/form.tsx` | D | shadcn (biblioteca) | 13c588251 2026-05-15 |
| `components/ui/index.ts` | C | barrel; FocusTrap importado direto | 13c588251 2026-05-15 |
| `components/ui/sidebar.tsx` | D | shadcn; sidebar própria em SidebarReorganized via MainLayout.tsx:15 | 13c588251 2026-05-15 |
| `data/mockData.ts` | D | cabeçalho mockData.ts:16-19 "referência histórica… Não apagar (regra do dono)" | 13c588251 2026-05-15 |
| `deploy-version.ts` | D | marcação de deploy/purge CDN (deploy-version.ts:1-6) | b1242a76c 2026-06-02 |
| `hooks/bi/index.ts` | C | barrel; consumidores importam direto | 2c49a76db 2026-05-19 |
| `hooks/common/useIdleEffect.ts` | B | requestIdleCallback inline em MainLayout.tsx:25 | 4e724c891 2026-06-15 |
| `hooks/common/useInfiniteScroll.ts` | B | dashboard/widget-filters/useInfiniteScroll.ts:23 | 13c588251 2026-05-15 |
| `hooks/common/useIntersectionObserver.ts` | B | observers inline em OptimizedImage.tsx:118, ProductGrid.tsx:80 | 4e724c891 2026-06-15 |
| `hooks/common/useNetworkStatus.ts` | B | GlobalOfflineAlert.tsx:22 (App.tsx:39) | c94132edd 2026-06-02 |
| `hooks/common/useOfflineGuard.ts` | B | GlobalOfflineAlert.tsx:22 + QuoteAutoSave.tsx:129 — limítrofe | c94132edd 2026-06-02 |
| `hooks/common/useOrgData.ts` | C | CRUD genérico sem uso | c3094b60f 2026-05-19 |
| `hooks/comparison/useComparison.ts` | B | stores/useComparisonStore.ts:100 | 13c588251 2026-05-15 |
| `hooks/crm/useProdutoRamoAtividade.ts` | B | services/ramoAtividadeService.ts:235 via ProductRamosSection.tsx:41 | 13c588251 2026-05-15 |
| `hooks/dev/index.ts` | C | barrel vazio | 2c49a76db 2026-05-19 |
| `hooks/dev/useBridgeMetrics.ts` | B | BridgesLiveCard.tsx:61, BridgeAlertsCard.tsx:49 | 13c588251 2026-05-15 |
| `hooks/favorites/useFavorites.ts` | B | stores/useFavoritesStore.ts:70 | 13c588251 2026-05-15 |
| `hooks/favorites/useFavoritesPageState.ts` | B | inline em FavoritesPage.tsx:54-85 | 13c588251 2026-05-15 |
| `hooks/gravacao/gravacao-constants.ts` | B | TECHNIQUE_COLORS em types/gravacao.ts:201 | 13c588251 2026-05-15 |
| `hooks/gravacao/index.ts` | C | barrel sem importador | 13c588251 2026-05-15 |
| `hooks/gravacao/useTecnicasGravacao.ts` | B | personalization-manager + OfficialPriceTablesPanel.tsx:29 | 13c588251 2026-05-15 |
| `hooks/mockup/mockupToasts.ts` | B | reexportado em src/hooks/mockup/mockupGenerationService.ts:632 sem consumidor; toasts vivos inline :282-296 (#5010) | cadfa3fb3 2026-12-11 |
| `hooks/products/novelty-core.ts` | B | substituído por src/hooks/products/useNovelties.helpers.ts (importado em useNovelties.ts:21) | 02838b1f4 2026-06-20 |
| `hooks/products/useCategoriesTree.ts` | B | useExternalCategoriesQuery.ts:39 | 13c588251 2026-05-15 |
| `hooks/products/useProductPackagingSummary.ts` | B | substituído por IncludedPackagingsSection+CompatiblePackagingsList em src/components/products/PackagingModal.tsx:196-198 (#4736) | 3894c285a 2026-12-11 |
| `hooks/products/useRecentProducts.ts` | B | stores/useRecentlyViewedStore.ts:78 | 13c588251 2026-05-15 |
| `hooks/products/useRecentlyViewed.ts` | B | stores/useRecentlyViewedStore.ts:78 | 13c588251 2026-05-15 |
| `hooks/products/useStockAlerts.ts` | B | StockDashboard.tsx:48,425 (LowStock/OutOfStock dialogs) | 8f14cd32d 2026-05-19 |
| `hooks/quotes/useProdutoPersonalizacao.ts` | B | usePersonalizationManager.ts:123,139 | 13c588251 2026-05-15 |
| `hooks/simulation/simulationClipboard.ts` | B | wizard/StepComparison.tsx:97 | 13c588251 2026-05-15 |
| `hooks/simulation/simulationPriceFetcher.ts` | B | useWizardPricing.ts:68 (fn_get_customization_price) | 13c588251 2026-05-15 |
| `hooks/simulation/usePrintAreas.ts` | B | useSimulatorWizard.ts:72 | 13c588251 2026-05-15 |
| `hooks/simulation/useSimulation.ts` | B | SimuladorWizard.tsx:8 (rota /simulador tools-routes.tsx:74) | 13c588251 2026-05-15 |
| `hooks/simulation/useSimulatorPreferences.ts` | B | useWizardPersistence.ts:20 | 13c588251 2026-05-15 |
| `hooks/simulation/useTechniquePricingOptions.ts` | B | useWizardPricing.ts:68 | 13c588251 2026-05-15 |
| `hooks/simulation/useTechniqueRecommendations.ts` | B | TecnicaRecomendadaCard.tsx:12 (fn_recomendar_tecnica) | 13c588251 2026-05-15 |
| `hooks/simulator/index.ts` | C | barrel; SimuladorWizard.tsx:8-9 importa direto | 13c588251 2026-05-15 |
| `hooks/ui/use-mobile.tsx` | B | useMediaQuery em SidebarReorganized.tsx:274 | 13c588251 2026-05-15 |
| `hooks/useBridgeStatusBanner.ts` | C | onBridgeStatus no-op em bridge-status-events.ts:51 | 13c588251 2026-05-15 |
| `hooks/useDevGate.ts` | B | cópia idêntica em hooks/admin/useDevGate.ts:10 | 13c588251 2026-05-15 |
| `hooks/useReplenishments.ts` | B | hooks/products/useReplenishments.ts:232 | 13c588251 2026-05-15 |
| `hooks/voice/index.ts` | C | barrel; VoiceSearchOverlay.tsx:18 importa direto | 2c49a76db 2026-05-19 |
| `integrations/lovable/index.ts` | B | services/authService.ts:114 (signInWithOAuthSafe) | 2c7d781d4 2026-05-17 |
| `integrations/supabase/rpc-overrides.ts` | B | tipo próprio em hooks/auth/useProfileRoles.ts:53 | dfc3cdff5 2026-07-14 |
| `lib/auth/apply-seller-scope.ts` | B | filtro inline em MyClientsWidget.tsx:138 | 13c588251 2026-05-15 |
| `lib/design-policy.ts` | C | constante declarativa sem uso | 13c588251 2026-05-15 |
| `lib/external-db/rpc-native.ts` | B | lib/external-rpc.ts:38 | 431b44c8c 2026-05-31 |
| `lib/kit-library/buildCustomKitInsert.ts` | B | useCustomKitPersistence.ts:89 | 13c588251 2026-05-15 |
| `lib/navigation/filter-dev-only-items.ts` | B | inline em SidebarReorganized.tsx:332-349 | 13c588251 2026-05-15 |
| `lib/payments/order-payment-simulator.ts` | D | só importado por teste (#415) | 9a89250cd 2026-05-25 |
| `lib/personalization/adapters/print-area.adapter.ts` | B | useProductCustomizationOptions.ts:95 | 13c588251 2026-05-15 |
| `lib/personalization/calculators.ts` | B | preço via RPC em useWizardPricing.ts:68 | 13c588251 2026-05-15 |
| `lib/personalization/repositories/index.ts` | C | camada repository nunca adotada | 13c588251 2026-05-15 |
| `lib/personalization/repositories/priceTable.repository.ts` | C | camada alternativa nunca adotada | 13c588251 2026-05-15 |
| `lib/personalization/selectors.ts` | C | sem uso | 13c588251 2026-05-15 |
| `lib/personalization/services/index.ts` | C | barrel sem consumidor | 13c588251 2026-05-15 |
| `lib/personalization/services/pricing.service.ts` | B | useWizardPricing.ts:68 | 13c588251 2026-05-15 |
| `lib/personalization/validators.ts` | B | wizard/specLimits.ts:7 | 13c588251 2026-05-15 |
| `lib/print-area-grouping.ts` | B | useSimulatorWizard + StepLocation.tsx:120 | 13c588251 2026-05-15 |
| `lib/rbac/route-matrix-types.ts` | B | tipos vivos inline em src/lib/rbac/route-matrix.ts:15-37 (#4940) | 217e84992 2026-12-11 |
| `lib/rbac/route-matrix.public.ts` | B | matriz viva src/lib/rbac/route-matrix.ts:39 (inclusive /aprovar/:token:59; órfão traz /approve/:token desatualizado) (#5010) | cadfa3fb3 2026-12-11 |
| `lib/rbac/route-matrix.types.ts` | B | duplicata de route-matrix-types.ts; tipos vivos em route-matrix.ts:15-37 (#4940) | 217e84992 2026-12-11 |
| `lib/supabase/rest-client.ts` | C | tráfego via lib/db/postgrest.ts | ee499554c 2026-07-12 |
| `lib/system/dev-infra-messages.ts` | B | @deprecated (:5); hooks/admin/useDevGate.ts:10 | 13c588251 2026-05-15 |
| `lib/theme-presets-css-vars-patch.ts` | C | patch já aplicado em theme-presets.ts:102 | d1078597e 2026-05-26 |
| `lib/validations/goalSchema.ts` | B | SalesGoalsCard.tsx:35 | 13c588251 2026-05-15 |
| `lib/validations/profileSchema.ts` | B | /perfil redireciona (client-routes.tsx:48); EditUserDialog.tsx:156 | 13c588251 2026-05-15 |
| `pages/kit-builder/KitLibraryStates.tsx` | B | LoadErrorState vivo inline em src/pages/kit-builder/KitLibraryPage.tsx:773 (#5010) | cadfa3fb3 2026-12-11 |
| `pages/magazine/hooks/useMagazineBookmarks.ts` | B | useMagazineReaderState.ts:217 | 9e9a5a299 2026-07-12 |
| `pages/magazine/templates-gallery/index.ts` | C | barrel; lazy-pages.ts:253 importa página direto | 0a16115da 2026-07-16 |
| `pages/products/applyVoiceFilters.ts` | B | voiceFilterDispatch.ts:33 via useGlobalSearch.ts:200 | 4a8d012b3 2026-06-18 |
| `pages/products/product-detail/buildProductJsonLd.ts` | B | jsonLd vivo inline em src/pages/products/ProductDetail.tsx:160,369 (#4940) | 217e84992 2026-12-11 |
| `pages/quotes/quote-view/QuotePdfPreviewTrigger.tsx` | B | botão vivo inline em src/pages/quotes/QuoteViewPage.tsx:225 (#5010) | cadfa3fb3 2026-12-11 |
| `pages/quotes/quote-view/QuoteViewLoadingState.tsx` | B | skeleton vivo inline em QuoteViewPage.tsx (#5010) | cadfa3fb3 2026-12-11 |
| `pages/quotes/quote-view/quoteStatusBadge.ts` | B | statusConfig vivo inline em src/pages/quotes/QuoteViewPage.tsx:66 (#5010) | cadfa3fb3 2026-12-11 |
| `pages/quotes/quote-view/useFreightPlanView.ts` | B | lógica viva inline em src/pages/quotes/QuoteViewPage.tsx:123 (#4939) | 108f95e5e 2026-12-11 |
| `pages/system/system-status-checks.ts` | B | constantes vivas inline em src/pages/system/SystemStatusPage.tsx:30,53 (#5010) | cadfa3fb3 2026-12-11 |
| `services/quoteItemsReorder.ts` | B | @deprecated (:4); save transacional useQuoteBuilderState.ts:203-211 | 603167293 2026-06-24 |
| `types/gravacao-database.ts` | D | tipos; scripts/audit-db-frontend-coverage.mjs:171 | 13c588251 2026-05-15 |
| `types/index.ts` | C | barrel de tipos sem importador | 13c588251 2026-05-15 |
| `types/mockup.ts` | B | MockupDraftData em hooks/mockup/useMockupDraft.ts:30 | 13c588251 2026-05-15 |
| `types/product.ts` | B | types/product-catalog reexportado em hooks/products/index.ts | 13c588251 2026-05-15 |
| `utils/security-audit.ts` | C | grant coberto por baseline/migrations | 74a5368ed 2026-05-31 |

## Observações

- Mais de 20 B vêm de extrações feitas em PRs de 2026-12 (#5010, #4940, #4939, #4840, #4810, #4632, #4736). O módulo foi extraído e o pai continuou com a cópia inline, o mesmo padrão da #5166. Ligar esses módulos é desduplicação (refactor), não feature, e por isso ficaram fora desta varredura.
- `src/lib/rbac/route-matrix.public.ts` está desatualizado: traz `/approve/:token`, mas a rota real é `/aprovar/:token`.
- Existem dois portais públicos de aprovação: `/aprovar/:token` (`QuoteApprovalPage`) e `/aprovacao/:token` (`PublicQuoteApprovalPage`). Os links do sistema usam o segundo (`public-routes.tsx:65-68`).
- `src/lib/routePrefetch.ts:38`: `'/admin/conexoes'` pré-carrega o chunk de `AdminConexoesStatusPage`, e não o de `AdminConexoesPage`.
- `src/data/mockData.ts` tem no cabeçalho "Não apagar (regra do dono)" (linhas 16-19).
- Triagem anterior coerente com esta: `docs/agentes/resgates/2026-12-09-triagem-final-codigo-morto.md`.

## Desdobramento aprovado pelo dono (B e C)

O dono aprovou dois planos depois da varredura. Cada um virou PRs próprias:

- **B (extrações duplicadas):** o pai passa a importar o módulo extraído e a cópia inline é apagada.
  - #5535: `QuoteViewPage` (`statusConfig`, `useFreightPlanView`, `QuoteViewLoadingState`, `QuotePdfPreviewTrigger`). O trigger extraído não repassava as props, o que quebraria o `DialogTrigger asChild`. Isso foi corrigido e há teste cobrindo.
  - #5536: kit-builder (`useDimensionDrafts`, que a cópia inline não tinha e onde faltava o reset ao trocar o limite; `useKitMakerGuide`; `KitLibraryStates`).
  - #5538: `Header.types`, `global-search-privacy`, `system-status-checks`, `buildProductJsonLd`, `useProductDeactivationRequest`, `route-matrix.types`.
- **C (código morto) e B só substituídos:** a #5541 apaga 49 arquivos.
  - Ficam de propósito: `MetricUtils.ts` e `priceTable.repository.ts` (importados por B vivos), `security-audit.ts` (canário na allowlist `.security/service-role-rpc-consumers-allowlist.json`) e `mockData.ts` ("Não apagar").

## Não verificado

- Os grupos de órfãos herdados do import inicial foram classificados por três agentes de leitura. Revisei a evidência por amostragem, não todas as 161 linhas.
- A tela funcionando em produção com sessão dev e AAL2 não foi provada. Esta sessão não tem navegador logado.
