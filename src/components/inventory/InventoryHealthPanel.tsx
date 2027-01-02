/**
 * InventoryHealthPanel — saúde do inventário sobre a base inteira.
 *
 * POR QUE EXISTE: a RPC `get_inventory_health()` já estava em produção, com
 * EXECUTE para `authenticated`, e nenhuma tela a chamava. Os números que ela
 * consolida — produtos ativos, quantos estão sem estoque e quanto há
 * imobilizado — não apareciam em lugar nenhum do app.
 *
 * Difere do que o StockDashboard mostra: aqui a contagem é feita no servidor
 * sobre toda a base, não sobre a página carregada no cliente.
 *
 * Mora fora do StockDashboard.tsx porque aquele arquivo está em 768 linhas com
 * teto 768 no `.file-size-baseline.json`.
 */
import { AlertTriangle, PackageX, Boxes, Wallet } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { StatCard } from './StockStatCard';
import { useInventoryHealth } from '@/hooks/stock/useInventoryHealth';

const integer = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });

function formatCurrencyCompact(value: number, currency: string) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: currency || 'BRL',
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value);
}

function formatCurrencyFull(value: number, currency: string) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: currency || 'BRL',
    maximumFractionDigits: 2,
  }).format(value);
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <Card data-testid="inventory-health-panel">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <div className="skin-icon flex h-7 w-7 items-center justify-center rounded-lg">
            <Boxes className="h-3.5 w-3.5" />
          </div>
          Saúde do inventário
        </CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

export function InventoryHealthPanel() {
  const { data, isLoading, isError } = useInventoryHealth();

  if (isLoading) {
    return (
      <Shell>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
      </Shell>
    );
  }

  if (isError) {
    return (
      <Shell>
        <p className="text-sm text-muted-foreground" data-testid="inventory-health-error">
          Não foi possível carregar a saúde do inventário.
        </p>
      </Shell>
    );
  }

  if (!data) {
    return (
      <Shell>
        <p className="text-sm text-muted-foreground" data-testid="inventory-health-empty">
          Sem dados de inventário ainda.
        </p>
      </Shell>
    );
  }

  const { summary, inventory, alerts, generated_at: generatedAt } = data;
  const geradoEm = generatedAt ? new Date(generatedAt) : null;
  const geradoEmValido = geradoEm && !Number.isNaN(geradoEm.getTime()) ? geradoEm : null;

  return (
    <Shell>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Produtos ativos"
          value={integer.format(summary.total_products)}
          icon={<Boxes className="h-4 w-4" />}
          subtitle={`${integer.format(summary.with_stock)} com estoque (${summary.with_stock_pct}%)`}
          tooltip="Produtos ativos e não excluídos, contados no servidor sobre a base inteira."
        />
        <StatCard
          title="Sem estoque"
          value={integer.format(summary.no_stock)}
          icon={<PackageX className="h-4 w-4" />}
          variant={summary.no_stock > 0 ? 'error' : 'success'}
          subtitle={`${summary.no_stock_pct}% do catálogo ativo`}
          tooltip="Produtos ativos sem nenhuma variação com saldo — não vendem hoje."
        />
        <StatCard
          title="Estoque baixo"
          value={integer.format(alerts.critical_low_stock)}
          icon={<AlertTriangle className="h-4 w-4" />}
          variant={alerts.critical_low_stock > 0 ? 'warning' : 'success'}
          subtitle="Repor antes de zerar"
          tooltip="Produtos ativos cujo saldo já está em faixa crítica."
        />
        {inventory.total_value === null ? (
          <StatCard
            title="Unidades em estoque"
            value={integer.format(inventory.total_units)}
            icon={<Boxes className="h-4 w-4" />}
            subtitle="Saldo das variações ativas"
            tooltip="Total de unidades em estoque nos produtos ativos."
          />
        ) : (
          <StatCard
            title="Valor imobilizado"
            value={formatCurrencyCompact(inventory.total_value, inventory.currency)}
            icon={<Wallet className="h-4 w-4" />}
            subtitle={`${integer.format(inventory.total_units)} unidades`}
            tooltip={`${formatCurrencyFull(inventory.total_value, inventory.currency)}${
              inventory.note ? ` — ${inventory.note}` : ''
            }`}
          />
        )}
      </div>
      {geradoEmValido && (
        <p className="mt-3 text-[10px] text-muted-foreground/70">
          Apurado em {geradoEmValido.toLocaleString('pt-BR')}
          {inventory.note ? ` · ${inventory.note}` : ''}
        </p>
      )}
    </Shell>
  );
}
