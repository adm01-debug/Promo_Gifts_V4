import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ImageOff, Search } from 'lucide-react';
import { PageSEO } from '@/components/seo/PageSEO';
import { SeoAuditSnapshotPanel } from '@/components/seo/SeoAuditSnapshotPanel';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import {
  useDismissImagelessAlert,
  useImagelessProducts,
  type ImagelessAlert,
} from '@/hooks/products/useImagelessProducts';

const ALL_SUPPLIERS = '__all__';
const MIN_NOTE_LENGTH = 5;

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

function AgeBadge({ days }: { days: number }) {
  if (days > 90) return <Badge variant="destructive">{days} dias</Badge>;
  if (days > 30) return <Badge variant="secondary">{days} dias</Badge>;
  return <Badge variant="outline">{days} dias</Badge>;
}

export default function AdminProdutosSemFotoPage() {
  const [supplier, setSupplier] = useState(ALL_SUPPLIERS);
  const [search, setSearch] = useState('');
  const [target, setTarget] = useState<ImagelessAlert | null>(null);
  const [notes, setNotes] = useState('');

  const query = useImagelessProducts();
  const dismiss = useDismissImagelessAlert();

  const visible = useMemo(() => {
    const all = query.data?.alerts ?? [];
    const term = search.trim().toLowerCase();
    return all.filter((a) => {
      const okSupplier = supplier === ALL_SUPPLIERS || a.supplierName === supplier;
      const okTerm =
        term === '' ||
        (a.skuPromo ?? '').toLowerCase().includes(term) ||
        (a.productName ?? '').toLowerCase().includes(term);
      return okSupplier && okTerm;
    });
  }, [query.data, supplier, search]);

  const topSupplier = query.data?.bySupplier[0];

  const closeDialog = () => {
    setTarget(null);
    setNotes('');
  };

  const confirmDismiss = () => {
    if (!target || notes.trim().length < MIN_NOTE_LENGTH) return;
    dismiss.mutate({ alertId: target.id, notes: notes.trim() }, { onSuccess: closeDialog });
  };

  return (
    <div className="mx-auto w-full max-w-[1920px] space-y-6 px-4 py-6">
      <PageSEO title="Produtos sem foto" noIndex />

      <header className="space-y-1">
        <h1
          className="flex items-center gap-2 font-display text-2xl font-bold"
          data-testid="page-title-sem-foto"
        >
          <ImageOff className="h-6 w-6" aria-hidden />
          Produtos ativos sem foto
        </h1>
        <p className="text-sm text-muted-foreground">
          Produtos publicados no catálogo que não têm nenhuma imagem. Sem foto o produto quase não
          vende e não entra em proposta. A lista é atualizada pelo sistema a cada 30 minutos.
        </p>
      </header>

      {query.isLoading && (
        <div className="space-y-3" data-testid="sem-foto-loading">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-24 w-full" />
            ))}
          </div>
          <Skeleton className="h-64 w-full" />
        </div>
      )}

      {query.isError && (
        <Card data-testid="sem-foto-error">
          <CardContent className="p-6">
            <p className="font-medium">Não foi possível carregar a lista.</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {query.error instanceof Error ? query.error.message : 'Erro desconhecido.'}
            </p>
            <Button className="mt-4" onClick={() => query.refetch()}>
              Tentar de novo
            </Button>
          </CardContent>
        </Card>
      )}

      {query.data && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-testid="sem-foto-kpis">
            <Kpi
              label="Sem foto agora"
              value={String(query.data.openTotal)}
              hint="produtos ativos"
            />
            <Kpi
              label="Há mais de 90 dias"
              value={String(query.data.over90Days)}
              hint="parados no catálogo"
            />
            <Kpi label="Mais antigo" value={`${query.data.oldestDays} dias`} hint="sem imagem" />
            <Kpi
              label="Fornecedor crítico"
              value={topSupplier ? String(topSupplier.count) : '0'}
              hint={topSupplier?.name ?? 'nenhum'}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Select value={supplier} onValueChange={setSupplier}>
              <SelectTrigger className="w-56" data-testid="filter-supplier">
                <SelectValue placeholder="Fornecedor" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_SUPPLIERS}>Todos os fornecedores</SelectItem>
                {query.data.bySupplier.map((s) => (
                  <SelectItem key={s.name} value={s.name}>
                    {s.name} ({s.count})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2 top-2.5 h-4 w-4 text-muted-foreground"
                aria-hidden
              />
              <Input
                className="w-64 pl-8"
                placeholder="SKU ou nome do produto"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                data-testid="filter-search"
              />
            </div>

            <span className="text-sm text-muted-foreground">
              {visible.length} de {query.data.openTotal}
            </span>
          </div>

          {visible.length === 0 ? (
            <Card data-testid="sem-foto-empty">
              <CardContent className="p-6 text-sm text-muted-foreground">
                Nenhum produto sem foto com esses filtros.
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="p-0">
                <Table data-testid="sem-foto-table">
                  <TableHeader>
                    <TableRow>
                      <TableHead>SKU</TableHead>
                      <TableHead>Produto</TableHead>
                      <TableHead>Fornecedor</TableHead>
                      <TableHead>Em aberto</TableHead>
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visible.map((a) => (
                      <TableRow key={a.id} data-testid="sem-foto-row">
                        <TableCell className="font-mono text-xs">{a.skuPromo ?? '—'}</TableCell>
                        <TableCell className="max-w-md truncate">{a.productName ?? '—'}</TableCell>
                        <TableCell className="text-sm">{a.supplierName ?? '—'}</TableCell>
                        <TableCell>
                          <AgeBadge days={a.daysOpen} />
                        </TableCell>
                        <TableCell className="space-x-2 text-right">
                          <Button asChild size="sm" variant="outline">
                            <Link to={`/admin/cadastros/produto/${a.productId}`}>
                              Adicionar foto
                            </Link>
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setTarget(a)}
                            data-testid="row-dismiss-button"
                          >
                            Dispensar
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </>
      )}

      {/* Nota de SEO de todo o catalogo (seo_audit_log) */}
      <SeoAuditSnapshotPanel />

      <Dialog open={target !== null} onOpenChange={(open) => !open && closeDialog()}>
        <DialogContent data-testid="dismiss-dialog">
          <DialogHeader>
            <DialogTitle>Dispensar alerta</DialogTitle>
            <DialogDescription>
              Use apenas quando o alerta estiver errado. O produto continua sem foto no catálogo —
              dispensar não adiciona imagem nenhuma.
            </DialogDescription>
          </DialogHeader>
          <p className="text-sm">
            <span className="font-medium">{target?.productName ?? '—'}</span>{' '}
            <span className="font-mono text-xs text-muted-foreground">
              {target?.skuPromo ?? ''}
            </span>
          </p>
          <Textarea
            placeholder="Por que este alerta não procede?"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            data-testid="dismiss-notes"
          />
          <DialogFooter>
            <Button variant="ghost" onClick={closeDialog}>
              Cancelar
            </Button>
            <Button
              onClick={confirmDismiss}
              disabled={notes.trim().length < MIN_NOTE_LENGTH || dismiss.isPending}
              data-testid="dismiss-submit"
            >
              Dispensar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
