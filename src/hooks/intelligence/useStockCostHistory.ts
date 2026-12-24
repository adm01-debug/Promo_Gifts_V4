/**
 * useStockCostHistory
 *
 * Série diária de custo médio ponderado de compra de um produto, para
 * supervisor+ apenas.
 *
 * Antes da migration 20261207012000 o custo chegava ao navegador linha a linha
 * em `stock_daily_summary.cost_price_close`, com `SELECT` de tabela liberado para
 * `authenticated` — qualquer vendedor logado lia 3.502.380 valores de custo de
 * fornecedor pela API, e o botão "Ver custo" de `StockHistoryChart` mostrava a
 * média na tela de produto (rota `/produto/:id`, `ProtectedRoute`).
 *
 * Agora o custo sai só pela RPC `fn_stock_cost_history`, que é SECURITY DEFINER
 * com `is_supervisor_or_above` no corpo: para os outros papéis ela devolve zero
 * linha em vez de erro, então o gráfico simplesmente não oferece a opção.
 *
 * A agregação (média ponderada por `stock_close`) acontece no banco, igual à que
 * `aggregateDailySummaryByDate` fazia no cliente.
 */
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';

import { useAuth } from '@/contexts/AuthContext';
import { untypedRpc } from '@/lib/supabase-untyped';
import { createClientLogger } from '@/lib/telemetry/structuredLogger';

const log = createClientLogger('intelligence.stock-cost-history');

export const STOCK_COST_HISTORY_KEY = 'stock-cost-history';

export interface LinhaCustoDiario {
  summary_date: string;
  custo_medio_ponderado: number;
  estoque_total: number;
}

function ehRegistro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null;
}

function paraLinhas(bruto: unknown): LinhaCustoDiario[] {
  if (!Array.isArray(bruto)) return [];
  const linhas: LinhaCustoDiario[] = [];
  for (const item of bruto) {
    if (!ehRegistro(item)) continue;
    const data = item.summary_date;
    const custo = Number(item.custo_medio_ponderado);
    if (typeof data !== 'string' || !Number.isFinite(custo)) continue;
    linhas.push({
      summary_date: data,
      custo_medio_ponderado: custo,
      estoque_total: Number(item.estoque_total) || 0,
    });
  }
  return linhas;
}

/**
 * Devolve um Map data (`YYYY-MM-DD`) → custo médio ponderado.
 *
 * `disponivel` é `false` para quem não é supervisor+ (a consulta nem sai) e
 * também quando o produto não tem custo registrado no período. Quem desenha o
 * gráfico usa esse campo para decidir se oferece o botão de custo.
 */
export function useStockCostHistory(productId: string | undefined, dias = 90, supplierId?: string) {
  const { rolesLoaded, isSupervisorOrAbove } = useAuth();

  const query = useQuery({
    queryKey: [STOCK_COST_HISTORY_KEY, productId, dias, supplierId ?? 'all'],
    queryFn: async (): Promise<LinhaCustoDiario[]> => {
      const { data, error } = await untypedRpc('fn_stock_cost_history', {
        p_product_id: productId,
        p_days: dias,
        p_supplier_id: supplierId ?? null,
      });

      if (error) {
        // Nunca propaga: o custo é informação acessória do gráfico e não pode
        // derrubar a ficha do produto.
        log.warn('fn_stock_cost_history falhou', { message: error.message });
        return [];
      }

      return paraLinhas(data);
    },
    enabled: rolesLoaded && isSupervisorOrAbove && !!productId,
    staleTime: 10 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const porData = useMemo(() => {
    const mapa = new Map<string, number>();
    for (const linha of query.data ?? []) {
      mapa.set(linha.summary_date, linha.custo_medio_ponderado);
    }
    return mapa;
  }, [query.data]);

  return {
    porData,
    disponivel: porData.size > 0,
    isLoading: query.isLoading,
    isError: query.isError,
  };
}
