/**
 * Motivos do pedido de aprovação além do desconto. Quando o item foi escrito à mão ou diferente do
 * catálogo, quem aprova vê os dois lado a lado.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { priceReasonLabel } from '@/lib/quotes/priceApproval';

const ITEM_REASONS = new Set(['item_manual', 'item_diferente_do_catalogo']);

function ItemsToCheck({ quoteId }: { quoteId: string }) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['quote-items-to-check', quoteId],
    queryFn: async () => {
      const { data: rows, error } = await supabase.rpc('fn_quote_itens_a_conferir', {
        p_quote_id: quoteId,
      });
      if (error) throw error;
      return rows;
    },
  });

  if (isLoading) return <p className="text-xs text-muted-foreground">Carregando os itens…</p>;
  if (isError) {
    return (
      <p className="text-xs text-destructive">
        Não foi possível comparar com o catálogo. Abra o orçamento antes de decidir.
      </p>
    );
  }
  if (!data?.length) return null;

  return (
    <table data-testid="approval-items-to-check" className="w-full text-left text-xs">
      <thead className="text-muted-foreground">
        <tr>
          <th className="py-1 pr-2 font-medium">Escrito no orçamento</th>
          <th className="py-1 font-medium">Catálogo</th>
        </tr>
      </thead>
      <tbody>
        {data.map((item) => (
          <tr key={item.item_id} className="border-t border-border/40 align-top">
            <td className="py-1 pr-2">
              {item.nome_escrito}
              {item.codigo_escrito && <span className="block">{item.codigo_escrito}</span>}
            </td>
            <td className="py-1">
              {item.nome_catalogo ?? 'Não está no catálogo'}
              {item.codigo_catalogo && <span className="block">{item.codigo_catalogo}</span>}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function PriceReasons({ reasons, quoteId }: { reasons?: string[]; quoteId: string }) {
  if (!reasons?.length) return null;
  return (
    <div
      data-testid="approval-price-reasons"
      className="space-y-1.5 rounded bg-warning/10 p-2 text-sm"
    >
      <p>
        <span className="font-medium">Precisa de aprovação por:</span>{' '}
        {reasons.map(priceReasonLabel).join(', ')}
      </p>
      {reasons.some((r) => ITEM_REASONS.has(r)) && <ItemsToCheck quoteId={quoteId} />}
    </div>
  );
}
