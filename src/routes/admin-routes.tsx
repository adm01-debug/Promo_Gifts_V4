import { Navigate, Route } from 'react-router-dom';
import { AdminRoute } from '@/components/layout/AdminRoute';
import { DevRoute } from '@/components/layout/DevRoute';
import { DeprecatedRoute } from '@/components/layout/DeprecatedRoute';
import {
  AdminAiUsagePage,
  AdminClientPerformancePage,
  AdminCadastrosPage,
  AdminColaboradoresPage,
  AdminConexoesPage,
  AdminConexoesStatusPage,
  AdminCrmSellerLinksPage,
  AdminDatasComemorativasPage,
  AdminDescontinuadosPage,
  AdminDadosBackendPage,
  AdminDesignTokensPage,
  AdminDiagnosticosPage,
  AdminExternalDbPage,
  AdminFreteSettingsPage,
  AdminInfraOpsPage,
  AdminLoginAttemptsPage,
  AdminSessionsPage,
  AdminMigracaoPapeisPage,
  AdminProductFormPage,
  AdminProdutosSemFotoPage,
  AdminTagsAutomaticasPage,
  AdminGruposSimilaresPage,
  AdminFaqsPage,
  AdminPromoverUsuarioPage,
  AdminPromptsIAPage,
  AdminRbacRoutesPage,
  AdminSegurancaAcessoPage,
  AdminSegurancaChavesPage,
  AdminSegurancaPage,
  AdminTelemetriaPage,
  EmaHealthPage,
  AdminV4CallbacksPage,
  AdminUsoCatalogoPage,
  AdminUsuariosPage,
  DiscountRequestDetailPage,
  DiscountApprovalsPage,
  AdminVideoVariantsPage,
  AdminWorkflowsPage,
  DevChallengeExamplesPage,
  ExternalDatabaseTest,
  KitTemplatesAdminPage,
  KitTemplatesMetricsPage,
  OwnershipAuditAdminPage,
  PermissionsPage,
  PriceFreshnessSettingsPage,
  IntelligenceBadgeSettingsPage,
  QAPage,
  RateLimitDashboard,
  RlsDenialsAdminPage,
  RolePermissionsPage,
  RolesPage,
  SellerDiscountLimitsAdminPage,
  AuditSuitePage,
  SidebarQAPage,
  StorageTestPage,
  AdminCloudflareImagesPage,
  AdminEmbalagensPage,
  AdminEmbalagensFerramentasPage,
  AdminSaudeBancoPage,
  SystemStatusPage,
  TrendsPage,
  ObservabilityDashboardPage,
  AdminAlertasPage,
  AdminExperienciaUsuarioPage,
  AdminSeoCatalogoPage,
  RupturePurchasePlanPage,
  AdminNovidadesPipelinePage,
  AdminSaudeFiscalPage,
  AdminPromessasFornecedorPage,
  AdminCurvaAbcPage,
  AdminFilaImagensAsiaPage,
  AdminCategoriaRevisarPage,
} from './lazy-pages';

/**
 * Admin routes — supervisor + dev (gestão de negócio).
 *
 * Wrapped in `<AdminRoute />`. Internally, dev-only pages (telemetria,
 * conexões, secrets, MCP, audit técnico, prompts IA) are wrapped in
 * `<DevRoute />` for elevated permission gating.
 *
 * Mounted under ProtectedRoute.
 */
export const adminRoutes = (
  <>
    <Route path="/tendencias" element={<TrendsPage />} />
    <Route element={<AdminRoute />}>
      <Route path="/admin" element={<Navigate to="/admin/usuarios" replace />} />
      <Route path="/admin/usuarios" element={<AdminUsuariosPage />} />
      <Route path="/admin/usuarios/promover" element={<AdminPromoverUsuarioPage />} />
      <Route path="/admin/vinculos-vendedor-crm" element={<AdminCrmSellerLinksPage />} />
      <Route path="/admin/limites-desconto" element={<SellerDiscountLimitsAdminPage />} />
      <Route path="/admin/rls-denials" element={<RlsDenialsAdminPage />} />
      <Route path="/admin/auditoria-propriedade" element={<OwnershipAuditAdminPage />} />
      <Route path="/admin/cadastros" element={<AdminCadastrosPage />} />
      <Route path="/admin/colaboradores" element={<AdminColaboradoresPage />} />
      <Route path="/admin/produtos-sem-foto" element={<AdminProdutosSemFotoPage />} />
      <Route path="/admin/tags-automaticas" element={<AdminTagsAutomaticasPage />} />
      <Route path="/admin/grupos-similares" element={<AdminGruposSimilaresPage />} />
      <Route path="/admin/faqs" element={<AdminFaqsPage />} />
      <Route path="/admin/descontinuados" element={<AdminDescontinuadosPage />} />
      <Route path="/admin/cadastros/produto/:id" element={<AdminProductFormPage />} />
      <Route path="/admin/frete" element={<AdminFreteSettingsPage />} />
      <Route path="/admin/permissoes" element={<PermissionsPage />} />
      <Route path="/admin/roles" element={<RolesPage />} />
      <Route path="/admin/role-permissoes" element={<RolePermissionsPage />} />
      <Route path="/admin/video-variantes" element={<AdminVideoVariantsPage />} />
      <Route path="/admin/kit-templates" element={<KitTemplatesAdminPage />} />
      <Route path="/admin/kit-templates/metricas" element={<KitTemplatesMetricsPage />} />
      <Route path="/admin/embalagens" element={<AdminEmbalagensPage />} />
      <Route path="/admin/embalagens/ferramentas" element={<AdminEmbalagensFerramentasPage />} />
      <Route path="/admin/uso-do-catalogo" element={<AdminUsoCatalogoPage />} />
      <Route path="/admin/datas-comemorativas" element={<AdminDatasComemorativasPage />} />
      <Route path="/admin/aprovacoes-desconto" element={<DiscountApprovalsPage />} />
      <Route
        path="/admin/aprovacoes-desconto"
        element={<Navigate to="/admin/usuarios?tab=discounts" replace />}
      />
      <Route path="/admin/aprovacoes-desconto/:id" element={<DiscountRequestDetailPage />} />
      <Route path="/admin/alertas" element={<AdminAlertasPage />} />

      {/* Oito telas que chegaram completas (página, hook, teste e migration) mas
          perderam a <Route> em merges "main wins": o import ficou, a rota não.
          Sem elas o painel não alcançava /admin/seo-catalogo (#4756),
          /admin/experiencia-usuario (#4749), /admin/plano-compra-ruptura (#4758),
          /admin/novidades-pipeline (#4759), /admin/saude-fiscal (#4761),
          /admin/promessas-fornecedor (#4765), /admin/curva-abc (#4490) nem
          /admin/fila-imagens-asia (#4497). */}
      <Route path="/admin/experiencia-usuario" element={<AdminExperienciaUsuarioPage />} />
      <Route path="/admin/seo-catalogo" element={<AdminSeoCatalogoPage />} />
      <Route path="/admin/plano-compra-ruptura" element={<RupturePurchasePlanPage />} />
      <Route path="/admin/novidades-pipeline" element={<AdminNovidadesPipelinePage />} />
      <Route path="/admin/saude-fiscal" element={<AdminSaudeFiscalPage />} />
      <Route path="/admin/promessas-fornecedor" element={<AdminPromessasFornecedorPage />} />
      <Route path="/admin/curva-abc" element={<AdminCurvaAbcPage />} />
      <Route path="/admin/fila-imagens-asia" element={<AdminFilaImagensAsiaPage />} />

      {/* Dez telas que chegaram completas (página, hook, teste e, quando havia,
          migration) mas perderam a <Route> em merges "main wins": o import ficou
          em lazy-pages, a rota não. Sem elas o painel não alcançava nenhuma
          destas URLs, embora a sidebar e a matriz de RBAC já as citem. */}
      <Route path="/admin/alertas" element={<AdminAlertasPage />} />
      <Route path="/admin/experiencia-usuario" element={<AdminExperienciaUsuarioPage />} />
      <Route path="/admin/seo-catalogo" element={<AdminSeoCatalogoPage />} />
      <Route path="/admin/plano-compra-ruptura" element={<RupturePurchasePlanPage />} />
      <Route path="/admin/novidades-pipeline" element={<AdminNovidadesPipelinePage />} />
      <Route path="/admin/saude-fiscal" element={<AdminSaudeFiscalPage />} />
      <Route path="/admin/promessas-fornecedor" element={<AdminPromessasFornecedorPage />} />
      <Route path="/admin/curva-abc" element={<AdminCurvaAbcPage />} />
      <Route path="/admin/fila-imagens-asia" element={<AdminFilaImagensAsiaPage />} />
      <Route path="/admin/categoria-a-revisar" element={<AdminCategoriaRevisarPage />} />

      <Route
        path="/admin/performance"
        element={
          <DeprecatedRoute
            message="O módulo de Performance foi descontinuado. Use o BI Comercial para análises."
            redirectTo="/ferramentas/bi"
          />
        }
      />
      <Route path="/admin/dados-backend" element={<AdminDadosBackendPage />} />
      <Route
        path="/admin/performance-comercial"
        element={
          <DeprecatedRoute
            message="O módulo de Performance Comercial foi descontinuado. Use o BI Comercial para análises."
            redirectTo="/ferramentas/bi"
          />
        }
      />
      <Route
        path="/admin/comissoes"
        element={
          <DeprecatedRoute
            message="O módulo de Comissões foi descontinuado nesta plataforma."
            redirectTo="/admin/usuarios"
          />
        }
      />
    </Route>

    {/* DEV-ONLY — páginas técnicas com risco elevado (telemetria, conexões, secrets, MCP, audit técnico, prompts IA) */}
    <Route element={<DevRoute />}>
      <Route path="/admin/seguranca" element={<AdminSegurancaPage />} />
      <Route path="/admin/seguranca-acesso" element={<AdminSegurancaAcessoPage />} />
      <Route path="/admin/seguranca/chaves" element={<AdminSegurancaChavesPage />} />
      <Route path="/admin/seguranca/exemplos-challenge" element={<DevChallengeExamplesPage />} />
      <Route path="/admin/seguranca/migracao-papeis" element={<AdminMigracaoPapeisPage />} />
      <Route path="/admin/prompts-ia" element={<AdminPromptsIAPage />} />
      <Route path="/admin/validade-precos" element={<PriceFreshnessSettingsPage />} />
      <Route path="/admin/badges-inteligencia" element={<IntelligenceBadgeSettingsPage />} />
      <Route path="/admin/telemetria" element={<AdminTelemetriaPage />} />
      <Route path="/admin/diagnosticos" element={<AdminDiagnosticosPage />} />
      <Route path="/admin/ema-health" element={<EmaHealthPage />} />
      <Route path="/admin/v4-callbacks" element={<AdminV4CallbacksPage />} />

      <Route path="/admin/design-tokens" element={<AdminDesignTokensPage />} />
      <Route path="/admin/client-performance" element={<AdminClientPerformancePage />} />
      <Route path="/admin/rate-limit" element={<RateLimitDashboard />} />
      <Route path="/admin/workflows" element={<AdminWorkflowsPage />} />
      <Route path="/admin/login-attempts" element={<AdminLoginAttemptsPage />} />
      <Route path="/admin/sessoes" element={<AdminSessionsPage />} />
      <Route path="/admin/external-db" element={<AdminExternalDbPage />} />
      <Route path="/admin/consumo-ia" element={<AdminAiUsagePage />} />
      <Route path="/admin/conexoes" element={<AdminConexoesPage />} />
      <Route path="/admin/conexoes/status" element={<AdminConexoesStatusPage />} />
      <Route path="/admin/status" element={<SystemStatusPage />} />
      <Route path="/external-db-test" element={<ExternalDatabaseTest />} />
      <Route path="/admin/rbac-rotas" element={<AdminRbacRoutesPage />} />
      <Route path="/admin/storage-test" element={<StorageTestPage />} />
      <Route path="/admin/qa" element={<QAPage />} />
      <Route path="/admin/qa/sidebar" element={<SidebarQAPage />} />
      <Route path="/admin/audit-suite" element={<AuditSuitePage />} />
      <Route path="/admin/observabilidade" element={<ObservabilityDashboardPage />} />
      <Route path="/admin/infra-ops" element={<AdminInfraOpsPage />} />
      <Route path="/admin/cloudflare-images" element={<AdminCloudflareImagesPage />} />
      <Route path="/admin/saude-banco" element={<AdminSaudeBancoPage />} />
    </Route>
  </>
);
