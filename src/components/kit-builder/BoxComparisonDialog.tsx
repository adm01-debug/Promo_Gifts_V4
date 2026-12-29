import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Package } from 'lucide-react';
import {
  formatCurrency,
  formatDimensions,
  formatVolume,
  type BoxRecommendation,
  type KitBox,
} from '@/lib/kit-builder';
import { BoxStockWarning } from './BoxStockWarning';

const formatGrams = (grams: number) =>
  grams >= 1000 ? `${(grams / 1000).toLocaleString('pt-BR')} kg` : `${grams} g`;

/** Empate real: mesma ocupação arredondada e mesmo preço que a vencedora. */
function tiedNames(recommendations: BoxRecommendation[], winnerId: string): string[] {
  const winner = recommendations.find((entry) => entry.box.id === winnerId);
  if (!winner) return [];
  return recommendations
    .filter(
      (entry) =>
        entry.box.id !== winnerId &&
        entry.status === winner.status &&
        entry.box.price === winner.box.price &&
        Math.round(entry.usagePercent) === Math.round(winner.usagePercent),
    )
    .map((entry) => entry.box.name);
}

interface BoxComparisonDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  recommendations: BoxRecommendation[];
  /** Best candidate according to the same deterministic rank used in the selector. */
  recommendedBoxId?: string;
  /** Peso total da composicao montada, para avisar quando estoura a caixa. */
  compositionWeight?: number;
  onSelect: (box: KitBox) => void;
}

export function BoxComparisonDialog({
  open,
  onOpenChange,
  recommendations,
  recommendedBoxId,
  compositionWeight,
  onSelect,
}: BoxComparisonDialogProps) {
  const ties = recommendedBoxId ? tiedNames(recommendations, recommendedBoxId) : [];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-5xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Comparar caixas</DialogTitle>
          <DialogDescription>
            Compare medidas internas, material, preço e ocupação estimada antes de escolher.
          </DialogDescription>
        </DialogHeader>
        {recommendations.length > 0 && !recommendedBoxId && (
          <p
            role="status"
            className="rounded-md border border-warning/30 bg-warning/10 p-3 text-sm"
          >
            Sem vencedora: nenhuma das caixas comparadas tem compatibilidade confirmada pelos dados
            do catálogo. Confira as medidas antes de escolher.
          </p>
        )}
        {ties.length > 0 && (
          <p role="status" className="rounded-md border bg-muted/40 p-3 text-sm">
            Empate em ocupação e preço com {ties.join(', ')}: escolha pelo material ou acabamento.
          </p>
        )}
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {recommendations.map((recommendation) => {
            const { box, status, usagePercent, compatibility } = recommendation;
            // Empate total não elege vencedora: o aviso acima diz com quem empata.
            const isRecommended = box.id === recommendedBoxId && ties.length === 0;
            const overweight = Boolean(
              box.maxWeight && compositionWeight && compositionWeight > box.maxWeight,
            );
            return (
              <section
                key={box.id}
                className="overflow-hidden rounded-xl border bg-card"
                aria-label={isRecommended ? `${box.name}, melhor ajuste estimado` : box.name}
              >
                <div className="aspect-[16/9] bg-muted">
                  {box.imageUrl ? (
                    <img src={box.imageUrl} alt={box.name} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full items-center justify-center">
                      <Package className="h-10 w-10 text-muted-foreground" />
                    </div>
                  )}
                </div>
                <div className="space-y-3 p-4">
                  <div>
                    <h3 className="font-semibold">{box.name}</h3>
                    <p className="font-mono text-xs text-muted-foreground">{box.sku}</p>
                    <BoxStockWarning box={box} />
                  </div>
                  {isRecommended && (
                    <Badge
                      variant="outline"
                      className="w-fit border-primary/40 bg-primary/10 text-primary"
                    >
                      Melhor ajuste estimado
                    </Badge>
                  )}
                  <Badge variant={status === 'incompatible' ? 'destructive' : 'secondary'}>
                    {status === 'compatible'
                      ? 'Compatível por dados'
                      : status === 'inconclusive'
                        ? 'Requer conferência'
                        : 'Incompatível'}
                  </Badge>
                  <dl className="space-y-2 text-sm">
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted-foreground">Dimensões</dt>
                      <dd>
                        {formatDimensions(box.internalWidth, box.internalHeight, box.internalDepth)}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted-foreground">Volume interno</dt>
                      <dd>{formatVolume(box.internalVolume)}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted-foreground">Material</dt>
                      <dd>{box.material || 'Não informado'}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted-foreground">Acabamento</dt>
                      <dd>{box.finish || 'Não informado'}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted-foreground">Ocupação</dt>
                      <dd>{Math.round(usagePercent)}%</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted-foreground">Folga</dt>
                      <dd>{Math.round(Math.max(0, 100 - usagePercent))}%</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted-foreground">Carga máxima</dt>
                      <dd>{box.maxWeight ? formatGrams(box.maxWeight) : 'Carga não informada'}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted-foreground">Peso dos itens</dt>
                      <dd className={overweight ? 'font-semibold text-destructive' : undefined}>
                        {compositionWeight ? formatGrams(compositionWeight) : 'Incompleto'}
                        {overweight ? ' (acima da carga)' : ''}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3 font-semibold">
                      <dt>Preço unitário</dt>
                      <dd className="text-primary">{formatCurrency(box.price)}</dd>
                    </div>
                  </dl>
                  <p className="min-h-10 text-xs text-muted-foreground">
                    {compatibility.reason ||
                      (isRecommended
                        ? 'Prioriza compatibilidade verificada, ocupação equilibrada e menor preço no desempate.'
                        : 'Dimensões e ocupação verificadas pelo catálogo.')}
                  </p>
                  <Button
                    className="w-full"
                    disabled={status === 'incompatible'}
                    onClick={() => {
                      onSelect(box);
                      onOpenChange(false);
                    }}
                  >
                    Usar esta caixa
                  </Button>
                </div>
              </section>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}
