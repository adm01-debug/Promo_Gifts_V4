/**
 * Painel de qualidade de dimensões e peso (/admin/descontinuados).
 *
 * Lê `v_products_dimensions_audit` e `v_dimensions_source_divergence` — as
 * duas views de auditoria de medidas que nenhuma tela consumia.
 *
 * O que decide: frete é calculado por dimensão e peso. Produto ativo sem
 * medida não calcula frete; produto com medida absurda calcula errado. A
 * segunda view pega exatamente o segundo caso — em produção, 22 produtos
 * ativos com medida acima de 2 metros, todos sem fonte alternativa para
 * comparar, o que indica erro de unidade na carga do fornecedor.
 */
import { useState } from 'react';
import { AlertTriangle, Ruler, Search } from 'lucide-react';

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
  DIMENSION_QUALITY_LIMIT,
  useDimensionQuality,
  type DimensionAuditRow,
  type DimensionDivergenceRow,
  type Numerico,
} from '@/hooks/products/useDimensionQuality';

/** Acima disto, a medida não descreve um brinde: é erro de unidade. */
export const LIMITE_ABSURDO_CM = 200;

export function paraNumero(valor: Numerico): number | null {
  if (valor === null) return null;
  const n = typeof valor === 'number' ? valor : Number(valor);
  return Number.isFinite(n) ? n : null;
}

/** Maior das três medidas escalares, em cm. */
export function maiorMedida(row: DimensionDivergenceRow): number | null {
  const valores = [row.scalar_length_cm, row.scalar_width_cm, row.scalar_height_cm]
    .map(paraNumero)
    .filter((n): n is number => n !== null);
  if (valores.length === 0) return null;
  return Math.max(...valores);
}

export function medidaAbsurda(row: DimensionDivergenceRow): boolean {
  const maior = maiorMedida(row);
  return maior !== null && maior > LIMITE_ABSURDO_CM;
}

/**
 * Explica a linha sem afirmar o que a view não prova. As colunas `*_diff_cm`
 * comparam a medida escalar com a do JSONB; em produção as três são nulas nas
 * 22 linhas, porque nenhuma tem fonte JSONB — então não há divergência entre
 * fontes a mostrar, e o que sobra é a medida absurda.
 */
export function explicarDivergencia(row: DimensionDivergenceRow): string {
  const diffs = [row.length_diff_cm, row.width_diff_cm, row.height_diff_cm]
    .map(paraNumero)
    .filter((n): n is number => n !== null);
  if (diffs.length > 0) {
    const maior = Math.max(...diffs);
    return `fontes divergem em até ${maior.toLocaleString('pt-BR')} cm`;
  }
  const maior = maiorMedida(row);
  if (maior !== null) {
    return `maior medida ${maior.toLocaleString('pt-BR')} cm, sem segunda fonte para comparar`;
  }
  return 'sem medida escalar e sem segunda fonte';
}

export function formatarMedidas(row: DimensionAuditRow): string {
  const l = paraNumero(row.length_cm);
  const w = paraNumero(row.width_cm);
  const h = paraNumero(row.height_cm);
  if (l === null && w === null && h === null) return 'sem medida';
  const t = (n: number | null) => (n === null ? '?' : n.toLocaleString('pt-BR'));
  return `${t(l)} × ${t(w)} × ${t(h)} cm`;
}

export function formatarPeso(gramas: number | null): string {
  if (gramas === null) return 'sem peso';
  if (gramas >= 1000) {
    return `${(gramas / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} kg`;
  }
  return `${gramas.toLocaleString('pt-BR')} g`;
}

export function classeDoStatus(status: string | null): string {
  const s = (status ?? '').toUpperCase();
  if (s === 'CRITICO') return 'bg-red-100 text-red-900';
  if (s === 'VAZIO') return 'bg-amber-100 text-amber-900';
  if (s === 'PARCIAL') return 'bg-muted text-muted-foreground';
  return 'bg-emerald-100 text-emerald-900';
}

function Kpi({
  rotulo,
  valor,
  testid,
  alerta = false,
}: {
  rotulo: string;
  valor: string;
  testid: string;
  alerta?: boolean;
}) {
  return (
    <div className="rounded-lg border p-3" data-testid={testid}>
      <p className="text-xs text-muted-foreground">{rotulo}</p>
      <p className={alerta ? 'text-xl font-semibold text-red-700' : 'text-xl font-semibold'}>
        {valor}
      </p>
    </div>
  );
}

export function DimensionQualityPanel() {
  const { data, isLoading, isError, error, refetch } = useDimensionQuality();
  const [busca, setBusca] = useState('');

  if (isLoading) {
    return (
      <Card data-testid="dimensoes-panel">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Ruler className="h-5 w-5" /> Dimensões e peso
          </CardTitle>
        </CardHeader>
        <CardContent data-testid="dimensoes-loading">
          <Skeleton className="h-6 w-56" />
          <Skeleton className="mt-2 h-24 w-full" />
        </CardContent>
      </Card>
    );
  }

  if (isError) {
    return (
      <Card data-testid="dimensoes-panel">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Ruler className="h-5 w-5" /> Dimensões e peso
          </CardTitle>
        </CardHeader>
        <CardContent data-testid="dimensoes-erro">
          <p className="text-sm text-red-700">
            Não foi possível carregar a auditoria de dimensões
            {error?.message ? `: ${error.message}` : '.'}
          </p>
          <Button
            className="mt-2"
            size="sm"
            variant="outline"
            onClick={refetch}
            data-testid="dimensoes-retry"
          >
            Tentar de novo
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (!data || (data.totalAcaoNecessaria === 0 && data.divergencias.length === 0)) {
    return (
      <Card data-testid="dimensoes-panel">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Ruler className="h-5 w-5" /> Dimensões e peso
          </CardTitle>
        </CardHeader>
        <CardContent data-testid="dimensoes-empty">
          <p className="text-sm text-muted-foreground">
            Todo produto ativo tem dimensão e peso, e nenhuma medida está fora de escala.
          </p>
        </CardContent>
      </Card>
    );
  }

  const absurdas = data.divergencias.filter(medidaAbsurda);
  const termo = busca.trim().toLowerCase();
  const filtradas = termo
    ? data.acaoNecessaria.filter((row) =>
        [row.sku, row.name, row.supplier_name]
          .filter((v): v is string => typeof v === 'string')
          .some((v) => v.toLowerCase().includes(termo)),
      )
    : data.acaoNecessaria;

  return (
    <Card data-testid="dimensoes-panel">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Ruler className="h-5 w-5" /> Dimensões e peso
        </CardTitle>
        <CardDescription>
          Frete é calculado por medida e peso. Sem medida o frete não sai; com medida errada sai
          errado.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Kpi
            rotulo="Ativos sem dimensão"
            valor={data.ativosSemDimensoes.toLocaleString('pt-BR')}
            testid="dimensoes-sem-dimensao"
            alerta={data.ativosSemDimensoes > 0}
          />
          <Kpi
            rotulo="Ativos sem peso"
            valor={data.ativosSemPeso.toLocaleString('pt-BR')}
            testid="dimensoes-sem-peso"
            alerta={data.ativosSemPeso > 0}
          />
          <Kpi
            rotulo="Ativos em CRÍTICO"
            valor={(data.ativosPorStatus.CRITICO ?? 0).toLocaleString('pt-BR')}
            testid="dimensoes-criticos"
            alerta={(data.ativosPorStatus.CRITICO ?? 0) > 0}
          />
          <Kpi
            rotulo="Ativos sem fonte declarada"
            valor={data.ativosSemFonte.toLocaleString('pt-BR')}
            testid="dimensoes-sem-fonte"
          />
        </div>

        {absurdas.length > 0 && (
          <div
            className="rounded-md border border-red-200 bg-red-50 p-3"
            data-testid="dimensoes-absurdas"
          >
            <p className="flex items-center gap-2 text-sm font-medium text-red-900">
              <AlertTriangle className="h-4 w-4" />
              {absurdas.length.toLocaleString('pt-BR')} produto(s) com medida acima de{' '}
              {LIMITE_ABSURDO_CM} cm — provável erro de unidade na carga do fornecedor
            </p>
            <Table className="mt-2">
              <TableHeader>
                <TableRow>
                  <TableHead>SKU</TableHead>
                  <TableHead>Fornecedor</TableHead>
                  <TableHead>Medidas (C × L × A)</TableHead>
                  <TableHead>Peso</TableHead>
                  <TableHead>Diagnóstico</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {absurdas.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-mono text-xs">{row.sku ?? '—'}</TableCell>
                    <TableCell className="text-xs">{row.supplier_name ?? '—'}</TableCell>
                    <TableCell className="text-xs">
                      {[row.scalar_length_cm, row.scalar_width_cm, row.scalar_height_cm]
                        .map((v) => {
                          const n = paraNumero(v);
                          return n === null ? '?' : n.toLocaleString('pt-BR');
                        })
                        .join(' × ')}{' '}
                      cm
                    </TableCell>
                    <TableCell className="text-xs">{formatarPeso(row.weight_g)}</TableCell>
                    <TableCell className="text-xs">{explicarDivergencia(row)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        <div className="flex items-center gap-2">
          <Search className="h-4 w-4 text-muted-foreground" />
          <Input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Filtrar por SKU, nome ou fornecedor"
            className="max-w-sm"
            data-testid="dimensoes-busca"
          />
        </div>

        {data.truncado && (
          <p className="text-xs text-muted-foreground" data-testid="dimensoes-truncada">
            Mostrando os {DIMENSION_QUALITY_LIMIT.toLocaleString('pt-BR')} primeiros de{' '}
            {data.totalAcaoNecessaria.toLocaleString('pt-BR')} produtos ativos que exigem ação; os
            totais acima vêm da contagem no banco.
          </p>
        )}

        {filtradas.length === 0 ? (
          <p className="text-sm text-muted-foreground" data-testid="dimensoes-sem-resultado">
            Nenhum produto corresponde ao filtro.
          </p>
        ) : (
          <Table data-testid="dimensoes-rows">
            <TableHeader>
              <TableRow>
                <TableHead>SKU</TableHead>
                <TableHead>Produto</TableHead>
                <TableHead>Fornecedor</TableHead>
                <TableHead>Medidas</TableHead>
                <TableHead>Peso</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtradas.map((row) => (
                <TableRow key={row.product_id}>
                  <TableCell className="font-mono text-xs">{row.sku ?? '—'}</TableCell>
                  <TableCell className="max-w-[18rem] truncate text-sm">
                    {row.name ?? '—'}
                  </TableCell>
                  <TableCell className="text-xs">{row.supplier_name ?? '—'}</TableCell>
                  <TableCell className="text-xs">{formatarMedidas(row)}</TableCell>
                  <TableCell className="text-xs">{formatarPeso(row.weight_g)}</TableCell>
                  <TableCell>
                    <Badge className={classeDoStatus(row.status_qualidade)}>
                      {row.status_qualidade ?? 'sem status'}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
