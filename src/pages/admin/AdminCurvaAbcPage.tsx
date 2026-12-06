import { useState } from 'react';
import { AlertCircle, BarChart3, PackageX } from 'lucide-react';
import { PageSEO } from '@/components/seo/PageSEO';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useAbcCurve, type AbcMetric } from '@/hooks/products/useAbcCurve';

const METRIC_LABELS: Record<AbcMetric, string> = {
  stock_value: 'Valor imobilizado',
  revenue: 'Faturamento',
  quantity: 'Unidades vendidas',
};

/** Ordem do seletor, tipada: evita cast de `Object.keys` (Gate 1.9). */
const METRIC_ORDER: AbcMetric[] = ['stock_value', 'revenue', 'quantity'];

const CLASS_HINT: Record<'A' | 'B' | 'C', string> = {
  A: 'até 80% do total — prioridade máxima',
  B: 'de 80% a 95% — atenção média',
  C: 'últimos 5% — cauda longa',
};

const CLASS_STYLE: Record<'A' | 'B' | 'C', string> = {
  A: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200',
  B: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200',
  C: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200',
};

const BRL = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  maximumFractionDigits: 0,
});

function formatMetric(value: number, metric: AbcMetric): string {
  if (metric === 'quantity') return `${value.toLocaleString('pt-BR')} un`;
  return BRL.format(value);
}

export default function AdminCurvaAbcPage() {
  const [metric, setMetric] = useState<AbcMetric>('stock_value');
  const { data, isLoading, isError } = useAbcCurve(metric);

  return (
    <>
      <PageSEO
        title="Curva ABC"
        description="Classificação ABC do catálogo por valor imobilizado, faturamento ou volume."
        path="/admin/curva-abc"
        noIndex
      />
      <div className="mx-auto w-full max-w-[1920px] animate-fade-in space-y-4 px-3 py-3 pb-24 sm:px-4 sm:py-4 md:pb-6 lg:px-6 xl:px-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-primary/10 p-3">
              <BarChart3 className="h-8 w-8 text-primary" />
            </div>
            <div>
              <h1
                data-testid="page-title-curva-abc"
                className="font-display text-3xl font-bold tracking-tight"
              >
                Curva ABC
              </h1>
              <p className="text-muted-foreground">
                Quais produtos concentram o dinheiro do catálogo
              </p>
            </div>
          </div>
          <Select
            value={metric}
            onValueChange={(v) => {
              const next = METRIC_ORDER.find((m) => m === v);
              if (next) setMetric(next);
            }}
          >
            <SelectTrigger className="sm:w-[240px]" data-testid="abc-metric">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {METRIC_ORDER.map((key) => (
                <SelectItem key={key} value={key}>
                  {METRIC_LABELS[key]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3" data-testid="abc-loading">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-28 w-full" />
            ))}
          </div>
        ) : isError ? (
          <div
            className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
            data-testid="abc-error"
          >
            <AlertCircle className="h-4 w-4" />
            Não foi possível calcular a curva ABC.
          </div>
        ) : !data || data.rows.length === 0 ? (
          <div
            className="flex flex-col items-center gap-2 rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground"
            data-testid="abc-empty"
          >
            <PackageX className="h-8 w-8 opacity-40" />
            Nenhum produto com {METRIC_LABELS[metric].toLowerCase()} registrado.
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3" data-testid="abc-classes">
              {(['A', 'B', 'C'] as const).map((cls) => (
                <Card key={cls} data-testid={`abc-class-${cls}`}>
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                      <Badge className={CLASS_STYLE[cls]}>Classe {cls}</Badge>
                      <span className="text-sm text-muted-foreground">
                        {data.totals[cls].produtos.toLocaleString('pt-BR')} produtos
                      </span>
                    </div>
                    <p className="mt-2 font-display text-2xl font-bold">
                      {formatMetric(data.totals[cls].valor, metric)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {data.totals[cls].share.toFixed(1)}% do total · {CLASS_HINT[cls]}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>

            <div className="overflow-x-auto rounded-lg border" data-testid="abc-table">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-16">#</TableHead>
                    <TableHead>Produto</TableHead>
                    <TableHead className="text-right">{METRIC_LABELS[metric]}</TableHead>
                    <TableHead className="text-right">% do total</TableHead>
                    <TableHead className="text-right">Acumulado</TableHead>
                    <TableHead className="text-center">Classe</TableHead>
                    <TableHead className="text-right">Estoque</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.rows.map((row) => {
                    const cls =
                      row.abc_class === 'A' ? 'A' : row.abc_class === 'B' ? 'B' : ('C' as const);
                    return (
                      <TableRow key={row.product_id} data-testid="abc-row">
                        <TableCell className="text-sm text-muted-foreground">
                          {row.rank_position}
                        </TableCell>
                        <TableCell className="max-w-[360px]">
                          <span className="block truncate font-medium">{row.name}</span>
                          <span className="text-xs text-muted-foreground">{row.sku}</span>
                        </TableCell>
                        <TableCell className="text-right text-sm font-medium">
                          {formatMetric(row.metric_value, metric)}
                        </TableCell>
                        <TableCell className="text-right text-sm">
                          {row.percentage.toFixed(2)}%
                        </TableCell>
                        <TableCell className="text-right text-sm">
                          {row.cumulative_percentage.toFixed(2)}%
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge className={CLASS_STYLE[cls]}>{cls}</Badge>
                        </TableCell>
                        <TableCell className="text-right text-sm">
                          {row.stock_quantity.toLocaleString('pt-BR')}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </div>
    </>
  );
}
