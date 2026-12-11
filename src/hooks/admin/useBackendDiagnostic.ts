/**
 * Executa um diagnóstico do banco sob demanda.
 *
 * Só roda com clique (`refetch`): são relatórios caros e não devem disparar ao
 * abrir a tela. Erro não derruba nada — a mensagem do banco vai para o cartão.
 */
import { useQuery } from '@tanstack/react-query';

import { useAuth } from '@/contexts/AuthContext';
import { untypedRpc } from '@/lib/supabase-untyped';
import type { BackendDiagnostico } from '@/lib/diagnostics/registry';

export const DIAGNOSTICO_KEY = 'backend-diagnostico';

export interface ResultadoDiagnostico {
  bruto: unknown;
  rodadoEm: number;
}

export function useBackendDiagnostic(diagnostico: BackendDiagnostico, rodar: boolean) {
  const { rolesLoaded, isAdmin } = useAuth();

  return useQuery({
    queryKey: [DIAGNOSTICO_KEY, diagnostico.rpc],
    queryFn: async (): Promise<ResultadoDiagnostico> => {
      const { data, error } = await untypedRpc(diagnostico.rpc);
      if (error) throw new Error(error.message);
      return { bruto: data, rodadoEm: Date.now() };
    },
    enabled: rolesLoaded && isAdmin && rodar,
    staleTime: 5 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
    retry: false,
    refetchOnWindowFocus: false,
  });
}
