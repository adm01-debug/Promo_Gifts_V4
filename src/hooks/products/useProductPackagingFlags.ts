import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';

/**
 * useProductPackagingFlags — o produto vem com embalagem, tem opcional ou obrigatória?
 *
 * Lê `fn_product_has_packaging(p_product_id)`, que conta `product_packagings` ativas por
 * `relationship_type`. A tabela só é legível por usuário logado (policy auth_read_product_packagings),
 * então a consulta só roda com sessão. Falha vira "sem flags" + log: nunca quebra a página.
 */
export interface ProductPackagingFlags {
  has_included: boolean;
  has_optional: boolean;
  has_required: boolean;
  packaging_count: number;
}

export function parsePackagingFlags(raw: unknown): ProductPackagingFlags | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const r: Record<string, unknown> = { ...raw };
  const count = typeof r.packaging_count === 'number' ? r.packaging_count : 0;
  return {
    has_included: r.has_included === true,
    has_optional: r.has_optional === true,
    has_required: r.has_required === true,
    packaging_count: count,
  };
}

export function useProductPackagingFlags(productId: string | null | undefined) {
  const { user, rolesLoaded } = useAuth();

  return useQuery({
    queryKey: ['product-packaging-flags', productId ?? null] as const,
    enabled: !!productId && !!user && rolesLoaded,
    staleTime: 10 * 60_000,
    gcTime: 30 * 60_000,
    retry: 1,
    queryFn: async (): Promise<ProductPackagingFlags | null> => {
      const { data, error } = await supabase.rpc('fn_product_has_packaging', {
        p_product_id: productId!,
      });
      if (error) {
        logger.error('fn_product_has_packaging falhou', error);
        return null;
      }
      return parsePackagingFlags(data);
    },
  });
}
