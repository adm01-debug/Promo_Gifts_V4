import { useQuery } from '@tanstack/react-query';
import { consultarCanais, listarCadencias } from '@/lib/envio-cliente/consultas';
import { listarEnvios } from '@/lib/envio-cliente/emissao';
import type { TipoMaterial } from '@/lib/envio-cliente/regras';

/** Situação por canal; enquanto houver "a caminho", relê a cada 15 segundos. */
export function useSituacaoEnvios(tipo: TipoMaterial, materialId: string, enabled: boolean) {
  return useQuery({
    queryKey: ['envios-cliente', tipo, materialId],
    queryFn: () => listarEnvios(tipo, materialId),
    enabled,
    retry: 1,
    refetchInterval: (query) =>
      query.state.data?.some((e) => e.canais.some((c) => c.situacao === 'a_caminho'))
        ? 15_000
        : false,
  });
}

export function useCanaisDoVendedor(enabled: boolean) {
  return useQuery({
    queryKey: ['envio-canais'],
    queryFn: consultarCanais,
    enabled,
    retry: false,
    staleTime: 60_000,
  });
}

export function useCadenciasDoChampions(enabled: boolean) {
  return useQuery({
    queryKey: ['champions-cadencias'],
    queryFn: listarCadencias,
    enabled,
    retry: false,
    staleTime: 5 * 60_000,
  });
}
