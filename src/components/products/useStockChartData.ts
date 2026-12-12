/**
 * Business logic hook for StockHistoryChart.
 * Extracts data fetching, mock data generation, and derived insights.
 */
import { useMemo, useState } from 'react';
import {
  useStockDailySummary,
  useStockVelocity,
  useProductIntelligenceData,
  aggregateDailySummaryByDate,
  extractUniqueSupplierIds,
  getActiveFlags,
  type IntelligenceFlag,
  type StockVelocity,
  type ProductIntelligenceData,
} from '@/hooks/intelligence/useStockHistory';
import { useStockCostHistory } from '@/hooks/intelligence/useStockCostHistory';
import { useSupplierNames } from '@/hooks/products/useSupplierNames';
import {
  safeVelocityTrend,
  safeNumber,
  formatVelocityTrendCommercial,
  safeParseDateForChart,
  isRealIntelligence,
  safePriceChanges,
} from '@/lib/stock-chart-utils';

export function useStockChartData(productId: string) {
  const [period, setPeriod] = useState<string>('30');
  const [showCost, setShowCost] = useState(false);
  const [selectedSupplier, setSelectedSupplier] = useState<string>('all');
  const days = Number(period);

  const {
    data: summaries,
    isLoading: loadingSummary,
    error: summaryError,
    refetch: refetchSummary,
  } = useStockDailySummary(productId, days);
  const {
    data: _velocity,
    error: velocityError,
    refetch: refetchVelocity,
  } = useStockVelocity(productId);
  const velocity = _velocity as StockVelocity[] | undefined;
  const {
    data: _intelligence,
    error: intelligenceError,
    refetch: refetchIntelligence,
  } = useProductIntelligenceData(productId);
  const intelligence = _intelligence as ProductIntelligenceData | null | undefined;

  // Custo de compra: desde a migration 20261207012000 ele não vem mais em
  // `stock_daily_summary` (SELECT de cost_price_* revogado para `authenticated`).
  // Só supervisor+ recebe a série, pela RPC com guard de papel.
  const { porData: custoPorData, disponivel: podeVerCusto } = useStockCostHistory(
    productId,
    days,
    selectedSupplier === 'all' ? undefined : selectedSupplier,
  );

  const hasData = !!summaries?.length;
  const hasError = !!(summaryError || velocityError || intelligenceError);

  // Supplier names
  const supplierIds = useMemo(
    () => (hasData ? extractUniqueSupplierIds(summaries ?? []) : []),
    [summaries, hasData],
  );
  const { data: realSupplierNamesMap } = useSupplierNames(hasData ? supplierIds : []);
  const supplierNamesMap = hasData ? realSupplierNamesMap : undefined;

  const supplierOptions = useMemo(() => {
    if (supplierIds.length <= 1) return [];
    return supplierIds.map((id) => ({
      id,
      name: supplierNamesMap?.get(id) ?? `Fornecedor ${id.slice(0, 6)}`,
    }));
  }, [supplierIds, supplierNamesMap]);

  const chartData = useMemo(() => {
    if (!hasData) return [];
    const supplierId = selectedSupplier === 'all' ? undefined : selectedSupplier;
    const aggregated = aggregateDailySummaryByDate(summaries ?? [], supplierId);
    // BUG-CHART-CUTOFF: new Date('YYYY-MM-DD') is parsed as UTC midnight; comparing
    // it against a local-time Date causes an off-by-one at the period boundary in
    // non-UTC timezones (e.g. Brazil UTC-3 drops the oldest day).
    // Fix: derive a local-timezone cutoff string and compare lexicographically —
    // safe because 'YYYY-MM-DD' strings are zero-padded and lexicographically ordered.
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - days);
    const pad = (n: number) => String(n).padStart(2, '0');
    const cutoffStr = `${cutoffDate.getFullYear()}-${pad(cutoffDate.getMonth() + 1)}-${pad(cutoffDate.getDate())}`;
    return aggregated
      .filter((d) => d.date >= cutoffStr)
      .reduce<
        Array<{
          date: string;
          stockClose: number;
          depleted: number;
          restocked: number;
          restockDetected: boolean;
          costPriceClose: number | null;
          dateFormatted: string;
          fullDate: string;
        }>
      >((acc, d) => {
        const parsed = safeParseDateForChart(d.date);
        // O custo vem da RPC com guard de papel; para quem não é supervisor+ o
        // Map é vazio e costPriceClose fica null, então o gráfico não mostra nada.
        if (parsed) acc.push({ ...d, costPriceClose: custoPorData.get(d.date) ?? null, ...parsed });
        return acc;
      }, []);
  }, [summaries, days, hasData, selectedSupplier, custoPorData]);

  // Effective data
  const effectiveIntelligence = intelligence ?? null;
  const effectiveVelocities = useMemo(
    () => (velocity?.length ? velocity : []),
    [velocity],
  );

  const bestVelocity = useMemo(() => {
    if (effectiveVelocities.length) {
      if (selectedSupplier !== 'all') {
        const match = effectiveVelocities.find(
          (v: StockVelocity) => v.supplier_id === selectedSupplier,
        );
        if (match) return match;
      }
      return effectiveVelocities.reduce(
        (best: StockVelocity, v: StockVelocity) =>
          v.avg_daily_depletion_7d > (best?.avg_daily_depletion_7d ?? 0) ? v : best,
        effectiveVelocities[0],
      );
    }
    return null;
  }, [effectiveVelocities, selectedSupplier]);

  const flags = useMemo(() => {
    if (!effectiveIntelligence) return [];
    if (!isRealIntelligence(effectiveIntelligence)) return [];
    return getActiveFlags(effectiveIntelligence);
  }, [effectiveIntelligence]);

  // Derived commercial insights
  const trend = safeVelocityTrend(bestVelocity?.velocity_trend);
  const trendDisplay = formatVelocityTrendCommercial(trend);

  const marketDemandLevel = useMemo(() => {
    if (!bestVelocity) return 'unknown';
    const v = safeNumber(bestVelocity.avg_daily_depletion_7d);
    if (v === null) return 'unknown';
    if (v >= 20) return 'very-high';
    if (v >= 10) return 'high';
    if (v >= 3) return 'moderate';
    return 'low';
  }, [bestVelocity]);

  const demandLabel: Record<string, { text: string; color: string }> = {
    'very-high': { text: 'Muito Alta', color: 'text-destructive' },
    high: { text: 'Alta', color: 'text-warning' },
    moderate: { text: 'Moderada', color: 'text-primary' },
    low: { text: 'Baixa', color: 'text-muted-foreground' },
    unknown: { text: '—', color: 'text-muted-foreground' },
  };

  const supplierText = useMemo(() => {
    if (selectedSupplier !== 'all' && supplierNamesMap) {
      const name = supplierNamesMap.get(selectedSupplier);
      return name ? `em ${name}` : 'fornecedor selecionado';
    }
    const count = effectiveIntelligence?.supplier_count;
    if (!count) return 'no fornecedor';
    return `em ${count} fornecedor${count > 1 ? 'es' : ''}`;
  }, [effectiveIntelligence, selectedSupplier, supplierNamesMap]);

  const priceChanges = safePriceChanges(bestVelocity);

  const handleRetry = () => {
    refetchSummary();
    refetchVelocity();
    refetchIntelligence();
  };

  const turnoverScore = effectiveIntelligence?.turnover_score;
  const showTurnover = turnoverScore !== null && Number.isFinite(turnoverScore);

  return {
    // State
    period,
    setPeriod,
    // `showCost` só pode ficar ligado se existir série de custo para este papel.
    showCost: showCost && podeVerCusto,
    setShowCost,
    podeVerCusto,
    selectedSupplier,
    setSelectedSupplier,
    days,

    // Loading/error
    loadingSummary,
    hasData,
    hasError,

    // Data
    chartData,
    effectiveIntelligence,
    effectiveVelocities: effectiveVelocities as StockVelocity[],
    bestVelocity,
    flags,
    supplierOptions,
    supplierNamesMap,

    // Derived
    trend,
    trendDisplay,
    marketDemandLevel,
    demandLabel,
    supplierText,
    priceChanges,
    turnoverScore,
    showTurnover,

    // Actions
    handleRetry,
  };
}
