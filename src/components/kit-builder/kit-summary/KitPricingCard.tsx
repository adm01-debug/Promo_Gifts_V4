import { hasKnownKitPrices } from '@/lib/kit-builder/pricing-availability';
import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Info, RefreshCw, TrendingUp } from 'lucide-react';
import type { KitPriceRefresh } from '@/hooks/kit-builder/useKitCatalogPriceRefresh';
import { cn } from '@/lib/utils';
import {
  formatCurrency,
  generatePriceBreakdown,
  calculateTotalKitPrice,
  type KitState,
} from '@/lib/kit-builder';
import { KIT_QUANTITY_PRESETS } from '@/lib/kit-builder/quantity-discount';
import type { KitDiscountFor } from '@/hooks/kit-builder/useKitQuantityDiscount';

interface KitPricingCardProps {
  kitState: KitState;
  kitQuantity: number;
  onKitQuantityChange: (quantity: number) => void;
  /** Única saída do kit travado por preço desconhecido, sem recarregar a página. */
  priceRefresh?: KitPriceRefresh;
  /** Desconto por quantidade de kit; ausente = sem faixa cadastrada. */
  discountFor?: KitDiscountFor;
  discountError?: boolean;
}

export function KitPricingCard({
  kitState,
  kitQuantity,
  onKitQuantityChange,
  priceRefresh,
  discountFor,
  discountError,
}: KitPricingCardProps) {
  const { box, items, personalization } = kitState;
  const pricing = calculateTotalKitPrice(box, items, personalization, kitQuantity);
  const breakdown = generatePriceBreakdown(box, items, personalization, kitQuantity);
  const [basis, setBasis] = useState<'kit' | 'lote'>('lote');
  const divisor = basis === 'kit' ? kitQuantity || 1 : 1;
  const pricesKnown = hasKnownKitPrices(kitState);
  // Personalização sem preço não entra como R$ 0: o total fica pendente.
  const personalizationPriced = pricing.personalizationPriced;
  const totalsKnown = pricesKnown && personalizationPriced;
  const totalLabel = pricesKnown ? 'Preço pendente' : 'Não informado';
  const discount = totalsKnown ? discountFor?.(kitQuantity, pricing.subtotal) : null;
  const total = discount?.total ?? pricing.total;
  const unitPrice = discount ? total / (kitQuantity || 1) : pricing.unitPrice;

  return (
    <>
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-lg">Detalhamento de Preços</CardTitle>
            <Tabs value={basis} onValueChange={(v) => setBasis(v as 'kit' | 'lote')}>
              <TabsList className="h-8">
                <TabsTrigger value="kit" className="h-6 px-2 text-xs">
                  Por kit
                </TabsTrigger>
                <TabsTrigger value="lote" className="h-6 px-2 text-xs">
                  Total do lote
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {!pricesKnown && (
              <div className="space-y-2">
                <p role="status" className="text-sm text-muted-foreground">
                  Não informado — aguarde preços válidos do catálogo.
                </p>
                {priceRefresh && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={priceRefresh.isRefreshing}
                    onClick={() => {
                      priceRefresh.refresh();
                    }}
                  >
                    <RefreshCw
                      className={cn('mr-2 h-4 w-4', priceRefresh.isRefreshing && 'animate-spin')}
                    />
                    {priceRefresh.isRefreshing
                      ? 'Consultando catálogo…'
                      : 'Atualizar preços do catálogo'}
                  </Button>
                )}
              </div>
            )}
            {(pricesKnown ? breakdown : []).map((item, index) => (
              <div
                key={index}
                className={cn(
                  'flex items-center justify-between py-2',
                  item.isPersonalization && 'pl-4 text-primary',
                )}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className={cn(item.isPersonalization && 'text-sm')}>{item.label}</span>
                    {item.quantity && item.quantity > 1 && (
                      <span className="text-xs text-muted-foreground">
                        ({item.quantity}x {formatCurrency(item.unitPrice)}
                        {item.isPersonalization &&
                        Math.abs(item.totalPrice - item.quantity * item.unitPrice) > 0.005
                          ? ' preço-base'
                          : ''}
                        )
                      </span>
                    )}
                  </div>
                  {item.isPersonalization && (item.setupFloor ?? 0) > 0 && (
                    <p className="text-xs text-muted-foreground">
                      Piso/setup considerado: {formatCurrency(item.setupFloor ?? 0)} (não aditivo)
                    </p>
                  )}
                </div>
                <span className={cn('font-medium', item.isPersonalization && 'text-sm')}>
                  {formatCurrency(item.totalPrice / divisor)}
                </span>
              </div>
            ))}
          </div>
          <Separator className="my-4" />
          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span>
                Produtos ({kitQuantity} {kitQuantity === 1 ? 'kit' : 'kits'})
              </span>
              <span>
                {pricesKnown ? formatCurrency(pricing.productsPrice / divisor) : 'Não informado'}
              </span>
            </div>
            {(pricing.personalizationPrice > 0 || !personalizationPriced) && (
              <div className="flex justify-between text-sm text-primary">
                <span>Personalização</span>
                <span>
                  {personalizationPriced
                    ? formatCurrency(pricing.personalizationPrice / divisor)
                    : 'Preço pendente'}
                </span>
              </div>
            )}
            {!personalizationPriced && (
              <p role="status" className="text-xs text-muted-foreground">
                Aguarde o preço da gravação: o total só fica firme com a personalização precificada.
              </p>
            )}
            {discount && discount.percent > 0 && (
              <div className="flex justify-between text-sm text-success">
                <span>Desconto por quantidade ({discount.percent}%)</span>
                <span>- {formatCurrency(discount.amount / divisor)}</span>
              </div>
            )}
            {discount?.limitedBySeller && (
              <p className="text-xs text-muted-foreground">
                A faixa dá {discount.tierPercent}%; o seu limite de desconto permite{' '}
                {discount.percent}%.
              </p>
            )}
            {discountError && (
              <p role="status" className="text-xs text-muted-foreground">
                Não foi possível conferir o desconto por quantidade.
              </p>
            )}
          </div>
          <Separator className="my-4" />
          <div className="flex items-center justify-between">
            <div>
              <p className="text-lg font-bold">
                {basis === 'kit' ? 'Total por kit' : 'Total do lote'}
              </p>
              <p className="text-sm text-muted-foreground">
                {totalsKnown ? formatCurrency(unitPrice) : totalLabel}/kit
              </p>
            </div>
            <p data-testid="kit-summary-total" className="text-2xl font-bold text-primary">
              {totalsKnown ? formatCurrency(total / divisor) : totalLabel}
            </p>
          </div>
          <div className="mt-3 flex items-start gap-2 rounded-lg border border-border/50 bg-secondary/30 px-3 py-2">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
            <p className="text-xs text-muted-foreground">
              Frete e tributos não estão incluídos neste total. Eles são calculados à parte no
              orçamento final.
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <TrendingUp className="h-4 w-4 text-primary" />
            Preço por Quantidade
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-5 gap-2 text-center">
            {KIT_QUANTITY_PRESETS.map((qty) => {
              const qtyPricing = calculateTotalKitPrice(box, items, personalization, qty);
              const qtyDiscount =
                pricesKnown && qtyPricing.personalizationPriced
                  ? discountFor?.(qty, qtyPricing.subtotal)
                  : null;
              const qtyUnitPrice = qtyDiscount ? qtyDiscount.total / qty : qtyPricing.unitPrice;
              const isCurrentQty = qty === kitQuantity;
              return (
                <button
                  key={qty}
                  onClick={() => onKitQuantityChange(qty)}
                  className={cn(
                    'cursor-pointer rounded-lg border p-2.5 transition-all',
                    isCurrentQty
                      ? 'border-primary bg-primary/10 ring-1 ring-primary'
                      : 'border-border/50 bg-secondary/30 hover:border-primary/30',
                  )}
                >
                  <p className="text-[11px] text-muted-foreground">{qty} kits</p>
                  <p className={cn('text-sm font-bold', isCurrentQty && 'text-primary')}>
                    {pricesKnown && qtyPricing.personalizationPriced
                      ? formatCurrency(qtyUnitPrice)
                      : totalLabel}
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    /kit
                    {qtyDiscount && qtyDiscount.percent > 0 && (
                      <span className="text-success"> (-{qtyDiscount.percent}%)</span>
                    )}
                  </p>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </>
  );
}
