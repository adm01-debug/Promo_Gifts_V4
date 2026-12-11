import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Boxes } from 'lucide-react';
import {
  PackagingLinkDialog,
  type ProdutoSemCaixa,
} from '@/components/admin/packaging/PackagingLinkDialog';
import { useAuth } from '@/contexts/AuthContext';
import { PageSEO } from '@/components/seo/PageSEO';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
import { PackagingHealthPanel } from '@/components/admin/packaging/PackagingHealthPanel';
import { usePackagingCoverage, usePackagingGaps } from '@/hooks/products/usePackagingCoverage';

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
        <p className="mt-1 font-display text-2xl font-bold">{value}</p>
        {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  );
}

function medidas(h: number | null, w: number | null, l: number | null): string {
  if (h === null || w === null || l === null) return '—';
  return `${h} × ${w} × ${l} cm`;
}

function reais(v: number | null): string {
  if (v === null) return '—';
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function pct(parte: number, total: number): string {
  if (total === 0) return '—';
  return `${Math.round((parte / total) * 100)}%`;
}

export default function AdminEmbalagensPage() {
  const [busca, setBusca] = useState('');
  const [vinculando, setVinculando] = useState<ProdutoSemCaixa | null>(null);
  const { isAdmin } = useAuth();
  const cobertura = usePackagingCoverage();
  const lacunas = usePackagingGaps(busca);
  const dados = cobertura.data;

  return (
    <div className="mx-auto w-full max-w-[1920px] space-y-6 px-4 py-6">
      <PageSEO title="Embalagens do catálogo" noIndex />

      <header className="space-y-1">
        <h1
          className="flex items-center gap-2 font-display text-2xl font-bold"
          data-testid="page-title-embalagens"
        >
          <Boxes className="h-6 w-6" aria-hidden />
          Embalagens do catálogo
        </h1>
        <p className="text-sm text-muted-foreground">
          Quais embalagens existem, quantos produtos cabem em cada uma e para quais produtos ainda
          não há caixa definida. Sem embalagem definida, o frete e a cubagem do orçamento saem por
          estimativa.
        </p>
        <Button asChild size="sm" variant="outline" className="mt-2">
          <Link to="/admin/embalagens/ferramentas">Ferramentas de embalagem</Link>
        </Button>
      </header>

      {cobertura.isLoading && (
        <div className="space-y-3" data-testid="embalagens-loading">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-24 w-full" />
            ))}
          </div>
          <Skeleton className="h-64 w-full" />
        </div>
      )}

      {cobertura.isError && (
        <Card data-testid="embalagens-error">
          <CardContent className="p-6">
            <p className="font-medium">Não foi possível carregar os dados de embalagem.</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {cobertura.error instanceof Error ? cobertura.error.message : 'Erro desconhecido.'}
            </p>
            <Button className="mt-4" onClick={() => cobertura.refetch()}>
              Tentar de novo
            </Button>
          </CardContent>
        </Card>
      )}

      {dados && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-testid="embalagens-kpis">
            <Kpi
              label="Embalagens cadastradas"
              value={String(dados.embalagens.length)}
              hint="com medidas e custo"
            />
            <Kpi
              label="Produtos com caixa"
              value={dados.com_opcao.toLocaleString('pt-BR')}
              hint={`${pct(dados.com_opcao, dados.produtos_ativos)} dos ${dados.produtos_ativos.toLocaleString('pt-BR')} ativos`}
            />
            <Kpi
              label="Produtos sem caixa"
              value={dados.sem_opcao.toLocaleString('pt-BR')}
              hint="nem inclusa, nem compatível"
            />
            <Kpi
              label="Sem medidas"
              value={dados.sem_medida.toLocaleString('pt-BR')}
              hint="impede calcular a caixa"
            />
          </div>

          <PackagingHealthPanel />

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Embalagens e quantos produtos cabem</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <Table data-testid="tabela-embalagens">
                <TableHeader>
                  <TableRow>
                    <TableHead>Embalagem</TableHead>
                    <TableHead>Material</TableHead>
                    <TableHead>Medida interna</TableHead>
                    <TableHead className="text-right">Peso</TableHead>
                    <TableHead className="text-right">Custo</TableHead>
                    <TableHead className="text-right">Produtos que cabem</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {dados.embalagens.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-sm text-muted-foreground">
                        Nenhuma embalagem cadastrada.
                      </TableCell>
                    </TableRow>
                  ) : (
                    dados.embalagens.map((emb) => (
                      <TableRow key={emb.id} data-testid="linha-embalagem">
                        <TableCell>
                          <span className="font-medium">{emb.name ?? emb.sku ?? '—'}</span>
                          <span className="block text-xs text-muted-foreground">
                            {emb.fornecedor ?? 'sem fornecedor'}
                          </span>
                        </TableCell>
                        <TableCell className="text-sm">{emb.packaging_material ?? '—'}</TableCell>
                        <TableCell className="text-sm">
                          {medidas(
                            emb.internal_height_cm,
                            emb.internal_width_cm,
                            emb.internal_length_cm,
                          )}
                        </TableCell>
                        <TableCell className="text-right text-sm">
                          {emb.weight_g === null ? '—' : `${emb.weight_g} g`}
                        </TableCell>
                        <TableCell className="text-right text-sm">
                          {reais(emb.cost_price)}
                        </TableCell>
                        <TableCell className="text-right">
                          {emb.qtd_produtos_compativeis === 0 ? (
                            <Badge variant="secondary">nenhum</Badge>
                          ) : (
                            emb.qtd_produtos_compativeis.toLocaleString('pt-BR')
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="space-y-3">
              <CardTitle className="text-base">Produtos ativos sem nenhuma caixa</CardTitle>
              <Input
                placeholder="Buscar por código ou nome do produto"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                className="max-w-sm"
                data-testid="busca-embalagens"
              />
            </CardHeader>
            <CardContent className="p-0">
              {lacunas.isError && (
                <p className="px-6 pb-4 text-sm text-destructive" data-testid="lacunas-error">
                  {lacunas.error instanceof Error
                    ? lacunas.error.message
                    : 'Não foi possível carregar a lista.'}
                </p>
              )}
              <Table data-testid="tabela-sem-caixa">
                <TableHeader>
                  <TableRow>
                    <TableHead>Produto</TableHead>
                    <TableHead>Fornecedor</TableHead>
                    <TableHead>Medidas do produto</TableHead>
                    <TableHead className="text-right">Peso</TableHead>
                    <TableHead className="text-right">Ação</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lacunas.isLoading ? (
                    <TableRow>
                      <TableCell colSpan={5}>
                        <Skeleton className="h-6 w-full" />
                      </TableCell>
                    </TableRow>
                  ) : (lacunas.data ?? []).length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-sm text-muted-foreground">
                        Nenhum produto ativo sem caixa nesta busca.
                      </TableCell>
                    </TableRow>
                  ) : (
                    (lacunas.data ?? []).map((item) => (
                      <TableRow key={item.id} data-testid="linha-sem-caixa">
                        <TableCell>
                          <span className="font-medium">{item.sku ?? '—'}</span>
                          <span className="block text-xs text-muted-foreground">
                            {item.name ?? '—'}
                          </span>
                        </TableCell>
                        <TableCell className="text-sm">{item.fornecedor ?? '—'}</TableCell>
                        <TableCell className="text-sm">
                          {item.height_cm === null &&
                          item.width_cm === null &&
                          item.length_cm === null ? (
                            <Badge variant="destructive">sem medidas</Badge>
                          ) : (
                            (item.dimensoes ??
                            medidas(item.height_cm, item.width_cm, item.length_cm))
                          )}
                        </TableCell>
                        <TableCell className="text-right text-sm">
                          {item.weight_g === null ? '—' : `${item.weight_g} g`}
                        </TableCell>
                        <TableCell className="space-x-2 text-right">
                          {isAdmin && (
                            <Button
                              size="sm"
                              onClick={() => setVinculando(item)}
                              data-testid="vincular-caixa"
                            >
                              Vincular caixa
                            </Button>
                          )}
                          <Button asChild size="sm" variant="outline">
                            <Link to={`/admin/cadastros/produto/${item.id}`}>Abrir produto</Link>
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
              <p className="px-6 py-3 text-xs text-muted-foreground">
                Mostrando até 50 produtos por busca.
              </p>
            </CardContent>
          </Card>
        </>
      )}

      <PackagingLinkDialog
        produto={vinculando}
        onOpenChange={(open) => {
          if (!open) setVinculando(null);
        }}
      />
    </div>
  );
}
