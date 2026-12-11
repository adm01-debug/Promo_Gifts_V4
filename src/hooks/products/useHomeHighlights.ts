import { useQuery } from '@tanstack/react-query';
import { untypedFrom } from '@/lib/supabase-untyped';

/**
 * Item de `vw_novelties_home_highlights`: as 4 novidades marcadas com
 * `product_novelties.is_highlighted = true` (curadoria manual), já filtradas no
 * banco por produto ativo, com preço e imagem. A view aplica ORDER BY
 * detected_at DESC e LIMIT 4 — o front não reordena nem trunca.
 */
export interface HomeHighlight {
  novelty_id: string;
  product_id: string;
  product_name: string;
  product_sku: string | null;
  supplier_reference: string | null;
  primary_image_url: string | null;
  sale_price: number | null;
  detected_at: string | null;
  expires_at: string | null;
  days_remaining: number | null;
  expiring_soon: boolean | null;
  supplier_code: string | null;
  source: string | null;
  is_highlighted: boolean | null;
}

export const HOME_HIGHLIGHTS_QUERY_KEY = ['home-highlights'] as const;

export async function fetchHomeHighlights(): Promise<HomeHighlight[]> {
  const { data, error } = await untypedFrom<HomeHighlight>('vw_novelties_home_highlights')
    .select(
      'novelty_id, product_id, product_name, product_sku, supplier_reference, primary_image_url, sale_price, detected_at, expires_at, days_remaining, expiring_soon, supplier_code, source, is_highlighted',
    )
    .order('detected_at', { ascending: false });

  // Vitrine: erro não pode derrubar a home — a faixa simplesmente não aparece.
  if (error) return [];
  return data ?? [];
}

/**
 * Faixa de destaques da home. A view só tem SELECT para `authenticated`
 * (anon sem SELECT: visitante anônimo recebe erro e a faixa some, ver
 * fetchHomeHighlights). Sem guard de sessão: o erro já degrada para [].
 */
export function useHomeHighlights(enabled = true) {
  return useQuery<HomeHighlight[]>({
    queryKey: HOME_HIGHLIGHTS_QUERY_KEY,
    queryFn: fetchHomeHighlights,
    enabled,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
}
