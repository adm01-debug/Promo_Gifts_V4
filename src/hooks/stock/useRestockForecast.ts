/**
 * useRestockForecast — leitura de `public.vw_product_availability`.
 *
 * É a única porta da aplicação para essa view. A view tem 20.970 linhas
 * (1 por variante), então NÃO buscamos tudo: os três totais vêm por
 * `count: 'exact', head: true` (a contagem roda no banco, a resposta não
 * traz linha nenhuma) e só o grupo acionável — as variantes zeradas que
 * já têm reposição programada — é materializado em tela, ordenado pela
 * data de chegada mais próxima.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export const RESTOCK_FORECAST_QUERY_KEY = 'restock-forecast-availability';
export const RESTOCK_FORECAST_LIMIT = 600;

const COLUMNS =
  'variant_id,product_id,sku,stock_quantity,next_quantity_1,next_date_1,next_quantity_2,next_date_2,next_quantity_3,next_date_3,availability_status,has_incoming_stock,has_upcoming_restock,last_sync_at';

export interface RestockForecastRow {
  variant_id: string;
  product_id: string | null;
  sku: string | null;
  stock_quantity: number | null;
  next_quantity_1: number | null;
  next_date_1: string | null;
  next_quantity_2: number | null;
  next_date_2: string | null;
  next_quantity_3: number | null;
  next_date_3: string | null;
  availability_status: string | null;
  has_incoming_stock: boolean | null;
  has_upcoming_restock: boolean | null;
  last_sync_at: string | null;
}

export interface RestockForecastData {
  /** Variantes zeradas COM reposição programada (as linhas acionáveis). */
  rows: RestockForecastRow[];
  /** Total de variantes com estoque disponível. */
  emEstoque: number;
  /** Total de variantes zeradas SEM nenhuma previsão de reposição. */
  zeradasSemPrevisao: number;
  /** Total de variantes zeradas COM reposição programada. */
  zeradasComReposicao: number;
  /** Variantes que ainda têm estoque mas já têm reposição a caminho. */
  emEstoqueComReposicao: number;
}

export interface UseRestockForecastResult extends RestockForecastData {
  isLoading: boolean;
  error: Error | null;
  refetch: () => void;
  /** true quando o grupo acionável bateu o limite e a lista está cortada. */
  truncada: boolean;
}

export function useRestockForecast(
  limit: number = RESTOCK_FORECAST_LIMIT,
): UseRestockForecastResult {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: [RESTOCK_FORECAST_QUERY_KEY, limit],
    queryFn: async (): Promise<RestockForecastData> => {
      const [rowsResponse, emEstoqueResponse, zeradasResponse, emEstoqueComReposicaoResponse] =
        await Promise.all([
          supabase
            .from('vw_product_availability')
            .select(COLUMNS, { count: 'exact' })
            .eq('availability_status', 'out_of_stock_with_restock')
            .order('next_date_1', { ascending: true, nullsFirst: false })
            .limit(limit)
            .returns<RestockForecastRow[]>(),
          supabase
            .from('vw_product_availability')
            .select('variant_id', { count: 'exact', head: true })
            .eq('availability_status', 'in_stock'),
          supabase
            .from('vw_product_availability')
            .select('variant_id', { count: 'exact', head: true })
            .eq('availability_status', 'out_of_stock'),
          supabase
            .from('vw_product_availability')
            .select('variant_id', { count: 'exact', head: true })
            .eq('availability_status', 'in_stock')
            .is('has_upcoming_restock', true),
        ]);

      if (rowsResponse.error) throw new Error(rowsResponse.error.message);
      if (emEstoqueResponse.error) throw new Error(emEstoqueResponse.error.message);
      if (zeradasResponse.error) throw new Error(zeradasResponse.error.message);
      if (emEstoqueComReposicaoResponse.error) {
        throw new Error(emEstoqueComReposicaoResponse.error.message);
      }

      // `variant_id` e a chave da view e nunca vem nula; o filtro deixa isso
      // explicito em vez de forcar o tipo com um cast.
      const rows = (rowsResponse.data ?? []).filter(
        (r) => typeof r.variant_id === 'string' && r.variant_id.length > 0,
      );

      return {
        rows,
        emEstoque: emEstoqueResponse.count ?? 0,
        zeradasSemPrevisao: zeradasResponse.count ?? 0,
        // `count` e não `rows.length`: o KPI continua certo mesmo se a lista
        // acionável bater o limite de carga.
        zeradasComReposicao: rowsResponse.count ?? rows.length,
        emEstoqueComReposicao: emEstoqueComReposicaoResponse.count ?? 0,
      };
    },
    staleTime: 10 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const rows = data?.rows ?? [];

  return {
    rows,
    emEstoque: data?.emEstoque ?? 0,
    zeradasSemPrevisao: data?.zeradasSemPrevisao ?? 0,
    zeradasComReposicao: data?.zeradasComReposicao ?? 0,
    emEstoqueComReposicao: data?.emEstoqueComReposicao ?? 0,
    isLoading,
    error: error ?? null,
    refetch: () => {
      refetch();
    },
    truncada: rows.length >= limit,
  };
}
