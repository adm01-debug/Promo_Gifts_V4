/**
 * Sugestões de produtos por IA dentro do orçamento. Nada é chamado ao abrir a página: os
 * candidatos são lidos quando o vendedor abre o painel e a IA só roda no botão "Gerar".
 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { AIRecommendationsPanel } from '@/components/ai/AIRecommendationsPanel';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { loadQuoteSearchProducts } from '@/hooks/quotes/useQuoteBuilderState.helpers';
import type { ProductForRecommendation } from '@/hooks/intelligence';
import type { QuoteItem } from '@/hooks/quotes/quoteTypes';

const POR_GRUPO = 40;

export type SuggestedProduct = Awaited<ReturnType<typeof loadQuoteSearchProducts>>[number];

interface QuoteAiSuggestionsProps {
  items: readonly QuoteItem[];
  clientName?: string;
  company?: string;
  /** Mesmo caminho do "Adicionar produto": abre a escolha de cor do produto. */
  onPick: (product: SuggestedProduct) => void;
}

/** Produtos das categorias já no orçamento e do catálogo, sem os que já estão nele. */
async function lerCandidatos(
  categorias: string[],
  jaNoOrcamento: ReadonlySet<string>,
): Promise<ProductForRecommendation[]> {
  const { fetchPromobrindProducts } = await import('@/lib/external-db');
  const [daCategoria, gerais] = await Promise.all([
    categorias.length
      ? fetchPromobrindProducts({ filters: { category_id: categorias }, limit: POR_GRUPO })
      : [],
    fetchPromobrindProducts({ limit: POR_GRUPO }),
  ]);
  const vistos = new Set(jaNoOrcamento);
  return [...daCategoria, ...gerais].flatMap((p) => {
    if (vistos.has(p.id)) return [];
    vistos.add(p.id);
    // Só o que a IA precisa para escolher: nada de preço nem custo.
    return [{ id: p.id, name: p.name, sku: p.sku, category: p.category_name || 'Brindes' }];
  });
}

export function QuoteAiSuggestions({
  items,
  clientName,
  company,
  onPick,
}: QuoteAiSuggestionsProps) {
  const [aberto, setAberto] = useState(false);
  const categorias = [
    ...new Set(items.flatMap((i) => (i.product_category_id ? [i.product_category_id] : []))),
  ].sort();
  const jaNoOrcamento = new Set(items.map((i) => i.product_id));

  const candidatos = useQuery({
    queryKey: ['quote-ai-candidates', categorias, [...jaNoOrcamento].sort()],
    queryFn: () => lerCandidatos(categorias, jaNoOrcamento),
    enabled: aberto,
    staleTime: 5 * 60_000,
  });

  const adicionar = async (productId: string) => {
    const candidato = candidatos.data?.find((p) => p.id === productId);
    if (!candidato) return;
    try {
      const encontrados = await loadQuoteSearchProducts(candidato.sku || candidato.name);
      const produto = encontrados.find((p) => p.id === productId);
      if (produto) onPick(produto);
      else toast.error('Este produto não está mais disponível no catálogo.');
    } catch {
      toast.error('Não foi possível abrir o produto. Tente novamente.');
    }
  };

  return (
    <div className="space-y-3 rounded-2xl border border-border/50 bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-display text-sm font-semibold">
          <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
          Sugestões por IA
        </h3>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-expanded={aberto}
          onClick={() => setAberto((v) => !v)}
        >
          {aberto ? 'Fechar' : 'Sugerir produtos'}
        </Button>
      </div>
      {/* Escondido em vez de desmontado: fechar não perde o resultado já gerado. */}
      {candidatos.data ? (
        <div hidden={!aberto}>
          <AIRecommendationsPanel
            products={candidatos.data}
            initialClient={{ name: clientName ?? '', company: company ?? '' }}
            onProductClick={(id) => {
              adicionar(id).catch(() => undefined);
            }}
            actionLabel="Adicionar ao orçamento"
          />
        </div>
      ) : !aberto ? null : candidatos.isError ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm">
          <span className="text-destructive">Não foi possível carregar os produtos.</span>
          <Button type="button" variant="outline" size="sm" onClick={() => candidatos.refetch()}>
            Tentar novamente
          </Button>
        </div>
      ) : (
        <div role="status" aria-label="Carregando produtos">
          <Skeleton className="h-24 w-full" />
        </div>
      )}
    </div>
  );
}
