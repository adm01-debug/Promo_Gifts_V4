/**
 * Bloqueio de fechamento por preço defasado — extraído de `useQuoteBuilderState`
 * para manter o hook abaixo do limite de tamanho do repositório.
 */
import { toast } from 'sonner';
import { getPriceFreshness } from '@/utils/price-freshness';

interface StaleCandidate {
  product_name?: string | null;
  price_confirmed_at?: string | null;
  price_updated_at?: string | null;
  price_freshness_threshold_days?: number | null;
}

/**
 * Uma confirmação só vale se for posterior à última atualização de preço
 * (BUG-STALE-CONFIRM). Retorna `true` quando há item defasado sem confirmação
 * válida e o fechamento deve ser abortado.
 */
export function blockIfStalePricesUnconfirmed(items: StaleCandidate[] | null | undefined): boolean {
  const staleUnconfirmed = (items ?? []).filter((item) => {
    if (
      item.price_confirmed_at &&
      (!item.price_updated_at || item.price_confirmed_at >= item.price_updated_at)
    )
      return false;
    const f = getPriceFreshness(
      item.price_updated_at ?? null,
      item.price_freshness_threshold_days ?? null,
    );
    return f.isStale;
  });

  if (staleUnconfirmed.length === 0) return false;

  const names = staleUnconfirmed
    .slice(0, 3)
    .map((i) => i.product_name ?? '')
    .filter(Boolean)
    .join(', ');
  const extra = staleUnconfirmed.length > 3 ? ` e mais ${staleUnconfirmed.length - 3}` : '';
  toast.error('Confirme os preços defasados antes de fechar o orçamento', {
    description: `${staleUnconfirmed.length} ${staleUnconfirmed.length === 1 ? 'item está' : 'itens estão'} com preço possivelmente defasado: ${names}${extra}. Use o botão "Confirmar com fornecedor" em cada item ou "Confirmar todos" no resumo.`,
    duration: 8000,
  });
  return true;
}
