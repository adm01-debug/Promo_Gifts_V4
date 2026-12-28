/** Até 3 produtos do catálogo parecidos com o nome digitado. */
import { Loader2, Package } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useCatalogLookalikes } from '@/hooks/quotes/useSourcedItem';
import { formatCurrency } from '@/lib/format';
import { getCdnUrl } from '@/utils/image-utils';
import type { Lookalike } from '@/lib/sourced-item/types';

interface Props {
  name: string;
  onUse: (lookalike: Lookalike) => void;
  onOtherSupplier: (lookalike: Lookalike) => void;
}

export function SourcedItemLookalikes({ name, onUse, onOtherSupplier }: Props) {
  const { data, isError, isFetching, refetch } = useCatalogLookalikes(name);

  if (name.trim().length < 3) return null;
  if (isError) {
    return (
      <p role="alert" className="text-xs text-muted-foreground">
        Não foi possível procurar parecidos no catálogo.{' '}
        <Button
          type="button"
          variant="link"
          size="sm"
          className="h-auto px-1 py-0 text-xs"
          onClick={() => {
            refetch().catch(() => undefined);
          }}
        >
          Tentar de novo
        </Button>
      </p>
    );
  }
  if (!data) {
    return isFetching ? (
      <p role="status" className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Loader2 className="h-3 w-3 animate-spin" /> Procurando parecidos no catálogo…
      </p>
    ) : null;
  }
  if (data.length === 0) {
    return <p className="text-xs text-muted-foreground">Nada parecido no catálogo.</p>;
  }

  return (
    <div className="space-y-1.5" data-testid="sourced-item-lookalikes">
      <p className="text-xs font-medium">Parecidos no catálogo. É um destes?</p>
      {data.map((item) => (
        <div key={item.product_id} className="flex items-center gap-2 rounded-lg border p-2">
          {item.image_url ? (
            <img
              src={getCdnUrl(item.image_url, 'thumbnail')}
              alt=""
              loading="lazy"
              className="h-10 w-10 rounded bg-muted object-cover"
            />
          ) : (
            <span className="flex h-10 w-10 items-center justify-center rounded bg-muted">
              <Package className="h-4 w-4 text-muted-foreground" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium">{item.name}</p>
            <p className="text-[11px] text-muted-foreground">
              {[
                item.sku,
                typeof item.sale_price === 'number' ? formatCurrency(item.sale_price) : null,
                `${item.stock_quantity ?? 0} em estoque`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
          <div className="flex shrink-0 flex-col gap-1">
            <Button type="button" size="sm" className="h-6 text-[11px]" onClick={() => onUse(item)}>
              Usar este
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-6 text-[11px]"
              onClick={() => onOtherSupplier(item)}
            >
              Outro fornecedor
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}
