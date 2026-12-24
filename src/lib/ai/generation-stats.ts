/**
 * Parse de `get_ai_generation_stats()` (cobertura das descrições geradas por IA).
 * A RPC devolve `Json`; aqui o formato vira tipo estrito e valores ausentes viram 0/null.
 */
export interface AiCategoryCoverage {
  category: string;
  total: number;
  withAi: number;
  pending: number;
}

export interface AiGenerationStats {
  totalProducts: number;
  withAiDescription: number;
  pendingGeneration: number;
  percentageComplete: number;
  byCategory: AiCategoryCoverage[];
  versions: { version: number; count: number }[];
  /** null quando `product_ai_history` está vazio. */
  history: { totalVersions: number; totalTokens: number; avgGenerationMs: number } | null;
  generatedAt: string | null;
}

const num = (v: unknown): number => {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
};

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

export function parseAiGenerationStats(raw: unknown): AiGenerationStats {
  if (!isRecord(raw)) throw new Error('Resposta inválida de get_ai_generation_stats');

  const byCategory = (Array.isArray(raw.by_category) ? raw.by_category : [])
    .filter(isRecord)
    .map((c) => ({
      category: typeof c.category === 'string' && c.category !== '' ? c.category : 'Sem categoria',
      total: num(c.total),
      withAi: num(c.with_ai),
      pending: num(c.pending),
    }));

  const versions = Object.entries(
    isRecord(raw.versions_distribution) ? raw.versions_distribution : {},
  )
    .map(([version, count]) => ({ version: Number(version), count: num(count) }))
    .filter((v) => Number.isFinite(v.version))
    .sort((a, b) => a.version - b.version);

  // Tabela vazia: a RPC devolve o objeto com total_versions 0 e SUM/AVG nulos, não null.
  const h = raw.history_stats;
  const history =
    isRecord(h) && num(h.total_versions) > 0
      ? {
          totalVersions: num(h.total_versions),
          totalTokens: num(h.total_tokens_used),
          avgGenerationMs: num(h.avg_generation_time_ms),
        }
      : null;

  return {
    totalProducts: num(raw.total_products),
    withAiDescription: num(raw.with_ai_description),
    pendingGeneration: num(raw.pending_generation),
    percentageComplete: num(raw.percentage_complete),
    byCategory,
    versions,
    history,
    generatedAt: typeof raw.generated_at === 'string' ? raw.generated_at : null,
  };
}
