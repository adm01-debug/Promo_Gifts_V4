import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

/**
 * useTelemetryOverview — o que os usuarios enfrentam no site, apurado no banco.
 *
 * Le `public.fn_frontend_telemetry_overview(p_days)`, criada na migration
 * `20261206083000_frontend_telemetry_admin_read`. A mesma migration cria a
 * policy de SELECT que faltava: antes dela `frontend_telemetry` era
 * somente-escrita (grant de SELECT sem policy => RLS negava toda leitura), com
 * 136.080 linhas que nenhuma tela conseguia ler.
 *
 * A agregacao fica no banco de proposito: 136 mil linhas nao devem viajar para
 * o navegador. A funcao e SECURITY INVOKER, entao a policy de admin continua
 * valendo.
 */
export const TELEMETRY_WINDOWS = [1, 7, 30] as const;
export type TelemetryWindow = (typeof TELEMETRY_WINDOWS)[number];

export interface TelemetryTypeRow {
  event_type: string;
  total: number;
  sessoes: number;
  last_seen: string | null;
}

export interface TelemetryErrorRow {
  name: string;
  total: number;
  sessoes: number;
  last_seen: string | null;
}

export interface TelemetrySlowRow {
  name: string;
  amostras: number;
  p95_ms: number | null;
  media_ms: number | null;
}

export interface TelemetryHandoffRow {
  fonte: string;
  total: number;
  last_seen: string | null;
}

export interface TelemetryOverview {
  window_days: number;
  generated_at: string;
  total_eventos: number;
  por_tipo: TelemetryTypeRow[];
  erros_top: TelemetryErrorRow[];
  lentas_top: TelemetrySlowRow[];
  handoffs: TelemetryHandoffRow[];
}

function num(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

function numOrNull(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function str(v: unknown): string {
  return typeof v === 'string' ? v : '';
}

function strOrNull(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

function isRec(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function recList(v: unknown): Record<string, unknown>[] {
  return Array.isArray(v) ? v.filter(isRec) : [];
}

/** A RPC devolve `json`; valida campo por campo antes de entregar a UI. */
export function parseTelemetryOverview(raw: unknown): TelemetryOverview | null {
  if (!isRec(raw)) return null;
  return {
    window_days: num(raw.window_days),
    generated_at: str(raw.generated_at),
    total_eventos: num(raw.total_eventos),
    por_tipo: recList(raw.por_tipo).map((r) => ({
      event_type: str(r.event_type),
      total: num(r.total),
      sessoes: num(r.sessoes),
      last_seen: strOrNull(r.last_seen),
    })),
    erros_top: recList(raw.erros_top).map((r) => ({
      name: str(r.name),
      total: num(r.total),
      sessoes: num(r.sessoes),
      last_seen: strOrNull(r.last_seen),
    })),
    lentas_top: recList(raw.lentas_top).map((r) => ({
      name: str(r.name),
      amostras: num(r.amostras),
      p95_ms: numOrNull(r.p95_ms),
      media_ms: numOrNull(r.media_ms),
    })),
    handoffs: recList(raw.handoffs).map((r) => ({
      fonte: str(r.fonte),
      total: num(r.total),
      last_seen: strOrNull(r.last_seen),
    })),
  };
}

export function useTelemetryOverview(days: TelemetryWindow) {
  return useQuery({
    queryKey: ['telemetry-overview', days] as const,
    staleTime: 60_000,
    gcTime: 10 * 60_000,
    retry: 1,
    queryFn: async (): Promise<TelemetryOverview | null> => {
      const { data, error } = await supabase.rpc('fn_frontend_telemetry_overview', {
        p_days: days,
      });
      if (error) throw error;
      return parseTelemetryOverview(data);
    },
  });
}
