/** Leitura de demanda e tendência a partir dos indicadores de mercado. */
interface MarketKpis {
  avgDailyDepletion?: number | null;
  totalDepleted7d?: number | null;
  totalDepleted30d?: number | null;
}

export function readMarket(kpis: MarketKpis | null | undefined, days: number) {
  // Sem histórico os cartões não afirmam demanda baixa nem tendência estável.
  const semHistorico = !kpis;
  const avgDepletion = kpis?.avgDailyDepletion ?? 0;
  const trend7d = (kpis?.totalDepleted7d ?? 0) / 7;
  const trend30d = (kpis?.totalDepleted30d ?? 0) / Math.max(days, 1);
  const trendRatio = trend30d > 0 ? trend7d / trend30d : 1;
  const trendPercent = Math.round((trendRatio - 1) * 100);

  const [level, color] = semHistorico
    ? ['Sem dados', 'text-muted-foreground']
    : avgDepletion >= 50
      ? ['Muito Alta', 'text-destructive']
      : avgDepletion >= 20
        ? ['Alta', 'text-warning']
        : avgDepletion >= 5
          ? ['Moderada', 'text-primary']
          : ['Baixa', 'text-muted-foreground'];

  const trendLabel = semHistorico
    ? 'sem histórico'
    : trendRatio > 1.2
      ? '↑ acelerando'
      : trendRatio < 0.8
        ? '↓ desacelerando'
        : '→ estável';
  const trendSub = semHistorico
    ? 'sem histórico'
    : trendRatio > 1
      ? 'demanda crescente'
      : trendRatio < 0.8
        ? 'demanda caindo'
        : 'demanda estável';

  return {
    semHistorico,
    avgDepletion,
    demandLevel: level,
    demandColor: color,
    trendRatio,
    trendPercent,
    trendLabel,
    trendSub,
  };
}
