import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import {
  CONSENT_KINDS,
  fetchAcceptedConsents,
  missingConsents,
  recordConsent,
  type ConsentKind,
} from '@/lib/legal/consent';

const KEY = (userId: string) => ['consent-gate', userId] as const;

/**
 * Gate de aceite de Termos de Uso / Politica de Privacidade.
 *
 * Fail-open de proposito: se a tabela `consent_logs` ainda nao existir no banco (migration
 * retida) ou a consulta falhar, `mustAccept` fica `false` e o app nao trava por causa disso.
 * O gate so bloqueia quando a leitura aconteceu e existe versao vigente sem aceite.
 */
export function useConsentGate() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: KEY(userId ?? 'anonimo'),
    enabled: Boolean(userId),
    queryFn: () => fetchAcceptedConsents(userId ?? ''),
    staleTime: 1000 * 60 * 5,
    retry: false,
  });

  const missing: ConsentKind[] = query.isSuccess
    ? missingConsents(query.data ?? [])
    : [];

  const accept = useMutation({
    mutationFn: async () => {
      if (!userId) return;
      for (const kind of missing.length > 0 ? missing : CONSENT_KINDS) {
        await recordConsent(userId, kind);
      }
    },
    onSuccess: () => {
      if (userId) queryClient.invalidateQueries({ queryKey: KEY(userId) });
    },
  });

  return {
    /** Falha de leitura (tabela ausente, rede) ? nunca bloqueia. */
    unavailable: query.isError,
    isLoading: query.isLoading,
    mustAccept: missing.length > 0,
    missing,
    accept: accept.mutateAsync,
    accepting: accept.isPending,
    acceptError: accept.error,
  };
}