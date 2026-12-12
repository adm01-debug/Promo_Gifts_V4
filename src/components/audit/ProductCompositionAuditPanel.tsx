/**
 * ProductCompositionAuditPanel — auditoria da composição de materiais.
 *
 * Fecha o buraco entre o backend e a UI: `public.v_product_compositions_public`
 * soma o percentual de material de cada produto e não tinha nenhum consumidor
 * no `src/`. Composição que não fecha 100% é rótulo errado — o painel lista
 * quem está fora e por quanto.
 */
import { useMemo, useState } from 'react';
import { AlertTriangle, Layers, RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  lerMaterial,
  useProductCompositions,
  type CompositionMaterial,
  type ProductCompositionRow,
} from '@/hooks/products/useProductCompositions';

/** `numeric` do PostgREST chega como string; aqui vira número ou null. */
export function paraNumero(valor: number | string | null | undefined): number | null {
  if (valor === null || valor === undefined) return null;
  const n = typeof valor === 'number' ? valor : Number(valor);
  return Number.isFinite(n) ? n : null;
}

/** Quanto a soma dos materiais passa (positivo) ou falta (negativo) de 100. */
export function desvioDeCem(valor: number | string | null | undefined): number | null {
  const n = paraNumero(valor);
  return n === null ? null : Math.round((n - 100) * 100) / 100;
}

export function materiaisDaLinha(row: ProductCompositionRow): CompositionMaterial[] {
  if (!Array.isArray(row.materials_detail)) return [];
  return row.materials_detail
    .map(lerMaterial)
    .filter((item): item is CompositionMaterial => item !== null);
}

function formatarPercentual(valor: number | string | null | undefined): string {
  const n = paraNumero(valor);
  if (n === null) return '—';
  return `${n.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`;
}

function formatarDesvio(desvio: number | null): string {
  if (desvio === null) return '—';
  const sinal = desvio > 0 ? '+' : '';
  return `${sinal}${desvio.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}`;
}

export function ProductCompositionAuditPanel() {
  const [search, setSearch] = useState('');
  const {
    rows,
    total,
    somaCorreta,
    semMaterial,
    somaInvalida,
    isLoading,
    error,
    refetch,
    truncada,
  } = useProductCompositions();

  const visiveis = useMemo(() => {
    const termo = search.trim().toLowerCase();
    if (!termo) return rows;
    return rows.filter((row) => (row.product_name ?? '').toLowerCase().includes(termo));
  }, [rows, search]);

  const foraDoPadrao = somaInvalida + semMaterial;
  const pctForaDoPadrao = total === 0 ? 0 : Math.round((foraDoPadrao / total) * 1000) / 10;

  return (
    <Card data-testid="product-composition-audit-panel">
      <CardHeader className="pb-2">
        <CardTitle className="flex flex-wrap items-center gap-2 text-sm">
          <Layers className="h-4 w-4 text-muted-foreground" />
          Composição de materiais
          <span className="text-[11px] font-normal text-muted-foreground">
            a soma dos materiais de cada produto precisa fechar 100%
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {error ? (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Não foi possível carregar a composição: {error.message}
            </span>
            <Button size="sm" variant="outline" onClick={refetch} data-testid="composicao-retry">
              <RefreshCw className="mr-1 h-3 w-3" /> Tentar de novo
            </Button>
          </div>
        ) : isLoading ? (
          <div className="space-y-2" data-testid="composicao-loading">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
          </div>
        ) : total === 0 ? (
          <p className="text-xs text-muted-foreground" data-testid="composicao-empty">
            Nenhum produto com composição cadastrada.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-lg border bg-muted/40 p-2">
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  Produtos
                </p>
                <p className="font-mono text-sm" data-testid="composicao-total">
                  {total.toLocaleString('pt-BR')}
                </p>
              </div>
              <div className="rounded-lg border bg-muted/40 p-2">
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  Fecham 100%
                </p>
                <p className="font-mono text-sm" data-testid="composicao-corretas">
                  {somaCorreta.toLocaleString('pt-BR')}
                </p>
              </div>
              <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-2">
                <p className="text-[10px] uppercase tracking-wide text-destructive">Soma errada</p>
                <p
                  className="font-mono text-sm text-destructive"
                  data-testid="composicao-invalidas"
                >
                  {somaInvalida.toLocaleString('pt-BR')}
                </p>
              </div>
              <div className="rounded-lg border bg-muted/40 p-2">
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  Sem material
                </p>
                <p className="font-mono text-sm" data-testid="composicao-sem-material">
                  {semMaterial.toLocaleString('pt-BR')}
                </p>
              </div>
            </div>

            {foraDoPadrao > 0 && (
              <p
                className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-2 text-xs text-destructive"
                data-testid="composicao-alerta"
              >
                <AlertTriangle className="h-4 w-4 shrink-0" />
                {foraDoPadrao.toLocaleString('pt-BR')} produtos (
                {pctForaDoPadrao.toLocaleString('pt-BR')}%) estão com a composição fora do padrão —
                a ficha técnica e o rótulo saem errados.
              </p>
            )}

            {truncada && (
              <p
                className="text-[11px] text-amber-600 dark:text-amber-400"
                data-testid="composicao-truncada"
              >
                Lista cortada no limite de carga — {rows.length.toLocaleString('pt-BR')} de{' '}
                {somaInvalida.toLocaleString('pt-BR')} produtos com soma errada, dos maiores desvios
                para os menores.
              </p>
            )}

            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Filtrar por nome do produto…"
              className="h-8 text-xs"
              aria-label="Filtrar composição por produto"
              data-testid="composicao-busca"
            />

            {visiveis.length === 0 ? (
              <p className="text-xs text-muted-foreground" data-testid="composicao-sem-resultado">
                Nenhum produto bate com esse filtro.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table
                  className="w-full text-xs"
                  aria-label="Produtos com composição fora de 100%"
                  data-testid="composicao-rows"
                >
                  <thead className="text-left text-muted-foreground">
                    <tr className="border-b">
                      <th scope="col" className="py-1 pr-3 font-medium">
                        Produto
                      </th>
                      <th scope="col" className="py-1 pr-3 text-right font-medium">
                        Materiais
                      </th>
                      <th scope="col" className="py-1 pr-3 text-right font-medium">
                        Soma
                      </th>
                      <th scope="col" className="py-1 pr-3 text-right font-medium">
                        Desvio
                      </th>
                      <th scope="col" className="py-1 font-medium">
                        Composição cadastrada
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {visiveis.map((row) => {
                      const desvio = desvioDeCem(row.total_percentage);
                      const materiais = materiaisDaLinha(row);
                      return (
                        <tr
                          key={row.product_id}
                          className="border-b border-border/40 align-top last:border-0"
                        >
                          <td className="max-w-[260px] py-1 pr-3">{row.product_name ?? '—'}</td>
                          <td className="py-1 pr-3 text-right font-mono text-muted-foreground">
                            {paraNumero(row.total_materials) ?? '—'}
                          </td>
                          <td className="py-1 pr-3 text-right font-mono">
                            {formatarPercentual(row.total_percentage)}
                          </td>
                          <td className="py-1 pr-3 text-right">
                            <Badge
                              variant="outline"
                              className="border-destructive/40 bg-destructive/10 font-mono text-[10px] text-destructive"
                            >
                              {desvio === null ? 'sem percentual' : formatarDesvio(desvio)}
                            </Badge>
                          </td>
                          <td className="py-1">
                            {materiais.length === 0 ? (
                              <span className="text-muted-foreground">—</span>
                            ) : (
                              <span className="flex flex-wrap gap-1">
                                {materiais.map((material, indice) => (
                                  <Badge
                                    key={`${row.product_id}-${material.material_id ?? indice}`}
                                    variant="outline"
                                    className="text-[10px] font-normal"
                                  >
                                    {material.material_name ?? 'sem nome'}{' '}
                                    {formatarPercentual(material.percentage)}
                                  </Badge>
                                ))}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
