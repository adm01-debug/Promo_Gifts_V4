/**
 * CloseoutBadge (Medallion 4.3 item 5) — selo "Ponta de estoque" na PDP quando
 * `products.is_closeout = true` (produção 13/12/2026: 11 produtos ativos).
 *
 * `is_closeout` não está em `v_products_public`; a leitura é direta na base e só
 * funciona para usuário logado (a PDP fica atrás de ProtectedRoute). Erro de leitura
 * não mostra nada: o selo é acessório. Não usa `is_clearance` (regra do plano).
 */
import { useQuery } from '@tanstack/react-query';
import { PackageX } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { createClientLogger } from '@/lib/telemetry/structuredLogger';

const log = createClientLogger('products.closeout-badge');

export function useIsCloseout(productId: string | null | undefined): boolean {
  const { data } = useQuery({
    queryKey: ['products', 'is-closeout', productId],
    enabled: !!productId,
    staleTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
    queryFn: async (): Promise<boolean> => {
      const { data: row, error } = await supabase
        .from('products')
        .select('is_closeout')
        .eq('id', productId ?? '')
        .maybeSingle();
      if (error) {
        log.warn('leitura de is_closeout falhou', { message: error.message });
        return false;
      }
      return row?.is_closeout === true;
    },
  });
  return data === true;
}

export function CloseoutBadge({ productId }: { productId: string | null | undefined }) {
  if (!useIsCloseout(productId)) return null;
  return (
    <Badge variant="secondary" className="gap-1 text-[11px]" data-testid="pdp-closeout-badge">
      <PackageX className="h-3 w-3" />
      Ponta de estoque
    </Badge>
  );
}
