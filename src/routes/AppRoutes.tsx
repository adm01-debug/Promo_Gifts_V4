import { type ReactNode, Suspense, useEffect, useLayoutEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import NProgress from 'nprogress';
import { performanceTracker } from '@/utils/performance';
import { ProtectedRoute } from '@/components/layout/ProtectedRoute';

import { getFallback } from '@/components/layout/SkeletonLoaders';
import { lazyWithRetry } from '@/lib/lazyWithRetry';
import { adminRoutes } from './admin-routes';
import { crmRoutes } from './crm-routes';
import { homeAndClientRoutes, notFoundRoute } from './client-routes';
import { productRoutes } from './product-routes';
import { publicRoutes } from './public-routes';
import { quoteRoutes } from './quote-routes';
import { toolsRoutes } from './tools-routes';

// Dev-only visual harness — não monta em build de produção.
// Suíte versionada em e2e/visual/preview-button.spec.ts e protegida
// pelo gate scripts/check-visual-preview-suite.mjs.
const PreviewButtonHarness = import.meta.env.DEV
  ? lazyWithRetry(() => import('@/pages/__visual/PreviewButtonHarness'))
  : null;
const QuoteViewOrderHarness = import.meta.env.DEV
  ? lazyWithRetry(() => import('@/pages/__visual/QuoteViewOrderHarness'))
  : null;
const QuoteItemsListMobileHarness = import.meta.env.DEV
  ? lazyWithRetry(() => import('@/pages/__visual/QuoteItemsListMobileHarness'))
  : null;
const QuoteItemEditorSheetHarness = import.meta.env.DEV
  ? lazyWithRetry(() => import('@/pages/__visual/QuoteItemEditorSheetHarness'))
  : null;
const QuoteAddProductButtonHarness = import.meta.env.DEV
  ? lazyWithRetry(() => import('@/pages/__visual/QuoteAddProductButtonHarness'))
  : null;
const CalendarHarness = import.meta.env.DEV
  ? lazyWithRetry(() => import('@/pages/__visual/CalendarHarness'))
  : null;
const DatePickerFieldHarness = import.meta.env.DEV
  ? lazyWithRetry(() => import('@/pages/__visual/DatePickerFieldHarness'))
  : null;
const NegotiationMarkupCardHarness = import.meta.env.DEV
  ? lazyWithRetry(() => import('@/pages/__visual/NegotiationMarkupCardHarness'))
  : null;
const QuoteFreightBlockHarness = import.meta.env.DEV
  ? lazyWithRetry(() => import('@/pages/__visual/QuoteFreightBlockHarness'))
  : null;
// Página de QA do OptimizedImage (URLs de teste) — só em dev, como os harnesses.
const OptimizedImageDemo = import.meta.env.DEV
  ? lazyWithRetry(() => import('@/pages/tools/OptimizedImageDemo'))
  : null;

// NProgress configuration
// O template padrão usa role="bar", que não existe em ARIA; a barra é só decorativa.
NProgress.configure({
  showSpinner: false,
  speed: 250,
  minimum: 0.2,
  trickleSpeed: 100,
  barSelector: '.bar',
  template: '<div class="bar" aria-hidden="true"><div class="peg"></div></div>',
});

const AppProviders = lazyWithRetry(() =>
  import('@/components/providers/AppProviders').then((m) => ({ default: m.AppProviders })),
);
const MainLayout = lazyWithRetry(() =>
  import('@/components/layout/MainLayout').then((m) => ({ default: m.MainLayout })),
);

function ProtectedAppLayout() {
  return (
    <AppProviders>
      <MainLayout />
    </AppProviders>
  );
}

function RouteSuspense({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();

  // GUARD: layout effect. Os efeitos do filho (RouteSuspenseDone → done) rodam antes dos do pai;
  // com useEffect aqui, o start vinha depois do done e a barra nunca terminava.
  useLayoutEffect(() => {
    // Start progress and performance tracking on pathname change (navigation)
    NProgress.start();
    performanceTracker.startRouteTransition(pathname);

    // No longer using a fixed delay: we wait for the Suspense to resolve.
    // NProgress.done() should be called when the component is mounted.
    // However, since this is a global wrapper, we'll use a safer approach.
    return () => {
      NProgress.done();
      performanceTracker.endRouteTransition(pathname);
    };
  }, [pathname]);

  return (
    <Suspense
      fallback={<div onAnimationStart={() => NProgress.start()}>{getFallback(pathname)}</div>}
    >
      <RouteSuspenseDone>{children}</RouteSuspenseDone>
    </Suspense>
  );
}

/** Helper to signal completion when Suspense resolves */
function RouteSuspenseDone({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();

  useEffect(() => {
    NProgress.done();
    performanceTracker.endRouteTransition(pathname);
  }, [pathname]);

  return <>{children}</>;
}

/**
 * Top-level route tree.
 *
 * Composition:
 * - `publicRoutes` (login, reset, callback, unauthorized) — no auth required
 * - `debugRoutes` — dev/QA tools, no auth, publicly accessible in all envs
 * - `<ProtectedRoute />` wrapper, with sub-groups inside:
 *   - `productRoutes` — products, filters, novelties, favorites, etc
 *   - `quoteRoutes` — orçamentos
 *   - `adminRoutes` — `/admin/*` (and dev-only nested under `<DevRoute />`)
 *   - `toolsRoutes` — simulador, mockup, BI, magic-up, etc
 *   - `homeAndClientRoutes` — home, dashboard, clientes, redirects
 * - `notFoundRoute` (`*` catch-all) — PÚBLICO, fora do ProtectedRoute,
 *   para que rotas inexistentes mostrem o 404 mesmo sem sessão.
 *   DEVE ser o ÚLTIMO Route (precedência por ordem em react-router-dom).
 */
export function AppRoutes() {
  return (
    <RouteSuspense>
      <Routes>
        {publicRoutes}

        {/* Debug / QA route — sem auth, mas só montada em dev (import.meta.env.DEV).
            Os specs E2E (optimized-image-*.spec.ts, project chromium-public) rodam
            contra o dev server; em build de produção a rota cai no 404. */}
        {OptimizedImageDemo && <Route path="/debug/images" element={<OptimizedImageDemo />} />}

        {/* Dev-only visual regression harness — não monta em produção */}
        {PreviewButtonHarness && (
          <Route path="/__visual/preview-button" element={<PreviewButtonHarness />} />
        )}
        {QuoteViewOrderHarness && (
          <Route path="/__visual/quote-view-order" element={<QuoteViewOrderHarness />} />
        )}
        {QuoteItemsListMobileHarness && (
          <Route
            path="/__visual/quote-items-list-mobile"
            element={<QuoteItemsListMobileHarness />}
          />
        )}
        {QuoteItemEditorSheetHarness && (
          <Route
            path="/__visual/quote-item-editor-sheet"
            element={<QuoteItemEditorSheetHarness />}
          />
        )}
        {QuoteAddProductButtonHarness && (
          <Route
            path="/__visual/quote-add-product-button"
            element={<QuoteAddProductButtonHarness />}
          />
        )}
        {CalendarHarness && <Route path="/__visual/calendar" element={<CalendarHarness />} />}
        {DatePickerFieldHarness && (
          <Route path="/__visual/date-picker-field" element={<DatePickerFieldHarness />} />
        )}
        {NegotiationMarkupCardHarness && (
          <Route
            path="/__visual/negotiation-markup-card"
            element={<NegotiationMarkupCardHarness />}
          />
        )}
        {QuoteFreightBlockHarness && (
          <Route path="/__visual/quote-freight-block" element={<QuoteFreightBlockHarness />} />
        )}

        <Route element={<ProtectedRoute />}>
          <Route element={<ProtectedAppLayout />}>
            {productRoutes}
            {quoteRoutes}
            {crmRoutes}
            {adminRoutes}
            {toolsRoutes}
            {homeAndClientRoutes}
          </Route>
        </Route>

        {notFoundRoute}
      </Routes>
    </RouteSuspense>
  );
}
