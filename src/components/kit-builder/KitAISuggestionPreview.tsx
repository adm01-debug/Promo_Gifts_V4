/** Coluna da sugestão gerada pela IA: composição, preço, avisos e botões de aplicar. */
import { AlertTriangle, ChevronLeft, ChevronRight, Loader2, Sparkles } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  buildBriefDescription,
  resolveAlternativeTitle,
  type KitAIBriefingForm,
} from '@/lib/kit-builder/ai-briefing';
import { formatCurrency } from '@/lib/kit-builder/price-calculator';
import type { KitAIComposition, KitAISuggestionBrief } from '@/lib/kit-builder/types';

interface KitAISuggestionPreviewProps {
  suggestion: KitAISuggestionBrief | null;
  /** Briefing que gerou a sugestão exibida (não o que está no formulário agora). */
  briefing: KitAIBriefingForm | null;
  alternatives: KitAIComposition[];
  activeIndex: number;
  onIndexChange: (index: number) => void;
  loading: boolean;
  /** O formulário mudou depois desta sugestão. */
  stale: boolean;
  fitAcknowledged: boolean;
  onFitAcknowledgedChange: (acknowledged: boolean) => void;
  hasExistingItems: boolean;
  canAppend: boolean;
  onApply: () => void;
  onAppend: () => void;
}

export function KitAISuggestionPreview({
  suggestion,
  briefing,
  alternatives,
  activeIndex,
  onIndexChange,
  loading,
  stale,
  fitAcknowledged,
  onFitAcknowledgedChange,
  hasExistingItems,
  canAppend,
  onApply,
  onAppend,
}: KitAISuggestionPreviewProps) {
  if (!suggestion) {
    return (
      <div className="flex min-h-[300px] flex-col items-center justify-center text-center text-muted-foreground">
        {loading ? (
          <Loader2 className="mb-3 h-10 w-10 animate-spin text-primary/70" aria-hidden="true" />
        ) : (
          <Sparkles className="mb-3 h-10 w-10 text-primary/70" aria-hidden="true" />
        )}
        <p className="font-medium text-foreground">
          {loading ? 'Gerando sugestões...' : 'Sua sugestão aparecerá aqui'}
        </p>
        <p className="mt-1 max-w-xs text-sm">
          Descreva o kit e gere até três composições com itens reais do catálogo.
        </p>
      </div>
    );
  }

  const active = alternatives[activeIndex] ?? alternatives[0] ?? null;
  const fitVerified = active?.fitStatus === 'compatible';
  const applyBlocked = !!active && !fitVerified && !fitAcknowledged;
  const style = briefing?.style ?? '';
  const audience = briefing?.audience ?? '';
  const budget = briefing?.budget ?? '';
  const itemsPrice = active?.items.reduce((sum, item) => sum + item.price, 0) ?? 0;
  const step = (delta: number) =>
    onIndexChange((activeIndex + delta + alternatives.length) % alternatives.length);

  return (
    <div className="animate-fade-in space-y-4">
      {loading ? (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          Gerando a próxima sugestão; a anterior continua aqui até ela chegar.
        </p>
      ) : (
        stale && (
          <p className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/10 p-2 text-xs">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-warning" aria-hidden="true" />
            Sugestão desatualizada: o briefing mudou. Gere de novo para considerar as mudanças.
          </p>
        )
      )}
      <div className="flex items-center justify-between gap-3">
        <Badge variant="outline" className="border-primary text-primary">
          {alternatives.length
            ? `Sugestão ${Math.min(activeIndex + 1, alternatives.length)} de ${alternatives.length}`
            : 'Sem composição compatível'}
        </Badge>
        {alternatives.length > 1 && (
          <div className="flex gap-1">
            <Button
              type="button"
              size="icon"
              variant="outline"
              aria-label="Sugestão anterior"
              onClick={() => step(-1)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="outline"
              aria-label="Próxima sugestão"
              onClick={() => step(1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        )}
      </div>
      {active ? (
        <>
          <div>
            <h3 className="text-lg font-semibold">
              {resolveAlternativeTitle(
                suggestion.title,
                active.name,
                briefing,
                activeIndex,
                alternatives.length,
              )}
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {active.description?.trim() ||
                buildBriefDescription(audience, budget, style) ||
                active.narrative}
            </p>
            {active.styleTag && (
              <Badge variant="secondary" className="mt-2">
                {active.styleTag}
              </Badge>
            )}
          </div>
          <div className="overflow-hidden rounded-lg border bg-muted/20">
            <div className="flex gap-1.5 p-1.5">
              {active.box.imageUrl && (
                <img
                  src={active.box.imageUrl}
                  alt={active.box.name}
                  className="h-28 flex-1 rounded-md object-cover"
                />
              )}
              {active.items.some((item) => item.imageUrl) && (
                <div className="grid w-24 shrink-0 grid-cols-2 gap-1">
                  {active.items
                    .filter((item) => item.imageUrl)
                    .slice(0, 4)
                    .map((item) => (
                      <img
                        key={item.lineId}
                        src={item.imageUrl ?? undefined}
                        alt={item.name}
                        className="h-[54px] w-full rounded object-cover"
                      />
                    ))}
                </div>
              )}
            </div>
            <div className="space-y-3 p-3">
              <p className="text-sm font-medium">Caixa: {active.box.name}</p>
              <ul className="space-y-2" aria-label="Itens da composição sugerida">
                {active.items.map((item) => (
                  <li key={item.lineId} className="flex items-center gap-2 text-sm">
                    {item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt=""
                        className="h-8 w-8 rounded bg-background object-contain"
                      />
                    ) : (
                      <span className="h-8 w-8 rounded bg-muted" />
                    )}
                    <span className="min-w-0 flex-1 truncate">{item.name}</span>
                    <span>{formatCurrency(item.price)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {style && <Badge variant="outline">{style}</Badge>}
            <Badge variant="secondary">Tipo: {active.kitType}</Badge>
            <Badge variant="outline">
              {fitVerified ? 'Encaixe verificado' : 'Encaixe requer conferência'}
            </Badge>
            <Badge variant="outline" className="border-primary text-primary">
              {formatCurrency(active.unitPrice)}/kit
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            Caixa {formatCurrency(active.box.price)} + itens {formatCurrency(itemsPrice)}. Não
            incluídos neste valor: gravação e frete.
          </p>
          {!fitVerified && (
            <Alert variant="default" className="border-warning/50 bg-warning/5">
              <AlertTitle className="text-sm">Encaixe não verificado</AlertTitle>
              <AlertDescription className="space-y-2 text-xs">
                <p>
                  O catálogo não tem medidas ou peso suficientes para provar que esta composição
                  cabe na caixa sugerida. Confira item por item antes de enviar ao cliente.
                </p>
                <label className="flex items-start gap-2 font-medium">
                  <Checkbox
                    checked={fitAcknowledged}
                    onCheckedChange={(checked) => onFitAcknowledgedChange(checked === true)}
                    data-testid="kit-ai-fit-acknowledge"
                  />
                  <span>Estou ciente e quero usar esta composição assim mesmo</span>
                </label>
              </AlertDescription>
            </Alert>
          )}
          <div className="border-t pt-4">
            <p className="mb-3 text-xs text-muted-foreground">
              Estoque e preço comercial serão novamente validados antes do orçamento.
            </p>
            {hasExistingItems && (
              <p className="mb-2 text-xs font-medium text-warning">
                ⚠ O kit atual tem itens: escolha acrescentar ou substituir tudo.
              </p>
            )}
            {hasExistingItems && canAppend ? (
              <div className="grid gap-2 sm:grid-cols-2">
                <Button onClick={onAppend} className="w-full" disabled={applyBlocked}>
                  Adicionar ao kit atual
                </Button>
                <Button
                  onClick={onApply}
                  variant="outline"
                  className="w-full"
                  disabled={applyBlocked}
                >
                  Substituir tudo
                </Button>
              </div>
            ) : (
              <Button onClick={onApply} className="w-full" disabled={applyBlocked}>
                {hasExistingItems ? 'Substituir e usar esta composição' : 'Usar esta composição'}
              </Button>
            )}
          </div>
        </>
      ) : (
        <div className="rounded-lg border border-warning/40 bg-warning/10 p-4 text-sm">
          <p className="mb-2 font-medium">{suggestion.narrative}</p>
          Nenhuma combinação do catálogo atual cabe na faixa de preço
          {budget && ` escolhida (${budget})`} e nas dimensões informadas. Ajuste o briefing ou
          monte manualmente.
        </div>
      )}
    </div>
  );
}
