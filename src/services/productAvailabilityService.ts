/**
 * Lê quais produtos do carrinho estão fora de linha (`products.is_active = false`).
 *
 * Lê a tabela-base porque as views do catálogo não garantem o campo. Em erro
 * lança: o chamador avisa o vendedor e segue — bloquear a venda por falha de
 * leitura seria pior do que orçar com um produto que pode estar inativo.
 */
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';

export async function fetchInactiveProductIds(productIds: readonly string[]): Promise<Set<string>> {
  const ids = [...new Set(productIds.filter(Boolean))];
  if (ids.length === 0) return new Set();

  const { data, error } = await supabase
    .from('products')
    .select('id, is_active')
    .in('id', ids)
    .eq('is_active', false);

  if (error) {
    logger.error('[productAvailabilityService] falha ao ler is_active', {
      code: error.code,
      message: error.message,
    });
    throw error;
  }
  return new Set((data ?? []).map((row) => row.id));
}
