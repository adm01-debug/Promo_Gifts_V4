/**
 * ProductUsageSection (Medallion 4.3 item 7) — subseção opcional "Modo de uso" da PDP,
 * a partir de `products.modo_de_uso` (84 produtos ativos em produção, 13/12/2026).
 * Garantia (`warranty_months`) entra quando houver dado (hoje 0 produtos > 0).
 * Some sozinha sem dado ou com erro de leitura (leitura direta da base: só usuário logado).
 */
import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/integrations/supabase/client';
import { createClientLogger } from '@/lib/telemetry/structuredLogger';

const log = createClientLogger('products.usage-section');

export interface ProductUsageInfo {
  usage: string | null;
  warrantyMonths: number | null;
}

export function toUsageInfo(row: { modo_de_uso?: string | null; warranty_months?: number | null } | null): ProductUsageInfo {
  const usage = (row?.modo_de_uso ?? '').trim();
  const months = row?.warranty_months;
  return {
    usage: usage === '' ? null : usage,
    warrantyMonths: typeof months === 'number' && months > 0 ? months : null,
  };
}

export function ProductUsageSection({ productId }: { productId: string }) {
  const { data } = useQuery({
    queryKey: ['products', 'usage-info', productId],
    enabled: Boolean(productId),
    staleTime: 10 * 60 * 1000,
    queryFn: async (): Promise<ProductUsageInfo> => {
      const { data: row, error } = await supabase
        .from('products')
        .select('modo_de_uso,warranty_months')
        .eq('id', productId)
        .maybeSingle();
      if (error) {
        log.warn('leitura de modo_de_uso falhou', { message: error.message });
        return { usage: null, warrantyMonths: null };
      }
      return toUsageInfo(row);
    },
  });

  if (!data || (!data.usage && !data.warrantyMonths)) return null;
  return (
    <section aria-labelledby="product-usage-title" data-testid="product-usage">
      <h2 id="product-usage-title" className="mb-3 font-display text-lg font-semibold">
        Modo de uso
      </h2>
      {data.usage && (
        <p className="whitespace-pre-line text-sm text-muted-foreground">{data.usage}</p>
      )}
      {data.warrantyMonths && (
        <p className="mt-2 text-sm text-muted-foreground" data-testid="product-warranty">
          Garantia: {data.warrantyMonths} {data.warrantyMonths === 1 ? 'mês' : 'meses'}
        </p>
      )}
    </section>
  );
}
