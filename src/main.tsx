import './lib/console-filter';
import { createRoot } from 'react-dom/client';
import { HelmetProvider } from 'react-helmet-async';
import { registerServiceWorker, scheduleStaleChunkReload } from '@/lib/sw-register';
import { installGlobalErrorHandlers } from '@/lib/error-reporter';
import { initSentry } from '@/lib/sentry';
import { initNavigationMetrics } from '@/lib/telemetry/navigationMetrics';
import { installSafeToast } from '@/lib/security/safeToast';
import { validateSupabaseConfig } from '@/integrations/supabase/runtime-validator';
import EnhancedErrorBoundary from '@/components/errors/EnhancedErrorBoundary';
import { lazy, Suspense } from 'react';
import LoadingScreen from '@/components/LoadingScreen';
// O <Suspense fallback={<LoadingScreen />}> dentro de App nunca dispara: todo
// boundary sob ele e coberto por um interno (App.tsx:58,67,76 com
// fallback={null} e AppRoutes.tsx:88 com os esqueletos por rota). Carregando
// App sob demanda, o splash cobre o unico trecho que ainda ficava em tela preta:
// o download do proprio chunk do App no primeiro acesso.
const App = lazy(() => import('./App.tsx'));
import './index.css';
import './styles/brand-tokens.css';
import './styles/missing-root-tokens.css';
import './styles/diversity-overrides.css';

validateSupabaseConfig();
initSentry();
initNavigationMetrics();
installGlobalErrorHandlers();
installSafeToast();

// ── Core Web Vitals monitoring (dev only) ─────────────────────────────────────
if (import.meta.env.DEV) {
  import('@/utils/performance-budget').then(({ initPerformanceBudget }) => {
    initPerformanceBudget();
  });
}

// ── Vite chunk-load recovery ─────────────────────────────────────────────────
// When Vercel deploys a new build, old chunk hashes are invalidated.
// Any user who has the app open will fail to lazy-load those stale chunks.
// `vite:preloadError` fires before React can catch it — we reload here
// so the user silently gets the latest version instead of a blank screen.
//
// Cap compartilhado com sw-register/index.html (contador __bare na URL, máx 2
// reloads em 20s, storage-free). O cooldown anterior de 10s em sessionStorage
// permitia 1 reload a cada 10s para sempre enquanto o edge servisse HTML antigo.
// Sem preventDefault: quando o cap estoura o erro segue para lazyWithRetry /
// GlobalCatcher, que mostram a tela de erro estável.
window.addEventListener('vite:preloadError', () => {
  scheduleStaleChunkReload();
});
// ─────────────────────────────────────────────────────────────────────────────

const root = document.getElementById('root');

if (!root) {
  throw new Error('Elemento root nao encontrado no DOM');
}

createRoot(root).render(
  <HelmetProvider>
    <EnhancedErrorBoundary>
      <Suspense fallback={<LoadingScreen />}>
        <App />
      </Suspense>
    </EnhancedErrorBoundary>
  </HelmetProvider>,
);

if (import.meta.env.PROD) {
  registerServiceWorker();
}
