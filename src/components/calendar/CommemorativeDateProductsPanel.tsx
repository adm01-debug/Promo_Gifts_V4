/**
 * Produtos ligados a uma data comemorativa.
 *
 * Ligar/desligar data de um produto já existe em /admin/cadastros/produto/:id
 * (ProductMarketingSection) e não é duplicado aqui: este painel é de consulta,
 * para o vendedor montar a oferta da data.
 */
import { ChevronLeft, ChevronRight, ImageOff, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DATE_PAGE_SIZE,
  type CommemorativeDate,
  type DateProduct,
} from '@/hooks/calendar/useCommemorativeCalendar';

function formatPrice(value: number | null): string {
  if (value === null || value < 0.005) return 'sem preço';
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function ProductCard({ product }: { product: DateProduct }) {
  return (
    <Link
      to={`/produto/${product.productId}`}
      data-testid="date-product-card"
      className="group flex gap-3 rounded-lg border p-2 transition-colors hover:bg-accent/50"
    >
      <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded bg-muted">
        {product.imageUrl ? (
          <img
            src={product.imageUrl}
            alt={product.name}
            loading="lazy"
            className="h-full w-full object-cover"
          />
        ) : (
          <ImageOff className="h-5 w-5 text-muted-foreground" aria-hidden />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium group-hover:underline">{product.name}</p>
        <p className="truncate text-xs text-muted-foreground">{product.sku ?? 'sem SKU'}</p>
        <div className="mt-1 flex items-center gap-2">
          <span className="text-sm font-semibold">{formatPrice(product.salePrice)}</span>
          {product.isFeatured && (
            <Badge variant="secondary" className="gap-1 text-[11px]">
              <Star className="h-3 w-3" aria-hidden />
              destaque
            </Badge>
          )}
          {!product.isActive && (
            <Badge variant="outline" className="text-[11px]">
              inativo
            </Badge>
          )}
        </div>
      </div>
    </Link>
  );
}

export interface CommemorativeDateProductsPanelProps {
  date: CommemorativeDate;
  products: DateProduct[];
  total: number;
  page: number;
  isLoading: boolean;
  error: unknown;
  busca: string;
  onBuscaChange: (value: string) => void;
  onPageChange: (page: number) => void;
}

export function CommemorativeDateProductsPanel({
  date,
  products,
  total,
  page,
  isLoading,
  error,
  busca,
  onBuscaChange,
  onPageChange,
}: CommemorativeDateProductsPanelProps) {
  const totalPaginas = Math.max(1, Math.ceil(total / DATE_PAGE_SIZE));
  const termo = busca.trim().toLowerCase();
  const visiveis =
    termo === ''
      ? products
      : products.filter(
          (p) =>
            p.name.toLowerCase().includes(termo) || (p.sku ?? '').toLowerCase().includes(termo),
        );

  return (
    <Card data-testid="date-products-panel">
      <CardContent className="space-y-3 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold">{date.name}</h2>
            <p className="text-sm text-muted-foreground">
              {date.formattedDate ?? 'data variável'} · {total} produto(s) ligado(s)
            </p>
          </div>
          <Input
            value={busca}
            onChange={(e) => onBuscaChange(e.target.value)}
            placeholder="Filtrar nesta página"
            aria-label="Filtrar produtos desta data"
            className="h-9 w-56"
          />
        </div>

        {error ? (
          <p className="py-6 text-center text-sm text-destructive">
            Não foi possível carregar os produtos desta data.
          </p>
        ) : isLoading ? (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-20 w-full" />
            ))}
          </div>
        ) : visiveis.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            {total === 0
              ? 'Nenhum produto ligado a esta data ainda.'
              : 'Nenhum produto desta página casa com o filtro.'}
          </p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {visiveis.map((p) => (
              <ProductCard key={p.linkId} product={p} />
            ))}
          </div>
        )}

        {totalPaginas > 1 && (
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>
              Página {page + 1} de {totalPaginas}
            </span>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={page === 0}
                onClick={() => onPageChange(Math.max(0, page - 1))}
                className="gap-1"
              >
                <ChevronLeft className="h-4 w-4" />
                Anterior
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={page + 1 >= totalPaginas}
                onClick={() => onPageChange(page + 1)}
                className="gap-1"
              >
                Próxima
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
