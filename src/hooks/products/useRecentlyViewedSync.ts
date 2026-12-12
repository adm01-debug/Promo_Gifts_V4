import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { useRecentlyViewedStore } from '@/stores/useRecentlyViewedStore';
import {
  fetchRemoteRecentlyViewed,
  upsertRemoteRecentlyViewed,
} from '@/services/recentlyViewedSync';

const MAX_SYNC_ITEMS = 10;

/**
 * Sincroniza "vistos recentemente" com public.recently_viewed_products após o login.
 * Lê o histórico do usuário, mescla com o localStorage (vence o viewedAt mais recente) e
 * envia ao servidor o que só existia local. Roda uma vez por usuário (staleTime infinito;
 * várias telas podem montar o hook). Falha de rede não bloqueia nada: a faixa segue local.
 * As gravações do dia a dia (ver/remover/limpar) ficam no próprio store.
 */
export function useRecentlyViewedSync() {
  const { user } = useAuth();
  const userId = user?.id;

  return useQuery({
    queryKey: ['recently-viewed-sync', userId],
    enabled: !!userId,
    staleTime: Infinity,
    gcTime: Infinity,
    retry: 1,
    queryFn: async () => {
      const remote = await fetchRemoteRecentlyViewed(userId!, MAX_SYNC_ITEMS);
      const store = useRecentlyViewedStore.getState();
      store.mergeRemote(remote);
      const remoteIds = new Set(remote.map((r) => r.productId));
      const localOnly = useRecentlyViewedStore
        .getState()
        .items.filter((i) => !remoteIds.has(i.productId));
      await upsertRemoteRecentlyViewed(userId!, localOnly);
      return useRecentlyViewedStore.getState().items.length;
    },
  });
}
