/**
 * Painel de custos de compra fora da validade (/admin/validade-precos).
 *
 * Lê `public.v_compras_catalogo` — a visão de compras por variante × fornecedor
 * que nenhuma tela consumia. Mostra quantos custos passaram da janela
 * configurada e a fila dos mais antigos, com fornecedor, MOQ e lead time, para
 * o comprador saber o que renegociar primeiro.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, PackageX, Search } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  idadeEmDias,
  useCostPriceCoverage,
  useStaleCostRows,
  type StaleCostRow,
} from '@/hooks/admin/useCostPriceFreshness';

function reais(v: number | null): string {
  if (v === null) return '—';
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function pct(parte: number, total: number): string {
  if (total === 0) return '—';
  return `${Math.round((parte / total) * 100)}%`;
}

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border bg-card p-3">
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-xl font-bold">{value}</p>
      {hint && <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Linha({ row }: { row: StaleCostRow }) {
  const idade = idadeEmDias(row.priceUpdatedAt);
  return (
    <TableRow data-testid="linha-custo-vencido">
      <TableCell>
        <span className="font-mono text-xs font-medium">{row.skuPromo ?? row.sku ?? '—'}</span>
        <span className="block max-w-[22rem] truncate text-xs text-muted-foreground">
          {row.name ?? '—'}
        </span>
      </TableCell>
      <TableCell className="text-sm">
        {row.supplierName ?? '—'}
        {row.supplierReference && (
          <span className="block font-mono text-[11px] text-muted-foreground">
            {row.supplierReference}
          </span>
        )}
      </TableCell>
      <TableCell className="text-right text-sm">{reais(row.costPrice)}</TableCell>
      <TableCell className="text-right text-sm">
        {row.minOrderQuantity === null ? '—' : row.minOrderQuantity.toLocaleString('pt-BR')}
        {row.minOrderValue !== null && (
          <span className="block text-[11px] text-muted-foreground">
            {reais(row.minOrderValue)}
          </span>
        )}
      </TableCell>
      <TableCell className="text-right text-sm">
        {row.leadTimeDays === null ? '—' : `${row.leadTimeDays} d`}
      </TableCell>
      <TableCell className="text-right">
        {row.isStockout ? (
          <Badge variant="destructive">ruptura</Badge>
        ) : (
          <span className="text-sm">
            {row.stockQuantity === null ? '—' : row.stockQuantity.toLocaleString('pt-BR')}
          </span>
        )}
      </TableCell>
      <TableCell className="text-right">
        <Badge variant="outline" className="border-warning/40 text-warning">
          {idade === null ? 'sem data' : `${idade} dias`}
        </Badge>
      </TableCell>
      <TableCell className="text-right">
        {row.productId ? (
          <Button asChild size="sm" variant="outline">
            <Link to={`/admin/cadastros/produto/${row.productId}`}>Abrir</Link>
          </Button>
        ) : (
          '—'
        )}
      </TableCell>
    </TableRow>
  );
}

export function CostPriceFreshnessPanel({ thresholdDias }: { thresholdDias: number }) {
  const [busca, setBusca] = useState('');
  const cobertura = useCostPriceCoverage(thresholdDias);
  const fila = useStaleCostRows(thresholdDias, busca);
  const dados = cobertura.data;

  return (
    <Card data-testid="painel-custos-vencidos">
      <CardHeader className="space-y-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-warning" />
            <CardTitle className="text-base font-semibold">
              Custos de compra fora da validade
            </CardTitle>
          </div>
          <CardDescription>
            Preço de custo por variante e fornecedor (<code>v_compras_catalogo</code>). Fora da
            validade = atualizado há mais de {thresholdDias} dias. Custo velho vira margem errada no
            orçamento.
          </CardDescription>
        </div>

        {cobertura.isLoading ? (
          <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-20 w-full" />
            ))}
          </div>
        ) : cobertura.isError ? (
          <div data-testid="custos-vencidos-error" className="rounded-lg border p-4">
            <p className="text-sm font-medium">Não foi possível ler a visão de compras.</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {cobertura.error instanceof Error ? cobertura.error.message : 'Erro desconhecido.'}
            </p>
            <Button className="mt-3" size="sm" onClick={() => cobertura.refetch()}>
              Tentar de novo
            </Button>
          </div>
        ) : (
          dados && (
            <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-5" data-testid="custos-kpis">
              <Kpi
                label="Fora da validade"
                value={dados.vencidos.toLocaleString('pt-BR')}
                hint={`${pct(dados.vencidos, dados.total)} das ${dados.total.toLocaleString('pt-BR')} linhas`}
              />
              <Kpi
                label="Nunca conferidos"
                value={dados.nuncaConferidos.toLocaleString('pt-BR')}
                hint="sem data de conferência"
              />
              <Kpi
                label="Sem data de preço"
                value={dados.semData.toLocaleString('pt-BR')}
                hint="idade desconhecida"
              />
              <Kpi
                label="Sem custo"
                value={dados.semCusto.toLocaleString('pt-BR')}
                hint="impede calcular margem"
              />
              <Kpi
                label="Em ruptura"
                value={dados.emRuptura.toLocaleString('pt-BR')}
                hint="fornecedor sem estoque"
              />
            </div>
          )
        )}

        <div className="relative max-w-sm">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" aria-hidden />
          <Input
            placeholder="Buscar por código ou nome"
            className="pl-8"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            data-testid="busca-custos-vencidos"
          />
        </div>
      </CardHeader>

      <CardContent className="p-0">
        <Table data-testid="tabela-custos-vencidos">
          <TableHeader>
            <TableRow>
              <TableHead>Produto</TableHead>
              <TableHead>Fornecedor</TableHead>
              <TableHead className="text-right">Custo</TableHead>
              <TableHead className="text-right">Pedido mínimo</TableHead>
              <TableHead className="text-right">Prazo</TableHead>
              <TableHead className="text-right">Estoque</TableHead>
              <TableHead className="text-right">Idade do custo</TableHead>
              <TableHead className="text-right">Ação</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {fila.isLoading ? (
              <TableRow>
                <TableCell colSpan={8}>
                  <Skeleton className="h-6 w-full" />
                </TableCell>
              </TableRow>
            ) : fila.isError ? (
              <TableRow>
                <TableCell colSpan={8} className="text-sm text-destructive">
                  {fila.error instanceof Error ? fila.error.message : 'Não foi possível carregar.'}
                </TableCell>
              </TableRow>
            ) : (fila.data ?? []).length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="text-sm text-muted-foreground">
                  <PackageX className="mr-2 inline h-4 w-4" aria-hidden />
                  Nenhum custo fora da validade nesta busca.
                </TableCell>
              </TableRow>
            ) : (
              (fila.data ?? []).map((row) => (
                <Linha key={`${row.variantId ?? row.sku}`} row={row} />
              ))
            )}
          </TableBody>
        </Table>
        <p className="px-6 py-3 text-xs text-muted-foreground">
          Mostrando até 50 linhas, do custo mais antigo para o mais novo.
        </p>
      </CardContent>
    </Card>
  );
}
