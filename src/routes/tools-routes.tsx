import { readKitEditorKey } from '@/lib/kit-builder/editor-key';
import type { ReactNode } from 'react';
import { Navigate, Route, useLocation, useParams } from 'react-router-dom';
import { DevRoute } from '@/components/layout/DevRoute';
import { lazyWithRetry } from '@/lib/lazyWithRetry';
import { useAuth } from '@/contexts/AuthContext';
import { MagazineErrorBoundary } from '@/pages/magazine/components/MagazineErrorBoundary';
import {
  AdvancedPriceSearchPage,
  BusinessIntelligencePage,
  ClientComparatorPage,
  CoverageInsightsDashboardPage,
  CommercialIntelligencePage,
  DropboxBrowserPage,
  KitBuilderPage,
  MagazineEditorPage,
  MagazineListPage,
  MagazinePrintPage,
  MagazineTemplatesGalleryPage,
  MagicUp,
  MeusKitsPage,
  MockupGenerator,
  MockupHistoryPage,
  PriceSimulatorPage,
  FreightSimulatorPage,
  ProductMatchPage,
  SimuladorWizard,
  StockDashboardPage,
  SimulationPage,
  VisualSearchPage,
} from './lazy-pages';

// Playground de QA do PromoFlix (stream externo de teste) — só em dev.
const PromoFlixPlayground = import.meta.env.DEV
  ? lazyWithRetry(() => import('@/pages/PromoFlixPlayground'))
  : null;

// Erros de render do módulo Revista ficam locais (e viram telemetria magazine_react_error).
function MagazineRoute({ children }: { children: ReactNode }) {
  const { id } = useParams();
  const { pathname } = useLocation();
  return (
    <MagazineErrorBoundary key={pathname} magazineId={id}>
      {children}
    </MagazineErrorBoundary>
  );
}

function KitBuilderRoute() {
  const location = useLocation();
  const { user } = useAuth();
  // Each navigation starts a distinct editor lifetime. In particular,
  // ?kit=A -> /montar-kit -> ?kit=B must not reuse A's autosave id/history.
  // An account switch on the same URL must not keep the previous user's draft.
  // Entradas de etapa gravadas pelo próprio montador mantêm o mesmo editor.
  const editorKey = readKitEditorKey(location.state) ?? location.key;
  return <KitBuilderPage key={`${user?.id ?? 'anonymous'}:${editorKey}`} />;
}

function KitBuilderLegacyRedirect() {
  const { search, hash } = useLocation();
  return <Navigate to={{ pathname: '/montar-kit', search, hash }} replace />;
}

/**
 * Tools routes — simulador, mockup, BI, magic-up, kit builder, dropbox,
 * advanced search and stock.
 *
 * Mounted under ProtectedRoute.
 *
 * Note: /debug/images (OptimizedImageDemo) was intentionally moved to
 * AppRoutes.tsx outside ProtectedRoute so E2E tests and local tooling
 * can access it without authentication.
 */
export const toolsRoutes = (
  <>
    <Route path="/simulador" element={<SimuladorWizard />} />
    <Route path="/simulador-precos" element={<PriceSimulatorPage />} />
    <Route path="/simulador-frete" element={<FreightSimulatorPage />} />
    <Route path="/estoque" element={<StockDashboardPage />} />
    <Route path="/busca-preco" element={<AdvancedPriceSearchPage />} />
    <Route path="/montar-kit" element={<KitBuilderRoute />} />
    <Route path="/kit-builder" element={<KitBuilderLegacyRedirect />} />
    <Route path="/meus-kits" element={<MeusKitsPage />} />
    <Route path="/mockup" element={<Navigate to="/mockup-generator" replace />} />
    <Route path="/gerador-mockup" element={<Navigate to="/mockup-generator" replace />} />
    <Route path="/mockup-generator" element={<MockupGenerator />} />
    <Route path="/mockups/historico" element={<MockupHistoryPage />} />
    <Route path="/magic-up" element={<MagicUp />} />
    <Route path="/inteligencia-comercial" element={<CommercialIntelligencePage />} />
    <Route path="/ferramentas/bi" element={<BusinessIntelligencePage />} />
    <Route path="/ferramentas/bi/comparar" element={<ClientComparatorPage />} />
    <Route path="/match" element={<ProductMatchPage />} />
    <Route path="/dropbox" element={<DropboxBrowserPage />} />
    <Route element={<DevRoute />}>
      <Route path="/simulacao" element={<SimulationPage />} />
    </Route>
    <Route path="/ferramentas/cobertura" element={<CoverageInsightsDashboardPage />} />
    <Route path="/raio-x" element={<VisualSearchPage />} />
    <Route
      path="/magazine"
      element={
        <MagazineRoute>
          <MagazineListPage />
        </MagazineRoute>
      }
    />
    <Route
      path="/magazine/templates"
      element={
        <MagazineRoute>
          <MagazineTemplatesGalleryPage />
        </MagazineRoute>
      }
    />
    <Route
      path="/magazine/:id"
      element={
        <MagazineRoute>
          <MagazineEditorPage />
        </MagazineRoute>
      }
    />
    <Route
      path="/magazine/:id/print"
      element={
        <MagazineRoute>
          <MagazinePrintPage />
        </MagazineRoute>
      }
    />
    {PromoFlixPlayground && (
      <Route path="/promoflix-playground" element={<PromoFlixPlayground />} />
    )}
  </>
);
