/** O coordenador abre todos os orçamentos da empresa; os dos outros, só para leitura (o banco recusa gravar). */
import { useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { ehCoordenador } from '@/lib/roles';

export function useQuoteSomenteLeitura() {
  const { user, isAdmin, roles } = useAuth();
  const coordenador = !isAdmin && ehCoordenador(roles);
  const userId = user?.id;
  return useCallback(
    (quote: { seller_id?: string | null } | null | undefined): boolean =>
      coordenador && !!quote && quote.seller_id !== userId,
    [coordenador, userId],
  );
}
