/**
 * QuoteProductionLeadTimeSection — liga o card "Prazo de produção" ao estado
 * do construtor de orçamento. O card é o ponto único de cálculo e persistência
 * do `estimated_delivery_days`; aqui só traduzimos os itens do orçamento para
 * o formato que o cálculo de lead time entende e repassamos o resultado.
 */
import { useMemo } from 'react';
import { format } from 'date-fns';
import { ProductionLeadTimeCard } from '@/components/freight-plan/ProductionLeadTimeCard';
import type { QuoteItem } from '@/hooks/quotes/quoteTypes';

interface QuoteBuilderDeliverySlice {
  items: readonly QuoteItem[];
  deliveryMode: 'data' | 'prazo';
  deliveryDate?: Date;
  estimatedDeliveryDays: number | null;
  setEstimatedDeliveryDays: (days: number | null) => void;
}

interface QuoteProductionLeadTimeSectionProps {
  s: QuoteBuilderDeliverySlice;
  className?: string;
}

export function QuoteProductionLeadTimeSection({
  s,
  className,
}: QuoteProductionLeadTimeSectionProps) {
  const items = useMemo(
    () =>
      s.items.map((item) => ({
        productId: item.product_id || null,
        quantity: item.quantity,
        personalizations: (item.personalizations ?? []).map((pz) => ({
          techniqueId: pz.technique_id || null,
          locationCode: pz.location_code ?? null,
          quantity: pz.personalized_quantity ?? null,
        })),
      })),
    [s.items],
  );

  const productNames = useMemo(
    () => new Map(s.items.map((item) => [item.product_id, item.product_name])),
    [s.items],
  );

  return (
    <ProductionLeadTimeCard
      items={items}
      approvedOn={null}
      productNames={productNames}
      deliveryMode={s.deliveryMode}
      requestedDate={s.deliveryDate ? format(s.deliveryDate, 'yyyy-MM-dd') : null}
      estimatedDeliveryDays={s.estimatedDeliveryDays}
      onEstimatedDeliveryDaysChange={s.setEstimatedDeliveryDays}
      className={className}
    />
  );
}
