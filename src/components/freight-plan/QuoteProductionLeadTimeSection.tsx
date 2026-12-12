/**
 * Prazo de produção de um orçamento já salvo (tela de leitura).
 *
 * Reaproveita o mesmo card e o mesmo motor do builder — nada de recálculo
 * paralelo. A diferença é só a origem: aqui os itens vêm do que foi persistido
 * e o prazo em dias é o que o vendedor gravou (`quotes.estimated_delivery_days`),
 * com o seletor de `delivery_time` (`21_dias`) apenas como reserva, porque em
 * leitura ninguém digita prazo.
 */
import { useMemo } from 'react';
import { Loader2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ProductionLeadTimeCard } from '@/components/freight-plan/ProductionLeadTimeCard';
import { buildQuoteLeadTimeSnapshot } from '@/components/freight-plan/productionLeadTimeFromQuote';
import { useFreightSettings } from '@/hooks/freight/useFreightSettings';

const NOOP = () => undefined;

interface QuoteProductionLeadTimeSectionProps {
  quote: {
    delivery_time?: string | null;
    items?: readonly {
      product_id?: string | null;
      product_name: string;
      quantity: number;
      personalizations?: readonly {
        technique_id?: string | null;
        location_code?: string | null;
        personalized_quantity?: number | null;
      }[];
    }[] | null;
    /** Dia da aprovação (`AAAA-MM-DD`); null = o prazo começa hoje. */
    approved_on?: string | null;
    /** Prazo em dias que o vendedor escolheu no builder; só leitura. */
    estimated_delivery_days?: number | null;
  };
}

export function QuoteProductionLeadTimeSection({ quote }: QuoteProductionLeadTimeSectionProps) {
  const snapshot = useMemo(() => buildQuoteLeadTimeSnapshot(quote), [quote]);
  const productNames = useMemo(
    () =>
      new Map(
        (quote.items ?? [])
          .filter((item) => item.product_id)
          .map((item) => [String(item.product_id), item.product_name] as const),
      ),
    [quote.items],
  );
  const freight = useFreightSettings();

  if (snapshot.items.length === 0) return null;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Prazo de produção</CardTitle>
      </CardHeader>
      <CardContent>
        {freight.isLoading ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Carregando parâmetros de prazo…
          </p>
        ) : freight.isError ? (
          <p className="text-sm text-destructive">
            Não foi possível carregar os parâmetros de prazo. Tente novamente mais tarde.
          </p>
        ) : (
          <ProductionLeadTimeCard
            items={snapshot.items}
            approvedOn={quote.approved_on ?? null}
            productNames={productNames}
            deliveryMode={snapshot.mode}
            requestedDate={snapshot.requestedDate}
            readOnly
            estimatedDeliveryDays={quote.estimated_delivery_days ?? snapshot.estimatedDeliveryDays ?? null}
            onEstimatedDeliveryDaysChange={NOOP}
          />
        )}
      </CardContent>
    </Card>
  );
}