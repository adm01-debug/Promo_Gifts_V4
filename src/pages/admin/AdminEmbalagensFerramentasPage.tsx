import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Wrench } from 'lucide-react';
import { PageSEO } from '@/components/seo/PageSEO';
import { DiscoverPackagingsDialog } from '@/components/admin/packaging/DiscoverPackagingsDialog';
import { SupplierPricesDialog } from '@/components/admin/packaging/SupplierPricesDialog';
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
import { usePackagingCoverage, type PackagingRow } from '@/hooks/products/usePackagingCoverage';
import { useProductsByPackingClass } from '@/hooks/products/usePackagingAdminTools';

export const PACKING_CLASS_LABEL: Record<string, string> = {
  commercial: 'Comercial',
  protective: 'Protetora',
  unknown: 'Sem classificação',
};

function ErrorBox({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="space-y-2 p-4">
      <p className="text-sm font-medium">{message}</p>
      <Button size="sm" variant="outline" onClick={onRetry}>
        Tentar de novo
      </Button>
    </div>
  );
}

export default function AdminEmbalagensFerramentasPage() {
  const [busca, setBusca] = useState('');
  const [escolhida, setEscolhida] = useState<PackagingRow | null>(null);
  const classes = useProductsByPackingClass();
  const cobertura = usePackagingCoverage();

  const embalagens = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    const todas = cobertura.data?.embalagens ?? [];
    if (termo.length < 2) return todas;
    return todas.filter(
      (e) =>
        (e.name ?? '').toLowerCase().includes(termo) || (e.sku ?? '').toLowerCase().includes(termo),
    );
  }, [busca, cobertura.data]);

  return (
    <div className="mx-auto w-full max-w-[1920px] space-y-6 px-4 py-6">
      <PageSEO title="Ferramentas de embalagem" noIndex />

      <header className="space-y-1">
        <h1
          className="flex items-center gap-2 font-display text-2xl font-bold"
          data-testid="page-title-embalagens-ferramentas"
        >
          <Wrench className="h-6 w-6" aria-hidden />
          Ferramentas de embalagem
        </h1>
        <p className="text-sm text-muted-foreground">
          Recorte dos produtos por tipo de embalagem, cálculo de compatibilidade de caixas e preços
          dos fornecedores.{' '}
          <Link to="/admin/embalagens" className="underline">
            Voltar para Embalagens do catálogo
          </Link>
        </p>
      </header>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
          <CardTitle className="text-base">Produtos por tipo de embalagem</CardTitle>
          <DiscoverPackagingsDialog />
        </CardHeader>
        <CardContent className="p-0">
          {classes.isLoading && (
            <div className="space-y-2 p-4" data-testid="classes-loading">
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
            </div>
          )}
          {classes.isError && (
            <ErrorBox
              message="Não foi possível carregar a contagem por tipo de embalagem."
              onRetry={() => classes.refetch()}
            />
          )}
          {classes.data?.length === 0 && (
            <p className="p-4 text-sm text-muted-foreground" data-testid="classes-vazio">
              Nenhum produto ativo classificado.
            </p>
          )}
          {!!classes.data?.length && (
            <Table data-testid="tabela-classes">
              <TableHeader>
                <TableRow>
                  <TableHead>Tipo</TableHead>
                  <TableHead className="text-right">Produtos</TableHead>
                  <TableHead className="text-right">%</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {classes.data.map((c) => (
                  <TableRow key={c.packing_type}>
                    <TableCell>{PACKING_CLASS_LABEL[c.packing_type] ?? c.packing_type}</TableCell>
                    <TableCell className="text-right">{c.total.toLocaleString('pt-BR')}</TableCell>
                    <TableCell className="text-right">
                      {c.percentage.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="space-y-2">
          <CardTitle className="text-base">Preços por fornecedor</CardTitle>
          <Input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar embalagem por nome ou SKU"
            aria-label="Buscar embalagem"
            className="max-w-sm"
          />
        </CardHeader>
        <CardContent className="p-0">
          {cobertura.isLoading && (
            <div className="space-y-2 p-4" data-testid="embalagens-ferramentas-loading">
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
            </div>
          )}
          {cobertura.isError && (
            <ErrorBox
              message="Não foi possível carregar as embalagens."
              onRetry={() => cobertura.refetch()}
            />
          )}
          {cobertura.data && (
            <Table data-testid="tabela-embalagens-precos">
              <TableHeader>
                <TableRow>
                  <TableHead>Embalagem</TableHead>
                  <TableHead>Fornecedor principal</TableHead>
                  <TableHead className="text-right">Ação</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {embalagens.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={3} className="text-center text-sm text-muted-foreground">
                      Nenhuma embalagem encontrada.
                    </TableCell>
                  </TableRow>
                ) : (
                  embalagens.map((e) => (
                    <TableRow key={e.id}>
                      <TableCell>
                        <span className="font-medium">{e.name ?? '—'}</span>
                        {e.sku && (
                          <span className="ml-2 text-xs text-muted-foreground">{e.sku}</span>
                        )}
                      </TableCell>
                      <TableCell>{e.fornecedor ?? '—'}</TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" variant="outline" onClick={() => setEscolhida(e)}>
                          Preços por fornecedor
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <SupplierPricesDialog packaging={escolhida} onClose={() => setEscolhida(null)} />
    </div>
  );
}
