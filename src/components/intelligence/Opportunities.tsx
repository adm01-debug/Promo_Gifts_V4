/**
 * `Opportunities` — "Oportunidades perdidas": produtos muito cotados que vendem pouco.
 *
 * A regra de negócio já estava pronta em `fetchOpportunities`
 * (`useCommercialIntelligence.helpers.ts:421`): só entra produto com 2+ cotações e
 * conversão abaixo de 60%, ordenado por `opportunityScore` (quanto menor a conversão e
 * maior o volume de cotações, maior o score), limitado a 10. Esta é a sétima seção do
 * painel comercial — as outras seis (`IntelligenceKPICards`, `TrendingProducts`,
 * `SegmentAnalysis`, `TopClients`, `CategoryRanking`, `SupplierSales`) já tinham
 * componente; o hook `useOpportunities` era o único sem tela.
 */
import { TrendingDown } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { useOpportunities } from '@/hooks/intelligence';

/** Conversão de 0% é o caso mais grave; acima de 20% ainda é só "abaixo da média". */
function conversionTone(rate: number): 'destructive' | 'outline' | 'secondary' {
  if (rate === 0) return 'destructive';
  if (rate < 20) return 'secondary';
  return 'outline';
}

export function Opportunities({
  days = 30,
  categoryId,
  supplierId,
  productId,
}: {
  days?: number;
  categoryId?: string | null;
  supplierId?: string | null;
  productId?: string | null;
}) {
  const { data: opportunities, isLoading } = useOpportunities(
    days,
    categoryId,
    supplierId,
    productId,
  );

  if (isLoading) {
    return (
      <Card data-testid="opportunities-loading">
        <CardHeader className="pb-3">
          <Skeleton className="h-5 w-56" />
        </CardHeader>
        <CardContent className="space-y-2">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-10 rounded" />
          ))}
        </CardContent>
      </Card>
    );
  }

  const header = (
    <CardHeader className="pb-3">
      <CardTitle className="flex items-center gap-2 text-base">
        <div className="skin-icon flex h-7 w-7 items-center justify-center rounded-lg">
          <TrendingDown className="h-3.5 w-3.5" />
        </div>
        🎯 Oportunidades perdidas
      </CardTitle>
    </CardHeader>
  );

  if (!opportunities?.length) {
    return (
      <Card data-testid="opportunities-empty">
        {header}
        <CardContent>
          <p className="text-sm text-muted-foreground">
            Nenhum produto cotado com conversão baixa no período.
          </p>
        </CardContent>
      </Card>
    );
  }

  const maxScore = Math.max(...opportunities.map((o) => o.opportunityScore));

  return (
    <Card data-testid="opportunities-card">
      {header}
      <CardContent className="space-y-3">
        {opportunities.map((item, i) => {
          const pct = maxScore > 0 ? (item.opportunityScore / maxScore) * 100 : 0;
          return (
            <div
              key={(item.productSku || item.productId || item.productName) + i}
              className="space-y-1"
              data-testid="opportunities-row"
            >
              <div className="flex items-center justify-between text-sm">
                <div className="mr-2 flex-1 truncate">
                  <span className="font-medium">{item.productName}</span>
                  {item.productSku && (
                    <span className="ml-1 text-xs text-muted-foreground">({item.productSku})</span>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2 text-right">
                  <Badge variant={conversionTone(item.conversionRate)} className="text-[10px]">
                    {item.conversionRate}% conv.
                  </Badge>
                  <span className="text-[10px] text-muted-foreground">
                    {item.quoteCount} cot. / {item.orderCount} ped.
                  </span>
                </div>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div
                  className="skin-progress h-full rounded-full transition-all duration-500"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <p className="text-[11px] text-muted-foreground">{item.reason}</p>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
