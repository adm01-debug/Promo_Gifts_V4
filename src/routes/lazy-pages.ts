/**
 * Centralized lazy-loaded page imports.
 *
 * All page components are loaded via lazyWithRetry for code-splitting and
 * resilient fetch retry on network failures.
 *
 * Organized by area for navigability.
 */
import { lazyWithRetry } from '@/lib/lazyWithRetry';

// ─────────────────────────────────────────────────────────────────
// Auth
// ─────────────────────────────────────────────────────────────────
export const Auth = lazyWithRetry(() => import('@/pages/auth/Auth'));
export const Unauthorized = lazyWithRetry(() =>
  import('@/components/access/UnauthorizedPage').then((m) => ({ default: m.UnauthorizedPage })),
);
export const ResetPassword = lazyWithRetry(() => import('@/pages/auth/ResetPassword'));
export const ForgotPasswordConfirmation = lazyWithRetry(
  () => import('@/pages/auth/ForgotPasswordConfirmation'),
);
export const SSOCallbackPage = lazyWithRetry(() => import('@/pages/auth/SSOCallbackPage'));
export const TermsPage = lazyWithRetry(() => import('@/pages/auth/TermsPage'));
export const PrivacyPage = lazyWithRetry(() => import('@/pages/auth/PrivacyPage'));

// ─────────────────────────────────────────────────────────────────
// Home / Dashboard / Misc
// ─────────────────────────────────────────────────────────────────
export const Index = lazyWithRetry(() => import('@/pages/Index'));
export const NotFound = lazyWithRetry(() => import('@/pages/NotFound'));
export const CustomizableDashboard = lazyWithRetry(() => import('@/pages/CustomizableDashboard'));
export const ProfilePage = lazyWithRetry(() => import('@/pages/profile/ProfilePage'));

// ─────────────────────────────────────────────────────────────────
// Products
// ─────────────────────────────────────────────────────────────────
export const ProductDetail = lazyWithRetry(() => import('@/pages/products/ProductDetail'));
export const FiltersPage = lazyWithRetry(() => import('@/pages/products/FiltersPage'));
export const NoveltiesPage = lazyWithRetry(() => import('@/pages/products/NoveltiesPage'));
export const ReplenishmentsPage = lazyWithRetry(
  () => import('@/pages/products/ReplenishmentsPage'),
);
export const FavoritesPage = lazyWithRetry(() => import('@/pages/products/FavoritesPage'));
export const SellerCartsPage = lazyWithRetry(() => import('@/pages/products/SellerCartsPage'));
export const CartsListPage = lazyWithRetry(() => import('@/pages/products/CartsListPage'));
export const ComparePage = lazyWithRetry(() => import('@/pages/products/ComparePage'));
export const CollectionsPage = lazyWithRetry(
  () => import('@/pages/collections/CollectionsHubPage'),
);
export const CollectionDetailPage = lazyWithRetry(
  () => import('@/pages/collections/CollectionDetailPage'),
);
export const B2bCollectionDetailPage = lazyWithRetry(
  () => import('@/pages/collections/B2bCollectionDetailPage'),
);

// ─────────────────────────────────────────────────────────────────
// Quotes
// ─────────────────────────────────────────────────────────────────

export const QuotesListPage = lazyWithRetry(() => import('@/pages/quotes/QuotesListPage'));
export const QuotesDashboardPage = lazyWithRetry(
  () => import('@/pages/quotes/QuotesDashboardPage'),
);
export const QuoteBuilderPage = lazyWithRetry(() => import('@/pages/quotes/QuoteBuilderPage'));
export const QuoteViewPage = lazyWithRetry(() => import('@/pages/quotes/QuoteViewPage'));
export const OrderViewPage = lazyWithRetry(() => import('@/pages/orders/OrderViewPage'));
export const QuotesKanbanPage = lazyWithRetry(() => import('@/pages/quotes/QuotesKanbanPage'));
export const QuoteTemplatesPage = lazyWithRetry(() => import('@/pages/quotes/QuoteTemplatesPage'));
export const FollowUpsPage = lazyWithRetry(() => import('@/pages/quotes/FollowUpsPage'));

// ─────────────────────────────────────────────────────────────────
// CRM interno (negócios — substituto do Bitrix24)
// ─────────────────────────────────────────────────────────────────
export const CrmDealsPage = lazyWithRetry(() => import('@/pages/crm/CrmDealsPage'));
export const CrmDealDetailPage = lazyWithRetry(() => import('@/pages/crm/CrmDealDetailPage'));

// ─────────────────────────────────────────────────────────────────
// Admin (supervisor + dev)
// ─────────────────────────────────────────────────────────────────
export const AdminUsuariosPage = lazyWithRetry(() => import('@/pages/admin/AdminUsuariosPage'));
export const DiscountRequestDetailPage = lazyWithRetry(
  () => import('@/pages/admin/DiscountRequestDetailPage'),
);

export const AdminProdutosSemFotoPage = lazyWithRetry(
  () => import('@/pages/admin/AdminProdutosSemFotoPage'),
);
export const AdminTagsAutomaticasPage = lazyWithRetry(
  () => import('@/pages/admin/AdminTagsAutomaticasPage'),
);
export const AdminGruposSimilaresPage = lazyWithRetry(
  () => import('@/pages/admin/AdminGruposSimilaresPage'),
);
export const AdminFaqsPage = lazyWithRetry(() => import('@/pages/admin/AdminFaqsPage'));
export const AdminPromoverUsuarioPage = lazyWithRetry(
  () => import('@/pages/admin/AdminPromoverUsuarioPage'),
);
export const AdminSegurancaPage = lazyWithRetry(() => import('@/pages/admin/AdminSegurancaPage'));
export const AdminCadastrosPage = lazyWithRetry(() => import('@/pages/admin/AdminCadastrosPage'));
export const AdminColaboradoresPage = lazyWithRetry(
  () => import('@/pages/admin/AdminColaboradoresPage'),
);
export const AdminDescontinuadosPage = lazyWithRetry(
  () => import('@/pages/admin/AdminDescontinuadosPage'),
);
export const AdminFreteSettingsPage = lazyWithRetry(
  () => import('@/pages/admin/AdminFreteSettingsPage'),
);
export const AdminPromptsIAPage = lazyWithRetry(() => import('@/pages/admin/AdminPromptsIAPage'));
export const AdminProductFormPage = lazyWithRetry(
  () => import('@/pages/admin/AdminProductFormPage'),
);
export const AdminTelemetriaPage = lazyWithRetry(() => import('@/pages/admin/AdminTelemetriaPage'));
export const AdminUsoCatalogoPage = lazyWithRetry(
  () => import('@/pages/admin/AdminUsoCatalogoPage'),
);
export const EmaHealthPage = lazyWithRetry(() => import('@/pages/admin/EmaHealthPage'));
export const AdminV4CallbacksPage = lazyWithRetry(
  () => import('@/pages/admin/AdminV4CallbacksPage'),
);

export const AdminClientPerformancePage = lazyWithRetry(
  () => import('@/pages/admin/AdminClientPerformancePage'),
);
export const AdminCrmSellerLinksPage = lazyWithRetry(
  () => import('@/pages/admin/AdminCrmSellerLinksPage'),
);
export const AdminCurvaAbcPage = lazyWithRetry(() => import('@/pages/admin/AdminCurvaAbcPage'));
export const AdminDesignTokensPage = lazyWithRetry(
  () => import('@/pages/admin/AdminDesignTokensPage'),
);
export const AdminTemasPage = lazyWithRetry(() => import('@/pages/admin/AdminTemasPage'));
export const AdminWorkflowsPage = lazyWithRetry(() => import('@/pages/admin/AdminWorkflowsPage'));
export const AdminLoginAttemptsPage = lazyWithRetry(
  () => import('@/pages/admin/AdminLoginAttemptsPage'),
);
export const AdminSessionsPage = lazyWithRetry(() => import('@/pages/admin/AdminSessionsPage'));
export const AdminDiagnosticosPage = lazyWithRetry(
  () => import('@/pages/admin/AdminDiagnosticosPage'),
);
export const AdminDadosBackendPage = lazyWithRetry(
  () => import('@/pages/admin/AdminDadosBackendPage'),
);
export const AdminExternalDbPage = lazyWithRetry(() => import('@/pages/admin/AdminExternalDbPage'));
export const AdminVideoVariantsPage = lazyWithRetry(
  () => import('@/pages/admin/AdminVideoVariantsPage'),
);
export const AdminAiUsagePage = lazyWithRetry(() => import('@/pages/admin/AdminAiUsagePage'));
export const AdminEmbalagensPage = lazyWithRetry(() => import('@/pages/admin/AdminEmbalagensPage'));
export const AdminEmbalagensFerramentasPage = lazyWithRetry(
  () => import('@/pages/admin/AdminEmbalagensFerramentasPage'),
);
export const AdminDatasComemorativasPage = lazyWithRetry(
  () => import('@/pages/admin/AdminDatasComemorativasPage'),
);
export const KitTemplatesAdminPage = lazyWithRetry(
  () => import('@/pages/admin/KitTemplatesAdminPage'),
);
export const KitQuantityDiscountsPage = lazyWithRetry(
  () => import('@/pages/admin/KitQuantityDiscountsPage'),
);
export const KitTemplatesMetricsPage = lazyWithRetry(
  () => import('@/pages/admin/KitTemplatesMetricsPage'),
);
export const PriceFreshnessSettingsPage = lazyWithRetry(
  () => import('@/pages/admin/PriceFreshnessSettings'),
);
export const IntelligenceBadgeSettingsPage = lazyWithRetry(
  () => import('@/pages/admin/IntelligenceBadgeSettingsPage'),
);
export const AdminSegurancaAcessoPage = lazyWithRetry(
  () => import('@/pages/admin/AdminSegurancaAcessoPage'),
);
export const AdminSegurancaChavesPage = lazyWithRetry(
  () => import('@/pages/admin/AdminSegurancaChavesPage'),
);
export const DevChallengeExamplesPage = lazyWithRetry(
  () => import('@/pages/admin/DevChallengeExamplesPage'),
);
export const AdminMigracaoPapeisPage = lazyWithRetry(
  () => import('@/pages/admin/AdminMigracaoPapeisPage'),
);
export const AdminConexoesPage = lazyWithRetry(() => import('@/pages/admin/AdminConexoesPage'));
export const AdminConexoesStatusPage = lazyWithRetry(
  () => import('@/pages/admin/AdminConexoesStatusPage'),
);
export const ObservabilityDashboardPage = lazyWithRetry(
  () => import('@/pages/admin/ObservabilityDashboard'),
);
export const AdminInfraOpsPage = lazyWithRetry(() => import('@/pages/admin/AdminInfraOpsPage'));
export const AdminRbacRoutesPage = lazyWithRetry(() => import('@/pages/admin/AdminRbacRoutesPage'));
export const SellerDiscountLimitsAdminPage = lazyWithRetry(
  () => import('@/pages/admin/SellerDiscountLimitsAdminPage'),
);
export const DiscountApprovalsPage = lazyWithRetry(
  () => import('@/pages/admin/DiscountApprovalsPage'),
);
export const RlsDenialsAdminPage = lazyWithRetry(() => import('@/pages/admin/RlsDenialsAdminPage'));
export const MfaPendenciasPage = lazyWithRetry(() => import('@/pages/admin/MfaPendenciasPage'));
export const OwnershipAuditAdminPage = lazyWithRetry(
  () => import('@/pages/admin/OwnershipAuditAdminPage'),
);
export const StorageTestPage = lazyWithRetry(() => import('@/pages/admin/StorageTestPage'));
export const AdminCloudflareImagesPage = lazyWithRetry(
  () => import('@/pages/admin/AdminCloudflareImagesPage'),
);
export const AdminSaudeBancoPage = lazyWithRetry(() => import('@/pages/admin/AdminSaudeBancoPage'));

// ─────────────────────────────────────────────────────────────────
// Tools
// ─────────────────────────────────────────────────────────────────
export const SimuladorWizard = lazyWithRetry(() => import('@/pages/tools/SimuladorWizard'));
export const MockupGenerator = lazyWithRetry(() => import('@/pages/mockups/MockupGenerator'));
export const MagicUp = lazyWithRetry(() => import('@/pages/tools/MagicUp'));
export const PriceSimulatorPage = lazyWithRetry(() => import('@/pages/tools/PriceSimulatorPage'));
export const FreightSimulatorPage = lazyWithRetry(
  () => import('@/pages/freight/FreightSimulatorPage'),
);
export const StockDashboardPage = lazyWithRetry(() => import('@/pages/admin/StockDashboardPage'));
export const AdvancedPriceSearchPage = lazyWithRetry(
  () => import('@/pages/tools/AdvancedPriceSearchPage'),
);
export const KitBuilderPage = lazyWithRetry(() => import('@/pages/kit-builder/KitBuilderPage'));
export const MeusKitsPage = lazyWithRetry(() => import('@/pages/kit-builder/KitLibraryPage'));
export const MockupHistoryPage = lazyWithRetry(() => import('@/pages/mockups/MockupHistoryPage'));
export const DropboxBrowserPage = lazyWithRetry(() => import('@/pages/tools/DropboxBrowserPage'));
export const CommercialIntelligencePage = lazyWithRetry(
  () => import('@/pages/bi/CommercialIntelligencePage'),
);
export const ProductMatchPage = lazyWithRetry(() => import('@/pages/products/ProductMatchPage'));
export const BusinessIntelligencePage = lazyWithRetry(
  () => import('@/pages/bi/BusinessIntelligencePage'),
);
export const ClientComparatorPage = lazyWithRetry(
  () => import('@/pages/clients/ClientComparatorPage'),
);
export const SimulationPage = lazyWithRetry(() => import('@/pages/Simulation'));
export const CoverageInsightsDashboardPage = lazyWithRetry(
  () => import('@/pages/tools/CoverageInsightsDashboardPage'),
);
export const VisualSearchPage = lazyWithRetry(() => import('@/pages/tools/VisualSearchPage'));

// ─────────────────────────────────────────────────────────────────
// Magazine (revistas de produtos)
// ─────────────────────────────────────────────────────────────────
export const MagazineListPage = lazyWithRetry(() => import('@/pages/magazine/MagazineListPage'));
export const MagazineEditorPage = lazyWithRetry(
  () => import('@/pages/magazine/MagazineEditorPage'),
);
export const MagazinePrintPage = lazyWithRetry(() => import('@/pages/magazine/MagazinePrintPage'));
export const QuoteApprovalPage = lazyWithRetry(() => import('@/pages/public/QuoteApprovalPage'));
export const PublicMagazineView = lazyWithRetry(
  () => import('@/pages/magazine/PublicMagazineView'),
);
// Link da revista por cliente (/r/:code) — registra quem abriu.
export const RecipientMagazineView = lazyWithRetry(
  () => import('@/pages/magazine/RecipientMagazineView'),
);
// N02 — portal público de aprovação de orçamento (sem login).
export const PublicQuoteApprovalPage = lazyWithRetry(
  () => import('@/pages/quotes/PublicQuoteApprovalPage'),
);
// Kit compartilhado por token (/kit/:token) — sem login, só leitura.
export const AdminPortaoPublicacaoPage = lazyWithRetry(
  () => import('@/pages/admin/AdminPortaoPublicacaoPage'),
);

export const PublicKitPage = lazyWithRetry(() => import('@/pages/kits/PublicKitPage'));
export const PublicCollectionPage = lazyWithRetry(
  () => import('@/pages/collections/PublicCollectionPage'),
);
export const MagazineTemplatesGalleryPage = lazyWithRetry(
  () => import('@/pages/magazine/templates-gallery/MagazineTemplatesGalleryPage'),
);

// ─────────────────────────────────────────────────────────────────
// Clients (CRM)
// ─────────────────────────────────────────────────────────────────
export const ClientsPage = lazyWithRetry(() => import('@/pages/clients/ClientsPage'));
export const ClientDetailPage = lazyWithRetry(() => import('@/pages/clients/ClientDetailPage'));

// ─────────────────────────────────────────────────────────────────
// Analytics
// ─────────────────────────────────────────────────────────────────
export const TrendsPage = lazyWithRetry(() => import('@/pages/bi/TrendsPage'));

// ─────────────────────────────────────────────────────────────────
// System (dev-only)
// ─────────────────────────────────────────────────────────────────
export const SystemStatusPage = lazyWithRetry(() => import('@/pages/system/SystemStatusPage'));
export const RateLimitDashboard = lazyWithRetry(
  () => import('@/pages/system/RateLimitDashboardPage'),
);
export const ExternalDatabaseTest = lazyWithRetry(
  () => import('@/pages/system/ExternalDatabaseTest'),
);

// ─────────────────────────────────────────────────────────────────
// Roles & Permissions (admin)
// ─────────────────────────────────────────────────────────────────
export const PermissionsPage = lazyWithRetry(() => import('@/pages/admin/PermissionsPage'));
export const RolesPage = lazyWithRetry(() => import('@/pages/admin/RolesPage'));
export const RolePermissionsPage = lazyWithRetry(() => import('@/pages/admin/RolePermissionsPage'));

// ─────────────────────────────────────────────────────────────────
// QA / Internal
// ─────────────────────────────────────────────────────────────────
export const QAPage = lazyWithRetry(() => import('@/pages/QAPage'));
export const SidebarQAPage = lazyWithRetry(() => import('@/pages/SidebarQAPage'));
export const AuditSuitePage = lazyWithRetry(() => import('@/components/audit/AuditReport'));

export const CommemorativeCalendarPage = lazyWithRetry(
  () => import('@/pages/CommemorativeCalendarPage'),
);

// ─────────────────────────────────────────────────────────────────
// Admin (supervisor + dev)
// ─────────────────────────────────────────────────────────────────

export const AdminAlertasPage = lazyWithRetry(() => import('@/pages/admin/AdminAlertasPage'));

export const AdminExperienciaUsuarioPage = lazyWithRetry(
  () => import('@/pages/admin/AdminExperienciaUsuarioPage'),
);

export const AdminSeoCatalogoPage = lazyWithRetry(
  () => import('@/pages/admin/AdminSeoCatalogoPage'),
);

export const RupturePurchasePlanPage = lazyWithRetry(
  () => import('@/pages/admin/RupturePurchasePlanPage'),
);

export const AdminNovidadesPipelinePage = lazyWithRetry(
  () => import('@/pages/admin/AdminNovidadesPipelinePage'),
);

export const AdminSaudeFiscalPage = lazyWithRetry(
  () => import('@/pages/admin/AdminSaudeFiscalPage'),
);

export const AdminPromessasFornecedorPage = lazyWithRetry(
  () => import('@/pages/admin/AdminPromessasFornecedorPage'),
);

export const AdminFilaImagensAsiaPage = lazyWithRetry(
  () => import('@/pages/admin/AdminFilaImagensAsiaPage'),
);

export const AdminCategoriaRevisarPage = lazyWithRetry(
  () => import('@/pages/admin/AdminCategoriaRevisarPage'),
);
