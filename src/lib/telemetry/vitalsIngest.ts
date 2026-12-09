/**
 * vitalsIngest — envia os Web Vitals já amostrados por navigationMetrics (10%) para a edge
 * `app-vitals-ingest`, que grava em public.app_vitals via record_app_vital().
 * O card "Web Vitals" de /admin/telemetria lê o p75 em get_app_health_summary.
 *
 * Regras:
 *  - só as métricas centrais (lcp, inp_approx, cls, ttfb);
 *  - respeita o kill-switch global da instrumentação (instrumentationControl);
 *  - envia em lote: ao esconder a aba, ao atingir 20 amostras ou após 10 s;
 *  - sem sessão (edge exige JWT) ou com erro, descarta em silêncio (nunca re-enfileira, nunca lança).
 */
import { supabase } from '@/integrations/supabase/client';
import { invokeEdge } from '@/lib/edge/safeInvokeCall';
import { isInstrumentationPaused } from './instrumentationControl';

export type VitalMetric = 'cls' | 'inp_approx' | 'lcp' | 'ttfb';

export interface VitalSample {
  metric: string;
  value: number;
  rating?: 'good' | 'needs-improvement' | 'poor';
  route: string;
}

interface QueuedVital {
  name: VitalMetric;
  value: number;
  rating?: 'good' | 'needs-improvement' | 'poor';
  route: string;
}

export const VITALS_BATCH_MAX = 20;
export const VITALS_FLUSH_DELAY_MS = 10_000;

function isVitalMetric(metric: string): metric is VitalMetric {
  return metric === 'cls' || metric === 'inp_approx' || metric === 'lcp' || metric === 'ttfb';
}

let buffer: QueuedVital[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let listening = false;

function isHidden(): boolean {
  return typeof document !== 'undefined' && document.visibilityState === 'hidden';
}

function ensureListeners(): void {
  if (listening || typeof document === 'undefined' || typeof window === 'undefined') return;
  listening = true;
  document.addEventListener('visibilitychange', () => {
    if (isHidden()) void flushWebVitals();
  });
  window.addEventListener('pagehide', () => {
    void flushWebVitals();
  });
}

/** Envia o lote atual. Retorna quantas amostras foram enviadas (0 se descartou). */
export async function flushWebVitals(): Promise<number> {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  if (buffer.length === 0) return 0;
  const metrics = buffer.splice(0, VITALS_BATCH_MAX).map((item) => ({
    name: item.name,
    value: item.value,
    rating: item.rating,
    route: item.route,
  }));
  if (buffer.length > 0) scheduleFlush();

  try {
    if (isInstrumentationPaused()) return 0;
    const { data } = await supabase.auth.getSession();
    if (!data.session) return 0;
    const { error } = await invokeEdge('app-vitals-ingest', {
      op: 'app-vitals-ingest',
      body: { metrics },
      maxRetries: 0,
    });
    return error ? 0 : metrics.length;
  } catch {
    return 0;
  }
}

function scheduleFlush(): void {
  if (timer || typeof setTimeout === 'undefined') return;
  timer = setTimeout(() => {
    timer = null;
    void flushWebVitals();
  }, VITALS_FLUSH_DELAY_MS);
}

/** Enfileira uma amostra de Web Vital. No-op para métricas fora da lista ou com instrumentação pausada. */
export function queueWebVital(sample: VitalSample): void {
  try {
    const name = sample.metric;
    if (!isVitalMetric(name)) return;
    if (!Number.isFinite(sample.value) || sample.value < 0) return;
    if (isInstrumentationPaused()) return;

    ensureListeners();
    buffer.push({
      name,
      value: Math.round(sample.value * 1000) / 1000,
      rating: sample.rating,
      route: sample.route,
    });

    if (buffer.length >= VITALS_BATCH_MAX || isHidden()) {
      void flushWebVitals();
    } else {
      scheduleFlush();
    }
  } catch {
    /* telemetria nunca derruba a página */
  }
}

/** Zera o estado. @internal só para testes. */
export function resetVitalsIngestForTests(): void {
  buffer = [];
  if (timer) clearTimeout(timer);
  timer = null;
}
