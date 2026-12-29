/**
 * Kit Card — Cartão visual rico para "Meus Kits" e "Sugeridos".
 */
import {
  Star,
  Copy,
  Trash2,
  Wand2,
  Tag as TagIcon,
  Layers,
  Pin,
  Building2,
  ArrowRight,
  Scale,
  Archive,
  ArchiveRestore,
  Share2,
} from 'lucide-react';
import { TruncatedTooltip } from '@/components/ui/truncated-tooltip';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { formatCurrency } from '@/lib/kit-builder';
import { formatDateRelative } from '@/lib/date-utils';
import { cn } from '@/lib/utils';
import { getKitTemplateIcon } from '@/components/kit-library/kit-template-icons';
import { KIT_ORIGIN_LABELS } from '@/lib/kit-builder/origin';
import type { KitOrigin } from '@/lib/kit-builder/types';

export interface KitCardData {
  id: string;
  name: string | null;
  description?: string | null;
  tag?: string | null;
  color: string;
  icon: string;
  totalPrice: number | null;
  itemsCount: number | null;
  kitQuantity?: number | null;
  status?: string | null;
  isFavorite?: boolean;
  isPinned?: boolean;
  badge?: string;
  usageBadge?: string;
  /** Optional canonical image from a template or the saved kit snapshot. */
  coverImageUrl?: string | null;
  /** Client name from the quote draft, when one was saved with the kit. */
  clientName?: string | null;
  /** ISO timestamp — powers "Editado há X". */
  updatedAt?: string | null;
  /** Drives the primary CTA copy — a draft is continued, a ready kit is opened. */
  isDraft?: boolean;
  /** De onde o kit saiu: montagem manual, modelo ou sugestao da IA. */
  origin?: KitOrigin;
}

interface Props {
  data: KitCardData;
  variant: 'mine' | 'template';
  onEdit?: () => void;
  onDuplicate?: () => void;
  onDelete?: () => void;
  onToggleFavorite?: () => void;
  onTogglePin?: () => void;
  /** L420 — manda o kit para a lixeira lógica ('archived') ou o reativa. */
  onToggleArchive?: () => void;
  /** Abre o dialogo do link publico (`/kit/:token`). So em variant="mine". */
  onShare?: () => void;
  onUseTemplate?: () => void;
  /** Kit de um colega: não oferece excluir. */
  shared?: boolean;
  /** Kit de um colega com permissão só de ver: não oferece abrir para editar. */
  readOnly?: boolean;
  isBusy?: boolean;

  /** Seleção múltipla para comparar kits lado a lado. */
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: () => void;
}

export function KitCard({
  data,
  variant,
  onEdit,
  onDuplicate,
  onDelete,
  onToggleFavorite,
  onTogglePin,
  onToggleArchive,
  onShare,
  onUseTemplate,
  shared,
  readOnly,
  isBusy,
  selectable,
  selected,
  onToggleSelect,
}: Props) {
  const Icon = getKitTemplateIcon(data.icon);
  const displayName = data.name || 'Nome não informado';
  const hasPrice = typeof data.totalPrice === 'number' && Number.isFinite(data.totalPrice);
  const hasItemsCount = typeof data.itemsCount === 'number' && Number.isFinite(data.itemsCount);
  const hasEditDate = data.updatedAt && Number.isFinite(Date.parse(data.updatedAt));

  return (
    <Card
      className={cn(
        'group relative overflow-hidden transition-all hover:shadow-lg',
        data.isPinned && 'ring-2 ring-primary/50',
      )}
    >
      {data.coverImageUrl ? (
        <div className="relative aspect-[16/7] overflow-hidden bg-muted/60">
          <div
            className="absolute inset-0 flex items-center justify-center"
            style={{ color: data.color }}
            aria-hidden
          >
            <Icon className="h-10 w-10 opacity-50" />
          </div>
          <img
            src={data.coverImageUrl}
            alt={`Capa do kit ${displayName}`}
            className="relative z-10 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
            loading="lazy"
            onError={(event) => {
              // Preserve the intentional icon fallback when an externally
              // stored image disappears instead of presenting a broken-image
              // glyph as a product/kit representation.
              event.currentTarget.style.display = 'none';
            }}
          />
          <div className="pointer-events-none absolute inset-0 z-20 bg-gradient-to-t from-background/30 to-transparent" />
        </div>
      ) : (
        <div className="h-1.5 w-full" style={{ background: data.color }} aria-hidden />
      )}

      <CardContent className="space-y-3 p-4">
        <div className="flex items-start gap-3">
          <div
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border"
            style={{
              background: `${data.color}1A`,
              borderColor: `${data.color}40`,
              color: data.color,
            }}
            aria-hidden
          >
            <Icon className="h-6 w-6" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <TruncatedTooltip className="font-display font-semibold">
                {displayName}
              </TruncatedTooltip>
              {data.badge && (
                <Badge
                  variant={data.badge === 'Popular' ? 'default' : 'outline'}
                  className={cn(
                    'text-[10px]',
                    data.badge === 'Popular' && 'border-warning/30 bg-warning/15 text-warning',
                  )}
                >
                  {data.badge}
                </Badge>
              )}
              {data.usageBadge && (
                <Badge variant="secondary" className="gap-1 text-[10px]">
                  {data.usageBadge}
                </Badge>
              )}
            </div>
            {data.description && (
              <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                {data.description}
              </p>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-0.5">
            {selectable && onToggleSelect && (
              <Button
                variant={selected ? 'default' : 'outline'}
                size="icon"
                className="h-8 w-8"
                onClick={onToggleSelect}
                aria-label={
                  selected ? `Remover ${displayName} da comparação` : `Comparar ${displayName}`
                }
                aria-pressed={selected}
              >
                <Scale className="h-4 w-4" />
              </Button>
            )}
            {variant === 'mine' && onTogglePin && (
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={onTogglePin}
                      aria-label={data.isPinned ? 'Desafixar' : 'Fixar em destaque'}
                    >
                      <Pin
                        className={cn(
                          'h-4 w-4 transition-colors',
                          data.isPinned ? 'fill-primary text-primary' : 'text-muted-foreground',
                        )}
                      />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>
                    {data.isPinned ? 'Desafixar' : 'Fixar em destaque'}
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
            {variant === 'mine' && onToggleFavorite && (
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={onToggleFavorite}
                aria-label={data.isFavorite ? 'Remover dos favoritos' : 'Favoritar'}
              >
                <Star
                  className={cn(
                    'h-4 w-4 transition-colors',
                    data.isFavorite ? 'fill-yellow-400 text-yellow-400' : 'text-muted-foreground',
                  )}
                />
              </Button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {data.tag && (
            <Badge variant="secondary" className="gap-1 text-[10px]">
              <TagIcon className="h-3 w-3" />
              {data.tag}
            </Badge>
          )}
          <span className="flex items-center gap-1">
            <Layers className="h-3 w-3" />
            {hasItemsCount
              ? `${data.itemsCount} ite${data.itemsCount === 1 ? 'm' : 'ns'}`
              : 'Quantidade de itens não informada'}
          </span>
          {data.kitQuantity !== undefined && (
            <span>
              {typeof data.kitQuantity === 'number' && Number.isFinite(data.kitQuantity)
                ? `${data.kitQuantity} kit${data.kitQuantity === 1 ? '' : 's'}`
                : 'Quantidade não informada'}
            </span>
          )}
          {data.status === null && <span>Status não informado</span>}
          {variant === 'mine' && data.clientName && (
            <span className="flex items-center gap-1">
              <Building2 className="h-3 w-3" />
              {data.clientName}
            </span>
          )}
          {variant === 'mine' && data.updatedAt && hasEditDate && (
            <span>Editado {formatDateRelative(data.updatedAt)}</span>
          )}
          {variant === 'mine' && data.updatedAt !== undefined && !hasEditDate && (
            <span>Edição não informada</span>
          )}
          {variant === 'mine' && data.origin && (
            <span>Origem: {KIT_ORIGIN_LABELS[data.origin]}</span>
          )}
        </div>

        <div className="flex items-end justify-between border-t border-border/40 pt-2">
          <div>
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Total</p>
            <p className="text-lg font-bold text-primary">
              {hasPrice && data.totalPrice !== null
                ? formatCurrency(data.totalPrice)
                : 'Não informado'}
            </p>
          </div>

          <div className="flex items-center gap-1">
            {variant === 'mine' ? (
              <>
                {!readOnly && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="gap-1 text-primary hover:text-primary"
                    onClick={onEdit}
                  >
                    {data.isDraft ? 'Continuar edição' : 'Abrir kit'}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                )}
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={onDuplicate}
                        disabled={isBusy}
                        aria-label="Duplicar"
                      >
                        <Copy className="h-4 w-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Duplicar kit</TooltipContent>
                  </Tooltip>
                </TooltipProvider>
                {onShare && (
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={onShare}
                          aria-label="Compartilhar kit"
                        >
                          <Share2 className="h-4 w-4" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Compartilhar kit com o cliente</TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                )}
                {onToggleArchive && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={onToggleArchive}
                    aria-label={data.status === 'archived' ? 'Reativar kit' : 'Arquivar kit'}
                    title={data.status === 'archived' ? 'Reativar kit' : 'Arquivar kit'}
                  >
                    {data.status === 'archived' ? (
                      <ArchiveRestore className="h-4 w-4" />
                    ) : (
                      <Archive className="h-4 w-4" />
                    )}
                  </Button>
                )}
                {!shared && !readOnly && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-destructive hover:text-destructive"
                    onClick={onDelete}
                    aria-label="Excluir"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </>
            ) : (
              <Button size="sm" onClick={onUseTemplate} disabled={isBusy} className="gap-1">
                <Wand2 className="h-3.5 w-3.5" />
                Usar
              </Button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
