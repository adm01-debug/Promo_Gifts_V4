/**
 * CategoryMarketingSuggestions — "Aplicar sugestões da categoria" na aba Marketing do produto.
 *
 * Mostra as datas comemorativas e os públicos-alvo que a categoria do produto traz como padrão
 * (category_commemorative_dates / category_target_audiences) e que o produto ainda não tem.
 * Só grava quando a pessoa clica; sem sugestão pendente, não ocupa espaço.
 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Loader2, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  SUGGESTION_KEYS,
  applyCategorySuggestions,
  fetchCategoryMarketingSuggestions,
  pendingSuggestions,
  type SuggestionKey,
} from './categoryMarketingSuggestions';
import type { MarketingLink, ProductMarketingData } from './productMarketingData';

const LABELS: Record<SuggestionKey, string> = {
  publicoAlvo: 'Públicos',
  datasComemorativas: 'Datas',
};

interface Props {
  productId: string;
  data: ProductMarketingData;
  /** Recarrega os vínculos do produto depois de aplicar. */
  onApplied: (keys: SuggestionKey[]) => Promise<void> | void;
}

export function CategoryMarketingSuggestions({ productId, data, onApplied }: Props) {
  const [applying, setApplying] = useState(false);
  const {
    data: suggestions,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['category-marketing', 'suggestions', productId] as const,
    staleTime: 60_000,
    retry: 1,
    queryFn: () => fetchCategoryMarketingSuggestions(productId),
  });

  if (isLoading) return null;
  if (isError) {
    return (
      <div
        className="flex items-center gap-2 text-xs text-muted-foreground"
        data-testid="cat-suggest-error"
      >
        Não foi possível carregar a lista de sugestões da categoria.
        <Button size="sm" variant="ghost" className="h-6 px-2 text-xs" onClick={() => refetch()}>
          Tentar novamente
        </Button>
      </div>
    );
  }
  if (!suggestions) return null;

  const links: Record<SuggestionKey, readonly MarketingLink[]> = {
    publicoAlvo: data.publicoAlvo.links,
    datasComemorativas: data.datasComemorativas.links,
  };
  const pending = {
    publicoAlvo: pendingSuggestions(suggestions.publicoAlvo, links.publicoAlvo),
    datasComemorativas: pendingSuggestions(
      suggestions.datasComemorativas,
      links.datasComemorativas,
    ),
  };
  const total = pending.publicoAlvo.length + pending.datasComemorativas.length;
  if (total === 0) return null;

  const apply = async () => {
    setApplying(true);
    try {
      const result = await applyCategorySuggestions(productId, pending, links);
      const touched = SUGGESTION_KEYS.filter((k) => pending[k].length > 0);
      try {
        await onApplied(touched);
      } catch {
        // a releitura falhou: o toast abaixo já informa o resultado da gravação
      }
      if (result.failed > 0) {
        const reason =
          result.firstError instanceof Error ? result.firstError.message : 'Erro ao salvar';
        toast.error(`${result.applied} aplicadas, ${result.failed} falharam: ${reason}`);
      } else {
        toast.success(`${result.applied} sugestões da categoria aplicadas`);
      }
    } finally {
      setApplying(false);
    }
  };

  return (
    <div
      className="rounded-lg border border-dashed border-primary/40 bg-primary/5 p-2.5"
      data-testid="cat-suggest"
    >
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-medium text-primary">
          <Sparkles className="h-3 w-3" />A categoria sugere {total}{' '}
          {total === 1 ? 'classificação' : 'classificações'}
        </span>
        <Button size="sm" className="h-7 text-xs" onClick={apply} disabled={applying}>
          {applying && <Loader2 className="mr-1.5 h-3 w-3 animate-spin" />}
          Aplicar sugestões da categoria
        </Button>
      </div>
      <ul className="space-y-0.5 text-[11px] text-muted-foreground">
        {SUGGESTION_KEYS.filter((k) => pending[k].length > 0).map((key) => (
          <li key={key}>
            <span className="font-medium text-foreground">{LABELS[key]}:</span>{' '}
            {pending[key].map((s) => s.name).join(', ')}
          </li>
        ))}
      </ul>
    </div>
  );
}
