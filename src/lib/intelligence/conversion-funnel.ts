/**
 * Leitura do jsonb de `fn_get_conversion_funnel` (Tendências → Funil de Conversão).
 *
 * A RPC não lança exceção: devolve `{ error, funnel: [] }` quando falha. Aqui o
 * retorno vira um modelo tipado de 4 etapas e o `{ error }` vira exceção, para o
 * card mostrar o estado de erro em vez de "0 buscas, 0 pedidos".
 */

export type FunnelStageKey = 'orders' | 'quotes' | 'searches' | 'views';

export interface FunnelStageData {
  count: number;
  /** Variação contra o período anterior (%). `null` quando o período anterior é 0. */
  growthPct: number | null;
  /** Taxa sobre a base da etapa (%). `null` quando a base é 0 ou na 1ª etapa. */
  conversionFromPrev: number | null;
}

export interface ConversionFunnelData {
  stages: Record<FunnelStageKey, FunnelStageData>;
  /** Produtos únicos vistos no período (base da taxa de orçamentos). 0 se não informado. */
  uniqueProducts: number;
}

const STEP_KEYS: Record<number, FunnelStageKey> = {
  1: 'searches',
  2: 'views',
  3: 'quotes',
  4: 'orders',
};

function isRec(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function numOrNull(valor: unknown): number | null {
  if (valor === null || valor === undefined) return null;
  const n = typeof valor === 'string' ? Number(valor) : valor;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
}

function emptyStage(): FunnelStageData {
  return { count: 0, growthPct: null, conversionFromPrev: null };
}

/** Converte o retorno da RPC no modelo do card; lança se a função devolveu `{ error }`. */
export function parseConversionFunnel(payload: unknown): ConversionFunnelData {
  if (!isRec(payload)) throw new Error('Resposta inválida do funil de conversão.');
  if (typeof payload.error === 'string' && payload.error.length > 0) {
    throw new Error('A consulta do funil de conversão não pôde ser concluída.');
  }
  if (!Array.isArray(payload.funnel) || payload.funnel.length === 0) {
    throw new Error('Resposta do funil de conversão sem etapas.');
  }

  const stages: Record<FunnelStageKey, FunnelStageData> = {
    searches: emptyStage(),
    views: emptyStage(),
    quotes: emptyStage(),
    orders: emptyStage(),
  };
  let uniqueProducts = 0;

  for (const bruto of payload.funnel) {
    if (!isRec(bruto)) continue;
    const step = numOrNull(bruto.step);
    const key = step === null ? undefined : STEP_KEYS[step];
    if (!key) continue;
    stages[key] = {
      count: numOrNull(bruto.value) ?? 0,
      growthPct: numOrNull(bruto.growth_pct),
      conversionFromPrev: numOrNull(bruto.conversion_from_prev),
    };
    if (key === 'views') uniqueProducts = numOrNull(bruto.unique_products) ?? 0;
  }

  return { stages, uniqueProducts };
}

/** Funil só com contagens (modo demonstração `?demo=1`), taxas calculadas sobre a etapa anterior. */
export function buildDemoFunnel(counts: Record<FunnelStageKey, number>): ConversionFunnelData {
  const rate = (parte: number, base: number): number | null =>
    base > 0 ? Math.round((1000 * parte) / base) / 10 : null;
  return {
    uniqueProducts: 0,
    stages: {
      searches: { count: counts.searches, growthPct: null, conversionFromPrev: null },
      views: {
        count: counts.views,
        growthPct: null,
        conversionFromPrev: rate(counts.views, counts.searches),
      },
      quotes: {
        count: counts.quotes,
        growthPct: null,
        conversionFromPrev: rate(counts.quotes, counts.views),
      },
      orders: {
        count: counts.orders,
        growthPct: null,
        conversionFromPrev: rate(counts.orders, counts.quotes),
      },
    },
  };
}
