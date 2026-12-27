import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchConsentWithdrawn, reacceptConsent } from '@/lib/legal/consentWithdrawal';

export function useConsentWithdrawal(userId: string | null) {
  const queryClient = useQueryClient();
  const queryKey = ['consent-withdrawal', userId] as const;

  const query = useQuery({
    queryKey,
    enabled: Boolean(userId),
    queryFn: () => fetchConsentWithdrawn(userId ?? ''),
    staleTime: 1000 * 60 * 5,
    // Sem cache depois de sair: o próximo login sempre relê.
    gcTime: 0,
    retry: false,
    // Sem rede a consulta falha (e avisa) em vez de ficar pausada com a tela girando.
    networkMode: 'always',
  });

  const reaccept = useMutation({
    mutationFn: () => reacceptConsent(userId ?? ''),
    onSuccess: () => {
      queryClient.setQueryData(queryKey, false);
      queryClient.invalidateQueries({ queryKey: ['consent-gate', userId] });
    },
  });

  return {
    withdrawn: query.data === true,
    // Só a primeira leitura segura a tela; "Tentar novamente" não desmonta o que está aberto.
    checking: query.isLoading && query.errorUpdateCount === 0,
    failed: query.data === undefined && query.errorUpdateCount > 0,
    retrying: query.isFetching,
    retry: () => query.refetch(),
    reaccept: reaccept.mutateAsync,
    reaccepting: reaccept.isPending,
  };
}
