/**
 * usePublicCollection — leitura de colecao compartilhada sem login.
 *
 * O cliente recebe `/colecao-publica/:token` e ve a colecao sem conta no
 * sistema. Quem autoriza a leitura e a RLS: as policies
 * "Public can view collection by valid share token" (collections) e
 * "Public can view items of public collections" (collection_items) permitem
 * SELECT anonimo quando o token e valido. Nao precisa de edge function nem de
 * service role.
 *
 * Regras de estado (espelham as GUARDs do banco):
 *  - token inexistente, expirado ou is_public=false -> data null -> tela de
 *    link invalido;
 *  - `share_expires_at` no futuro e o unico prazo; a pagina mostra a data.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';

export interface PublicCollectionItem {
  id: string;
  productId: string;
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
      const { data: collection, error } = await supabase
        .from('collections')
        .select('id, name, description, icon_color, icon, share_expires_at, is_public')
        .eq('share_token', token as string)
        .eq('is_public', true)
        .maybeSingle();

      if (error) {
        logger.error('[usePublicCollection] falha ao ler colecao publica', error);
        throw error;
      }
      if (!collection) return null;

      const expiresAt = collection.share_expires_at;
      if (expiresAt && new Date(expiresAt).getTime() <= Date.now()) return null;

      const { data: items, error: itemsError } = await supabase
        .from('collection_items')
        .select('id, product_id, color_name, color_hex, thumbnail_url, price_at_save, notes')
        .eq('collection_id', collection.id)
        .order('sort_order', { ascending: true, nullsFirst: false });

      if (itemsError) {
        logger.error('[usePublicCollection] falha ao ler itens da colecao publica', itemsError);
        throw itemsError;
      }

      return {
        id: collection.id,
        name: collection.name,
        description: collection.description,
        color: collection.icon_color,
        icon: collection.icon,
        shareExpiresAt: expiresAt,
        items: (items ?? []).map((row) => ({
          id: row.id,
          productId: row.product_id,
          colorName: row.color_name,
          colorHex: row.color_hex,
          thumbnailUrl: row.thumbnail_url,
          priceAtSave: row.price_at_save,
          notes: row.notes,
        })),
      };
    },
  });
}
