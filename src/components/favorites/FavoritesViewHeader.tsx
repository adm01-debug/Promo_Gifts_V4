import { useState } from 'react';
import { Heart, Share2, Users, FileText, Monitor } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FavoritesSortBar, type FavoritesSort } from './FavoritesSortBar';
import { FavoritesHeatmap } from './FavoritesHeatmap';
import { FavoritePresentationLauncher } from './FavoritePresentationLauncher';
import { ExportFavoritesButton } from './ExportFavoritesButton';
import { formatCurrency } from '@/lib/format';
import type { FavoriteList, FavoriteListItem } from '@/hooks/favorites';
import type { Product } from '@/types/product-catalog';

interface Props {
  list: FavoriteList | null;
  itemCount: number;
  sort: FavoritesSort;
  onSortChange: (s: FavoritesSort) => void;
  fallbackTitle?: string;
  fallbackSubtitle?: string;
  onlyPriceDrops?: boolean;
  onTogglePriceDrops?: (v: boolean) => void;
  priceDropCount?: number | null;
  /** Produtos da view atual — usado para CTA orçamento */
  products?: Product[];
  /** O que está na grade (busca, filtro e ordem); a apresentação mostra isso. */
  presentationProducts?: Product[];
  rawItems?: FavoriteListItem[];
}

export function FavoritesViewHeader({
  list,
  itemCount,
  sort,
  onSortChange,
  fallbackTitle,
  fallbackSubtitle,
  onlyPriceDrops,
  onTogglePriceDrops,
  priceDropCount,
  products = [],
  presentationProducts = products,
  rawItems,
}: Props) {
  const navigate = useNavigate();
  // O modo apresentacao vive aqui (e nao na pagina) porque FavoritesPage ja esta
  // acima do limite do gate de tamanho de arquivo; PresentationMode e um overlay
  // fixed inset-0 z-[9999], entao a posicao na arvore nao muda o layout.
  const [apresentando, setApresentando] = useState(false);
  const color = list?.color ?? 'hsl(var(--destructive))';
  const name = list?.name ?? fallbackTitle ?? 'Favoritos';

  // C1: valor potencial = Σ price (assume qty=1 default; vendedor ajusta no builder)
  const potentialValue = products.reduce((sum, p) => sum + (p.price ?? 0), 0);

  const handleGenerateQuote = () => {
    if (products.length === 0) return;
    const params = new URLSearchParams();
    products.slice(0, 50).forEach((p) => {
      params.append(
        'items[]',
        JSON.stringify({
          product_id: p.id,
          product_name: p.name,
          product_sku: p.sku || '',
          product_price: p.price,
          product_image: p.images?.[0] || '',
          quantity: 1,
        }),
      );
    });
    if (list?.client_id) params.set('clientId', list.client_id);
    navigate(`/orcamentos/novo?${params.toString()}`);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <div className="flex min-w-0 items-center gap-3">
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
            style={{ backgroundColor: list ? `${color}20` : undefined, color }}
          >
            <Heart className="h-4 w-4" fill="currentColor" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate font-display text-base font-semibold text-foreground sm:text-lg">
                {name}
              </h2>
              {list?.is_default && (
                <Badge variant="outline" className="h-4 px-1.5 py-0 text-[10px]">
                  padrão
                </Badge>
              )}
              {list?.shared_token && (
                <Badge variant="secondary" className="h-4 gap-1 px-1.5 py-0 text-[10px]">
                  <Share2 className="h-2.5 w-2.5" /> compartilhada
                </Badge>
              )}
              {list?.client_name && (
                <Badge variant="secondary" className="h-4 gap-1 px-1.5 py-0 text-[10px]">
                  <Users className="h-2.5 w-2.5" /> {list.client_name}
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {itemCount} {itemCount === 1 ? 'item' : 'itens'}
              {fallbackSubtitle && ` • ${fallbackSubtitle}`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <FavoritesSortBar
            value={sort}
            onChange={onSortChange}
            onlyPriceDrops={onlyPriceDrops}
            onTogglePriceDrops={onTogglePriceDrops}
            priceDropCount={priceDropCount}
          />
        </div>
      </div>

      {/* Linha 2: CTA orçamento + KPI valor potencial + heatmap */}
      {products.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={handleGenerateQuote} variant="premium" size="sm" className="gap-1.5">
              <FileText className="h-3.5 w-3.5" />
              Gerar Orçamento
            </Button>
            <Button
              onClick={() => setApresentando(true)}
              variant="outline"
              size="sm"
              className="gap-1.5"
            >
              <Monitor className="h-3.5 w-3.5" />
              Apresentar lista
            </Button>
            {/* RESGATE: exportar a lista em CSV/JSON/PDF. O botao existia aqui e foi
                removido pelo bot do Lovable sem substituto; `rawItems` continuava
                chegando nesta tela e sendo descartado. */}
            <ExportFavoritesButton products={products} rawItems={rawItems} listName={name} />
            <div className="text-xs text-muted-foreground">
              Valor potencial:{' '}
              <span className="font-semibold text-foreground">
                {formatCurrency(potentialValue)}
              </span>
            </div>
          </div>
          <div className="hidden md:block">
            <FavoritesHeatmap />
          </div>
        </div>
      )}

      {apresentando && presentationProducts.length > 0 && (
        <FavoritePresentationLauncher
          products={presentationProducts}
          listName={name}
          onClose={() => setApresentando(false)}
        />
      )}
    </div>
  );
}
