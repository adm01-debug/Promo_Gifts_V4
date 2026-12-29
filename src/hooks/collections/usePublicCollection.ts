/**
 * usePublicCollection — leitura de colecao compartilhada sem login.
 *
 * O cliente recebe `/colecao-publica/:token` e ve a colecao sem conta no
 * sistema. A leitura passa pela RPC `get_colecao_publica` (SECURITY DEFINER):
 * `collections` e `collection_items` não têm — nem devem ter — GRANT para anon,
 * então o SELECT direto respondia "permission denied" para todo cliente.
 *
 * Token inexistente, expirado ou não público → null → tela de link inválido.
 */
import { useQuery } from '@tanstack/react-query';
import { untypedRpc } from '@/lib/supabase-untyped';
import { logger } from '@/lib/logger';

export interface PublicCollectionItem {
  id: string;
  productId: string;
  productName: string | null;
  colorName: string | null;
  colorHex: string | null;
  thumbnailUrl: string | null;
  priceAtSave: number | null;
  notes: string | null;
}

export interface PublicCollection {
  id: string;
  name: string;
  description: string | null;
  color: string | null;
  icon: string | null;
  shareExpiresAt: string | null;
  items: PublicCollectionItem[];
}

export function usePublicCollection(token: string | undefined) {
  return useQuery({
    queryKey: ['public-collection', token],
    enabled: Boolean(token),
    staleTime: 5 * 60 * 1000,
    retry: 1,
    queryFn: async (): Promise<PublicCollection | null> => {
      const { data, error } = await untypedRpc('get_colecao_publica', { p_token: token! });
      if (error) {
        logger.error('[usePublicCollection] falha ao ler colecao publica', error);
        throw error;
      }
      const collection: PublicCollection | null = data ?? null;
      return collection;
    },
  });
}
