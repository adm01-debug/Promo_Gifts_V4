import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';

/** Mesmo item do store local (useRecentlyViewedStore). */
export interface RecentlyViewedSyncItem {
  productId: string;
  viewedAt: string;
}

/**
 * Une histórico local e remoto: um item por produto (vence o viewedAt mais recente),
 * ordenado do mais novo para o mais antigo e limitado a `max`.
 */
export function mergeRecentlyViewed(
  local: RecentlyViewedSyncItem[],
  remote: RecentlyViewedSyncItem[],
  max: number,
): RecentlyViewedSyncItem[] {
  const byProduct = new Map<string, RecentlyViewedSyncItem>();
  for (const item of [...local, ...remote]) {
    const current = byProduct.get(item.productId);
    if (!current || Date.parse(item.viewedAt) > Date.parse(current.viewedAt)) {
      byProduct.set(item.productId, item);
    }
  }
  return [...byProduct.values()]
    .sort((a, b) => Date.parse(b.viewedAt) - Date.parse(a.viewedAt))
    .slice(0, max);
}

/** Histórico do usuário no servidor (mais recentes primeiro). */
export async function fetchRemoteRecentlyViewed(
  userId: string,
  limit: number,
): Promise<RecentlyViewedSyncItem[]> {
  const { data, error } = await supabase
    .from('recently_viewed_products')
    .select('product_id, viewed_at')
    .eq('user_id', userId)
    .order('viewed_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []).map((row) => ({ productId: row.product_id, viewedAt: row.viewed_at }));
}

/** Upsert por (user_id, product_id); o trigger do banco mantém só os 50 últimos. */
export async function upsertRemoteRecentlyViewed(
  userId: string,
  items: RecentlyViewedSyncItem[],
): Promise<void> {
  if (items.length === 0) return;
  const { error } = await supabase.from('recently_viewed_products').upsert(
    items.map((i) => ({ user_id: userId, product_id: i.productId, viewed_at: i.viewedAt })),
    { onConflict: 'user_id,product_id' },
  );
  if (error) throw error;
}

export async function deleteRemoteRecentlyViewed(userId: string, productId: string): Promise<void> {
  const { error } = await supabase
    .from('recently_viewed_products')
    .delete()
    .eq('user_id', userId)
    .eq('product_id', productId);
  if (error) throw error;
}

export async function clearRemoteRecentlyViewed(userId: string): Promise<void> {
  const { error } = await supabase.from('recently_viewed_products').delete().eq('user_id', userId);
  if (error) throw error;
}

/**
 * Executa `op` em segundo plano para o usuário da sessão atual. Sem sessão não faz nada;
 * qualquer falha só é logada (a faixa continua funcionando via localStorage).
 */
export function runInBackground(op: (userId: string) => Promise<void>, label: string): void {
  void (async () => {
    try {
      const { data } = await supabase.auth.getSession();
      const userId = data.session?.user?.id;
      if (userId) await op(userId);
    } catch (err) {
      logger.warn(`[recentlyViewedSync] ${label} falhou (segue só local)`, err);
    }
  })();
}
