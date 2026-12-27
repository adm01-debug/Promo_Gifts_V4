import { useQuery } from '@tanstack/react-query';
import { Package, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { fetchSalesKpis } from '@/components/dashboard/salesKpis';
import { useAuth } from '@/contexts/AuthContext';
import { useCurrentOrgId } from '@/hooks/common';
import { useSalesScope } from '@/lib/auth/visibility-scope';
import { formatCurrency } from '@/lib/format';

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-2xl font-bold">{value}</dd>
    </div>
  );
}

export function SalesKpiWidget() {
  const { user, rolesLoaded } = useAuth();
  const orgId = useCurrentOrgId();
  const scope = useSalesScope();
  const userId = user?.id ?? '';

  const { data, isError, refetch } = useQuery({
    queryKey: ['dashboard-sales-kpis', scope, userId, orgId],
    queryFn: () => fetchSalesKpis({ scope, userId, orgId: orgId ?? null }),
    enabled: !!userId && rolesLoaded,
    staleTime: 60_000,
  });

  return (
    <>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-sm font-medium">
          <Package className="h-4 w-4 text-primary" />
          {scope === 'self' ? 'Meus pedidos' : 'Pedidos da equipe'}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isError ? (
          <div className="flex flex-wrap items-center gap-2">
            <p role="alert" className="text-sm text-destructive">
              Não foi possível carregar os pedidos.
            </p>
            <Button variant="outline" size="sm" onClick={() => refetch()} className="gap-1">
              <RefreshCw className="h-3.5 w-3.5" />
              Tentar novamente
            </Button>
          </div>
        ) : !data ? (
          <p role="status" className="text-sm text-muted-foreground">
            Carregando pedidos…
          </p>
        ) : (
          <div className="space-y-4">
            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Figure label="Pedidos no mês" value={data.monthOrders.toLocaleString('pt-BR')} />
              <Figure label="Valor dos pedidos no mês" value={formatCurrency(data.monthRevenue)} />
              <Figure
                label="Pedidos em andamento"
                value={data.openOrders.toLocaleString('pt-BR')}
              />
            </dl>
            <div>
              <h3 className="mb-1 text-xs font-medium text-muted-foreground">
                Produtos mais pedidos no mês
              </h3>
              {data.topProducts.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhum pedido com itens neste mês.</p>
              ) : (
                <ol className="space-y-1">
                  {data.topProducts.map((product) => (
                    <li key={product.name} className="flex justify-between gap-3 text-sm">
                      <span className="truncate">{product.name}</span>
                      <span className="shrink-0 tabular-nums text-muted-foreground">
                        {product.quantity.toLocaleString('pt-BR')} un.
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </>
  );
}
