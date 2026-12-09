/**
 * AutomationStatsCard — "Automação do catálogo por fornecedor" em /system/status: % de produtos com
 * categoria e com preço de venda, vínculos de categoria e de material (get_automation_stats).
 */
import { useState } from 'react';
import { AlertTriangle, RefreshCw, Wand2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useAutomationStats } from '@/hooks/admin/useAutomationStats';
import { useSuppliers } from '@/hooks/products/useSuppliers';
import { cn } from '@/lib/utils';

const nf = new Intl.NumberFormat('pt-BR');

function pct(value: number | null): string {
  return value === null ? '—' : `${value.toLocaleString('pt-BR')}%`;
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-xl font-semibold tabular-nums">{value}</p>
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function AutomationStatsCard() {
  const [supplierId, setSupplierId] = useState('');
  const { suppliers, isLoading: loadingSuppliers } = useSuppliers();
  const { data, isLoading, isError, error, refetch, isRefetching } = useAutomationStats(supplierId);

  return (
    <Card data-testid="automation-stats-card">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Wand2 className="h-5 w-5" />
            Automação do catálogo por fornecedor
          </CardTitle>
          <div className="flex items-center gap-2">
            <label htmlFor="automation-supplier" className="text-sm text-muted-foreground">
              Fornecedor
            </label>
            <select
              id="automation-supplier"
              className="rounded border bg-background px-2 py-1 text-sm"
              value={supplierId}
              disabled={loadingSuppliers}
              onChange={(event) => setSupplierId(event.target.value)}
            >
              <option value="">Todos</option>
              {suppliers.map((supplier) => (
                <option key={supplier.id} value={supplier.id}>
                  {supplier.name}
                </option>
              ))}
            </select>
            <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isRefetching}>
              <RefreshCw className={cn('mr-2 h-4 w-4', isRefetching && 'animate-spin')} />
              Atualizar
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading && (
          <div className="space-y-2">
            <Skeleton className="h-5 w-full" />
            <Skeleton className="h-5 w-2/3" />
          </div>
        )}

        {isError && (
          <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            Falha na leitura das métricas de automação:{' '}
            {error instanceof Error ? error.message : 'erro desconhecido'}
          </div>
        )}

        {data?.totalProducts === 0 && (
          <p className="text-sm text-muted-foreground">Nenhum produto para este fornecedor.</p>
        )}

        {data?.totalProducts !== undefined && data.totalProducts > 0 && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <Stat label="Produtos" value={nf.format(data.totalProducts)} />
            <Stat
              label="Com categoria"
              value={pct(data.categoryPct)}
              hint={`${nf.format(data.withCategory)} com · ${nf.format(data.withoutCategory)} sem`}
            />
            <Stat
              label="Com preço de venda"
              value={pct(data.salePricePct)}
              hint={`${nf.format(data.withSalePrice)} com · ${nf.format(data.withoutSalePrice)} sem`}
            />
            <Stat label="Vínculos de categoria" value={nf.format(data.categoryAssignments)} />
            <Stat label="Vínculos de material" value={nf.format(data.materialLinks)} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
