/**
 * HistoricalPriceOverlay (C6 #2) — Badge "era R$X há 30d" ao lado do preço atual.
 * Busca em price_history (ou retorna null se tabela inexistente / sem dados).
 */
import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Badge } from '@/components/ui/badge';
import { TrendingDown, TrendingUp, Minus } from 'lucide-react';

interface Props {
  productId: string;
  /** Quando informado, consulta a variante exata (é nela que price_history é gravada). */
  variantId?: string | null;
  currentPrice: number;
  enabled?: boolean;
  formatCurrency: (v: number) => string;
}

export function HistoricalPriceOverlay({
  productId,
  variantId,
  currentPrice,
  enabled = true,
  formatCurrency,
}: Props) {
  const [oldPrice, setOldPrice] = useState<number | null>(null);

  useEffect(() => {
    if (!enabled) {
      setOldPrice(null);
      return;
    }
    let active = true;
    (async () => {
      try {
        const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
        const target = variantId ?? productId;
        const { data, error } = await supabase
          .from('price_history')
          .select('new_values, changed_at')
          .eq('variant_id', target)
          .lte('changed_at', thirtyDaysAgo)
          .order('changed_at', { ascending: false })
          .limit(5);
        if (!active || error || !data?.length) return;
        // new_values pode registrar apenas `cost`; usa a entrada mais recente que tenha `price`.
        const found = data
          .map((row) => Number((row.new_values as Record<string, unknown> | null)?.price))
          .find((v) => Number.isFinite(v) && v > 0);
        setOldPrice(found ?? null);
      } catch {
        /* tabela inexistente — silencioso */
      }
    })();
    return () => {
      active = false;
    };
  }, [productId, variantId, enabled]);

  if (!enabled || oldPrice === null || oldPrice === currentPrice) return null;
  // Sem preço atual não há variação para exibir (evita "−100%" e "Era R$ 0,00").
  if (!Number.isFinite(currentPrice) || currentPrice <= 0) return null;
  const diff = currentPrice - oldPrice;
  const pct = (diff / oldPrice) * 100;
  const Icon = diff < 0 ? TrendingDown : diff > 0 ? TrendingUp : Minus;
  const variant = diff < 0 ? 'default' : 'secondary';

  return (
    <Badge
      variant={variant}
      className="mt-1 gap-1 text-[10px]"
      title={`Era ${formatCurrency(oldPrice)} há 30 dias`}
    >
      <Icon className="h-3 w-3" />
      {pct > 0 ? '+' : ''}
      {pct.toFixed(1)}% (30d)
    </Badge>
  );
}
