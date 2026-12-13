import { useCallback } from 'react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useFavoritesStore, type FavoriteVariantInfo } from '@/stores/useFavoritesStore';
import { logger } from '@/lib/logger';
import type { Json } from '@/integrations/supabase/types';

export interface FavoriteBulkEntry {
  productId: string;
  variant?: FavoriteVariantInfo;
  /** Preco efetivo no momento do favorito (sale_price quando houver). */
  priceAtSave?: number | null;
}

export interface FavoriteBulkResult {
  /** Quantos produtos entraram no store local (estado visual "favoritado"). */
  added: number;
  /** Quantos chegaram ao servidor (0 quando anonimo ou quando o remote falhou). */
  saved: number;
  /** true quando a gravacao remota concluiu sem erro. */
  remote: boolean;
  error?: string;
}

/**
 * Extrai a mensagem de um erro do Supabase (PostgrestError nao e `Error`).
 */
function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message: unknown }).message;
    if (typeof message === 'string' && message.length > 0) return message;
  }
  return fallback;
}

/**
 * Favorita em lote (ou um unico produto) gravando em `favorite_items` na lista
 * padrao do usuario, alem do store local que alimenta o estado visual.
 *
 * Existe porque `useFavoritesStore.addFavorite` so grava localStorage: usos
 * fora do catalogo (selecao em massa, FAB de acoes rapidas) deixavam o favorito
 * invisivel em outros aparelhos e ausente da pagina de Favoritos.
 *
 * Nao usa `useFavoriteLists` de proposito: cards "leves" montam milhares de
 * instancias e nao devem abrir observers de query. A lista padrao e resolvida
 * sob demanda pela RPC `ensure_default_favorite_list`.
 */
export function useFavoriteBulkAdd() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const addFavorite = useFavoritesStore((s) => s.addFavorite);

  const addMany = useCallback(
    async (entries: FavoriteBulkEntry[]): Promise<FavoriteBulkResult> => {
      const unique = new Map<string, FavoriteBulkEntry>();
      entries.forEach((entry) => {
        if (entry?.productId && !unique.has(entry.productId)) unique.set(entry.productId, entry);
      });
      const list = [...unique.values()];

      let added = 0;
      const { isFavorite } = useFavoritesStore.getState();
      list.forEach((entry) => {
        if (!isFavorite(entry.productId)) {
          addFavorite(entry.productId, entry.variant);
          added += 1;
        }
      });

      if (!user || list.length === 0) {
        return { added, saved: 0, remote: false };
      }

      try {
        const { data: listId, error: listError } = await supabase.rpc(
          'ensure_default_favorite_list',
          {
            _user_id: user.id,
          },
        );
        if (listError) throw listError;
        if (!listId) throw new Error('Lista padrao de favoritos indisponivel');

        const rows = list.map((entry) => ({
          list_id: listId,
          user_id: user.id,
          product_id: entry.productId,
          variant_id: entry.variant?.variant_id ?? null,
          variant_info: (entry.variant ?? null) as Json,
          price_at_save: entry.priceAtSave ?? null,
        }));

        const { error } = await supabase.from('favorite_items').upsert(rows as never, {
          onConflict: 'list_id,product_id,variant_id',
          ignoreDuplicates: true,
        });
        if (error) throw error;

        qc.invalidateQueries({ queryKey: ['favorite-membership'] });
        qc.invalidateQueries({ queryKey: ['favorite-items'] });
        qc.invalidateQueries({ queryKey: ['favorite-lists'] });
        return { added, saved: rows.length, remote: true };
      } catch (error) {
        logger.warn('[useFavoriteBulkAdd] remote save failed:', error);
        return {
          added,
          saved: 0,
          remote: false,
          error: errorMessage(error, 'Erro ao salvar favoritos'),
        };
      }
    },
    [user, qc, addFavorite],
  );

  const addOne = useCallback((entry: FavoriteBulkEntry) => addMany([entry]), [addMany]);

  const removeAll = useCallback(
    async (productIds: string[]): Promise<FavoriteBulkResult> => {
      const ids = [...new Set(productIds.filter(Boolean))];
      let removed = 0;
      const { removeFavorite, isFavorite } = useFavoritesStore.getState();
      ids.forEach((productId) => {
        if (isFavorite(productId)) {
          removeFavorite(productId);
          removed += 1;
        }
      });

      if (!user || ids.length === 0) {
        return { added: removed, saved: 0, remote: false };
      }

      try {
        const { error } = await supabase
          .from('favorite_items')
          .delete()
          .eq('user_id', user.id)
          .in('product_id', ids);
        if (error) throw error;

        qc.invalidateQueries({ queryKey: ['favorite-membership'] });
        qc.invalidateQueries({ queryKey: ['favorite-items'] });
        qc.invalidateQueries({ queryKey: ['favorite-lists'] });
        return { added: removed, saved: ids.length, remote: true };
      } catch (error) {
        logger.warn('[useFavoriteBulkAdd] remote delete failed:', error);
        return {
          added: removed,
          saved: 0,
          remote: false,
          error: errorMessage(error, 'Erro ao remover favoritos'),
        };
      }
    },
    [user, qc],
  );

  return { addMany, addOne, removeAll };
}
