/**
 * useAutomationStats — métricas de automação do catálogo, geral ou por fornecedor, via RPC
 * `get_automation_stats(p_supplier_id)` (SECURITY INVOKER: a RLS de products decide o que o usuário vê).
 * `supplierId` vazio = todos os fornecedores.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { pivotAutomationStats, type AutomationStats } from '@/lib/catalog/automation-stats';

async function fetchAutomationStats(supplierId: string): Promise<AutomationStats> {
  const { data, error } = await supabase.rpc(
    'get_automation_stats',
    supplierId ? { p_supplier_id: supplierId } : {},
  );
  if (error) throw new Error(error.message);
  return pivotAutomationStats(data);
}

export function useAutomationStats(supplierId: string) {
  return useQuery({
    queryKey: ['automation-stats', supplierId || 'all'],
    queryFn: () => fetchAutomationStats(supplierId),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    retry: 1,
  });
}
