import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronsUpDown, FolderTree, ImageOff, Search } from 'lucide-react';
import { PageSEO } from '@/components/seo/PageSEO';
import { DeparaCoberturaPanel } from '@/components/admin/categoria-revisar/DeparaCoberturaPanel';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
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
import { useDebounce } from '@/hooks/common/useDebounce';
import {
  CATEGORY_REVIEW_PAGE_SIZE,
  useCategoryReviewQueue,
  useReviewCategories,
  useReviewSuppliers,
  useSaveProductCategory,
  type CategoryReviewItem,
  type ReviewCategory,
} from '@/hooks/products/useCategoryReviewQueue';
import { cn } from '@/lib/utils';

const ALL_SUPPLIERS = '__all__';

function SubcategoryPicker({
  options,
  value,
  onChange,
  disabled,
}: {
  options: ReviewCategory[];
  value: string | null;
  onChange: (id: string) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.id === value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="w-80 justify-between font-normal"
          disabled={disabled || options.length === 0}
          data-testid="subcategory-picker"
        >
          <span className="truncate">
            {selected
              ? selected.path
              : options.length === 0
                ? 'Nenhuma subcategoria final'
                : 'Escolha a subcategoria'}
          </span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[28rem] p-0" align="start">
        <Command>
          <CommandInput placeholder="Buscar pelo caminho da categoria" />
          <CommandList className="max-h-72">
            <CommandEmpty>Nenhuma categoria com esse nome.</CommandEmpty>
            <CommandGroup>
              {options.map((o) => (
                <CommandItem
                  key={o.id}
                  value={`${o.path} ${o.id}`}
                  onSelect={() => {
                    onChange(o.id);
                    setOpen(false);
                  }}
                  data-testid="subcategory-option"
                >
                  <Check
                    className={cn('mr-2 h-4 w-4', o.id === value ? 'opacity-100' : 'opacity-0')}
                    aria-hidden
                  />
                  {o.path}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

function ReviewRow({
  item,
  options,
  saving,
  onSave,
}: {
  item: CategoryReviewItem;
  options: ReviewCategory[];
  saving: boolean;
  onSave: (item: CategoryReviewItem, categoryId: string) => void;
}) {
  const [choice, setChoice] = useState<string | null>(null);

  return (
    <TableRow data-testid="revisar-row">
      <TableCell className="w-16">
        {item.imageUrl ? (
          <img
            src={item.imageUrl}
            alt={item.name ?? 'Produto'}
            className="h-12 w-12 rounded object-cover"
            loading="lazy"
          />
        ) : (
          <div className="flex h-12 w-12 items-center justify-center rounded bg-muted">
            <ImageOff className="h-5 w-5 text-muted-foreground" aria-label="Sem foto" />
          </div>
        )}
      </TableCell>
      <TableCell className="max-w-xs">
        <Link
          to={`/admin/cadastros/produto/${item.productId}`}
          className="line-clamp-2 font-medium hover:underline"
        >
          {item.name ?? '—'}
        </Link>
        <span className="font-mono text-xs text-muted-foreground">{item.sku ?? '—'}</span>
      </TableCell>
      <TableCell className="text-sm">{item.supplierName ?? '—'}</TableCell>
      <TableCell className="max-w-xs text-sm">
        {item.categoryId ? (
          <>
            <span className="line-clamp-2">{item.categoryPath ?? '—'}</span>
            <Badge variant="secondary" className="mt-1">
              {item.subcategoryCount} subcategorias
            </Badge>
          </>
        ) : (
          <Badge variant="destructive">Sem categoria</Badge>
        )}
      </TableCell>
      <TableCell>
        <SubcategoryPicker
          options={options}
          value={choice}
          onChange={setChoice}
          disabled={saving}
        />
      </TableCell>
      <TableCell className="text-right">
        <Button
          size="sm"
          disabled={!choice || saving}
          onClick={() => choice && onSave(item, choice)}
          data-testid="row-save-button"
        >
          {saving ? 'Salvando…' : 'Salvar'}
        </Button>
      </TableCell>
    </TableRow>
  );
}

export default function AdminCategoriaRevisarPage() {
  const [supplier, setSupplier] = useState(ALL_SUPPLIERS);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const debouncedSearch = useDebounce(search, 400);

  useEffect(() => {
    setPage(0);
  }, [supplier, debouncedSearch]);

  const queue = useCategoryReviewQueue({
    supplierId: supplier === ALL_SUPPLIERS ? null : supplier,
    search: debouncedSearch,
    page,
  });
  const categories = useReviewCategories();
  const suppliers = useReviewSuppliers();
  const save = useSaveProductCategory();

  const total = queue.data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / CATEGORY_REVIEW_PAGE_SIZE));
  const items = useMemo(() => queue.data?.items ?? [], [queue.data]);

  // Ao salvar o último item da página, volta uma página para não mostrar lista vazia à toa.
  useEffect(() => {
    if (queue.data && items.length === 0 && page > 0 && page >= pageCount) {
      setPage(pageCount - 1);
    }
  }, [queue.data, items.length, page, pageCount]);

  const isLoading = queue.isLoading || categories.isLoading;
  const error = queue.error ?? categories.error;

  const handleSave = (item: CategoryReviewItem, categoryId: string) => {
    save.mutate({
      productId: item.productId,
      oldCategoryId: item.categoryId,
      newCategoryId: categoryId,
    });
  };

  return (
    <div className="mx-auto w-full max-w-[1920px] space-y-6 px-4 py-6">
      <PageSEO title="Categoria a revisar" noIndex />

      <header className="space-y-1">
        <h1
          className="flex items-center gap-2 font-display text-2xl font-bold"
          data-testid="page-title-categoria-revisar"
        >
          <FolderTree className="h-6 w-6" aria-hidden />
          Categoria a revisar
        </h1>
        <p className="text-sm text-muted-foreground">
          Produtos ativos que estão sem categoria ou parados numa categoria-mãe. Escolha a
          subcategoria final de cada um e salve: o produto passa a aparecer no lugar certo do
          catálogo e sai desta lista.
        </p>
      </header>

      <DeparaCoberturaPanel />

      <div className="flex flex-wrap items-center gap-2">
        <Select value={supplier} onValueChange={setSupplier}>
          <SelectTrigger className="w-56" data-testid="filter-supplier">
            <SelectValue placeholder="Fornecedor" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_SUPPLIERS}>Todos os fornecedores</SelectItem>
            {(suppliers.data ?? []).map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.name}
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

        {queue.data && (
          <span className="text-sm text-muted-foreground" data-testid="revisar-total">
            {total} {total === 1 ? 'produto' : 'produtos'} na fila
          </span>
        )}
      </div>

      {isLoading && (
        <div className="space-y-3" data-testid="revisar-loading">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      )}

      {!isLoading && error && (
        <Card data-testid="revisar-error">
          <CardContent className="p-6">
            <p className="font-medium">Não foi possível carregar a fila.</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {error instanceof Error ? error.message : 'Erro desconhecido.'}
            </p>
            <Button
              className="mt-4"
              onClick={() => {
                void queue.refetch();
                void categories.refetch();
              }}
            >
              Tentar de novo
            </Button>
          </CardContent>
        </Card>
      )}

      {!isLoading && !error && queue.data && categories.data && (
        <>
          {items.length === 0 ? (
            <Card data-testid="revisar-empty">
              <CardContent className="p-6 text-sm text-muted-foreground">
                Nenhum produto parado em categoria-mãe
                {supplier !== ALL_SUPPLIERS || debouncedSearch.trim() !== ''
                  ? ' com esses filtros.'
                  : '.'}
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="p-0">
                <Table data-testid="revisar-table">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Foto</TableHead>
                      <TableHead>Produto</TableHead>
                      <TableHead>Fornecedor</TableHead>
                      <TableHead>Categoria atual</TableHead>
                      <TableHead>Nova subcategoria</TableHead>
                      <TableHead className="text-right">Ação</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((item) => (
                      <ReviewRow
                        key={item.productId}
                        item={item}
                        options={categories.data.finalsUnder(item.categoryId)}
                        saving={save.isPending && save.variables?.productId === item.productId}
                        onSave={handleSave}
                      />
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}

          {total > CATEGORY_REVIEW_PAGE_SIZE && (
            <div className="flex items-center justify-end gap-2" data-testid="revisar-pagination">
              <Button
                variant="outline"
                size="sm"
                disabled={page === 0 || queue.isFetching}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
              >
                Anterior
              </Button>
              <span className="text-sm text-muted-foreground">
                Página {page + 1} de {pageCount}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page + 1 >= pageCount || queue.isFetching}
                onClick={() => setPage((p) => p + 1)}
                data-testid="revisar-next-page"
              >
                Próxima
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
