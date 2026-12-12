import { useMemo, useState } from 'react';
import { PackageX, Search } from 'lucide-react';
import { PageSEO } from '@/components/seo/PageSEO';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { DimensionQualityPanel } from '@/components/admin/DimensionQualityPanel';
import { DeactivationRequestsPanel } from '@/components/admin/discontinued/DeactivationRequestsPanel';
import { DiscontinuedTable } from '@/components/admin/discontinued/DiscontinuedTable';
import { SpotRemovedSweepPanel } from '@/components/admin/discontinued/SpotRemovedSweepPanel';
import {
  useDiscontinuedProducts,
  useDiscontinuedStats,
  type DiscontinuedStatus,
} from '@/hooks/products/useDiscontinuedProducts';

const PAGE_SIZE = 25;
const ALL_SUPPLIERS = '__all__';

const STATUS_OPTIONS: { label: string; value: DiscontinuedStatus }[] = [
  { label: 'Sem estoque', value: 'stock_zero' },
  { label: 'Com solicitação', value: 'has_request' },
  { label: 'Já inativos', value: 'inactive' },
  { label: 'Todos', value: 'all' },
];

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

export default function AdminDescontinuadosPage() {
  const [status, setStatus] = useState<DiscontinuedStatus>('stock_zero');
  const [supplierCode, setSupplierCode] = useState<string>(ALL_SUPPLIERS);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);

  const stats = useDiscontinuedStats();

  const filters = useMemo(
    () => ({
      supplierCode: supplierCode === ALL_SUPPLIERS ? null : supplierCode,
      search: search.trim() === '' ? null : search.trim(),
      status,
      limit: PAGE_SIZE,
      offset: page * PAGE_SIZE,
    }),
    [supplierCode, search, status, page],
  );

  const products = useDiscontinuedProducts(filters);
  const total = products.data?.total ?? 0;
  const lastPage = Math.max(0, Math.ceil(total / PAGE_SIZE) - 1);

  const applySearch = () => {
    setSearch(searchInput);
    setPage(0);
  };

  return (
    <>
      <PageSEO
        title="Produtos descontinuados"
        description="Produtos sem estoque e solicitações de desativação."
        path="/admin/descontinuados"
        noIndex
      />
      <div className="mx-auto w-full max-w-[1920px] animate-fade-in space-y-4 px-3 py-3 pb-24 sm:px-4 sm:py-4 md:pb-6 lg:px-6 xl:px-8">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-primary/10 p-3">
            <PackageX className="h-8 w-8 text-primary" />
          </div>
          <div>
            <h1
              data-testid="page-title-descontinuados"
              className="font-display text-3xl font-bold tracking-tight"
            >
              Produtos descontinuados
            </h1>
            <p className="text-muted-foreground">
              Identifique o que está sem estoque e retire do catálogo com aprovação
            </p>
          </div>
        </div>

        {stats.isLoading ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-24 w-full" />
            ))}
          </div>
        ) : stats.data ? (
          <div
            className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
            data-testid="discontinued-kpis"
          >
            <Kpi label="Produtos ativos" value={stats.data.total_ativos.toLocaleString('pt-BR')} />
            <Kpi
              label="Sem estoque"
              value={stats.data.total_stock_zero.toLocaleString('pt-BR')}
              hint="candidatos a sair do catálogo"
            />
            <Kpi
              label="Aguardando aprovação"
              value={stats.data.pendentes_aprovacao.toLocaleString('pt-BR')}
            />
            <Kpi
              label="Já inativos"
              value={stats.data.total_inativos.toLocaleString('pt-BR')}
              hint="fora do catálogo"
            />
          </div>
        ) : null}

        <DeactivationRequestsPanel />

        <SpotRemovedSweepPanel />

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Select
            value={status}
            onValueChange={(v) => {
              const option = STATUS_OPTIONS.find((o) => o.value === v);
              if (!option) return;
              setStatus(option.value);
              setPage(0);
            }}
          >
            <SelectTrigger className="sm:w-[200px]" data-testid="filter-status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUS_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={supplierCode}
            onValueChange={(v) => {
              setSupplierCode(v);
              setPage(0);
            }}
          >
            <SelectTrigger className="sm:w-[240px]" data-testid="filter-supplier">
              <SelectValue placeholder="Todos os fornecedores" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_SUPPLIERS}>Todos os fornecedores</SelectItem>
              {(stats.data?.por_fornecedor ?? []).map((s) => (
                <SelectItem key={s.supplier_id} value={s.supplier_code}>
                  {s.supplier_name} ({s.stock_zero})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="flex flex-1 gap-2">
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && applySearch()}
              placeholder="Buscar por nome ou código"
              data-testid="filter-search"
            />
            <Button variant="outline" onClick={applySearch} data-testid="filter-search-button">
              <Search className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <DiscontinuedTable
          items={products.data?.items ?? []}
          isLoading={products.isLoading}
          isError={products.isError}
        />

        {total > PAGE_SIZE && (
          <div className="flex items-center justify-between" data-testid="discontinued-pagination">
            <p className="text-sm text-muted-foreground">
              {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, total)} de{' '}
              {total.toLocaleString('pt-BR')}
            </p>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
              >
                Anterior
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= lastPage}
                onClick={() => setPage((p) => p + 1)}
              >
                Próxima
              </Button>
            </div>
          </div>
        )}

        {/* Qualidade de dimensoes e peso (v_products_dimensions_audit + v_dimensions_source_divergence) */}
        <DimensionQualityPanel />
      </div>
    </>
  );
}
