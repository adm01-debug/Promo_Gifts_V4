import { Sparkles, ChevronRight, Clock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { useHomeHighlights } from '@/hooks/products/useHomeHighlights';
import { formatCurrencyOrUnavailable } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * Faixa de Destaques da home — consome `vw_novelties_home_highlights`, a view
 * que existia no banco (curadoria manual via product_novelties.is_highlighted)
 * mas nunca era lida por nenhuma tela.
 *
 * Regras:
 *  - Sem destaque cadastrado → não renderiza nada (nem espaço vazio, nem erro).
 *  - Carregando → skeleton com a mesma altura, para o grid não pular.
 *  - Erro de rede → hook devolve [] → cai no caso "sem destaque".
 */
export function HomeHighlights({ className }: { className?: string }) {
  const { data: highlights, isLoading } = useHomeHighlights();

  if (isLoading) {
    return (
      <div
        className={cn('grid grid-cols-2 gap-3 sm:grid-cols-4', className)}
        aria-busy="true"
        aria-label="Carregando destaques"
      >
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-44 w-full rounded-xl" />
        ))}
      </div>
    );
  }

  if (!highlights || highlights.length === 0) return null;

  return (
    <section className={cn('space-y-2', className)} aria-labelledby="home-highlights-title">
      <div className="flex items-center justify-between">
        <h2
          id="home-highlights-title"
          className="flex items-center gap-2 text-base font-semibold tracking-tight"
        >
          <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
          Destaques
        </h2>
        <Link
          to="/novidades"
          className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-primary"
        >
          Ver novidades
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {highlights.map((item) => (
          <Link
            key={item.novelty_id}
            to={`/produto/${item.product_id}`}
            className="group overflow-hidden rounded-xl border border-border/60 bg-card transition-shadow hover:shadow-md"
          >
            <div className="relative aspect-square overflow-hidden bg-muted">
              <img
                src={item.primary_image_url ?? ''}
                alt={item.product_name}
                loading="lazy"
                className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-105"
              />
              {item.expiring_soon && (
                <Badge
                  variant="destructive"
                  className="absolute left-2 top-2 gap-1 text-[10px]"
                >
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  Últimos dias
                </Badge>
              )}
            </div>
            <div className="space-y-1 p-2.5">
              <p className="line-clamp-2 text-xs font-medium leading-tight">
                {item.product_name}
              </p>
              {item.product_sku && (
                <p className="truncate text-[11px] text-muted-foreground">{item.product_sku}</p>
              )}
              <p className="text-sm font-semibold text-primary">
                {formatCurrencyOrUnavailable(item.sale_price)}
              </p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
