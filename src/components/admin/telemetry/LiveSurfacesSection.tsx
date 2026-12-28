/**
 * Seção "ao vivo" da página de telemetria: os painéis que o
 * `AdminTelemetriaPage` não tem espaço para montar direto.
 *
 * Três leem amostras in-memory da sessão atual (invokeEdgeSafe, alertas de
 * bridge e bridges por endpoint). Os dois últimos — banner e cards de falha de
 * plataforma — leem a janela de métricas do `external-db-bridge` e vieram da
 * branch `salvo/codex-fix-gate1-kit-pdf-types-261109-2252`: os hooks deles já
 * estavam na main (`usePlatformFailureMetrics`, `usePlatformFailureAlert`) e
 * nenhuma tela os consumia.
 *
 * Existe como componente próprio, e não inline na página, porque
 * `AdminTelemetriaPage.tsx` já está acima do limite de 500 linhas do
 * `check-file-size-baseline` e não pode crescer: montar os dois cards novos de
 * bridge direto na página estouraria o gate. Agrupá-los aqui com o painel de
 * edge invokes, que é da mesma natureza, deixou a página MENOR do que era.
 *
 * Cada painel mantém o próprio SectionErrorBoundary: um que quebre não derruba
 * os outros dois.
 */
import { lazy, Suspense } from 'react';
import { SectionErrorBoundary } from '@/components/errors/SectionErrorBoundary';
import { BannerSkeleton, CardSkeleton } from '@/pages/admin/telemetry/TelemetrySkeletons';

const EdgeInvokeLivePanel = lazy(() =>
  import('@/components/admin/telemetry/EdgeInvokeLivePanel').then((m) => ({
    default: m.EdgeInvokeLivePanel,
  })),
);
const BridgeAlertsCard = lazy(() =>
  import('@/components/admin/telemetry/BridgeAlertsCard').then((m) => ({
    default: m.BridgeAlertsCard,
  })),
);
const BridgesLiveCard = lazy(() =>
  import('@/components/admin/telemetry/BridgesLiveCard').then((m) => ({
    default: m.BridgesLiveCard,
  })),
);
const PlatformFailureAlertBanner = lazy(() =>
  import('@/components/admin/telemetry/PlatformFailureAlertBanner').then((m) => ({
    default: m.PlatformFailureAlertBanner,
  })),
);
const PlatformFailureCards = lazy(() =>
  import('@/components/admin/telemetry/PlatformFailureCards').then((m) => ({
    default: m.PlatformFailureCards,
  })),
);

const LongTaskWatchdogCard = lazy(() =>
  import('@/components/admin/telemetry/LongTaskWatchdogCard').then((m) => ({
    default: m.LongTaskWatchdogCard,
  })),
);

const RecurringErrorsCard = lazy(() =>
  import('@/components/admin/telemetry/RecurringErrorsCard').then((m) => ({
    default: m.RecurringErrorsCard,
  })),
);

const FreightPlanTelemetryCard = lazy(() =>
  import('@/components/admin/telemetry/FreightPlanTelemetryCard').then((m) => ({
    default: m.FreightPlanTelemetryCard,
  })),
);

export function LiveSurfacesSection() {
  return (
    <>
      {/* Onda 21 — Painel live in-memory da superfície invokeEdgeSafe (sessão atual) */}
      <SectionErrorBoundary section="telemetry.EdgeInvokeLivePanel" label="edge invokes ao vivo">
        <Suspense fallback={<CardSkeleton height={360} label="Carregando edge invokes live" />}>
          <EdgeInvokeLivePanel />
        </Suspense>
      </SectionErrorBoundary>

      {/* Alertas configuráveis das bridges (p95 / payload) sobre as amostras da sessão */}
      <SectionErrorBoundary section="telemetry.BridgeAlertsCard" label="alertas das bridges">
        <Suspense fallback={<BannerSkeleton />}>
          <BridgeAlertsCard />
        </Suspense>
      </SectionErrorBoundary>

      {/* Bridges ao vivo — por endpoint+operação, bytes de payload e drill-down por request-id */}
      <SectionErrorBoundary section="telemetry.BridgesLiveCard" label="bridges ao vivo">
        <Suspense fallback={<CardSkeleton height={360} label="Carregando bridges ao vivo" />}>
          <BridgesLiveCard />
        </Suspense>
      </SectionErrorBoundary>

      {/* Falhas de plataforma (503 / cold start) do external-db-bridge na janela:
          banner com thresholds ajustáveis em runtime + KPIs da janela. */}
      <SectionErrorBoundary
        section="telemetry.PlatformFailureAlertBanner"
        label="alerta de falhas de plataforma"
      >
        <Suspense fallback={<BannerSkeleton />}>
          <PlatformFailureAlertBanner />
        </Suspense>
      </SectionErrorBoundary>

      <SectionErrorBoundary section="telemetry.PlatformFailureCards" label="falhas de plataforma">
        <Suspense fallback={<CardSkeleton height={140} label="Carregando falhas de plataforma" />}>
          <PlatformFailureCards />
        </Suspense>
      </SectionErrorBoundary>

      {/* Travadas da main thread (PerformanceObserver longtask) correlacionadas com
          as chamadas de bridge em voo. O watchdog existia sem nenhum consumidor. */}
      <SectionErrorBoundary section="telemetry.LongTaskWatchdogCard" label="travadas da interface">
        <Suspense fallback={<CardSkeleton height={200} label="Carregando travadas da interface" />}>
          <LongTaskWatchdogCard />
        </Suspense>
      </SectionErrorBoundary>

      {/* Erros que se repetem na última hora (loop de erro / pico de tráfego indevido) */}
      <SectionErrorBoundary section="telemetry.RecurringErrorsCard" label="erros recorrentes">
        <Suspense fallback={<CardSkeleton height={120} label="Carregando erros recorrentes" />}>
          <RecurringErrorsCard />
        </Suspense>
      </SectionErrorBoundary>

      {/* Plano de volumes do frete: cobertura por origem e falta de medidas no cadastro */}
      <SectionErrorBoundary section="telemetry.FreightPlanTelemetryCard" label="plano de frete">
        <Suspense fallback={<CardSkeleton height={220} label="Carregando plano de frete" />}>
          <FreightPlanTelemetryCard />
        </Suspense>
      </SectionErrorBoundary>
    </>
  );
}
