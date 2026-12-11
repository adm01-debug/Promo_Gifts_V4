/**
 * Painel "Cadastro incompleto" da tela /admin/frete.
 *
 * Mostra quantos produtos ativos estão sem as medidas que o cálculo de frete
 * usa e a fila de quem corrigir primeiro, com link direto para o cadastro.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { PackageX, Ruler, Search } from 'lucide-react';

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
  useDimensionCoverage,
  useProductsMissingDimensions,
  type DimensionGapRow,
} from '@/hooks/admin/useProductDimensionGaps';

function cm(v: number | null): string {
  return v === null ? '—' : `${v.toLocaleString('pt-BR')} cm`;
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

function Linha({ row }: { row: DimensionGapRow }) {
  return (
    <TableRow data-testid="linha-sem-dimensao">
      <TableCell>
        <span className="font-mono text-xs font-medium">{row.sku ?? '—'}</span>
        <span className="block max-w-[20rem] truncate text-xs text-muted-foreground">
          {row.name ?? '—'}
        </span>
      </TableCell>
      <TableCell className="text-right text-sm">{cm(row.widthCm)}</TableCell>
      <TableCell className="text-right text-sm">{cm(row.heightCm)}</TableCell>
      <TableCell className="text-right text-sm">{cm(row.lengthCm)}</TableCell>
<<<<<<< HEAD
      <TableCell className="text-right text-sm">{row.weightGr ?? '—'}</TableCell>
=======
      <TableCell className="text-right text-sm">{row.weightG ?? '—'}</TableCell>
>>>>>>> origin/claude/fix-pr4536-261209-1900
      <TableCell>
        <span className="flex flex-wrap gap-1">
          {row.faltando.map((f) => (
            <Badge key={f} variant="outline" className="border-warning/40 text-warning">
              {f}
            </Badge>
          ))}
        </span>
      </TableCell>
      <TableCell className="text-right">
        <Button asChild size="sm" variant="outline">
          <Link to={`/admin/cadastros/produto/${row.id}`}>Abrir</Link>
        </Button>
      </TableCell>
    </TableRow>
  );
}

export function FreightDataGapsPanel() {
  const [busca, setBusca] = useState('');
  const cobertura = useDimensionCoverage();
  const fila = useProductsMissingDimensions(busca);
  const dados = cobertura.data;

  return (
    <Card data-testid="painel-cadastro-frete">
      <CardHeader className="space-y-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Ruler className="h-4 w-4 text-warning" />
            <CardTitle className="text-base font-semibold">
              Cadastro incompleto para o frete
            </CardTitle>
          </div>
          <CardDescription>
            O frete cuba por dimensão e cobra por peso. Produto ativo sem medida entra na cubagem
            errada ou nem cota.
          </CardDescription>
        </div>

        {cobertura.isLoading ? (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-20 w-full" />
            ))}
          </div>
        ) : cobertura.isError ? (
          <div data-testid="cadastro-frete-error" className="rounded-lg border p-4">
            <p className="text-sm font-medium">Não foi possível ler o catálogo.</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {cobertura.error instanceof Error ? cobertura.error.message : 'Erro desconhecido.'}
            </p>
            <Button className="mt-3" size="sm" onClick={() => cobertura.refetch()}>
              Tentar de novo
            </Button>
          </div>
        ) : (
          dados && (
            <div
              className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4"
              data-testid="cadastro-frete-kpis"
            >
              <Kpi
                label="Sem comprimento"
                value={dados.semComprimento.toLocaleString('pt-BR')}
                hint={`${pct(dados.semComprimento, dados.ativos)} dos ${dados.ativos.toLocaleString('pt-BR')} ativos`}
              />
              <Kpi
                label="Sem altura"
                value={dados.semAltura.toLocaleString('pt-BR')}
                hint={pct(dados.semAltura, dados.ativos)}
              />
              <Kpi
                label="Sem largura"
                value={dados.semLargura.toLocaleString('pt-BR')}
                hint={pct(dados.semLargura, dados.ativos)}
              />
              <Kpi
                label="Sem peso"
                value={dados.semPeso.toLocaleString('pt-BR')}
                hint={`${pct(dados.semPeso, dados.ativos)} dos ativos`}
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
            data-testid="busca-sem-dimensao"
          />
        </div>
      </CardHeader>

      <CardContent className="p-0">
        <Table data-testid="tabela-sem-dimensao">
          <TableHeader>
            <TableRow>
              <TableHead>Produto</TableHead>
              <TableHead className="text-right">Largura</TableHead>
              <TableHead className="text-right">Altura</TableHead>
              <TableHead className="text-right">Comprimento</TableHead>
              <TableHead className="text-right">Peso (g)</TableHead>
              <TableHead>O que falta</TableHead>
              <TableHead className="text-right">Ação</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {fila.isLoading ? (
              <TableRow>
                <TableCell colSpan={7}>
                  <Skeleton className="h-6 w-full" />
                </TableCell>
              </TableRow>
            ) : fila.isError ? (
              <TableRow>
                <TableCell colSpan={7} className="text-sm text-destructive">
                  {fila.error instanceof Error ? fila.error.message : 'Não foi possível carregar.'}
                </TableCell>
              </TableRow>
            ) : (fila.data ?? []).length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-sm text-muted-foreground">
                  <PackageX className="mr-2 inline h-4 w-4" aria-hidden />
                  Nenhum produto ativo sem dimensão nesta busca.
                </TableCell>
              </TableRow>
            ) : (
              (fila.data ?? []).map((row) => <Linha key={row.id} row={row} />)
            )}
          </TableBody>
        </Table>
        <p className="px-6 py-3 text-xs text-muted-foreground">
          Mostrando até 50 produtos, em ordem alfabética.
        </p>
      </CardContent>
    </Card>
  );
}
