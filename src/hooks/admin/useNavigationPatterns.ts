import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { dbQueryRetry } from '@/lib/db-retry';

export const NAVIGATION_PATTERNS_QUERY_KEY = ['navigation-patterns'] as const;

/** Janelas aceitas pelo seletor do painel (a RPC limita `p_days` a 1..999). */
export const NAVIGATION_PATTERNS_PERIODS = [7, 30, 90] as const;
export type NavigationPatternsPeriod = (typeof NAVIGATION_PATTERNS_PERIODS)[number];

/** Abaixo disso o painel não sustenta conclusão: o card mostra o aviso de instrumentação. */
export const NAVIGATION_LOW_EVENTS_THRESHOLD = 100;

export interface NavigationSourceRow {
  path: string;
  hits: number;
}

export interface NavigationButtonRow {
  button: string;
  hits: number;
}

export interface NavigationPatterns {
  periodDays: number;
  totalEvents: number;
  topSources: NavigationSourceRow[];
  topButtons: NavigationButtonRow[];
  exitsFromProductPages: number;
  returnedToHome: number;
  exitsFromQuoteCreation: number;
}

function isRec(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function num(valor: unknown): number {
  const n = typeof valor === 'string' ? Number(valor) : valor;
  return typeof n === 'number' && Number.isFinite(n) ? n : 0;
}

function rows<T>(bruto: unknown, mapear: (item: Record<string, unknown>) => T | null): T[] {
  // `jsonb_agg` sem linhas devolve null: vira lista vazia.
  if (!Array.isArray(bruto)) return [];
  return bruto
    .filter(isRec)
    .map(mapear)
    .filter((item): item is T => item !== null);
}

/**
 * Converte o jsonb de `fn_get_navigation_patterns`. A função não lança exceção:
 * em falha devolve `{ error }`, que aqui vira erro para o card não mostrar zeros.
 */
export function parseNavigationPatterns(payload: unknown): NavigationPatterns {
  if (!isRec(payload)) throw new Error('Resposta inválida dos padrões de navegação.');
  if (typeof payload.error === 'string' && payload.error.length > 0) {
    throw new Error('A consulta dos padrões de navegação não pôde ser concluída.');
  }
  const produto = isRec(payload.product_navigation) ? payload.product_navigation : {};
  return {
    periodDays: num(payload.period_days),
    totalEvents: num(payload.total_events),
    topSources: rows(payload.top_sources, (r) =>
      typeof r.path === 'string' && r.path.length > 0 ? { path: r.path, hits: num(r.hits) } : null,
    ),
    topButtons: rows(payload.top_buttons, (r) =>
      typeof r.button === 'string' && r.button.length > 0
        ? { button: r.button, hits: num(r.hits) }
        : null,
    ),
    exitsFromProductPages: num(produto.exits_from_product_pages),
    returnedToHome: num(produto.returned_to_home),
    exitsFromQuoteCreation: num(produto.exits_from_quote_creation),
  };
}

/**
 * Padrões de navegação do app (telas de origem, botões mais clicados e saídas de
 * produto/orçamento) via RPC `fn_get_navigation_patterns`. Gestor/admin recebem a
 * equipe inteira; para os demais a própria função escopa no `auth.uid()`.
 */
export function useNavigationPatterns(days: NavigationPatternsPeriod) {
  return useQuery({
    queryKey: [...NAVIGATION_PATTERNS_QUERY_KEY, days],
    queryFn: async (): Promise<NavigationPatterns> => {
      const { data, error } = await supabase.rpc('fn_get_navigation_patterns', { p_days: days });
      if (error) throw error;
      return parseNavigationPatterns(data);
    },
    staleTime: 5 * 60_000,
    retry: dbQueryRetry,
  });
}
