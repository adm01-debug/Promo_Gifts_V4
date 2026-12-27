# Os 121 arquivos que a #6041 apaga

A #6041 ("recupera 119 branches") apaga 38 testes e 83 arquivos de código e não cita isso na descrição. Foi posta em rascunho em 27/12. Resultado da leitura: os 83 têm substituto vivo, nenhum é tela ou função perdida. Apagar continua sendo decisão do dono.

| Arquivo | Quem faz hoje |
|---|---|
| `src/components/admin/ProductPersonalizationManager.tsx` | src/components/admin/personalization-manager/ProductPersonalizationManager.tsx:28 via EngravingRegistrationPage.tsx:10 |
| `src/components/admin/connections/ConnectionErrorDetailsDialog.tsx` | dica por tipo de erro: LastTestLine.tsx:100-130 (getErrorCopy); detalhe técnico: ConnectionTestDetailsDialog.tsx |
| `src/components/admin/connections/ErrorDetailsDialog.tsx` | ConnectionTestDetailsDialog.tsx:100-175 mostra requisição, resposta e tempos (DNS/TCP/TLS/TTFB) |
| `src/components/admin/personalization/GroupInheritance.tsx` | personalization-manager/GroupInheritanceSection.tsx:25 |
| `src/components/admin/personalization/ProductSelector.tsx` | personalization-manager/ProductSelector.tsx |
| `src/components/admin/personalization/usePersonalizationData.ts` | personalization-manager/usePersonalizationManager.ts:26 |
| `src/components/ai/AIChat.tsx` | components/expert (chat com menção de produto em ProductLinkRenderer.tsx); nenhum import além do barril |
| `src/components/categories/CategorySidebarPanel.tsx` | filters/ExternalCategoryFilter.tsx:24 em FilterPanel.tsx:13 |
| `src/components/categories/CategoryTreeNavigation.tsx` | ExternalCategoryFilter em FilterPanel.tsx:13, StockFilterToolbar.tsx:39 |
| `src/components/common/BulkActionsBar.tsx` | products/BulkActionBar.tsx (CatalogBulkModals.tsx:5) e common/BulkSelectionBar.tsx |
| `src/components/common/ImageWithFallback.tsx` | ui/OptimizedImage.tsx:20,49 |
| `src/components/common/StatusTimeline.tsx` | quotes/QuoteStatusTimeline.tsx usado em QuoteViewPage.tsx:43 |
| `src/components/dashboard/DraggableDashboard.tsx` | pages/CustomizableDashboard.tsx:9-11,287 |
| `src/components/dev/BridgeMetricsOverlay.tsx` | admin/telemetry/BridgesLiveCard.tsx via LiveSurfacesSection.tsx:36 |
| `src/components/dev/DevOnlyBridgeOverlay.tsx` | BridgesLiveCard em /admin/telemetria |
| `src/components/dev/metrics/BridgeMetricsSummary.tsx` | BridgesLiveCard.tsx |
| `src/components/dev/metrics/MetricUtils.ts` | helpers da ilha; formatBytes vivo em lib/ops/infra-telemetry.ts:112 |
| `src/components/effects/MiniConfetti.tsx` | canvas-confetti vivo em QuoteKanbanBoard.tsx:2 |
| `src/components/expert/ExpertChatButton.tsx` | quotes/QuickQuoteFAB.tsx:8-11 montado em GlobalOverlay.tsx:44 |
| `src/components/filters/FilterSection.tsx` | filters/filter-panel/FilterSection.tsx (FilterPanel.tsx:24) |
| `src/components/filters/SavedFilters.tsx` | filters/PresetsBar.tsx + FilterPresets.ts:26 em FiltersPage.tsx:10 |
| `src/components/inventory/HealthScoreInfoDialog.tsx` | faixas em StockThresholdsLegend dentro do StockHealthBreakdownDrawer (StockHealthDrawerEntry, StockDashboard.tsx:667); o selo do cabeçalho s |
| `src/components/inventory/StockCategoryTreeSelect.tsx` | StockFilterToolbar.tsx:39 usa ExternalCategoryFilter |
| `src/components/kit-builder/KitTemplates.tsx` | a biblioteca já lê modelos do banco (KitLibraryPage.tsx:223, useKitTemplates), mas kit_templates tem 0 linhas |
| `src/components/layout/PageHeader.tsx` | PersistentBreadcrumbs em layout/MainLayout.tsx:44-45 |
| `src/components/navigation/Breadcrumbs.tsx` | common/PersistentBreadcrumbs.tsx em MainLayout.tsx:44-45 |
| `src/components/novelties/NoveltiesSection.tsx` | pages/products/NoveltiesPage.tsx:5-6 |
| `src/components/onboarding/RestartTourButton.tsx` | UserMenuShortcutItems.tsx:34 e ShortcutsHelpDialog.tsx:123 reiniciam o tour |
| `src/components/personalization/TechniqueSLACard.tsx` | prazo por técnica existe no cadastro (EngravingAreaCard.tsx:174, print_area_techniques.production_days), mas 0 de 31.803 linhas estão preenc |
| `src/components/personalization/TechniqueSelector.tsx` | pricing/simulator/TechniqueSelector.tsx em ProductPriceSimulator.tsx:409; filtro por prazo depende do cadastro de prazo (item do TechniqueSL |
| `src/components/pricing/simulator/StepIndicator.tsx` | StepProgressBar em ProductPriceSimulator.tsx:38 |
| `src/components/products/KitVisualComposition.tsx` | products/KitComposition.tsx:40 via ProductDetailHero.tsx:10 |
| `src/components/products/ProductVariations.tsx` | gallery/GalleryColorVariations.tsx via ProductGallery.tsx:368 |
| `src/components/products/RelatedProducts.tsx` | products/SimilarProducts.tsx em ProductDetail.tsx:9-10 |
| `src/components/products/customization/ConfigurationPanel.tsx` | ConfigurationPanelV6.tsx:5 via LocationPanel.tsx:20 |
| `src/components/products/customization/LocationCard.tsx` | LocationPanel.tsx via ProductCustomizationOptions.tsx:22 |
| `src/components/products/customization/TechniqueOption.tsx` | customization/TechniqueCard.tsx em LocationPanel.tsx |
| `src/components/products/customization/VariationSelector.tsx` | LocationPanel.tsx + ConfigurationPanelV6.tsx |
| `src/components/quotes/ItemsListEditor.tsx` | QuoteItemsList (QuoteItemEditorSheet.tsx:17) e QuoteItemsTable (QuoteViewPage.tsx:48) |
| `src/components/quotes/QuoteBuilderNavigation.tsx` | QuoteBuilderStepper em QuoteBuilderPage.tsx:228-231 |
| `src/components/quotes/QuoteCard.tsx` | QuoteCard inline em QuoteKanbanBoard.tsx:123 |
| `src/components/quotes/QuoteFilters.tsx` | busca em QuotesListPage.tsx:141 + QuotesStatusChips :36 |
| `src/components/search/AdvancedSearch.tsx` | GlobalSearchPalette (Header.tsx:45) + SmartSearchInput (CatalogHeader.tsx:2) |
| `src/components/search/GlobalSearch.tsx` | GlobalSearchPalette.tsx:91 em Header.tsx:45 |
| `src/components/search/SearchWithSuggestions.tsx` | SmartSearchInput em CatalogHeader.tsx:2 |
| `src/components/search/voice/VoiceOverlaySections.tsx` | voice/VoiceSuggestionsPanel.tsx:157 em VoiceSearchOverlay.tsx:350 |
| `src/components/security/SecuritySettings.tsx` | AdminSegurancaPage.tsx:3 importa SecurityDashboard direto |
| `src/components/simulator/MockupPreview.tsx` | wizard/WizardMockupPreview em ConfirmedSummary.tsx:27 |
| `src/components/simulator/TechniqueCard.tsx` | wizard/ComparisonCard (StepComparison.tsx:24) |
| `src/components/simulator/TechniqueCardHelpers.tsx` | wizard/ComparisonCard.tsx |
| `src/components/ui/DataCard.tsx` | ui/stat-card.tsx e ui/kpi-card.tsx |
| `src/components/ui/LoadingState.tsx` | ModernSkeletons via SkeletonLoaders.tsx:14 |
| `src/components/ui/StatusBadge.tsx` | QuotesStatusChips e ProductStatusBadge |
| `src/hooks/common/useIdleEffect.ts` | requestIdleCallback inline em MainLayout.tsx:25 |
| `src/hooks/common/useInfiniteScroll.ts` | dashboard/widget-filters/useInfiniteScroll.ts:23 |
| `src/hooks/common/useIntersectionObserver.ts` | observers inline em OptimizedImage.tsx:118, ProductGrid.tsx:80 |
| `src/hooks/common/useOfflineGuard.ts` | GlobalOfflineAlert.tsx:22 + QuoteAutoSave.tsx:129 — limítrofe |
| `src/hooks/comparison/useComparison.ts` | stores/useComparisonStore.ts:100 |
| `src/hooks/crm/useProdutoRamoAtividade.ts` | services/ramoAtividadeService.ts:235 via ProductRamosSection.tsx:41 |
| `src/hooks/dev/useBridgeMetrics.ts` | BridgesLiveCard.tsx:61, BridgeAlertsCard.tsx:49 |
| `src/hooks/favorites/useFavoritesPageState.ts` | inline em FavoritesPage.tsx:54-85 |
| `src/hooks/products/useCategoriesTree.ts` | useExternalCategoriesQuery.ts:39 |
| `src/hooks/products/useRecentProducts.ts` | stores/useRecentlyViewedStore.ts:78 |
| `src/hooks/products/useRecentlyViewed.ts` | stores/useRecentlyViewedStore.ts:78 |
| `src/hooks/products/useStockAlerts.ts` | StockDashboard.tsx:48,425 (LowStock/OutOfStock dialogs) |
| `src/hooks/quotes/useProdutoPersonalizacao.ts` | usePersonalizationManager.ts:123,139 |
| `src/hooks/simulation/useTechniqueRecommendations.ts` | TecnicaRecomendadaCard.tsx:12 (fn_recomendar_tecnica) |
| `src/hooks/useDevGate.ts` | cópia idêntica em hooks/admin/useDevGate.ts:10 |
| `src/hooks/useReplenishments.ts` | hooks/products/useReplenishments.ts:232 |
| `src/integrations/lovable/index.ts` | services/authService.ts:114 (signInWithOAuthSafe) |
| `src/integrations/supabase/rpc-overrides.ts` | tipo próprio em hooks/auth/useProfileRoles.ts:53 |
| `src/lib/external-db/techniques.ts` | useTecnicasList e useProductCustomizationOptions; nenhuma tela chama as três funções do arquivo |
| `src/lib/kit-library/buildCustomKitInsert.ts` | useCustomKitPersistence.ts:89 |
| `src/lib/navigation/filter-dev-only-items.ts` | inline em SidebarReorganized.tsx:332-349 |
| `src/lib/personalization/adapters/print-area.adapter.ts` | useProductCustomizationOptions.ts:95 |
| `src/lib/personalization/services/pricing.service.ts` | useWizardPricing.ts:68 |
| `src/lib/system/dev-infra-messages.ts` | @deprecated (:5); hooks/admin/useDevGate.ts:10 |
| `src/lib/validations/profileSchema.ts` | /perfil redireciona (client-routes.tsx:48); EditUserDialog.tsx:156 |
| `src/pages/magazine/hooks/useMagazineBookmarks.ts` | useMagazineReaderState.ts:217 |
| `src/pages/products/applyVoiceFilters.ts` | voiceFilterDispatch.ts:33 via useGlobalSearch.ts:200 |
| `src/services/quoteItemsReorder.ts` | @deprecated (:4); save transacional useQuoteBuilderState.ts:203-211 |
| `src/types/mockup.ts` | MockupDraftData em hooks/mockup/useMockupDraft.ts:30 |
| `src/utils/security-audit.ts` | grant coberto por baseline/migrations |
