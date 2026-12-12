/**
 * Apresentação dos Web Vitals reais (public.app_vitals) no card "Web Vitals" de /admin/telemetria.
 * Thresholds oficiais, os mesmos de navigationMetrics.rateWebVital (docs/PERFORMANCE.md).
 * Módulo puro, testável direto.
 */
import type { WebVitalRow } from '@/pages/admin/telemetry/useAppHealth';

export type VitalTone = 'good' | 'needs-improvement' | 'poor' | 'unknown';

interface VitalSpec {
  label: string;
  /** Limites [bom, ruim]: até `good` é bom; acima de `poor` é ruim. */
  good: number;
  poor: number;
  unit: 'ms' | 'score';
}

const SPECS: Record<string, VitalSpec> = {
  lcp: { label: 'LCP', good: 2500, poor: 4000, unit: 'ms' },
  inp_approx: { label: 'INP', good: 200, poor: 500, unit: 'ms' },
  cls: { label: 'CLS', good: 0.1, poor: 0.25, unit: 'score' },
  ttfb: { label: 'TTFB', good: 800, poor: 1800, unit: 'ms' },
};

/** Ordem de exibição: os três vitais centrais primeiro, TTFB depois. */
const ORDER = ['lcp', 'inp_approx', 'cls', 'ttfb'];

export function vitalLabel(name: string): string {
  return SPECS[name]?.label ?? name.toUpperCase();
}

export function formatVitalValue(name: string, value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  if (SPECS[name]?.unit === 'score') return value.toFixed(3);
  if (value >= 1000) return `${(value / 1000).toFixed(2)} s`;
  return `${Math.round(value)} ms`;
}

export function vitalTone(name: string, p75: number | null | undefined): VitalTone {
  const spec = SPECS[name];
  if (!spec || p75 === null || p75 === undefined || !Number.isFinite(p75)) return 'unknown';
  if (p75 <= spec.good) return 'good';
  if (p75 <= spec.poor) return 'needs-improvement';
  return 'poor';
}

/** Linhas conhecidas na ordem de exibição; as desconhecidas vão ao final por nome. */
export function sortVitals(rows: WebVitalRow[]): WebVitalRow[] {
  const rank = (name: string) => {
    const index = ORDER.indexOf(name);
    return index === -1 ? ORDER.length : index;
  };
  return [...rows].sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name));
}
