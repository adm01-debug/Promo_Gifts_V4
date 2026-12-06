/**
 * useInventoryHealth — saúde consolidada do inventário.
 *
 * Chama a RPC `get_inventory_health()` (SECURITY DEFINER, STABLE, EXECUTE para
 * `authenticated`). Ela já existia em produção e nenhuma tela a consumia: o
 * total de produtos ativos, a fatia sem estoque e o valor imobilizado só
 * existiam no banco.
 *
 * A contagem vem do servidor sobre `products` + `product_variants` (ignorando
 * variantes inativas), e não da lista paginada que o StockDashboard carrega —
 * por isso cobre a base inteira, não só a página aberta.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface InventoryHealth {
  summary: {
    total_products: number;
    with_stock: number;
    with_stock_pct: number;
    low_stock: number;
    no_stock: number;
    no_stock_pct: number;
  };
  inventory: {
    total_units: number;
    total_value: number;
    currency: string;
    note: string | null;
  };
  alerts: {
    critical_low_stock: number;
    out_of_stock: number;
  };
  generated_at: string;
}

/** A RPC devolve `json`; o cast valida a forma mínima antes de entregar à UI. */
function parseInventoryHealth(raw: unknown): InventoryHealth | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<InventoryHealth>;
  if (!obj.summary || !obj.inventory || !obj.alerts) return null;
  return obj as InventoryHealth;
}

export function useInventoryHealth() {
  return useQuery({
    queryKey: ['inventory-health'] as const,
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
    retry: 1,
    queryFn: async (): Promise<InventoryHealth | null> => {
      const { data, error } = await supabase.rpc('get_inventory_health');
      if (error) throw error;
      return parseInventoryHealth(data);
    },
  });
}
